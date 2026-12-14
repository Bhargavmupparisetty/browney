import { NextResponse } from "next/server";
import { isSellerProActive } from "@/config/plans";
import { env } from "@/config/env";
import { logger } from "@/lib/logger";
import {
  answerTelegramCallbackQuery,
  editTelegramMessageText,
  escapeTelegramHtml,
  sendTelegramMessage,
  verifyTelegramSecretHeader,
  type TelegramInlineButton,
} from "@/lib/notifications/telegram";
import { formatInr, formatIstDateTime, getIstPeriodBounds } from "@/lib/time";
import { computeSellerAnalytics } from "@/modules/analytics/analytics.service";
import { buildTelegramMonthlyIncomeHtml } from "@/modules/analytics/digest.service";
import {
  listSellerOrders,
  transitionOrderStatus,
} from "@/modules/checkout/order.service";
import {
  adjustProductStockDelta,
  listSellerProducts,
  setExactProductStockCount,
  toggleProductStock,
} from "@/modules/products/product.service";
import {
  answerProductQuestion,
  resolveQnaIdByTelegramReply,
  setQnaPublicStatus,
} from "@/modules/qna/qna.service";
import {
  consumeTelegramLinkToken,
  getSellerSecrets,
  resolveSellerByTelegramChatId,
  saveTelegramVerifiedPhone,
  setTelegramSessionClosed,
} from "@/modules/sellers/seller.service";
import type { Product, SellerProfile } from "@/types/domain";

export const dynamic = "force-dynamic";

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number };
    from?: { id: number; username?: string };
    text?: string;
    contact?: {
      phone_number: string;
      user_id?: number;
      first_name?: string;
    };
    reply_to_message?: {
      message_id: number;
      text?: string;
      caption?: string;
    };
  };
  callback_query?: {
    id: string;
    from: { id: number; username?: string };
    data?: string;
    message?: {
      message_id: number;
      chat: { id: number };
      text?: string;
      caption?: string;
    };
  };
}

function buildConsoleHomeView(seller: SellerProfile): {
  html: string;
  keyboard: TelegramInlineButton[][];
} {
  const proActive = isSellerProActive(seller);
  const cleanLocation = seller.shopLocation?.trim();
  const storePath = `/gloombook/${seller.slug}`;
  const publicStoreLink = env.appUrl.startsWith("https://")
    ? `<a href="${escapeTelegramHtml(`${env.appUrl}${storePath}`)}">${escapeTelegramHtml(storePath)}</a>`
    : `<code>${escapeTelegramHtml(storePath)}</code>`;

  const html = [
    `<b>${escapeTelegramHtml(seller.businessName)}</b> · Studio Console`,
    `${publicStoreLink} · <i>${proActive ? "Studio Pro" : "Starter"}</i>`,
    ...(cleanLocation ? [`📍 ${escapeTelegramHtml(cleanLocation)}`] : []),
    ``,
    `Select an option below. Send <code>/exit</code> when finished.`,
  ].join("\n");

  const keyboard: TelegramInlineButton[][] = [
    [
      { text: "⏳ Pending Orders", callback_data: "console:pending" },
      { text: "📦 Inventory", callback_data: "console:stock" },
    ],
    [
      { text: "☀️ Today's Sales", callback_data: "console:today" },
      { text: "📊 Analytics", callback_data: "console:analytics" },
    ],
    [
      { text: "🏆 Top Products", callback_data: "console:top" },
      { text: "✖️ Exit", callback_data: "console:exit" },
    ],
  ];

  return { html, keyboard };
}

function consoleNavRow(): TelegramInlineButton[] {
  return [
    { text: "← Console", callback_data: "console:home" },
    { text: "✖️ Exit", callback_data: "console:exit" },
  ];
}

