import { randomUUID } from "crypto";
import { z } from "zod";
import { UTR_REGEX } from "@/config/constants";
import { env } from "@/config/env";
import {
  computeNextPlanExpiry,
  PLAN_PRICING,
  type SubscriptionBillingCycle,
} from "@/config/plans";
import { cacheDel, cacheKeys } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  sendSubscriptionApprovedEmail,
  sendSubscriptionExpiryReminderEmail,
  sendSubscriptionRejectedEmail,
  sendSubscriptionSubmittedAdminEmail,
} from "@/lib/notifications/email";
import {
  escapeTelegramHtml,
  sendTelegramMessage,
} from "@/lib/notifications/telegram";
import {
  assertTenantScreenshotKey,
  createPrivateScreenshotReadUrl,
} from "@/lib/storage/r2";
import { formatInr, formatIstDateTime } from "@/lib/time";
import { isValidUpiId } from "@/lib/validation";
import {
  getLinkedTelegramChats,
  type PlatformBillingConfig,
  type SellerProfile,
  type SellerSecrets,
  type SubscriptionPaymentRecord,
} from "@/types/domain";

const PLATFORM_CONFIG_COLLECTION = "platform_config";
const BILLING_DOC_ID = "billing";
const SUBSCRIPTION_PAYMENTS_COLLECTION = "subscription_payments";
const PLATFORM_UTR_LOCKS_COLLECTION = "platform_utr_locks";

export const submitSubscriptionInputSchema = z.object({
  cycle: z.enum(["MONTHLY", "SIX_MONTHS"]),
  utrNumber: z
    .string()
    .trim()
    .regex(UTR_REGEX, "Enter a valid 12-digit UPI UTR / Reference number"),
  screenshotKey: z.string().trim().min(10, "Upload your payment screenshot"),
});

export const updateBillingConfigSchema = z.object({
  razorpayQrUrl: z.string().trim().max(500).optional().default(""),
  upiId: z
    .string()
    .trim()
    .max(100)
    .refine(
      (v) => !v || isValidUpiId(v),
      "Enter a valid UPI ID (e.g. gloombook@razorpay)"
    )
    .optional()
    .default(""),
  payeeName: z.string().trim().max(120).optional().default("Gloombook Studio"),
});

export async function getPlatformBillingConfig(): Promise<PlatformBillingConfig> {
  const fallback: PlatformBillingConfig = {
    razorpayQrUrl: env.platformBilling.razorpayQrUrl,
    upiId: env.platformBilling.upiId,
    payeeName: env.platformBilling.payeeName || "Gloombook Studio",
  };

  try {
    const db = getAdminDb();
    const snap = await db
      .collection(PLATFORM_CONFIG_COLLECTION)
      .doc(BILLING_DOC_ID)
      .get();
    if (!snap.exists) return fallback;
    const data = snap.data() as Partial<PlatformBillingConfig>;
    return {
      razorpayQrUrl: data.razorpayQrUrl || fallback.razorpayQrUrl,
      upiId: data.upiId || fallback.upiId,
      payeeName: data.payeeName || fallback.payeeName,
      updatedAt: data.updatedAt,
      updatedBy: data.updatedBy,
    };
  } catch {
    return fallback;
  }
}

export async function updatePlatformBillingConfig(
  rawInput: unknown,
  adminEmail: string
): Promise<PlatformBillingConfig> {
  const input = updateBillingConfigSchema.parse(rawInput);
  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  const nextConfig: PlatformBillingConfig = {
    razorpayQrUrl: input.razorpayQrUrl,
    upiId: input.upiId,
    payeeName: input.payeeName || "Gloombook Studio",
    updatedAt: nowIso,
    updatedBy: adminEmail,
  };

  await db
    .collection(PLATFORM_CONFIG_COLLECTION)
    .doc(BILLING_DOC_ID)
    .set(nextConfig, { merge: true });

  return nextConfig;
}

