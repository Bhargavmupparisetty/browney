import { getAdminDb } from "@/lib/firebase/admin";
import { logger } from "@/lib/logger";
import {
  escapeTelegramHtml,
  sendTelegramMessage,
} from "@/lib/notifications/telegram";
import { formatInr, getIstPeriodBounds } from "@/lib/time";
import { computeSellerAnalytics } from "@/modules/analytics/analytics.service";
import { getSellerById } from "@/modules/sellers/seller.service";
import {
  getLinkedTelegramChats,
  normalizeTelegramPrefs,
  type SellerAnalyticsSummary,
  type SellerSecrets,
} from "@/types/domain";

/**
 * Formats a clean, high-trust Telegram Financial Briefing for on-demand `/analytics`
 * as well as the automated End-of-Month Closing Statement DM.
 */
export function buildTelegramMonthlyIncomeHtml(params: {
  businessName: string;
  monthLabelIst: string;
  stats: SellerAnalyticsSummary;
  isEndOfMonthClosing: boolean;
}): string {
  const { businessName, monthLabelIst, stats, isEndOfMonthClosing } = params;
  const growthText =
    stats.momGrowthPercent !== null
      ? `${stats.momGrowthPercent >= 0 ? "+" : ""}${stats.momGrowthPercent}% vs previous month`
      : "First active month on Gloombook";

  const heading = isEndOfMonthClosing
    ? `📬 <b>Month-End Income Statement · ${escapeTelegramHtml(monthLabelIst)}</b>`
    : `📊 <b>Telegram Analytics · ${escapeTelegramHtml(monthLabelIst)} (IST)</b>`;

  const topLines =
    stats.topProducts.length > 0
      ? stats.topProducts
          .slice(0, 3)
          .map(
            (p, idx) =>
              `  ${idx + 1}. ${escapeTelegramHtml(p.title)} — <code>${formatInr(p.revenueInr)}</code> (${p.unitsSold} sold)`
          )
          .join("\n")
      : "  No confirmed orders recorded this month yet.";

  return [
    heading,
    `<b>Store:</b> ${escapeTelegramHtml(businessName)}`,
    `━━━━━━━━━━━━━━━━━━`,
    `<b>Total Month Income:</b> <code>${formatInr(stats.monthRevenueInr)}</code>`,
    `<b>Confirmed Orders:</b> <code>${stats.monthConfirmedCount}</code> (${escapeTelegramHtml(growthText)})`,
    `<b>Avg. Order Value:</b> <code>${formatInr(stats.averageOrderValueInr)}</code>`,
    `<b>Today's Income:</b> <code>${formatInr(stats.todayRevenueInr)}</code> (${stats.todayConfirmedCount} orders)`,
    `<b>Lifetime Confirmed:</b> <code>${formatInr(stats.lifetimeRevenueInr)}</code>`,
    `<b>Pending Verification:</b> <code>${stats.pendingOrdersCount}</code> (${formatInr(stats.pendingPipelineInr)})`,
    ``,
    `<b>Top Sellers:</b>`,
    topLines,
    ``,
    `<i>0% commission deducted · 100% settled directly to your UPI bank account.</i>`,
  ].join("\n");
}

/**
 * Dispatches End-of-Month Total Income Statements directly to every linked seller's Telegram DM.
 * - Runs automatically on the final calendar day of each month in `Asia/Kolkata` (IST).
 * - Uses an idempotent per-seller Firestore lock (`sellers/{sellerId}/monthly_digests/{YYYY-MM}`)
 *   so cron retries never send duplicate monthly DMs.
 */
export async function dispatchEndOfMonthTelegramDigests(options?: {
  force?: boolean;
  now?: Date;
}): Promise<{
  executed: boolean;
  reason?: string;
  yearMonth: string;
  sentCount: number;
  skippedAlreadySent: number;
  failedCount: number;
}> {
  const bounds = getIstPeriodBounds(options?.now);

  if (!options?.force && !bounds.isLastDayOfMonthIst) {
    return {
      executed: false,
      reason: "Today is not the last calendar day of the month in Asia/Kolkata (IST).",
      yearMonth: bounds.yearMonthKeyIst,
      sentCount: 0,
      skippedAlreadySent: 0,
      failedCount: 0,
    };
  }

  const db = getAdminDb();
  const secretsSnap = await db.collection("seller_secrets").get();

  let sentCount = 0;
  let skippedAlreadySent = 0;
  let failedCount = 0;

  for (const doc of secretsSnap.docs) {
    const secrets = doc.data() as SellerSecrets;
    const linkedChats = getLinkedTelegramChats(secrets);
    if (linkedChats.length === 0) continue;
    if (!normalizeTelegramPrefs(secrets.telegramPrefs).monthlyDigest) continue;

    const digestLockRef = db
      .collection("sellers")
      .doc(secrets.sellerId)
      .collection("monthly_digests")
      .doc(bounds.yearMonthKeyIst);

    const existingLock = await digestLockRef.get();
    if (existingLock.exists && !options?.force) {
      skippedAlreadySent += 1;
      continue;
    }

    try {
      const [seller, stats] = await Promise.all([
        getSellerById(secrets.sellerId, true),
        computeSellerAnalytics(secrets.sellerId),
      ]);

      if (!seller) continue;

      const html = buildTelegramMonthlyIncomeHtml({
        businessName: seller.businessName,
        monthLabelIst: bounds.monthLabelIst,
        stats,
        isEndOfMonthClosing: true,
      });

      const sendResults = await Promise.all(
        linkedChats.map((recipient) =>
          sendTelegramMessage({
            chatId: recipient.chatId,
            html,
          })
        )
      );

      if (sendResults.some((r) => r.ok)) {
        await digestLockRef.set({
          yearMonth: bounds.yearMonthKeyIst,
          monthRevenueInr: stats.monthRevenueInr,
          monthConfirmedCount: stats.monthConfirmedCount,
          sentAt: new Date().toISOString(),
        });
        sentCount += 1;
      } else {
        failedCount += 1;
      }
    } catch (err) {
      failedCount += 1;
      logger.warn("MONTHLY_DIGEST", "Failed sending monthly digest for seller", {
        sellerId: secrets.sellerId,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    executed: true,
    yearMonth: bounds.yearMonthKeyIst,
    sentCount,
    skippedAlreadySent,
    failedCount,
  };
}