function buildAnalyticsKeyboard(proActive: boolean): TelegramInlineButton[][] {
  return [
    [
      { text: "📊 Overview", callback_data: "console:analytics" },
      { text: "☀️ Today", callback_data: "console:today" },
      { text: "🏆 Top 5", callback_data: "console:top" },
    ],
    ...(proActive
      ? [
          [
            {
              text: "📬 Month-End Statement",
              callback_data: "console:eom",
            },
          ],
        ]
      : []),
    consoleNavRow(),
  ];
}

function buildStockMessage(products: Product[]): {
  html: string;
  keyboard: TelegramInlineButton[][];
} {
  if (products.length === 0) {
    return {
      html: [
        `<b>Inventory</b>`,
        ``,
        `<i>Your catalog is empty. Add your first product in the Gloombook Seller Studio.</i>`,
      ].join("\n"),
      keyboard: [consoleNavRow()],
    };
  }

  const lines = [
    `<b>Inventory Manager</b>`,
    `<i>Tap below to adjust stock counts live:</i>`,
    ``,
  ];
  const keyboard: TelegramInlineButton[][] = [];

  for (const p of products.slice(0, 8)) {
    const stockBadge = p.inStock
      ? p.stockCount !== null
        ? `🟢 <code>${p.stockCount}</code> in stock`
        : `🟢 Unlimited`
      : `🔴 Sold Out`;

    lines.push(
      `• <b>${escapeTelegramHtml(p.title)}</b> · <code>${formatInr(p.priceInr)}</code>\n  ${stockBadge}`
    );

    const shortTitle = p.title.slice(0, 16);
    keyboard.push([
      { text: `−1`, callback_data: `stkdelta:-1:${p.id}` },
      {
        text: `${shortTitle} (${p.stockCount !== null ? p.stockCount : "∞"})`,
        callback_data: `stkprompt:${p.id}`,
      },
      { text: `+1`, callback_data: `stkdelta:1:${p.id}` },
      {
        text: p.inStock ? `Sold Out` : `Restock`,
        callback_data: `stock:${p.id}`,
      },
    ]);
  }

  keyboard.push(consoleNavRow());

  return {
    html: lines.join("\n"),
    keyboard,
  };
}

function buildClosedSessionHtml(businessName: string): string {
  return [
    `<b>Studio Console Closed</b> · ${escapeTelegramHtml(businessName)}`,
    ``,
    `Live buyer order alerts remain active automatically.`,
    `Send <code>/start</code> anytime to open your console again.`,
  ].join("\n");
}

