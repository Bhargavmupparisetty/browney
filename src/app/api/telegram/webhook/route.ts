import { NextResponse } from "next/server";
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
} from "@/modules/sellers/seller.service";
import type { Product } from "@/types/domain";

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

function commandMenuHtml(
  businessName: string,
  slug: string,
  shopLocation?: string | null
): string {
  const storeUrl = `${env.appUrl}/gloombook/${slug}`;
  const cleanLocation = shopLocation?.trim();
  return [
    `<b>${escapeTelegramHtml(businessName)}</b>`,
    `<a href="${escapeTelegramHtml(storeUrl)}">${escapeTelegramHtml(storeUrl)}</a>`,
    ...(cleanLocation ? [`📍 ${escapeTelegramHtml(cleanLocation)}`] : []),
    ``,
    `/pending — Unverified orders`,
    `/stock — Update inventory`,
    `/today — Today's sales`,
    `/month — Monthly summary`,
    `/analytics — Full overview`,
  ].join("\n");
}

function buildAnalyticsInlineKeyboard(): TelegramInlineButton[][] {
  return [
    [
      { text: "📊 Full Analytics", callback_data: "anltab:overview" },
      { text: "☀️ Today", callback_data: "anltab:today" },
      { text: "🏆 Top 5", callback_data: "anltab:top" },
    ],
    [
      {
        text: "📬 Preview Month-End Closing DM",
        callback_data: "anltab:eom",
      },
    ],
  ];
}