export async function listSellerSubscriptionPayments(
  sellerId: string
): Promise<SubscriptionPaymentRecord[]> {
  const db = getAdminDb();
  const snap = await db
    .collection(SUBSCRIPTION_PAYMENTS_COLLECTION)
    .where("sellerId", "==", sellerId)
    .limit(20)
    .get();

  return snap.docs
    .map((d) => d.data() as SubscriptionPaymentRecord)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function submitSubscriptionPayment(params: {
  sellerId: string;
  sellerEmail: string;
  rawInput: unknown;
}): Promise<SubscriptionPaymentRecord> {
  const input = submitSubscriptionInputSchema.parse(params.rawInput);
  assertTenantScreenshotKey(input.screenshotKey, params.sellerId);

  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  const planMeta = PLAN_PRICING[input.cycle];
  const paymentId = randomUUID();

  const record = await db.runTransaction(async (tx) => {
    const sellerRef = db.collection("sellers").doc(params.sellerId);
    const utrLockRef = db
      .collection(PLATFORM_UTR_LOCKS_COLLECTION)
      .doc(input.utrNumber);
    const pendingSnap = await tx.get(
      db
        .collection(SUBSCRIPTION_PAYMENTS_COLLECTION)
        .where("sellerId", "==", params.sellerId)
        .where("status", "==", "PENDING")
        .limit(1)
    );

    if (!pendingSnap.empty) {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        "You already have a Studio Pro payment awaiting verification.",
        409
      );
    }

    const [sellerSnap, utrSnap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(utrLockRef),
    ]);

    if (utrSnap.exists) {
      throw new AppError(
        "DUPLICATE_UTR",
        "This 12-digit UTR has already been submitted.",
        409
      );
    }

    const seller = sellerSnap.exists
      ? (sellerSnap.data() as SellerProfile)
      : null;

    const payment: SubscriptionPaymentRecord = {
      id: paymentId,
      sellerId: params.sellerId,
      sellerEmail:
        seller?.contactEmail || params.sellerEmail.trim().toLowerCase(),
      businessName: seller?.businessName || "Unpublished Store",
      sellerSlug: seller?.slug || "",
      cycle: input.cycle,
      amountInr: planMeta.totalAmountInr,
      durationDays: planMeta.durationDays,
      utrNumber: input.utrNumber,
      screenshotKey: input.screenshotKey,
      status: "PENDING",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(utrLockRef, {
      utrNumber: input.utrNumber,
      paymentId,
      sellerId: params.sellerId,
      amountInr: planMeta.totalAmountInr,
      createdAt: nowIso,
    });
    tx.set(
      db.collection(SUBSCRIPTION_PAYMENTS_COLLECTION).doc(paymentId),
      payment
    );

    return payment;
  });

  // Notify platform admins by email
  if (env.admin.emails.length > 0) {
    await Promise.all(
      env.admin.emails.map((adminEmail) =>
        sendSubscriptionSubmittedAdminEmail({
          to: adminEmail,
          businessName: record.businessName,
          sellerEmail: record.sellerEmail,
          sellerSlug: record.sellerSlug || record.sellerId,
          cycleLabel: planMeta.label,
          amountInr: record.amountInr,
          utrNumber: record.utrNumber,
        }).catch(() => false)
      )
    );
  }

  return record;
}

export type SubscriptionPaymentWithSignedProof = SubscriptionPaymentRecord & {
  signedScreenshotUrl: string | null;
};

export async function listAdminSubscriptionPayments(): Promise<
  SubscriptionPaymentWithSignedProof[]
> {
  const db = getAdminDb();
  const snap = await db
    .collection(SUBSCRIPTION_PAYMENTS_COLLECTION)
    .orderBy("createdAt", "desc")
    .limit(120)
    .get();

  const items = snap.docs.map((d) => d.data() as SubscriptionPaymentRecord);

  return Promise.all(
    items.map(async (item) => {
      let signedScreenshotUrl: string | null = null;
      try {
        signedScreenshotUrl = await createPrivateScreenshotReadUrl(
          item.screenshotKey,
          item.sellerId
        );
      } catch {
        signedScreenshotUrl = null;
      }
      return {
        ...item,
        signedScreenshotUrl,
      };
    })
  );
}

