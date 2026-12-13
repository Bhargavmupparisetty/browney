import {
  normalizeStorefrontTemplate,
  type CoreStorefrontTheme,
  type StorefrontTemplate,
} from "@/config/storefront-templates";

export type SellerPlanTier = "FREE" | "PRO";
export type SubscriptionBillingCycle = "MONTHLY" | "SIX_MONTHS";

export const PLAN_PRICING = {
  MONTHLY: {
    cycle: "MONTHLY" as const,
    label: "1 Month",
    pricePerMonthInr: 199,
    totalAmountInr: 199,
    durationDays: 30,
    badge: "Flexible monthly",
  },
  SIX_MONTHS: {
    cycle: "SIX_MONTHS" as const,
    label: "6 Months",
    pricePerMonthInr: 149,
    totalAmountInr: 894, // 149 * 6
    durationDays: 180,
    badge: "Save 25% (₹149/mo)",
  },
} as const;

export const PLAN_LIMITS = {
  FREE: {
    maxProducts: 20,
    maxMediaPerProduct: 1,
    allowProductVideos: false,
    maxTelegramChats: 1,
    allowLiveBuyerPings: false,
    allowMonthlyDigestDm: false,
    allowPushDropAlerts: false,
    allowCustomerDirectory: false,
    allowOrderUndo: false,
    allowEmbeddedMapTile: false,
    allowLogoBrandedQr: false,
  },
  PRO: {
    maxProducts: Number.POSITIVE_INFINITY,
    maxMediaPerProduct: 5,
    allowProductVideos: true,
    maxTelegramChats: 1,
    allowLiveBuyerPings: true,
    allowMonthlyDigestDm: true,
    allowPushDropAlerts: true,
    allowCustomerDirectory: true,
    allowOrderUndo: true,
    allowEmbeddedMapTile: true,
    allowLogoBrandedQr: true,
  },
} as const;

export const FREE_STOREFRONT_THEMES: readonly CoreStorefrontTheme[] = [
  "MINIMAL_STUDIO",
  "PASTEL_CURIO",
] as const;

export function isFreeStorefrontTheme(
  theme?: StorefrontTemplate | null
): boolean {
  const normalized = normalizeStorefrontTemplate(theme);
  return (FREE_STOREFRONT_THEMES as readonly string[]).includes(normalized);
}

export interface PlanStatusTarget {
  planTier?: SellerPlanTier | null;
  planExpiresAt?: string | null;
  planBillingCycle?: SubscriptionBillingCycle | null;
}

export interface SellerPlanStatus {
  isPro: boolean;
  effectiveTier: SellerPlanTier;
  expiresAt: string | null;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
  isExpiredPro: boolean;
}

export function getSellerPlanStatus(
  seller?: PlanStatusTarget | null,
  nowMs: number = Date.now()
): SellerPlanStatus {
  if (!seller || seller.planTier !== "PRO") {
    return {
      isPro: false,
      effectiveTier: "FREE",
      expiresAt: seller?.planExpiresAt ?? null,
      daysRemaining: null,
      isExpiringSoon: false,
      isExpiredPro: false,
    };
  }

  if (!seller.planExpiresAt) {
    return {
      isPro: true,
      effectiveTier: "PRO",
      expiresAt: null,
      daysRemaining: null,
      isExpiringSoon: false,
      isExpiredPro: false,
    };
  }

  const expiryMs = new Date(seller.planExpiresAt).getTime();
  if (Number.isNaN(expiryMs)) {
    return {
      isPro: false,
      effectiveTier: "FREE",
      expiresAt: null,
      daysRemaining: null,
      isExpiringSoon: false,
      isExpiredPro: false,
    };
  }

  const diffMs = expiryMs - nowMs;
  const daysRemaining = Math.ceil(diffMs / (24 * 60 * 60 * 1000));

  if (diffMs <= 0) {
    return {
      isPro: false,
      effectiveTier: "FREE",
      expiresAt: seller.planExpiresAt,
      daysRemaining: 0,
      isExpiringSoon: false,
      isExpiredPro: true,
    };
  }

  return {
    isPro: true,
    effectiveTier: "PRO",
    expiresAt: seller.planExpiresAt,
    daysRemaining,
    isExpiringSoon: daysRemaining <= 5,
    isExpiredPro: false,
  };
}

export function isSellerProActive(
  seller?: PlanStatusTarget | null,
  nowMs: number = Date.now()
): boolean {
  return getSellerPlanStatus(seller, nowMs).isPro;
}

/**
 * Computes the new `planExpiresAt` ISO timestamp when approving a subscription payment.
 * If the seller already has active remaining Pro days, extends on top of their current expiry
 * so early renewals never lose remaining days.
 */
export function computeNextPlanExpiry(params: {
  cycle: SubscriptionBillingCycle;
  currentExpiresAt?: string | null;
  nowMs?: number;
}): string {
  const now = params.nowMs ?? Date.now();
  const existingMs = params.currentExpiresAt
    ? new Date(params.currentExpiresAt).getTime()
    : Number.NaN;
  const baseMs =
    !Number.isNaN(existingMs) && existingMs > now ? existingMs : now;
  const addDays = PLAN_PRICING[params.cycle].durationDays;
  return new Date(baseMs + addDays * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Resolves the storefront theme shown to buyers without destructively overwriting `seller.template`.
 * If a Pro subscription expires while a Pro-only theme was selected, falls back cleanly to `MINIMAL_STUDIO`
 * and automatically restores the Pro theme once renewed.
 */
export function resolveEffectiveStorefrontTheme(
  seller?: (PlanStatusTarget & { template?: StorefrontTemplate | null }) | null,
  nowMs: number = Date.now()
): CoreStorefrontTheme {
  const normalized = normalizeStorefrontTemplate(seller?.template);
  if (isSellerProActive(seller, nowMs)) {
    return normalized;
  }
  return isFreeStorefrontTheme(normalized) ? normalized : "MINIMAL_STUDIO";
}