function buildStockMessage(products: Product[]): {
  html: string;
  keyboard: TelegramInlineButton[][];
} {
  if (products.length === 0) {
    return {
      html: `📦 <b>Catalog Empty</b>\nAdd your first product in the Gloombook Seller Studio.`,
      keyboard: [],
    };
  }

  const lines = [
    `📦 <b>Live Inventory Manager</b>`,
    `Adjust exact unit counts or toggle availability directly from Telegram:`,
    ``,
  ];
  const keyboard: TelegramInlineButton[][] = [];

  for (const p of products.slice(0, 10)) {
    const stockBadge = p.inStock
      ? p.stockCount !== null
        ? `🟢 <b>${p.stockCount}</b> in stock`
        : `🟢 Unlimited`
      : `🔴 Sold Out (0)`;

    lines.push(
      `• <b>${escapeTelegramHtml(p.title)}</b> (${formatInr(p.priceInr)}) — ${stockBadge}`
    );

    const shortTitle = p.title.slice(0, 18);
    // Row 1: Direct inventory count steppers + Exact count reply trigger
    keyboard.push([
      { text: `➖1`, callback_data: `stkdelta:-1:${p.id}` },
      {
        text: `${shortTitle} (${p.stockCount !== null ? p.stockCount : "∞"})`,
        callback_data: `stkprompt:${p.id}`,
      },
      { text: `➕1`, callback_data: `stkdelta:1:${p.id}` },
      { text: `➕5`, callback_data: `stkdelta:5:${p.id}` },
    ]);
    // Row 2: Quick Sold Out / Restock toggle + Set Exact Count button
    keyboard.push([
      {
        text: p.inStock ? `🔴 Mark Sold Out` : `🟢 Restock`,
        callback_data: `stock:${p.id}`,
      },
      {
        text: `✏️ Set Exact Count`,
        callback_data: `stkprompt:${p.id}`,
      },
    ]);
  }

  return {
    html: lines.join("\n"),
    keyboard,
  };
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

      // 1a. Order Payment Confirm / Reject / Undo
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
              `✅ <b>Answer Emailed &amp; Published to Storefront FAQ</b>`,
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
              `✏️ <b>Update Inventory Count</b> · <code>#SETSTOCK_${target.id}</code>`,
              `<b>Product:</b> ${escapeTelegramHtml(target.title)}`,
              `<b>Current Stock:</b> ${target.stockCount !== null ? target.stockCount : "Unlimited"}`,
              ``,
              `<i>Reply to this message with a whole number (e.g. <code>25</code> or <code>0</code>) or <code>unlimited</code>.</i>`,
            ].join("\n"),
          });
        }
        return NextResponse.json({ ok: true });
      }

      // 1f. Interactive Telegram Analytics Tabs (`anltab:overview|today|top|eom`)
      if (data.startsWith("anltab:")) {
        const tab = data.slice("anltab:".length);
        const stats = await computeSellerAnalytics(seller.id);
        const { monthLabelIst } = getIstPeriodBounds();

        let html = "";
        if (tab === "today") {
          html = [
            `☀️ <b>Today's Ledger (IST) — ${escapeTelegramHtml(seller.businessName)}</b>`,
            `━━━━━━━━━━━━━━━━━━`,
            `<b>Confirmed Income:</b> <code>${formatInr(stats.todayRevenueInr)}</code>`,
            `<b>Confirmed Orders:</b> <code>${stats.todayConfirmedCount}</code>`,
            `<b>Pending Queue:</b> <code>${stats.pendingOrdersCount}</code> (${formatInr(stats.pendingPipelineInr)})`,
          ].join("\n");
        } else if (tab === "top") {
          const rows =
            stats.topProducts.length > 0
              ? stats.topProducts
                  .map(
                    (p, idx) =>
                      `${idx + 1}. <b>${escapeTelegramHtml(p.title)}</b> — <code>${formatInr(p.revenueInr)}</code> (${p.unitsSold} sold)`
                  )
                  .join("\n")
              : "No confirmed sales recorded yet.";
          html = `🏆 <b>Top 5 Products by Confirmed Revenue</b>\n━━━━━━━━━━━━━━━━━━\n${rows}`;
        } else {
          html = buildTelegramMonthlyIncomeHtml({
            businessName: seller.businessName,
            monthLabelIst,
            stats,
            isEndOfMonthClosing: tab === "eom",
          });
        }

        await answerTelegramCallbackQuery({
          callbackQueryId: cq.id,
          text: "Analytics updated",
        });

        if (cq.message?.message_id) {
          await editTelegramMessageText({
            chatId,
            messageId: cq.message.message_id,
            html,
            inlineKeyboard: buildAnalyticsInlineKeyboard(),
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
    // 2. Handle Direct Messages, `/start <token>`, Stock/Q&A Replies & Commands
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

      await sendTelegramMessage({
        chatId,
        html: `✅ <b>Phone verified</b>\n\nYou're all set. New order screenshots and alerts will arrive here.\n\n${commandMenuHtml(seller.businessName, seller.slug, seller.shopLocation)}`,
        removeReplyKeyboard: true,
      });
      return NextResponse.json({ ok: true });
    }

    if (!msg.text) {
      return NextResponse.json({ ok: true });
    }

    const text = msg.text.trim();

    // 2a. `/start <token>` account linking
    if (text.startsWith("/start")) {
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
            html: `<b>Link expired</b>\nOpen your Gloombook dashboard and tap <b>Connect Telegram</b> for a fresh link.`,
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
              ...(existingSeller.shopLocation?.trim()
                ? [`📍 ${escapeTelegramHtml(existingSeller.shopLocation.trim())}`]
                : []),
              ``,
              `Please tap <b>Verify Phone Number</b> below to activate bot commands.`,
              `<i>Kept private for account verification only.</i>`,
            ].join("\n"),
            requestContactButtonText: "Verify Phone Number",
          });
        } else {
          await sendTelegramMessage({
            chatId,
            html: commandMenuHtml(
              existingSeller.businessName,
              existingSeller.slug,
              existingSeller.shopLocation
            ),
          });
        }
      } else {
        await sendTelegramMessage({
          chatId,
          html: `<b>Gloombook Seller Studio</b>\nOpen <a href="${escapeTelegramHtml(env.appUrl)}/dashboard">${escapeTelegramHtml(env.appUrl)}/dashboard</a> and tap <b>Connect Telegram</b> to link your store.`,
        });
      }
      return NextResponse.json({ ok: true });
    }

    const seller = await resolveSellerByTelegramChatId(chatId);
    if (!seller) {
      await sendTelegramMessage({
        chatId,
        html: `This Telegram account isn't linked to a store yet.\nOpen <b>/dashboard</b> and tap <b>Connect Telegram</b>.`,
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
          `Tap <b>Verify Phone Number</b> below to unlock order alerts and commands.`,
          `<i>Your number stays private.</i>`,
        ].join("\n"),
        requestContactButtonText: "Verify Phone Number",
      });
      return NextResponse.json({ ok: true });
    }

    // 2b. Reply Handlers: Exact Inventory Update (`#SETSTOCK_<id>`) OR Buyer Q&A Reply
    if (msg.reply_to_message && !text.startsWith("/")) {
      const repliedText =
        msg.reply_to_message.text || msg.reply_to_message.caption || "";

      // Check if replying to an Exact Inventory Count prompt
      const stockMatch = repliedText.match(/#SETSTOCK_([0-9a-fA-F-]{36})/);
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
            html: `⚠️ Please reply with a valid whole number between <code>0</code> and <code>100000</code>, or <code>unlimited</code>.`,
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
            `✅ <b>Inventory Updated Live</b>`,
            `<b>Product:</b> ${escapeTelegramHtml(updatedProduct.title)}`,
            `<b>New Stock:</b> ${
              updatedProduct.stockCount !== null
                ? `${updatedProduct.stockCount} units`
                : "Unlimited"
            } (${updatedProduct.inStock ? "🟢 In Stock" : "🔴 Sold Out"})`,
          ].join("\n"),
        });
        return NextResponse.json({ ok: true });
      }

      // Otherwise check if replying to a Buyer Q&A inquiry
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
            `<b>Product:</b> ${escapeTelegramHtml(answered.productTitle)}`,
            `<b>Q:</b> ${escapeTelegramHtml(answered.question)}`,
            `<b>A:</b> ${escapeTelegramHtml(answered.answer || "")}`,
          ].join("\n"),
          inlineKeyboard: [
            [
              {
                text: "🌐 Publish Answer to Storefront FAQ",
                callback_data: `pubqna:${answered.id}`,
              },
            ],
          ],
        });
        return NextResponse.json({ ok: true });
      }
    }

    // 2c. Slash Commands (`/analytics`, `/today`, `/month`, `/top`, `/pending`, `/stock`)
    const cmd = text.split(/\s+/)[0]?.split("@")[0]?.toLowerCase();

    if (cmd === "/analytics" || cmd === "/month") {
      const stats = await computeSellerAnalytics(seller.id);
      const { monthLabelIst } = getIstPeriodBounds();
      await sendTelegramMessage({
        chatId,
        html: buildTelegramMonthlyIncomeHtml({
          businessName: seller.businessName,
          monthLabelIst,
          stats,
          isEndOfMonthClosing: false,
        }),
        inlineKeyboard: buildAnalyticsInlineKeyboard(),
      });
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/today") {
      const stats = await computeSellerAnalytics(seller.id);
      await sendTelegramMessage({
        chatId,
        html: [
          `☀️ <b>Today's Ledger (IST) — ${escapeTelegramHtml(seller.businessName)}</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `<b>Confirmed Income:</b> <code>${formatInr(stats.todayRevenueInr)}</code>`,
          `<b>Confirmed Orders:</b> <code>${stats.todayConfirmedCount}</code>`,
          `<b>Pending Verification:</b> <code>${stats.pendingOrdersCount}</code> (${formatInr(stats.pendingPipelineInr)})`,
        ].join("\n"),
        inlineKeyboard: buildAnalyticsInlineKeyboard(),
      });
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/top") {
      const stats = await computeSellerAnalytics(seller.id);
      if (stats.topProducts.length === 0) {
        await sendTelegramMessage({
          chatId,
          html: `🏆 <b>Top Products</b>\nNo confirmed sales recorded yet.`,
        });
        return NextResponse.json({ ok: true });
      }

      const lines = [
        `🏆 <b>Top Products by Confirmed Revenue</b>`,
        `━━━━━━━━━━━━━━━━━━`,
      ];
      stats.topProducts.forEach((p, idx) => {
        lines.push(
          `${idx + 1}. <b>${escapeTelegramHtml(p.title)}</b> — <code>${formatInr(p.revenueInr)}</code> (${p.unitsSold} sold)`
        );
      });

      await sendTelegramMessage({
        chatId,
        html: lines.join("\n"),
        inlineKeyboard: buildAnalyticsInlineKeyboard(),
      });
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/pending") {
      const pendingOrders = await listSellerOrders(seller.id, "PENDING");
      if (pendingOrders.length === 0) {
        await sendTelegramMessage({
          chatId,
          html: `✨ <b>All Clear</b> — You have 0 pending orders awaiting verification.`,
        });
        return NextResponse.json({ ok: true });
      }

      await sendTelegramMessage({
        chatId,
        html: `⏳ <b>${pendingOrders.length} Unverified Order(s)</b> — Showing up to 5 most recent:`,
      });

      for (const o of pendingOrders.slice(0, 5)) {
        const shortRef = o.id.slice(0, 8).toUpperCase();
        const screenshotLink = o.signedScreenshotUrl
          ? `\n<a href="${escapeTelegramHtml(o.signedScreenshotUrl)}">View Payment Screenshot</a>`
          : "";

        await sendTelegramMessage({
          chatId,
          html: [
            `🧾 <b>Order #${shortRef}</b> · ${escapeTelegramHtml(o.productTitle)}`,
            `<b>Amount:</b> <code>${formatInr(o.amountInr)}</code> · <b>UTR:</b> <code>${escapeTelegramHtml(o.utrNumber)}</code>`,
            `<b>Buyer:</b> ${escapeTelegramHtml(o.buyerName)} (${escapeTelegramHtml(o.buyerPhone)})`,
            `<b>Logged:</b> ${escapeTelegramHtml(formatIstDateTime(o.createdAt))} IST${screenshotLink}`,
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

    if (cmd === "/stock") {
      const products = await listSellerProducts(seller.id, {
        bypassCache: true,
      });
      const view = buildStockMessage(products);
      await sendTelegramMessage({
        chatId,
        html: view.html,
        inlineKeyboard: view.keyboard,
      });
      return NextResponse.json({ ok: true });
    }

    await sendTelegramMessage({
      chatId,
      html: commandMenuHtml(seller.businessName, seller.slug),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("TELEGRAM_WEBHOOK", "Handled error inside webhook", {
      message: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ ok: true });
  }
}
