import { randomUUID } from "crypto";
import { cacheDel, cacheKeys } from "@/lib/cache/upstash";
import { isSellerProActive } from "@/config/plans";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  sendOrderConfirmedReviewEmail,
  sendOrderRejectedEmail,
  sendOrderShippedEmail,
} from "@/lib/notifications/email";
import {
  deleteTelegramMessage,
  editTelegramMessageCaption,
  escapeTelegramHtml,
  sendTelegramMessage,
  sendTelegramPhoto,
} from "@/lib/notifications/telegram";
import {
  assertTenantScreenshotKey,
  createPrivateScreenshotReadUrl,
} from "@/lib/storage/r2";
import { formatInr, formatIstDateTime } from "@/lib/time";
import { getSellerSecrets } from "@/modules/sellers/seller.service";
import {
  checkoutIntentInputSchema,
  createOrderInputSchema,
  getLinkedTelegramChats,
  normalizeTelegramPrefs,
  type CheckoutIntent,
  type Order,
  type Product,
  type SellerProfile,
  type TelegramMessageRef,
} from "@/types/domain";

/**
 * STEP 1 -> STEP 2 TRANSITION:
 * Validates buyer delivery details, creates an ephemeral `checkout_intent`,
 * and sends a quiet "Live Buyer on QR Screen" Wake-Up Ping to the seller's Telegram
 * so the seller has their phone ready before the bank UPI notification arrives.
 */
export async function createCheckoutIntent(rawInput: unknown): Promise<{
  intentId: string;
  telegramPingSent: boolean;
}> {
  const input = checkoutIntentInputSchema.parse(rawInput);
  const db = getAdminDb();

  const sellerRef = db.collection("sellers").doc(input.sellerId);
  const productRef = sellerRef.collection("products").doc(input.productId);

  const [sellerSnap, productSnap, secrets] = await Promise.all([
    sellerRef.get(),
    productRef.get(),
    getSellerSecrets(input.sellerId),
  ]);

  if (!sellerSnap.exists || !productSnap.exists) {
    throw new AppError("NOT_FOUND", "Product or storefront no longer exists.", 404);
  }

  const seller = sellerSnap.data() as SellerProfile;
  if (seller.suspended) {
    throw new AppError(
      "FORBIDDEN",
      "This storefront is currently unavailable for orders.",
      403
    );
  }

  const product = productSnap.data() as Product;
  const qty = Math.max(1, Math.min(20, input.quantity ?? 1));
  if (
    !product.inStock ||
    (product.stockCount !== null && product.stockCount < qty)
  ) {
    throw new AppError(
      "OUT_OF_STOCK",
      product.stockCount !== null && product.stockCount > 0
        ? `Only ${product.stockCount} left in stock.`
        : "Sorry, this item just sold out.",
      409
    );
  }

  const effectiveMode: "PHYSICAL" | "PICKUP" | "DIGITAL" =
    product.productType === "BOTH"
      ? input.fulfillmentMode === "PICKUP"
        ? "PICKUP"
        : "PHYSICAL"
      : product.productType;

  if (effectiveMode === "PHYSICAL" && !input.shippingAddress) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Delivery address and 6-digit PIN code are required for physical goods.",
      422
    );
  }

  const allowedVariants = (product.variants || []).map((v) => v.trim()).filter(Boolean);
  const selectedVariant = input.selectedVariant?.trim() || null;
  if (allowedVariants.length > 0 && (!selectedVariant || !allowedVariants.includes(selectedVariant))) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Please select an available variant / size before continuing.",
      422
    );
  }

  const computedAmount = product.priceInr * qty;
  const intentId = randomUUID();
  const nowIso = new Date().toISOString();
  const buyerCity = input.shippingAddress
    ? `${input.shippingAddress.city} (${input.shippingAddress.pincode})`
    : effectiveMode === "PICKUP"
      ? "Store Pickup"
      : "Digital Delivery";

  const telegramMessages: TelegramMessageRef[] = [];
  const linkedChats = getLinkedTelegramChats(secrets);
  const tgPrefs = normalizeTelegramPrefs(secrets?.telegramPrefs);

  if (linkedChats.length > 0 && tgPrefs.liveBuyerPings && isSellerProActive(seller)) {
    const itemLabel = [
      `${qty > 1 ? `${qty}× ` : ""}${escapeTelegramHtml(product.title)}`,
      selectedVariant ? `(${escapeTelegramHtml(selectedVariant)})` : "",
    ]
      .filter(Boolean)
      .join(" ");

    const html = [
      `👀 <b>Live Buyer at QR Screen</b>`,
      `<b>${escapeTelegramHtml(input.buyerName)}</b> · ${escapeTelegramHtml(buyerCity)}`,
      `Item: <b>${itemLabel}</b> (${formatInr(computedAmount)})`,
      effectiveMode === "PICKUP"
        ? `<i>Buyer selected Store Pickup and is scanning your UPI QR now.</i>`
        : `<i>Buyer just entered delivery details and is scanning your UPI QR now.</i>`,
    ].join("\n");

    const results = await Promise.all(
      linkedChats.map(async (recipient) => {
        const pingRes = await sendTelegramMessage({
          chatId: recipient.chatId,
          html,
        });
        return pingRes.ok && pingRes.messageId
          ? { chatId: recipient.chatId, messageId: pingRes.messageId }
          : null;
      })
    );
    for (const ref of results) {
      if (ref) telegramMessages.push(ref);
    }
  }

  const telegramMessageId = telegramMessages[0]?.messageId ?? null;

  const intent: CheckoutIntent = {
    id: intentId,
    sellerId: input.sellerId,
    productId: product.id,
    productTitle: product.title,
    amountInr: computedAmount,
    buyerName: input.buyerName,
    buyerCity,
    telegramMessageId,
    telegramMessages,
    consumedByOrderId: null,
    createdAt: nowIso,
  };

  await sellerRef.collection("checkout_intents").doc(intentId).set(intent);

  return {
    intentId,
    telegramPingSent: Boolean(telegramMessageId),
  };
}