export async function POST(request: Request) {
  const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
  if (!verifyTelegramSecretHeader(secretHeader)) {
    return NextResponse.json(
      { ok: false, error: "Invalid Telegram webhook secret token" },
      { status: 401 }
    );
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  try {
    // =========================================================================
    // 1. Handle Inline Button Callback Queries
    // =========================================================================
    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = String(cq.message?.chat.id ?? cq.from.id);
      const data = cq.data || "";

      const seller = await resolveSellerByTelegramChatId(chatId);
      if (!seller) {
        await answerTelegramCallbackQuery({
          callbackQueryId: cq.id,
          text: "This Telegram chat is not linked to a Gloombook store.",
          showAlert: true,
        });
        return NextResponse.json({ ok: true });
      }

      // 1a. Order Payment Confirm / Reject / Undo (Always active even if console closed)
      if (
        data.startsWith("confirm:") ||
        data.startsWith("reject:") ||
        data.startsWith("undo:")
      ) {
        const [action, orderId] = data.split(":");
        if (!orderId) return NextResponse.json({ ok: true });

        const nextStatus =
          action === "confirm"
            ? "CONFIRMED"
            : action === "reject"
              ? "REJECTED"
              : "PENDING";
        try {
          const res = await transitionOrderStatus({
            sellerId: seller.id,
            orderId,
            nextStatus,
            verifiedVia: "TELEGRAM",
          });

          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text: res.alreadyProcessed
              ? `Already marked ${res.order.status}`
              : nextStatus === "PENDING"
                ? "Reverted to Pending — choose Confirm or Not Received."
                : nextStatus === "CONFIRMED"
                  ? `Confirmed ${formatInr(res.order.amountInr)}! Buyer emailed.`
                  : "Marked Not Received & stock restored.",
          });
        } catch (err) {
          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text:
              err instanceof Error
                ? err.message
                : "Could not update order status.",
            showAlert: true,
          });
        }

        return NextResponse.json({ ok: true });
      }

      // 1b. Publish Q&A Answer to Storefront FAQ
      if (data.startsWith("pubqna:")) {
        const qnaId = data.slice("pubqna:".length);
        const updated = await setQnaPublicStatus({
          sellerId: seller.id,
          qnaId,
          isPublic: true,
        });

        await answerTelegramCallbackQuery({
          callbackQueryId: cq.id,
          text: "Published to your storefront FAQ!",
        });

        if (cq.message?.message_id) {
          await editTelegramMessageText({
            chatId,
            messageId: cq.message.message_id,
            html: [
              `✅ <b>Published to Storefront FAQ</b>`,
              ``,
              `<b>Product:</b> ${escapeTelegramHtml(updated.productTitle)}`,
              `<b>Q:</b> ${escapeTelegramHtml(updated.question)}`,
              `<b>A:</b> ${escapeTelegramHtml(updated.answer || "")}`,
            ].join("\n"),
            inlineKeyboard: [],
          });
        }
        return NextResponse.json({ ok: true });
      }

      // 1c. Toggle Product In-Stock / Sold-Out
      if (data.startsWith("stock:")) {
        const productId = data.slice("stock:".length);
        const toggled = await toggleProductStock(seller.id, productId);
        const allProducts = await listSellerProducts(seller.id, {
          bypassCache: true,
        });
        const view = buildStockMessage(allProducts);

        await answerTelegramCallbackQuery({
          callbackQueryId: cq.id,
          text: `${toggled.title}: ${toggled.inStock ? "In Stock" : "Sold Out"}`,
        });

        if (cq.message?.message_id) {
          await editTelegramMessageText({
            chatId,
            messageId: cq.message.message_id,
            html: view.html,
            inlineKeyboard: view.keyboard,
          });
        }
        return NextResponse.json({ ok: true });
      }

      // 1d. Live Inventory Count Stepper (`stkdelta:<delta>:<productId>`)
      if (data.startsWith("stkdelta:")) {
        const parts = data.split(":");
        const delta = Number(parts[1]);
        const productId = parts[2];

        if (productId && Number.isFinite(delta)) {
          const updatedProd = await adjustProductStockDelta(
            seller.id,
            productId,
            delta
          );
          const allProducts = await listSellerProducts(seller.id, {
            bypassCache: true,
          });
          const view = buildStockMessage(allProducts);

          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text: `${updatedProd.title}: ${updatedProd.stockCount ?? 0} in stock`,
          });

          if (cq.message?.message_id) {
            await editTelegramMessageText({
              chatId,
              messageId: cq.message.message_id,
              html: view.html,
              inlineKeyboard: view.keyboard,
            });
          }
        }
        return NextResponse.json({ ok: true });
      }

      // 1e. Set Exact Inventory Count Prompt (`stkprompt:<productId>`)
      if (data.startsWith("stkprompt:")) {
        const productId = data.slice("stkprompt:".length);
        const allProducts = await listSellerProducts(seller.id, {
          bypassCache: true,
        });
        const target = allProducts.find((p) => p.id === productId);

        await answerTelegramCallbackQuery({
          callbackQueryId: cq.id,
          text: "Reply with exact stock count",
        });

        if (target) {
          await sendTelegramMessage({
            chatId,
            forceReply: true,
            html: [
              `<b>Set Exact Stock</b> · <code>#SETSTOCK_${target.id}</code>`,
              `<b>Product:</b> ${escapeTelegramHtml(target.title)}`,
              `<b>Current:</b> ${target.stockCount !== null ? target.stockCount : "Unlimited"}`,
              ``,
              `<i>Reply with a whole number (e.g. <code>25</code> or <code>0</code>) or <code>unlimited</code>.</i>`,
            ].join("\n"),
          });
        }
        return NextResponse.json({ ok: true });
      }

      // 1f. Unified Studio Console Navigation (`console:*` + legacy `anltab:*`)
      if (data.startsWith("console:") || data.startsWith("anltab:")) {
        const rawAction = data.startsWith("console:")
          ? data.slice("console:".length)
          : data.slice("anltab:".length);
        const action = rawAction === "overview" ? "analytics" : rawAction;
        const proActive = isSellerProActive(seller);

        if (action === "exit") {
          await setTelegramSessionClosed(seller.id, true);
          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text: "Studio Console closed",
          });
          if (cq.message?.message_id) {
            await editTelegramMessageText({
              chatId,
              messageId: cq.message.message_id,
              html: buildClosedSessionHtml(seller.businessName),
              inlineKeyboard: [],
            });
          }
          return NextResponse.json({ ok: true });
        }

        // Re-ensure session is marked open on active button interaction
        void setTelegramSessionClosed(seller.id, false);

        if (action === "home") {
          const homeView = buildConsoleHomeView(seller);
          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text: "Console Home",
          });
          if (cq.message?.message_id) {
            await editTelegramMessageText({
              chatId,
              messageId: cq.message.message_id,
              html: homeView.html,
              inlineKeyboard: homeView.keyboard,
            });
          }
          return NextResponse.json({ ok: true });
        }

        if (action === "stock") {
          const allProducts = await listSellerProducts(seller.id, {
            bypassCache: true,
          });
          const view = buildStockMessage(allProducts);
          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text: "Inventory loaded",
          });
          if (cq.message?.message_id) {
            await editTelegramMessageText({
              chatId,
              messageId: cq.message.message_id,
              html: view.html,
              inlineKeyboard: view.keyboard,
            });
          }
          return NextResponse.json({ ok: true });
        }

        if (action === "pending") {
          const pendingOrders = await listSellerOrders(seller.id, "PENDING");
          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text:
              pendingOrders.length === 0
                ? "0 pending orders"
                : `${pendingOrders.length} pending order(s)`,
          });

          if (pendingOrders.length === 0) {
            if (cq.message?.message_id) {
              await editTelegramMessageText({
                chatId,
                messageId: cq.message.message_id,
                html: [
                  `<b>Pending Orders</b> · ${escapeTelegramHtml(seller.businessName)}`,
                  ``,
                  `✨ <b>All Clear</b> — 0 orders awaiting UTR verification.`,
                ].join("\n"),
                inlineKeyboard: [consoleNavRow()],
              });
            }
            return NextResponse.json({ ok: true });
          }

          if (cq.message?.message_id) {
            await editTelegramMessageText({
              chatId,
              messageId: cq.message.message_id,
              html: [
                `<b>Pending Orders (${pendingOrders.length})</b> · ${escapeTelegramHtml(seller.businessName)}`,
                `<i>Sent ${Math.min(5, pendingOrders.length)} verification card(s) below:</i>`,
              ].join("\n"),
              inlineKeyboard: [consoleNavRow()],
            });
          }

          for (const o of pendingOrders.slice(0, 5)) {
            const shortRef = o.id.slice(0, 8).toUpperCase();
            const screenshotLink =
              o.signedScreenshotUrl && o.signedScreenshotUrl.startsWith("https://")
                ? `\n<a href="${escapeTelegramHtml(o.signedScreenshotUrl)}">View Payment Screenshot</a>`
                : "";

            await sendTelegramMessage({
              chatId,
              html: [
                `<b>Order #${shortRef}</b> · ${escapeTelegramHtml(o.productTitle)}`,
                `Amount    <code>${formatInr(o.amountInr)}</code>`,
                `UTR       <code>${escapeTelegramHtml(o.utrNumber)}</code>`,
                `Buyer     ${escapeTelegramHtml(o.buyerName)} (${escapeTelegramHtml(o.buyerPhone)})`,
                `Logged    ${escapeTelegramHtml(formatIstDateTime(o.createdAt))} IST${screenshotLink}`,
              ].join("\n"),
              inlineKeyboard: [
                [
                  {
                    text: `✅ Confirm ${formatInr(o.amountInr)}`,
                    callback_data: `confirm:${o.id}`,
                  },
                  {
                    text: "❌ Not Received",
                    callback_data: `reject:${o.id}`,
                  },
                ],
              ],
            });
          }
          return NextResponse.json({ ok: true });
        }

        if (action === "eom" && !proActive) {
          await answerTelegramCallbackQuery({
            callbackQueryId: cq.id,
            text: "Month-End Closing Statement is available on Studio Pro.",
            showAlert: true,
          });
          return NextResponse.json({ ok: true });
        }

        const stats = await computeSellerAnalytics(seller.id);
        const { monthLabelIst } = getIstPeriodBounds();
        let html = "";

        if (action === "today") {
          html = [
            `<b>Today's Sales</b> · ${escapeTelegramHtml(seller.businessName)}`,
            `<i>Asia/Kolkata (IST)</i>`,
            ``,
            `Confirmed    <code>${formatInr(stats.todayRevenueInr)}</code>`,
            `Orders       <code>${stats.todayConfirmedCount}</code>`,
            `Pending      <code>${stats.pendingOrdersCount}</code> (${formatInr(stats.pendingPipelineInr)})`,
          ].join("\n");
        } else if (action === "top") {
          const rows =
            stats.topProducts.length > 0
              ? stats.topProducts
                  .map(
                    (p, idx) =>
                      `0${idx + 1}. <b>${escapeTelegramHtml(p.title)}</b>\n    <code>${formatInr(p.revenueInr)}</code> · ${p.unitsSold} sold`
                  )
                  .join("\n")
              : "<i>No confirmed sales recorded yet.</i>";
          html = [
            `<b>Top Products</b> · ${escapeTelegramHtml(seller.businessName)}`,
            `<i>Ranked by confirmed revenue</i>`,
            ``,
            rows,
          ].join("\n");
        } else {
          html = buildTelegramMonthlyIncomeHtml({
            businessName: seller.businessName,
            monthLabelIst,
            stats,
            isEndOfMonthClosing: action === "eom",
            includeProTrends: proActive,
          });
        }

        await answerTelegramCallbackQuery({
          callbackQueryId: cq.id,
          text: "Updated",
        });

        if (cq.message?.message_id) {
          await editTelegramMessageText({
            chatId,
            messageId: cq.message.message_id,
            html,
            inlineKeyboard: buildAnalyticsKeyboard(proActive),
          });
        }
        return NextResponse.json({ ok: true });
      }

      await answerTelegramCallbackQuery({
        callbackQueryId: cq.id,
        text: "Action acknowledged.",
      });
      return NextResponse.json({ ok: true });
    }

    // =========================================================================
    // 2. Handle Direct Messages, `/start`, `/exit` & Stock/Q&A Replies
    // =========================================================================
    const msg = update.message;
    if (!msg) {
      return NextResponse.json({ ok: true });
    }

    const chatId = String(msg.chat.id);

    // 2.0 Handle Telegram Contact Share (Internal Phone Verification — no public badge)
    if (msg.contact) {
      const seller = await resolveSellerByTelegramChatId(chatId);
      if (!seller) {
        return NextResponse.json({ ok: true });
      }
      if (!msg.from?.id || msg.contact.user_id !== msg.from.id) {
        await sendTelegramMessage({
          chatId,
          html: `Please tap <b>Verify Phone Number</b> below to share your own Telegram number.`,
          requestContactButtonText: "Verify Phone Number",
        });
        return NextResponse.json({ ok: true });
      }

      await saveTelegramVerifiedPhone({
        sellerId: seller.id,
        rawPhoneNumber: msg.contact.phone_number,
      });
      await setTelegramSessionClosed(seller.id, false);

      await sendTelegramMessage({
        chatId,
        html: `✅ <b>Phone verified</b> — live order alerts are now active.`,
        removeReplyKeyboard: true,
      });

      const homeView = buildConsoleHomeView(seller);
      await sendTelegramMessage({
        chatId,
        html: homeView.html,
        inlineKeyboard: homeView.keyboard,
      });
      return NextResponse.json({ ok: true });
    }

    if (!msg.text) {
      return NextResponse.json({ ok: true });
    }

    // Normalize mobile keyboard auto-space after slash ("/ start" -> "/start", "/ exit" -> "/exit")
    const rawText = msg.text.trim();
    const text = rawText.replace(/^\/\s+([a-zA-Z]+)/, "/$1");
    const cmd = text.split(/\s+/)[0]?.split("@")[0]?.toLowerCase() || "";

    // 2a. `/start` (Account linking when token is present, or opens Studio Console)
    if (cmd === "/start") {
      const parts = text.split(/\s+/);
      const token = parts[1];

      if (token) {
        const linkedSeller = await consumeTelegramLinkToken({
          token,
          chatId,
          telegramUsername: msg.from?.username ?? null,
        });

        if (!linkedSeller) {
          await sendTelegramMessage({
            chatId,
            html: `<b>Link expired</b>\nOpen your Gloombook Seller Studio and tap <b>Connect Telegram</b> for a fresh link.`,
          });
          return NextResponse.json({ ok: true });
        }

        await sendTelegramMessage({
          chatId,
          html: [
            `✅ <b>Connected to ${escapeTelegramHtml(linkedSeller.businessName)}</b>`,
            ``,
            `Tap <b>Verify Phone Number</b> below to finish setup.`,
            `<i>Kept private for account verification only.</i>`,
          ].join("\n"),
          requestContactButtonText: "Verify Phone Number",
        });
        return NextResponse.json({ ok: true });
      }

      const existingSeller = await resolveSellerByTelegramChatId(chatId);
      if (existingSeller) {
        const secrets = await getSellerSecrets(existingSeller.id);
        if (!secrets?.verifiedTelegramPhone) {
          await sendTelegramMessage({
            chatId,
            html: [
              `<b>${escapeTelegramHtml(existingSeller.businessName)}</b>`,
              ``,
              `Please tap <b>Verify Phone Number</b> below to activate your Studio Console.`,
              `<i>Kept private for account verification only.</i>`,
            ].join("\n"),
            requestContactButtonText: "Verify Phone Number",
          });
        } else {
          await setTelegramSessionClosed(existingSeller.id, false);
          const homeView = buildConsoleHomeView(existingSeller);
          const sendRes = await sendTelegramMessage({
            chatId,
            html: homeView.html,
            inlineKeyboard: homeView.keyboard,
          });
          if (!sendRes.ok) {
            logger.warn("TELEGRAM_WEBHOOK", "Failed sending /start console menu", {
              sellerId: existingSeller.id,
              error: sendRes.error,
            });
          }
        }
      } else {
        await sendTelegramMessage({
          chatId,
          html: `<b>Gloombook Seller Studio</b>\nOpen your Seller Studio dashboard on the web and tap <b>Connect Telegram</b> to link your store.`,
        });
      }
      return NextResponse.json({ ok: true });
    }

    const seller = await resolveSellerByTelegramChatId(chatId);
    if (!seller) {
      await sendTelegramMessage({
        chatId,
        html: `This Telegram account isn't linked to a store yet.\nOpen your Gloombook dashboard and tap <b>Connect Telegram</b>.`,
      });
      return NextResponse.json({ ok: true });
    }

    const sellerSecrets = await getSellerSecrets(seller.id);
    if (!sellerSecrets?.verifiedTelegramPhone) {
      await sendTelegramMessage({
        chatId,
        html: [
          `<b>Phone verification required</b>`,
          ``,
          `Tap <b>Verify Phone Number</b> below to unlock order alerts and your Studio Console.`,
          `<i>Your number stays private.</i>`,
        ].join("\n"),
        requestContactButtonText: "Verify Phone Number",
      });
      return NextResponse.json({ ok: true });
    }

    // 2b. `/exit` — Closes the interactive Studio Console cleanly
    if (cmd === "/exit") {
      await setTelegramSessionClosed(seller.id, true);
      await sendTelegramMessage({
        chatId,
        html: buildClosedSessionHtml(seller.businessName),
      });
      return NextResponse.json({ ok: true });
    }

    // 2c. Reply Handlers: Exact Inventory Update (`#SETSTOCK_<id>`) OR Buyer Q&A Reply
    if (msg.reply_to_message && !text.startsWith("/")) {
      const repliedText =
        msg.reply_to_message.text || msg.reply_to_message.caption || "";

      const stockMatch = repliedText.match(/#SETSTOCK_([A-Za-z0-9_-]{6,64})/);
      if (stockMatch?.[1]) {
        const productId = stockMatch[1];
        const lower = text.toLowerCase();
        const isUnlimited =
          lower === "unlimited" || lower === "inf" || lower === "∞";
        const parsedNum = Number(text.replace(/,/g, ""));

        if (
          !isUnlimited &&
          (!Number.isInteger(parsedNum) || parsedNum < 0 || parsedNum > 100000)
        ) {
          await sendTelegramMessage({
            chatId,
            html: `Please reply with a whole number between <code>0</code> and <code>100000</code>, or <code>unlimited</code>.`,
          });
          return NextResponse.json({ ok: true });
        }

        const updatedProduct = await setExactProductStockCount(
          seller.id,
          productId,
          isUnlimited ? null : parsedNum
        );

        await sendTelegramMessage({
          chatId,
          html: [
            `✅ <b>Stock Updated</b>`,
            `<b>Product:</b> ${escapeTelegramHtml(updatedProduct.title)}`,
            `<b>Stock:</b> ${
              updatedProduct.stockCount !== null
                ? `<code>${updatedProduct.stockCount}</code> units`
                : "Unlimited"
            } (${updatedProduct.inStock ? "🟢 In Stock" : "🔴 Sold Out"})`,
          ].join("\n"),
          inlineKeyboard: [
            [{ text: "📦 Back to Inventory", callback_data: "console:stock" }],
            consoleNavRow(),
          ],
        });
        return NextResponse.json({ ok: true });
      }

      const qnaId = await resolveQnaIdByTelegramReply({
        sellerId: seller.id,
        repliedToMessageId: msg.reply_to_message.message_id,
        repliedToText: repliedText,
      });

      if (qnaId) {
        const answered = await answerProductQuestion({
          sellerId: seller.id,
          qnaId,
          answer: text,
        });

        await sendTelegramMessage({
          chatId,
          html: [
            `✉️ <b>Reply Emailed to Buyer</b>`,
            ``,
            `<b>Product:</b> ${escapeTelegramHtml(answered.productTitle)}`,
            `<b>Q:</b> ${escapeTelegramHtml(answered.question)}`,
            `<b>A:</b> ${escapeTelegramHtml(answered.answer || "")}`,
          ].join("\n"),
          inlineKeyboard: [
            [
              {
                text: "🌐 Publish to Storefront FAQ",
                callback_data: `pubqna:${answered.id}`,
              },
            ],
          ],
        });
        return NextResponse.json({ ok: true });
      }
    }

    // 2d. If session was closed via `/exit`, keep idle without running heavy Firestore queries
    if (sellerSecrets.telegramSessionClosed) {
      await sendTelegramMessage({
        chatId,
        html: `Studio Console is closed. Send <code>/start</code> to open your interactive controls.`,
      });
      return NextResponse.json({ ok: true });
    }

    // Otherwise open the unified Studio Console button menu
    const homeView = buildConsoleHomeView(seller);
    await sendTelegramMessage({
      chatId,
      html: homeView.html,
      inlineKeyboard: homeView.keyboard,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("TELEGRAM_WEBHOOK", "Handled error inside webhook", {
      message: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ ok: true });
  }
}
