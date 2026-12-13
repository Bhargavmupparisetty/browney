import { createHash } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { CACHE_TTLS } from "@/config/constants";
import { capabilities } from "@/config/env";
import { cacheKeys, getRedisClient, withCache } from "@/lib/cache/upstash";
import { getAdminDb } from "@/lib/firebase/admin";
import { logger } from "@/lib/logger";
import { getIstPeriodBounds } from "@/lib/time";
import { getSellerById } from "@/modules/sellers/seller.service";
import type { SellerProfile } from "@/types/domain";

export interface TopVisitedStudioItem {
  rank: number;
  sellerId: string;
  slug: string;
  businessName: string;
  logoUrl: string | null;
  bio: string;
  visits: number;
  ratingAvg: number;
  reviewCount: number;
}

export interface TopVisitedStudiosResult {
  periodLabel: string;
  isLastMonthData: boolean;
  studios: TopVisitedStudioItem[];
}

const VISIT_DEDUP_WINDOW_SECONDS = 6 * 60 * 60; // 6 hours per visitor IP per studio
const MAX_MEMORY_DEDUP = 4000;
const memoryVisitDedup = new Map<string, number>();

export function hashVisitorIdentifier(visitorIp: string): string {
  return createHash("sha256")
    .update(`gb:visit:v1:${visitorIp}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Checks if `(sellerId, ipHash)` already recorded a visit within the last 6 hours.
 * Uses Upstash Redis `SET NX EX` with automatic bounded in-memory fallback so page refreshes
 * cannot artificially inflate a studio's monthly visit ranking.
 */
export async function acquireVisitDedupSlot(
  sellerId: string,
  ipHash: string,
  nowMs = Date.now()
): Promise<boolean> {
  const dedupKey = `gb:v1:visit:dedup:${sellerId}:${ipHash}`;
  const redis = getRedisClient();

  if (redis) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Redis dedup timeout")), CACHE_TTLS.REDIS_TIMEOUT_MS)
      );
      const res = await Promise.race([
        redis.set(dedupKey, "1", {
          nx: true,
          ex: VISIT_DEDUP_WINDOW_SECONDS,
        }),
        timeoutPromise,
      ]);
      return res === "OK";
    } catch {
      // Fall through cleanly to bounded in-memory dedup
    }
  }

  const existingExpiry = memoryVisitDedup.get(dedupKey);
  if (existingExpiry && existingExpiry > nowMs) {
    return false;
  }

  if (memoryVisitDedup.size >= MAX_MEMORY_DEDUP) {
    for (const [k, exp] of memoryVisitDedup) {
      if (exp <= nowMs) memoryVisitDedup.delete(k);
      if (memoryVisitDedup.size < MAX_MEMORY_DEDUP * 0.8) break;
    }
    if (memoryVisitDedup.size >= MAX_MEMORY_DEDUP) {
      const oldest = memoryVisitDedup.keys().next().value;
      if (oldest) memoryVisitDedup.delete(oldest);
    }
  }

  memoryVisitDedup.set(dedupKey, nowMs + VISIT_DEDUP_WINDOW_SECONDS * 1000);
  return true;
}

/**
 * Records a deduplicated monthly studio visit in `Asia/Kolkata` (IST).
 */
export async function recordUniqueStudioVisit(params: {
  sellerId: string;
  visitorIp: string;
}): Promise<{ counted: boolean }> {
  if (!capabilities.hasFirebaseAdmin()) {
    return { counted: false };
  }

  const cleanSellerId = params.sellerId.trim();
  if (!cleanSellerId || cleanSellerId.length > 128) {
    return { counted: false };
  }

  const ipHash = hashVisitorIdentifier(params.visitorIp);
  const isFreshVisit = await acquireVisitDedupSlot(cleanSellerId, ipHash);
  if (!isFreshVisit) {
    return { counted: false };
  }

  const seller = await getSellerById(cleanSellerId);
  if (!seller || seller.suspended) {
    return { counted: false };
  }

  const { yearMonthKeyIst } = getIstPeriodBounds();
  const db = getAdminDb();
  const docRef = db
    .collection("studio_monthly_visits")
    .doc(yearMonthKeyIst)
    .collection("studios")
    .doc(seller.id);

  await docRef.set(
    {
      sellerId: seller.id,
      visits: FieldValue.increment(1),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  return { counted: true };
}

async function fetchRankedStudiosForMonth(
  yearMonthKey: string,
  maxItems: number
): Promise<Array<{ seller: SellerProfile; visits: number }>> {
  const db = getAdminDb();
  const snap = await db
    .collection("studio_monthly_visits")
    .doc(yearMonthKey)
    .collection("studios")
    .orderBy("visits", "desc")
    .limit(maxItems * 2)
    .get();

  if (snap.empty) return [];

  const entries = snap.docs.map(
    (d) => d.data() as { sellerId: string; visits: number }
  );

  const hydrated = await Promise.all(
    entries.map(async (entry) => {
      const seller = await getSellerById(entry.sellerId, true).catch(() => null);
      if (!seller || seller.suspended) return null;
      return { seller, visits: Number(entry.visits) || 0 };
    })
  );

  return hydrated
    .filter((x): x is { seller: SellerProfile; visits: number } => x !== null)
    .slice(0, maxItems);
}

/**
 * Fetches Last Month's Top 10 Most Visited Studios (cached in Upstash Redis for 15 mins).
 * - Prioritizes `prevYearMonthKeyIst` (last calendar month in IST).
 * - Seamlessly backfills remaining slots from current month's most-visited active studios
 *   during launch month so live storefronts appear immediately, and degrades safely to `[]` if offline.
 */
export async function getTopVisitedStudiosForHomepage(
  limit = 10
): Promise<TopVisitedStudiosResult> {
  const { prevYearMonthKeyIst, prevMonthLabelIst, yearMonthKeyIst, monthLabelIst } =
    getIstPeriodBounds();

  if (!capabilities.hasFirebaseAdmin()) {
    return {
      periodLabel: prevMonthLabelIst,
      isLastMonthData: false,
      studios: [],
    };
  }

  const cacheKey = cacheKeys.topStudiosLeaderboard(prevYearMonthKeyIst);

  try {
    return await withCache(
      cacheKey,
      CACHE_TTLS.TOP_STUDIOS_LEADERBOARD_SECONDS,
      async () => {
        const lastMonthRanked = await fetchRankedStudiosForMonth(
          prevYearMonthKeyIst,
          limit
        );
        const hasLastMonth = lastMonthRanked.length > 0;
        const combined: Array<{ seller: SellerProfile; visits: number }> = [
          ...lastMonthRanked,
        ];
        const seenIds = new Set(combined.map((c) => c.seller.id));

        if (combined.length < limit) {
          const currentMonthRanked = await fetchRankedStudiosForMonth(
            yearMonthKeyIst,
            limit
          );
          for (const item of currentMonthRanked) {
            if (!seenIds.has(item.seller.id)) {
              combined.push(item);
              seenIds.add(item.seller.id);
              if (combined.length >= limit) break;
            }
          }
        }

        if (combined.length < limit) {
          const db = getAdminDb();
          const recentSnap = await db
            .collection("sellers")
            .orderBy("updatedAt", "desc")
            .limit(limit * 2)
            .get();

          for (const doc of recentSnap.docs) {
            const s = doc.data() as SellerProfile;
            if (!s.suspended && !seenIds.has(s.id)) {
              combined.push({ seller: s, visits: 0 });
              seenIds.add(s.id);
              if (combined.length >= limit) break;
            }
          }
        }

        const studios: TopVisitedStudioItem[] = combined
          .slice(0, limit)
          .map((item, idx) => ({
            rank: idx + 1,
            sellerId: item.seller.id,
            slug: item.seller.slug,
            businessName: item.seller.businessName,
            logoUrl: item.seller.logoUrl ?? null,
            bio: item.seller.bio || "",
            visits: item.visits,
            ratingAvg: item.seller.ratingAvg || 0,
            reviewCount: item.seller.reviewCount || 0,
          }));

        return {
          periodLabel: hasLastMonth ? prevMonthLabelIst : monthLabelIst,
          isLastMonthData: hasLastMonth,
          studios,
        };
      }
    );
  } catch (err) {
    logger.warn("TOP_STUDIOS", "Leaderboard query degraded cleanly", {
      reason: err instanceof Error ? err.message : String(err),
    });
    return {
      periodLabel: prevMonthLabelIst,
      isLastMonthData: false,
      studios: [],
    };
  }
}