export async function reviewSubscriptionPayment(params: {
  paymentId: string;
  action: "APPROVE" | "REJECT";
  rejectionReason?: string | null;
  adminEmail: string;
}): Promise<{
  payment: SubscriptionPaymentRecord;
  planExpiresAt: string | null;
}> {
  const db = getAdminDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const txResult = await db.runTransaction(async (tx) => {
    const paymentRef = db
      .collection(SUBSCRIPTION_PAYMENTS_COLLECTION)
      .doc(params.paymentId);
    const paymentSnap = await tx.get(paymentRef);
    if (!paymentSnap.exists) {
      throw new AppError("NOT_FOUND", "Subscription payment not found.", 404);
    }

    const payment = paymentSnap.data() as SubscriptionPaymentRecord;
    if (payment.status !== "PENDING") {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        `This payment was already ${payment.status.toLowerCase()}.`,
        409
      );
    }

    const sellerRef = db.collection("sellers").doc(payment.sellerId);
    const secretsRef = db.collection("seller_secrets").doc(payment.sellerId);
    const [sellerSnap, secretsSnap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(secretsRef),
    ]);

    const seller = sellerSnap.exists
      ? (sellerSnap.data() as SellerProfile)
      : null;
    const secrets = secretsSnap.exists
      ? (secretsSnap.data() as SellerSecrets)
      : null;

    if (params.action === "REJECT") {
      const updatedPayment: SubscriptionPaymentRecord = {
        ...payment,
        status: "REJECTED",
        rejectionReason: params.rejectionReason?.trim() || null,
        reviewedBy: params.adminEmail,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(paymentRef, updatedPayment);
      // Release UTR lock so seller can fix typo and re-submit
      tx.delete(
        db.collection(PLATFORM_UTR_LOCKS_COLLECTION).doc(payment.utrNumber)
      );
      return {
        payment: updatedPayment,
        seller,
        secrets,
        nextExpiresAt: null,
      };
    }

    const nextExpiresAt = computeNextPlanExpiry({
      cycle: payment.cycle,
      currentExpiresAt: seller?.planExpiresAt ?? null,
      nowMs,
    });

    const updatedPayment: SubscriptionPaymentRecord = {
      ...payment,
      status: "APPROVED",
      reviewedBy: params.adminEmail,
      reviewedAt: nowIso,
      activatedExpiresAt: nextExpiresAt,
      updatedAt: nowIso,
    };

    tx.set(paymentRef, updatedPayment);

    if (sellerSnap.exists) {
      tx.update(sellerRef, {
        planTier: "PRO",
        planBillingCycle: payment.cycle,
        planActivatedAt: nowIso,
        planExpiresAt: nextExpiresAt,
        updatedAt: nowIso,
      });
    } else {
      tx.set(
        sellerRef,
        {
          id: payment.sellerId,
          planTier: "PRO",
          planBillingCycle: payment.cycle,
          planActivatedAt: nowIso,
          planExpiresAt: nextExpiresAt,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }

    tx.set(
      secretsRef,
      {
        lastExpiryReminderKey: null,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    return {
      payment: updatedPayment,
      seller,
      secrets,
      nextExpiresAt,
    };
  });

  if (txResult.seller?.slug) {
    await Promise.all([
      cacheDel(cacheKeys.slugLookup(txResult.seller.slug)),
      cacheDel(cacheKeys.sellerProfile(txResult.payment.sellerId)),
    ]);
  } else {
    await cacheDel(cacheKeys.sellerProfile(txResult.payment.sellerId));
  }

  const chats = getLinkedTelegramChats(txResult.secrets);
  const recipientEmail =
    txResult.seller?.contactEmail || txResult.payment.sellerEmail;
  const cycleMeta = PLAN_PRICING[txResult.payment.cycle as SubscriptionBillingCycle];

  if (params.action === "APPROVE" && txResult.nextExpiresAt) {
    const formattedExpiry = formatIstDateTime(txResult.nextExpiresAt);
    if (recipientEmail) {
      await sendSubscriptionApprovedEmail({
        to: recipientEmail,
        businessName: txResult.payment.businessName,
        cycleLabel: cycleMeta.label,
        amountInr: txResult.payment.amountInr,
        expiresAtFormatted: formattedExpiry,
      }).catch(() => false);
    }

    if (chats.length > 0) {
      const tgHtml =
        `<b>✦ Studio Pro Activated!</b>\n\n` +
        `Store: <b>${escapeTelegramHtml(txResult.payment.businessName)}</b>\n` +
        `Plan: <b>Studio Pro (${escapeTelegramHtml(cycleMeta.label)}) · ${escapeTelegramHtml(formatInr(txResult.payment.amountInr))}</b>\n` +
        `Active until: <b>${escapeTelegramHtml(formattedExpiry)} IST</b>\n\n` +
        `All 9 storefront themes, up to 300 products, up to 5 photos/videos per product, and daily Telegram sales trend graphs are unlocked.`;
      await Promise.all(
        chats.map((c) =>
          sendTelegramMessage({
            chatId: c.chatId,
            html: tgHtml,
            inlineKeyboard: [
              [{ text: "Open Seller Studio ↗", url: `${env.appUrl}/dashboard` }],
            ],
          }).catch(() => undefined)
        )
      );
    }
  } else if (params.action === "REJECT") {
    if (recipientEmail) {
      await sendSubscriptionRejectedEmail({
        to: recipientEmail,
        businessName: txResult.payment.businessName,
        amountInr: txResult.payment.amountInr,
        utrNumber: txResult.payment.utrNumber,
        reason: params.rejectionReason,
      }).catch(() => false);
    }

    if (chats.length > 0) {
      const tgHtml =
        `<b>⚠️ Studio Pro Payment Verification Needed</b>\n\n` +
        `We could not verify UTR <code>${escapeTelegramHtml(txResult.payment.utrNumber)}</code> (${escapeTelegramHtml(formatInr(txResult.payment.amountInr))}).` +
        (params.rejectionReason
          ? `\nNote: <i>${escapeTelegramHtml(params.rejectionReason)}</i>`
          : "") +
        `\n\nPlease check your UPI statement and re-submit in Seller Studio.`;
      await Promise.all(
        chats.map((c) =>
          sendTelegramMessage({
            chatId: c.chatId,
            html: tgHtml,
            inlineKeyboard: [
              [
                {
                  text: "Re-submit Payment Proof ↗",
                  url: `${env.appUrl}/dashboard?upgrade=pro`,
                },
              ],
            ],
          }).catch(() => undefined)
        )
      );
    }
  }

  return {
    payment: txResult.payment,
    planExpiresAt: txResult.nextExpiresAt,
  };
}

/**
 * Daily Automated Renewal Intimation Job (Email + Telegram DM).
 * Since Razorpay QR is non-AutoPay, intimates Pro sellers at:
 *  - 3 days remaining (`3d`)
 *  - 1 day / final day remaining (`1d`)
 *  - Just expired (`expired`)
 * Idempotent per `(planExpiresAt, milestone)` via `seller_secrets.lastExpiryReminderKey`.
 */
export async function dispatchSubscriptionRenewalReminders(options?: {
  nowMs?: number;
}): Promise<{
  checkedProSellers: number;
  remindersSent: number;
}> {
  const db = getAdminDb();
  const nowMs = options?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const snap = await db
    .collection("sellers")
    .where("planTier", "==", "PRO")
    .get();

  let remindersSent = 0;

  for (const doc of snap.docs) {
    const seller = doc.data() as SellerProfile;
    if (!seller.planExpiresAt) continue;

    const expiryMs = new Date(seller.planExpiresAt).getTime();
    if (Number.isNaN(expiryMs)) continue;

    const diffDays = Math.ceil((expiryMs - nowMs) / (24 * 60 * 60 * 1000));
    let milestone: "3d" | "1d" | "expired" | null = null;
    if (diffDays <= 3 && diffDays > 1) {
      milestone = "3d";
    } else if (diffDays === 1) {
      milestone = "1d";
    } else if (diffDays <= 0 && diffDays >= -3) {
      milestone = "expired";
    }

    if (!milestone) continue;

    const reminderKey = `${seller.planExpiresAt}:${milestone}`;
    const secretsRef = db.collection("seller_secrets").doc(seller.id);
    const secretsSnap = await secretsRef.get();
    const secrets = secretsSnap.exists
      ? (secretsSnap.data() as SellerSecrets)
      : null;

    if (secrets?.lastExpiryReminderKey === reminderKey) {
      continue;
    }

    const formattedExpiry = formatIstDateTime(seller.planExpiresAt);
    const renewUrl = `${env.appUrl}/dashboard?billing=renew`;
    const chats = getLinkedTelegramChats(secrets);

    let sentAny = false;

    if (seller.contactEmail) {
      const ok = await sendSubscriptionExpiryReminderEmail({
        to: seller.contactEmail,
        businessName: seller.businessName,
        daysLeft: Math.max(0, diffDays),
        expiresAtFormatted: formattedExpiry,
      }).catch(() => false);
      if (ok) sentAny = true;
    }

    if (chats.length > 0) {
      const tgHtml =
        milestone === "expired"
          ? `<b>🔔 Studio Pro Plan Ended — ${escapeTelegramHtml(seller.businessName)}</b>\n\n` +
            `Your Studio Pro plan ended on <b>${escapeTelegramHtml(formattedExpiry)} IST</b>.\n` +
            `All your products, photos, videos, and orders remain safe. Renew via Razorpay QR (<b>₹199/mo</b> or <b>₹149/mo × 6 months</b>) anytime to restore all Pro themes &amp; features.`
          : `<b>⏳ Studio Pro Renewal Reminder (${diffDays} ${diffDays === 1 ? "day" : "days"} left)</b>\n\n` +
            `Since Razorpay QR payments do not auto-debit, your Studio Pro plan for <b>${escapeTelegramHtml(seller.businessName)}</b> ends on <b>${escapeTelegramHtml(formattedExpiry)} IST</b>.\n\n` +
            `Renew smoothly for <b>₹199/mo</b> or <b>₹894 for 6 months (₹149/mo)</b> to keep your Pro themes, 5-media galleries &amp; team alerts uninterrupted.`;

      const results = await Promise.all(
        chats.map((c) =>
          sendTelegramMessage({
            chatId: c.chatId,
            html: tgHtml,
            inlineKeyboard: [
              [{ text: "Renew Studio Pro via QR ↗", url: renewUrl }],
            ],
          })
        )
      );
      if (results.some((r) => r.ok)) sentAny = true;
    }

    if (sentAny) {
      await secretsRef.set(
        {
          lastExpiryReminderKey: reminderKey,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      remindersSent += 1;
    }
  }

  return {
    checkedProSellers: snap.size,
    remindersSent,
  };
}