function buildOrderTelegramCaption(order: Order): string {
  const shortRef = order.id.slice(0, 8).toUpperCase();
  const effectiveMode =
    order.fulfillmentMode ||
    (order.productType === "BOTH"
      ? order.shippingAddress
        ? "PHYSICAL"
        : "PICKUP"
      : order.productType);
  const addressLine = order.shippingAddress
    ? `${order.shippingAddress.line1}, ${order.shippingAddress.city}, ${order.shippingAddress.state} - ${order.shippingAddress.pincode}`
    : effectiveMode === "PICKUP"
      ? "Come to Store (Store Pickup)"
      : "Digital Delivery (Email)";

  const qty = order.quantity && order.quantity > 1 ? `${order.quantity}× ` : "";
  const variantTag = order.selectedVariant ? ` · ${escapeTelegramHtml(order.selectedVariant)}` : "";

  return [
    `🧾 <b>Order #${shortRef} — Payment Verification</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `<b>Item:</b> ${qty}${escapeTelegramHtml(order.productTitle)}${variantTag}`,
    `<b>Amount:</b> <code>${formatInr(order.amountInr)}</code>`,
    `<b>12-Digit UTR:</b> <code>${escapeTelegramHtml(order.utrNumber)}</code>`,
    `<b>Buyer:</b> ${escapeTelegramHtml(order.buyerName)} (${escapeTelegramHtml(order.buyerPhone)})`,
    `<b>Email:</b> ${escapeTelegramHtml(order.buyerEmail)}`,
    `<b>${order.shippingAddress ? "Deliver To:" : "Fulfillment:"}</b> ${escapeTelegramHtml(addressLine)}`,
    `<b>Logged:</b> ${escapeTelegramHtml(formatIstDateTime(order.createdAt))} IST`,
  ].join("\n");
}

/**
 * STEP 2 ORDER SUBMISSION:
 * 1. Verifies strict tenant R2 screenshot key prefix.
 * 2. Inside a single Firestore transaction:
 *    - Enforces `UNIQUE(sellerId, utrNumber)` via `utr_locks/{utrNumber}`.
 *    - Atomically decrements `stockCount - 1` (preventing 1-of-1 double-buys).
 *    - Snapshots server-side `amountInr = product.priceInr`.
 *    - Writes `PENDING` order + O(1) `order_tokens` & `review_tokens` pointers.
 * 3. Deletes the Step 1 Telegram Wake-Up Ping and replaces it with one clean
 *    `sendPhoto` card (`[ ✅ Confirm Payment ]` / `[ ❌ Not Received ]`).
 * 4. Sends immediate Receipt Email with `/order/{orderToken}`.
 */
export async function createOrder(rawInput: unknown): Promise<{
  order: Order;
  sellerSlug: string;
  businessName: string;
}> {
  const input = createOrderInputSchema.parse(rawInput);
  assertTenantScreenshotKey(input.screenshotKey, input.sellerId);

  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(input.sellerId);
  const productRef = sellerRef.collection("products").doc(input.productId);
  const utrLockRef = sellerRef.collection("utr_locks").doc(input.utrNumber);
  const intentRef = input.intentId
    ? sellerRef.collection("checkout_intents").doc(input.intentId)
    : null;

  const orderId = randomUUID();
  const orderToken = randomUUID();
  const reviewToken = randomUUID();
  const nowIso = new Date().toISOString();

  const txResult = await db.runTransaction(async (tx) => {
    const [sellerSnap, productSnap, utrSnap, intentSnap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(productRef),
      tx.get(utrLockRef),
      intentRef ? tx.get(intentRef) : Promise.resolve(null),
    ]);

    if (!sellerSnap.exists || !productSnap.exists) {
      throw new AppError("NOT_FOUND", "Storefront or product not found.", 404);
    }

    if (utrSnap.exists) {
      throw new AppError(
        "DUPLICATE_UTR",
        "This 12-digit UTR number has already been submitted for an order with this seller.",
        409
      );
    }

    const seller = sellerSnap.data() as SellerProfile;
    if (seller.suspended) {
      throw new AppError(
        "FORBIDDEN",
        "This storefront is currently unavailable for new orders.",
        403
      );
    }
    const product = productSnap.data() as Product;
    const qty = Math.max(1, Math.min(20, input.quantity ?? 1));

    if (
      !product.inStock ||
      (product.stockCount !== null && product.stockCount < qty)
    ) {
      throw new AppError(
        "OUT_OF_STOCK",
        product.stockCount !== null && product.stockCount > 0
          ? `Only ${product.stockCount} left in stock. Please lower your quantity.`
          : "This item just went out of stock. If you completed a payment, contact the seller directly with your UTR.",
        409
      );
    }

    const effectiveMode: "PHYSICAL" | "PICKUP" | "DIGITAL" =
      product.productType === "BOTH"
        ? input.fulfillmentMode === "PICKUP"
          ? "PICKUP"
          : "PHYSICAL"
        : product.productType;

    if (effectiveMode === "PHYSICAL" && !input.shippingAddress) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Shipping address with 6-digit PIN code is required.",
        422
      );
    }

    const allowedVariants = (product.variants || []).map((v) => v.trim()).filter(Boolean);
    const selectedVariant = input.selectedVariant?.trim() || null;
    if (
      allowedVariants.length > 0 &&
      (!selectedVariant || !allowedVariants.includes(selectedVariant))
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Please select an available variant / size.",
        422
      );
    }

    // Atomic inventory reservation
    if (product.stockCount !== null) {
      const nextStock = product.stockCount - qty;
      tx.update(productRef, {
        stockCount: nextStock,
        inStock: nextStock > 0,
        updatedAt: nowIso,
      });
    }

    // Atomic per-seller UTR uniqueness lock
    tx.set(utrLockRef, {
      orderId,
      utrNumber: input.utrNumber,
      createdAt: nowIso,
    });

    const order: Order = {
      id: orderId,
      sellerId: seller.id,
      productId: product.id,
      productTitle: product.title,
      productType: product.productType,
      fulfillmentMode: effectiveMode,
      quantity: qty,
      selectedVariant,
      buyerName: input.buyerName,
      buyerEmail: input.buyerEmail,
      buyerPhone: input.buyerPhone,
      shippingAddress:
        effectiveMode === "PHYSICAL" ? input.shippingAddress ?? null : null,
      amountInr: product.priceInr * qty,
      utrNumber: input.utrNumber,
      screenshotKey: input.screenshotKey,
      status: "PENDING",
      orderToken,
      reviewToken,
      reviewUsed: false,
      verifiedVia: null,
      telegramMessageId: null,
      trackingNumber: null,
      trackingUrl: null,
      shippedAt: null,
      createdAt: nowIso,
      confirmedAt: null,
      rejectedAt: null,
    };

    tx.set(sellerRef.collection("orders").doc(orderId), order);

    tx.set(db.collection("order_tokens").doc(orderToken), {
      sellerId: seller.id,
      orderId,
      createdAt: nowIso,
    });

    tx.set(db.collection("review_tokens").doc(reviewToken), {
      sellerId: seller.id,
      orderId,
      productId: product.id,
      used: false,
      createdAt: nowIso,
    });

    let wakeUpTelegramMessageId: number | null = null;
    if (intentSnap && intentSnap.exists && intentRef) {
      const intentData = intentSnap.data() as CheckoutIntent;
      wakeUpTelegramMessageId = intentData.telegramMessageId;
      tx.update(intentRef, { consumedByOrderId: orderId });
    }

    return {
      order,
      seller,
      stockChanged: product.stockCount !== null,
      wakeUpTelegramMessageId,
    };
  });

  if (txResult.stockChanged) {
    await cacheDel(cacheKeys.sellerProducts(input.sellerId));
  }

  // Post-commit fault-tolerant notifications (never aborts committed order!)
  const secrets = await getSellerSecrets(input.sellerId);
  const linkedChats = getLinkedTelegramChats(secrets);
  const tgPrefs = normalizeTelegramPrefs(secrets?.telegramPrefs);
  if (linkedChats.length > 0 && tgPrefs.orderAlerts) {
    // 1. Delete Step 1 Wake-Up Pings across linked chats so Telegram stays clutter-free
    if (txResult.wakeUpTelegramMessageId) {
      const wakeUpChat = linkedChats[0]?.chatId;
      if (wakeUpChat) {
        await deleteTelegramMessage({
          chatId: wakeUpChat,
          messageId: txResult.wakeUpTelegramMessageId,
        });
      }
    }

    // 2. Send clean Screenshot Photo Card with 1-tap Confirm / Reject buttons to ALL linked Telegram chats
    const signedPhotoUrl =
      (await createPrivateScreenshotReadUrl(
        txResult.order.screenshotKey,
        txResult.seller.id
      ).catch(() => null)) || `${process.env.NEXT_PUBLIC_APP_URL || ""}/dashboard`;

    const captionHtml = buildOrderTelegramCaption(txResult.order);
    const inlineKeyboard = [
      [
        {
          text: `✅ Confirm ${formatInr(txResult.order.amountInr)}`,
          callback_data: `confirm:${txResult.order.id}`,
        },
        {
          text: "❌ Not Received",
          callback_data: `reject:${txResult.order.id}`,
        },
      ],
    ];

    const sentRefs = await Promise.all(
      linkedChats.map(async (recipient) => {
        const tgRes = await sendTelegramPhoto({
          chatId: recipient.chatId,
          photoUrl: signedPhotoUrl,
          captionHtml,
          inlineKeyboard,
        });
        return tgRes.ok && tgRes.messageId
          ? { chatId: recipient.chatId, messageId: tgRes.messageId }
          : null;
      })
    );

    const validRefs = sentRefs.filter(
      (r): r is TelegramMessageRef => r !== null
    );
    if (validRefs.length > 0) {
      await sellerRef
        .collection("orders")
        .doc(orderId)
        .update({
          telegramMessageId: validRefs[0]!.messageId,
          telegramMessages: validRefs,
        })
        .catch(() => undefined);
      txResult.order.telegramMessageId = validRefs[0]!.messageId;
      txResult.order.telegramMessages = validRefs;
    }
  }

  return {
    order: txResult.order,
    sellerSlug: txResult.seller.slug,
    businessName: txResult.seller.businessName,
  };
}

/**
 * IDEMPOTENT PAYMENT CONFIRMATION / REJECTION:
 * - Only transitions from `PENDING` -> `CONFIRMED` or `REJECTED`.
 * - Updates Seller's rolling `avgConfirmationMinutes` & `lastActiveAt`.
 * - Automatically restores `stockCount + 1` on `REJECTED` and releases `utr_locks`.
 * - Updates Telegram photo caption cleanly and dispatches Resend Verified Review email.
 */
export async function transitionOrderStatus(params: {
  sellerId: string;
  orderId: string;
  nextStatus: "PENDING" | "CONFIRMED" | "SHIPPED" | "REJECTED";
  verifiedVia: "TELEGRAM" | "DASHBOARD";
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}): Promise<{
  order: Order;
  alreadyProcessed: boolean;
}> {
  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(params.sellerId);
  const orderRef = sellerRef.collection("orders").doc(params.orderId);
  const now = new Date();
  const nowIso = now.toISOString();

  const result = await db.runTransaction(async (tx) => {
    const [sellerSnap, orderSnap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(orderRef),
    ]);

    if (!sellerSnap.exists || !orderSnap.exists) {
      throw new AppError("NOT_FOUND", "Order not found for this seller.", 404);
    }

    const seller = sellerSnap.data() as SellerProfile;
    const order = orderSnap.data() as Order;

    if (params.nextStatus === "SHIPPED") {
      if (order.status === "SHIPPED") {
        return {
          order,
          seller,
          alreadyProcessed: true,
          restoredStock: false,
        };
      }
      if (order.status !== "CONFIRMED") {
        throw new AppError(
          "INVALID_STATE_TRANSITION",
          "Only confirmed orders can be marked as shipped.",
          409
        );
      }

      const updatedOrder: Order = {
        ...order,
        status: "SHIPPED",
        trackingNumber: params.trackingNumber?.trim() || null,
        trackingUrl: params.trackingUrl?.trim() || null,
        shippedAt: nowIso,
      };

      tx.set(orderRef, updatedOrder);
      tx.update(sellerRef, {
        lastActiveAt: nowIso,
        updatedAt: nowIso,
      });

      return {
        order: updatedOrder,
        seller,
        alreadyProcessed: false,
        restoredStock: false,
      };
    }

    if (params.nextStatus === "PENDING") {
      if (!isSellerProActive(seller)) {
        throw new AppError(
          "FORBIDDEN",
          "Reopening / undoing order status is a Studio Pro feature.",
          403
        );
      }
      if (order.status === "PENDING") {
        return {
          order,
          seller,
          alreadyProcessed: true,
          restoredStock: false,
        };
      }
      if (order.status === "SHIPPED") {
        throw new AppError(
          "INVALID_STATE_TRANSITION",
          "Shipped orders cannot be reverted to pending.",
          409
        );
      }
      if ((order.undoCount ?? 0) >= 2) {
        throw new AppError(
          "INVALID_STATE_TRANSITION",
          "Maximum 2 undos allowed per order.",
          409
        );
      }

      const productRef = sellerRef.collection("products").doc(order.productId);
      const utrLockRef = sellerRef.collection("utr_locks").doc(order.utrNumber);
      const [productSnap, utrLockSnap] = await Promise.all([
        tx.get(productRef),
        order.status === "REJECTED" ? tx.get(utrLockRef) : Promise.resolve(null),
      ]);

      let stockChanged = false;
      if (order.status === "REJECTED") {
        if (utrLockSnap && utrLockSnap.exists) {
          throw new AppError(
            "DUPLICATE_UTR",
            "This UTR was already used in a newer order and cannot be reopened.",
            409
          );
        }
        if (productSnap.exists) {
          const product = productSnap.data() as Product;
          const neededQty = Math.max(1, order.quantity ?? 1);
          if (product.stockCount !== null) {
            if (product.stockCount < neededQty) {
              throw new AppError(
                "OUT_OF_STOCK",
                "Not enough stock remaining to reopen this rejected order.",
                409
              );
            }
            const nextStock = product.stockCount - neededQty;
            tx.update(productRef, {
              stockCount: nextStock,
              inStock: nextStock > 0,
              updatedAt: nowIso,
            });
            stockChanged = true;
          }
        }
        tx.set(utrLockRef, {
          utrNumber: order.utrNumber,
          orderId: order.id,
          sellerId: params.sellerId,
          amountInr: order.amountInr,
          createdAt: nowIso,
        });
      }

      const nextCount =
        order.status === "CONFIRMED"
          ? Math.max(0, (seller.confirmedCountForAvg || 1) - 1)
          : seller.confirmedCountForAvg || 0;

      const updatedOrder: Order = {
        ...order,
        status: "PENDING",
        verifiedVia: null,
        confirmedAt: null,
        rejectedAt: null,
        undoCount: (order.undoCount ?? 0) + 1,
      };

      tx.set(orderRef, updatedOrder);
      tx.update(sellerRef, {
        lastActiveAt: nowIso,
        confirmedCountForAvg: nextCount,
        updatedAt: nowIso,
      });

      return {
        order: updatedOrder,
        seller,
        alreadyProcessed: false,
        restoredStock: stockChanged,
      };
    }

    // Idempotent guard: double-tapping Confirm in Telegram is a safe no-op
    if (order.status !== "PENDING") {
      return {
        order,
        seller,
        alreadyProcessed: true,
        restoredStock: false,
      };
    }

    const productRef = sellerRef.collection("products").doc(order.productId);
    const productSnap = await tx.get(productRef);

    let restoredStock = false;

    if (params.nextStatus === "CONFIRMED") {
      const elapsedMins = Math.max(
        1,
        (now.getTime() - new Date(order.createdAt).getTime()) / 60000
      );
      const prevCount = seller.confirmedCountForAvg || 0;
      const prevAvg = seller.avgConfirmationMinutes || elapsedMins;
      const nextCount = prevCount + 1;
      const nextAvg = Math.round(((prevAvg * prevCount + elapsedMins) / nextCount) * 10) / 10;

      const updatedOrder: Order = {
        ...order,
        status: "CONFIRMED",
        verifiedVia: params.verifiedVia,
        confirmedAt: nowIso,
      };

      tx.set(orderRef, updatedOrder);
      tx.update(sellerRef, {
        lastActiveAt: nowIso,
        avgConfirmationMinutes: nextAvg,
        confirmedCountForAvg: nextCount,
        updatedAt: nowIso,
      });

      return {
        order: updatedOrder,
        seller,
        alreadyProcessed: false,
        restoredStock: false,
      };
    } else {
      // REJECTED -> restore finite inventory + release UTR lock
      if (productSnap.exists) {
        const product = productSnap.data() as Product;
        if (product.stockCount !== null) {
          const restoreQty = Math.max(1, order.quantity ?? 1);
          tx.update(productRef, {
            stockCount: product.stockCount + restoreQty,
            inStock: true,
            updatedAt: nowIso,
          });
          restoredStock = true;
        }
      }

      tx.delete(sellerRef.collection("utr_locks").doc(order.utrNumber));

      const updatedOrder: Order = {
        ...order,
        status: "REJECTED",
        verifiedVia: params.verifiedVia,
        rejectedAt: nowIso,
      };

      tx.set(orderRef, updatedOrder);
      tx.update(sellerRef, {
        lastActiveAt: nowIso,
        updatedAt: nowIso,
      });

      return {
        order: updatedOrder,
        seller,
        alreadyProcessed: false,
        restoredStock,
      };
    }
  });

  if (result.alreadyProcessed) {
    return { order: result.order, alreadyProcessed: true };
  }

  await cacheDel(
    cacheKeys.sellerProfile(params.sellerId),
    ...(result.restoredStock ? [cacheKeys.sellerProducts(params.sellerId)] : [])
  );

  // Sync Telegram captions across all linked seller chats that received this order card
  const secrets = await getSellerSecrets(params.sellerId);
  const targets: TelegramMessageRef[] =
    result.order.telegramMessages && result.order.telegramMessages.length > 0
      ? result.order.telegramMessages
      : secrets?.telegramChatId && result.order.telegramMessageId
        ? [
            {
              chatId: secrets.telegramChatId,
              messageId: result.order.telegramMessageId,
            },
          ]
        : [];

  if (targets.length > 0) {
    const statusStamp =
      params.nextStatus === "PENDING"
        ? ""
        : params.nextStatus === "CONFIRMED"
          ? `\n\n✅ <b>CONFIRMED</b> (${escapeTelegramHtml(formatIstDateTime(nowIso))} IST)`
          : params.nextStatus === "SHIPPED"
            ? `\n\n📦 <b>SHIPPED</b>${result.order.trackingNumber ? ` · Tracking: <code>${escapeTelegramHtml(result.order.trackingNumber)}</code>` : ""} (${escapeTelegramHtml(formatIstDateTime(nowIso))} IST)`
            : `\n\n❌ <b>REJECTED — Payment Not Received</b> (${escapeTelegramHtml(formatIstDateTime(nowIso))} IST)`;

    const inlineKeyboard =
      params.nextStatus === "PENDING"
        ? [
            [
              {
                text: `✅ Confirm ${formatInr(result.order.amountInr)}`,
                callback_data: `confirm:${result.order.id}`,
              },
              {
                text: "❌ Not Received",
                callback_data: `reject:${result.order.id}`,
              },
            ],
          ]
        : params.nextStatus === "SHIPPED" || (result.order.undoCount ?? 0) >= 2
          ? []
          : [
              [
                {
                  text: "↩️ Undo (Wrong tap?)",
                  callback_data: `undo:${result.order.id}`,
                },
              ],
            ];

    const nextCaption = `${buildOrderTelegramCaption(result.order)}${statusStamp}`;
    await Promise.all(
      targets.map((ref) =>
        editTelegramMessageCaption({
          chatId: ref.chatId,
          messageId: ref.messageId,
          captionHtml: nextCaption,
          inlineKeyboard,
        })
      )
    );
  }

  // Send Buyer Email notification
  if (params.nextStatus === "CONFIRMED") {
    await sendOrderConfirmedReviewEmail({
      to: result.order.buyerEmail,
      buyerName: result.order.buyerName,
      businessName: result.seller.businessName,
      productTitle: result.order.productTitle,
      amountInr: result.order.amountInr,
      utrNumber: result.order.utrNumber,
      orderToken: result.order.orderToken,
      reviewToken: result.order.reviewToken,
    });
  } else if (params.nextStatus === "SHIPPED") {
    await sendOrderShippedEmail({
      to: result.order.buyerEmail,
      buyerName: result.order.buyerName,
      businessName: result.seller.businessName,
      productTitle: result.order.productTitle,
      quantity: result.order.quantity,
      selectedVariant: result.order.selectedVariant,
      trackingNumber: result.order.trackingNumber,
      trackingUrl: result.order.trackingUrl,
      orderToken: result.order.orderToken,
      reviewToken: !result.order.reviewUsed ? result.order.reviewToken : null,
    });
  } else if (params.nextStatus === "REJECTED") {
    await sendOrderRejectedEmail({
      to: result.order.buyerEmail,
      buyerName: result.order.buyerName,
      businessName: result.seller.businessName,
      productTitle: result.order.productTitle,
      amountInr: result.order.amountInr,
      utrNumber: result.order.utrNumber,
      orderToken: result.order.orderToken,
    });
  }

  return {
    order: result.order,
    alreadyProcessed: false,
  };
}

export async function listSellerOrders(
  sellerId: string,
  statusFilter?: Order["status"]
): Promise<Array<Order & { signedScreenshotUrl: string | null }>> {
  const db = getAdminDb();
  let queryRef = db
    .collection("sellers")
    .doc(sellerId)
    .collection("orders")
    .orderBy("createdAt", "desc")
    .limit(500);

  if (statusFilter) {
    queryRef = db
      .collection("sellers")
      .doc(sellerId)
      .collection("orders")
      .where("status", "==", statusFilter)
      .orderBy("createdAt", "desc")
      .limit(100);
  }

  const snap = await queryRef.get();
  const orders = snap.docs.map((d) => d.data() as Order);

  return Promise.all(
    orders.map(async (order) => {
      const signedScreenshotUrl = await createPrivateScreenshotReadUrl(
        order.screenshotKey,
        sellerId
      ).catch(() => null);
      return {
        ...order,
        signedScreenshotUrl,
      };
    })
  );
}

/**
 * Resolves a buyer's live receipt token (`/order/[token]`) in O(1) reads.
 * Masks full street address / phone digits so receipt URLs remain privacy-safe if screenshotted.
 */
export async function getPublicOrderReceiptByToken(orderToken: string): Promise<{
  orderId: string;
  shortRef: string;
  status: Order["status"];
  productTitle: string;
  productType: Order["productType"];
  fulfillmentMode?: Order["fulfillmentMode"];
  quantity?: number;
  selectedVariant?: string | null;
  amountInr: number;
  utrNumber: string;
  buyerFirstName: string;
  deliverySummary: string;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippedAt?: string | null;
  createdAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
  reviewToken: string | null;
  reviewUsed: boolean;
  seller: {
    businessName: string;
    slug: string;
    lastActiveAt: string;
    avgConfirmationMinutes: number | null;
    socialLinks: SellerProfile["socialLinks"];
    shopLocation?: string;
    shopMapUrl?: string;
    contactPhone?: string;
    template?: SellerProfile["template"];
  };
} | null> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      orderToken
    )
  ) {
    return null;
  }
  const db = getAdminDb();
  const tokenSnap = await db.collection("order_tokens").doc(orderToken).get();
  if (!tokenSnap.exists) return null;

  const { sellerId, orderId } = tokenSnap.data() as {
    sellerId: string;
    orderId: string;
  };

  const sellerRef = db.collection("sellers").doc(sellerId);
  const [sellerSnap, orderSnap] = await Promise.all([
    sellerRef.get(),
    sellerRef.collection("orders").doc(orderId).get(),
  ]);

  if (!sellerSnap.exists || !orderSnap.exists) return null;

  const seller = sellerSnap.data() as SellerProfile;
  const order = orderSnap.data() as Order;

  const effectiveMode =
    order.fulfillmentMode ||
    (order.productType === "BOTH"
      ? order.shippingAddress
        ? "PHYSICAL"
        : "PICKUP"
      : order.productType);

  const deliverySummary = order.shippingAddress
    ? `${order.shippingAddress.city}, ${order.shippingAddress.state} · PIN ${order.shippingAddress.pincode}`
    : effectiveMode === "PICKUP"
      ? seller.shopLocation
        ? `Store Pickup · ${seller.shopLocation}`
        : "Store Pickup (Come to Store)"
      : "Digital Delivery via Email";

  return {
    orderId: order.id,
    shortRef: order.id.slice(0, 8).toUpperCase(),
    status: order.status,
    productTitle: order.productTitle,
    productType: order.productType,
    fulfillmentMode: effectiveMode,
    quantity: order.quantity ?? 1,
    selectedVariant: order.selectedVariant ?? null,
    amountInr: order.amountInr,
    utrNumber: order.utrNumber,
    buyerFirstName: order.buyerName.split(" ")[0] || order.buyerName,
    deliverySummary,
    trackingNumber: order.trackingNumber ?? null,
    trackingUrl: order.trackingUrl ?? null,
    shippedAt: order.shippedAt ?? null,
    createdAt: order.createdAt,
    confirmedAt: order.confirmedAt,
    rejectedAt: order.rejectedAt,
    reviewToken:
      (order.status === "CONFIRMED" || order.status === "SHIPPED") && !order.reviewUsed
        ? order.reviewToken
        : null,
    reviewUsed: order.reviewUsed,
    seller: {
      businessName: seller.businessName,
      slug: seller.slug,
      lastActiveAt: seller.lastActiveAt,
      avgConfirmationMinutes: seller.avgConfirmationMinutes,
      socialLinks: seller.socialLinks,
      ...(seller.shopLocation ? { shopLocation: seller.shopLocation } : {}),
      ...(seller.shopMapUrl ? { shopMapUrl: seller.shopMapUrl } : {}),
      ...(seller.contactPhone && seller.showPhonePublicly !== false
        ? { contactPhone: seller.contactPhone }
        : {}),
      ...(seller.template ? { template: seller.template } : {}),
    },
  };
}
