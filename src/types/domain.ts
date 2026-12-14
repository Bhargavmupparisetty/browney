import { z } from "zod";
import {
  INDIAN_PHONE_REGEX,
  INDIAN_PINCODE_REGEX,
  RESERVED_SLUGS,
  SLUG_REGEX,
  UTR_REGEX,
} from "@/config/constants";
import {
  isValidGoogleMapsUrl,
  isValidHttpUrl,
  isValidInstagramInput,
  isValidUpiId,
  normalizeGoogleMapsInput,
} from "@/lib/validation";
import {
  storefrontTemplateSchema,
  type StorefrontTemplate,
} from "@/config/storefront-templates";
import type {
  SellerPlanTier,
  SubscriptionBillingCycle,
} from "@/config/plans";

// ============================================================================
// 1. Domain Interfaces (Stored in Cloud Firestore)
// ============================================================================

export interface SocialLinks {
  instagram?: string;
  youtube?: string;
  twitter?: string;
  website?: string;
}

/** Public Seller Profile stored in `sellers/{sellerId}` (Safe for public caching) */
export interface SellerProfile {
  id: string;
  slug: string;
  businessName: string;
  bio: string;
  goals: string;
  socialLinks: SocialLinks;
  upiId: string;
  upiQrUrl: string;
  upiPayeeName?: string;
  logoUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  showPhonePublicly?: boolean;
  emailVerified?: boolean;
  shopLocation?: string;
  shopMapUrl?: string;
  defaultDeliveryType?: "PHYSICAL" | "PICKUP" | "BOTH";
  template?: StorefrontTemplate;
  planTier?: SellerPlanTier;
  planBillingCycle?: SubscriptionBillingCycle | null;
  planActivatedAt?: string | null;
  planExpiresAt?: string | null;
  suspended?: boolean;
  suspensionReason?: string | null;
  appealMessage?: string | null;
  appealSubmittedAt?: string | null;
  lastActiveAt: string; // ISO timestamp updated on dashboard/Telegram actions
  avgConfirmationMinutes: number | null;
  confirmedCountForAvg: number;
  ratingAvg: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SellerTelegramPrefs {
  orderAlerts: boolean;
  liveBuyerPings: boolean;
  qnaAlerts: boolean;
  monthlyDigest: boolean;
}

export const DEFAULT_TELEGRAM_PREFS: SellerTelegramPrefs = {
  orderAlerts: true,
  liveBuyerPings: true,
  qnaAlerts: true,
  monthlyDigest: true,
};

export function normalizeTelegramPrefs(
  raw?: Partial<SellerTelegramPrefs> | null
): SellerTelegramPrefs {
  return {
    orderAlerts: raw?.orderAlerts ?? DEFAULT_TELEGRAM_PREFS.orderAlerts,
    liveBuyerPings: raw?.liveBuyerPings ?? DEFAULT_TELEGRAM_PREFS.liveBuyerPings,
    qnaAlerts: raw?.qnaAlerts ?? DEFAULT_TELEGRAM_PREFS.qnaAlerts,
    monthlyDigest: raw?.monthlyDigest ?? DEFAULT_TELEGRAM_PREFS.monthlyDigest,
  };
}

export interface SellerTelegramRecipient {
  chatId: string;
  username: string | null;
  linkedAt: string;
}

export function getLinkedTelegramChats(
  secrets?: Pick<
    SellerSecrets,
    "telegramChatId" | "telegramUsername" | "telegramChats" | "updatedAt"
  > | null
): SellerTelegramRecipient[] {
  if (!secrets) return [];
  const list = Array.isArray(secrets.telegramChats) ? secrets.telegramChats : [];
  const deduped: SellerTelegramRecipient[] = [];
  const seen = new Set<string>();

  for (const item of list) {
    const id = item?.chatId?.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push({
      chatId: id,
      username: item.username ?? null,
      linkedAt: item.linkedAt || secrets.updatedAt || "",
    });
  }

  if (secrets.telegramChatId && !seen.has(secrets.telegramChatId)) {
    deduped.unshift({
      chatId: secrets.telegramChatId,
      username: secrets.telegramUsername ?? null,
      linkedAt: secrets.updatedAt || "",
    });
  }

  return deduped;
}

export interface VerifiedEmailEntry {
  email: string;
  source: "GOOGLE" | "OTP";
  verifiedAt: string;
}

/** Private User Account Profile stored in `user_profiles/{uid}` */
export interface UserProfile {
  uid: string;
  displayName: string;
  primaryEmail: string;
  photoURL?: string;
  ownerPhone?: string;
  telegramVerifiedPhone?: string | null;
  telegramVerifiedPhones?: string[];
  /** Merged verified email addresses owned by this user account */
  mergedEmails: VerifiedEmailEntry[];
  /** Explicit Privacy Policy & Terms consent audit trail */
  consentAccepted?: boolean;
  consentAcceptedAt?: string | null;
  consentPolicyVersion?: string | null;
  createdAt: string;
  updatedAt: string;
}

export function mergeVerifiedEmailEntries(params: {
  primaryEmail: string;
  primaryVerified?: boolean;
  existing?: VerifiedEmailEntry[];
  extraEmail?: VerifiedEmailEntry | null;
}): VerifiedEmailEntry[] {
  const result: VerifiedEmailEntry[] = [];
  const seen = new Set<string>();
  const nowIso = new Date().toISOString();

  const cleanPrimary = params.primaryEmail.trim().toLowerCase();
  const existingPrimary = (params.existing || []).find(
    (item) => item?.email?.trim().toLowerCase() === cleanPrimary
  );

  if (cleanPrimary && params.primaryVerified !== false) {
    seen.add(cleanPrimary);
    result.push({
      email: cleanPrimary,
      source: "GOOGLE",
      verifiedAt: existingPrimary?.verifiedAt || nowIso,
    });
  }

  for (const item of params.existing || []) {
    const clean = item?.email?.trim().toLowerCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push({
      email: clean,
      source: item.source === "GOOGLE" ? "GOOGLE" : "OTP",
      verifiedAt: item.verifiedAt || nowIso,
    });
  }

  if (params.extraEmail) {
    const clean = params.extraEmail.email.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push({
        email: clean,
        source: params.extraEmail.source,
        verifiedAt: params.extraEmail.verifiedAt || nowIso,
      });
    }
  }

  return result;
}

/** Private Seller Secrets stored in `seller_secrets/{sellerId}` (NEVER exposed publicly) */
export interface SellerSecrets {
  sellerId: string;
  ownerEmail: string;
  telegramChatId: string | null;
  telegramUsername: string | null;
  telegramChats?: SellerTelegramRecipient[];
  telegramLinkToken: string | null;
  telegramLinkExpiresAt: string | null;
  telegramPrefs?: SellerTelegramPrefs;
  telegramSessionClosed?: boolean;
  verifiedEmail?: string | null;
  emailOtpHash?: string | null;
  emailOtpTarget?: string | null;
  emailOtpExpiresAt?: string | null;
  emailOtpAttempts?: number;
  verifiedTelegramPhone?: string | null;
  verifiedTelegramPhoneAt?: string | null;
  verifiedTelegramPhones?: string[];
  lastExpiryReminderKey?: string | null;
  updatedAt: string;
}

export type SubscriptionPaymentStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface SubscriptionPaymentRecord {
  id: string;
  sellerId: string;
  sellerEmail: string;
  businessName: string;
  sellerSlug: string;
  cycle: SubscriptionBillingCycle;
  amountInr: number;
  durationDays: number;
  utrNumber: string;
  screenshotKey: string;
  status: SubscriptionPaymentStatus;
  rejectionReason?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  activatedExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformBillingConfig {
  razorpayQrUrl: string;
  upiId: string;
  payeeName: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SlugRegistryRecord {
  slug: string;
  sellerId: string;
  isRedirect: boolean;
  updatedAt: string;
}

export type ProductType = "PHYSICAL" | "PICKUP" | "BOTH" | "DIGITAL";

/** Stored in `sellers/{sellerId}/products/{productId}` */
export interface Product {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  priceInr: number;
  imageUrl: string;
  imageUrls?: string[];
  videoUrl?: string;
  videoUrls?: string[];
  productType: ProductType;
  variants?: string[];
  inStock: boolean;
  /** Nullable integer: `1` for 1-of-1 items, `N` for finite stock, `null` for unlimited stock */
  stockCount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShippingAddress {
  line1: string;
  city: string;
  state: string;
  pincode: string;
}

export interface TelegramMessageRef {
  chatId: string;
  messageId: number;
}

/** Stored in `sellers/{sellerId}/checkout_intents/{intentId}` */
export interface CheckoutIntent {
  id: string;
  sellerId: string;
  productId: string;
  productTitle: string;
  amountInr: number;
  buyerName: string;
  buyerCity: string;
  telegramMessageId: number | null;
  telegramMessages?: TelegramMessageRef[];
  consumedByOrderId: string | null;
  createdAt: string;
}

export type OrderStatus = "PENDING" | "CONFIRMED" | "SHIPPED" | "REJECTED";

/** Stored in `sellers/{sellerId}/orders/{orderId}` */
export interface Order {
  id: string;
  sellerId: string;
  productId: string;
  productTitle: string;
  productType: ProductType;
  fulfillmentMode?: "PHYSICAL" | "PICKUP" | "DIGITAL";
  quantity?: number;
  selectedVariant?: string | null;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  shippingAddress: ShippingAddress | null;
  amountInr: number;
  utrNumber: string;
  /** R2 private object key (`private/{sellerId}/orders/{uuid}.webp`) */
  screenshotKey: string;
  status: OrderStatus;
  /** Publicly unguessable capability token for `/order/[orderToken]` live receipt */
  orderToken: string;
  /** Single-use capability token for `/review/[reviewToken]` */
  reviewToken: string;
  reviewUsed: boolean;
  verifiedVia: "TELEGRAM" | "DASHBOARD" | null;
  telegramMessageId: number | null;
  telegramMessages?: TelegramMessageRef[];
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippedAt?: string | null;
  undoCount?: number;
  createdAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
}

/** Stored in `sellers/{sellerId}/qna/{qnaId}` */
export interface ProductQnA {
  id: string;
  sellerId: string;
  productId: string;
  productTitle: string;
  buyerEmail: string;
  question: string;
  answer: string | null;
  isPublic: boolean;
  telegramMessageId: number | null;
  createdAt: string;
  answeredAt: string | null;
}

/** Stored in `sellers/{sellerId}/reviews/{reviewId}` */
export interface VerifiedReview {
  id: string;
  sellerId: string;
  productId: string;
  productTitle: string;
  orderId: string;
  buyerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

/** Stored in `sellers/{sellerId}/subscribers/{subscriberId}` */
export interface StudioSubscriber {
  id: string;
  sellerId: string;
  name: string;
  email: string;
  phone?: string | null;
  pushEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DailyAnalyticsPoint {
  dateKey: string; // YYYY-MM-DD (IST)
  label: string;   // e.g. "13 Dec"
  orders: number;
  revenueInr: number;
  newOrders: number;
  repeatOrders: number;
}

export interface CrmCustomerRecord {
  key: string;
  name: string;
  email: string;
  phone: string;
  city?: string;
  state?: string;
  ordersCount: number;
  unitsCount: number;
  totalSpentInr: number;
  firstOrderAt: string;
  lastOrderAt: string;
  isRepeat: boolean;
  products: Array<{
    productId: string;
    title: string;
    quantity: number;
    spentInr: number;
  }>;
}

export interface SellerAnalyticsSummary {
  todayRevenueInr: number;
  todayConfirmedCount: number;
  monthRevenueInr: number;
  monthConfirmedCount: number;
  prevMonthRevenueInr: number;
  momGrowthPercent: number | null;
  lifetimeRevenueInr: number;
  lifetimeConfirmedCount: number;
  pendingPipelineInr: number;
  pendingOrdersCount: number;
  rejectedOrdersCount: number;
  averageOrderValueInr: number;
  totalCustomersCount: number;
  repeatCustomersCount: number;
  repeatRatePercent: number;
  topProducts: Array<{
    productId: string;
    title: string;
    unitsSold: number;
    revenueInr: number;
  }>;
  /** Last 14 IST calendar days chronological trend (oldest -> today) */
  dailyTrends?: DailyAnalyticsPoint[];
}

// ============================================================================
// 2. Strict Zod Validation Schemas
// ============================================================================

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "URL slug must be at least 3 characters")
  .max(40, "URL slug must be at most 40 characters")
  .regex(SLUG_REGEX, "Use lowercase letters, numbers, and single hyphens only")
  .refine((val) => !RESERVED_SLUGS.has(val), {
    message: "This URL slug is reserved by Gloombook",
  });

const assetUrlSchema = (message: string) =>
  z
    .string()
    .trim()
    .refine(
      (val) => {
        if (val.startsWith("/api/storage/public/")) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === "https:" || parsed.protocol === "http:";
        } catch {
          return false;
        }
      },
      { message }
    );

export const sellerLogoUrlSchema = assetUrlSchema("Invalid brand logo URL")
  .optional()
  .or(z.literal(""));

export const sellerProfileInputSchema = z.object({
  slug: slugSchema,
  businessName: z
    .string()
    .trim()
    .min(2, "Business name must be at least 2 characters")
    .max(80, "Business name must be at most 80 characters"),
  bio: z.string().trim().max(500, "Bio must be at most 500 characters").default(""),
  goals: z
    .string()
    .trim()
    .max(300, "Shipping note must be at most 300 characters")
    .default(""),
  socialLinks: z
    .object({
      instagram: z
        .string()
        .trim()
        .max(160)
        .refine(
          isValidInstagramInput,
          "Enter a valid @handle or https://instagram.com/... link"
        )
        .optional()
        .default(""),
      youtube: z
        .string()
        .trim()
        .max(160)
        .refine(isValidHttpUrl, "Enter a valid https:// YouTube URL")
        .optional()
        .default(""),
      twitter: z
        .string()
        .trim()
        .max(160)
        .refine(isValidHttpUrl, "Enter a valid https:// X/Twitter URL")
        .optional()
        .default(""),
      website: z
        .string()
        .trim()
        .max(200)
        .refine(
          isValidHttpUrl,
          "Website URL must start with https:// or http://"
        )
        .optional()
        .default(""),
    })
    .default({}),
  upiId: z
    .string()
    .trim()
    .max(100)
    .refine(
      (val) => !val || isValidUpiId(val),
      "Enter a valid UPI ID like name@okaxis (letters, numbers, ., _, - only)"
    )
    .optional()
    .default(""),
  upiQrUrl: assetUrlSchema("Please upload a valid UPI QR image")
    .optional()
    .or(z.literal(""))
    .default(""),
  upiPayeeName: z.string().trim().max(120).optional().default(""),
  logoUrl: assetUrlSchema("Invalid brand logo URL")
    .optional()
    .or(z.literal("")),
  shopLocation: z
    .string()
    .trim()
    .max(220, "Shop or stall location must be at most 220 characters")
    .optional()
    .or(z.literal("")),
  shopMapUrl: z
    .string()
    .trim()
    .transform(normalizeGoogleMapsInput)
    .pipe(
      z
        .string()
        .max(300, "Google Maps link must be at most 300 characters")
        .refine(
          isValidGoogleMapsUrl,
          "Enter a location name or a valid Google Maps link (e.g. https://maps.app.goo.gl/...)"
        )
    )
    .optional()
    .or(z.literal("")),
  defaultDeliveryType: z
    .enum(["PHYSICAL", "PICKUP", "BOTH"])
    .optional()
    .default("PHYSICAL"),
  template: storefrontTemplateSchema.optional(),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid contact email")
    .max(160, "Contact email is too long"),
  contactPhone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number"),
  showPhonePublicly: z.boolean().optional().default(true),
}).superRefine((data, ctx) => {
  if (!data.upiId && !data.upiQrUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Enter a UPI ID, upload a UPI QR image, or both.",
      path: ["upiId"],
    });
  }
});

export interface ProductMediaItem {
  kind: "image" | "video";
  url: string;
}

/**
 * Normalizes a product's images and videos into a clean ordered list (up to 5 items).
 */
export function getProductMediaItems(
  product: Pick<Product, "imageUrl" | "imageUrls" | "videoUrl" | "videoUrls">
): ProductMediaItem[] {
  const imgs =
    product.imageUrls && product.imageUrls.length > 0
      ? product.imageUrls.filter(Boolean)
      : product.imageUrl
        ? [product.imageUrl]
        : [];
  const vids =
    product.videoUrls && product.videoUrls.length > 0
      ? product.videoUrls.filter(Boolean)
      : product.videoUrl
        ? [product.videoUrl]
        : [];

  return [
    ...imgs.map((url) => ({ kind: "image" as const, url })),
    ...vids.map((url) => ({ kind: "video" as const, url })),
  ].slice(0, 5);
}

export const productInputBaseSchema = z.object({
  title: z.string().trim().min(2, "Product title is required").max(120),
  description: z.string().trim().min(4, "Add a short product description").max(1500),
  priceInr: z
    .number()
    .int("Price must be a whole rupee amount")
    .min(1, "Price must be at least ₹1")
    .max(500000, "Price cannot exceed ₹5,00,000"),
  imageUrl: assetUrlSchema("Invalid product photo URL")
    .optional()
    .or(z.literal(""))
    .default(""),
  imageUrls: z
    .array(assetUrlSchema("Invalid product photo URL"))
    .max(5, "Maximum 5 media files allowed per product")
    .optional(),
  videoUrl: assetUrlSchema("Invalid product video URL")
    .optional()
    .or(z.literal(""))
    .default(""),
  videoUrls: z
    .array(assetUrlSchema("Invalid product video URL"))
    .max(5, "Maximum 5 media files allowed per product")
    .optional(),
  productType: z.enum(["PHYSICAL", "PICKUP", "BOTH", "DIGITAL"]).default("PHYSICAL"),
  variants: z
    .array(z.string().trim().min(1).max(40))
    .max(20, "Maximum 20 variants allowed")
    .optional(),
  inStock: z.boolean().default(true),
  stockCount: z
    .number()
    .int("Inventory count must be a whole number")
    .min(0, "Inventory cannot be negative")
    .max(100000)
    .nullable()
    .default(null),
});

export const productInputSchema = productInputBaseSchema.superRefine((data, ctx) => {
    const imgList =
      data.imageUrls !== undefined
        ? data.imageUrls.filter(Boolean)
        : data.imageUrl
          ? [data.imageUrl]
          : [];
    const vidList =
      data.videoUrls !== undefined
        ? data.videoUrls.filter(Boolean)
        : data.videoUrl
          ? [data.videoUrl]
          : [];
    const totalMedia = imgList.length + vidList.length;

    if (totalMedia < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Upload at least 1 product photo or video.",
        path: ["imageUrl"],
      });
    }
    if (totalMedia > 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Maximum 5 media items (photos + videos combined) allowed per product.",
        path: ["imageUrls"],
      });
    }
  });

export const shippingAddressSchema = z.object({
  line1: z.string().trim().min(5, "Enter house/flat & street address").max(220),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2, "State is required").max(80),
  pincode: z
    .string()
    .trim()
    .regex(INDIAN_PINCODE_REGEX, "Enter a valid 6-digit Indian PIN code"),
});

export const checkoutIntentInputSchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  productId: z.string().trim().min(4).max(128),
  fulfillmentMode: z.enum(["PHYSICAL", "PICKUP", "DIGITAL"]).optional(),
  quantity: z.number().int().min(1).max(20).optional().default(1),
  selectedVariant: z.string().trim().max(40).nullable().optional(),
  buyerName: z.string().trim().min(2, "Enter your full name").max(100),
  buyerEmail: z.string().trim().email("Enter a valid email for your receipt").max(160),
  buyerPhone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number"),
  shippingAddress: shippingAddressSchema.nullable().optional(),
});

export const createOrderInputSchema = checkoutIntentInputSchema.extend({
  intentId: z.string().trim().max(128).nullable().optional(),
  utrNumber: z
    .string()
    .trim()
    .regex(UTR_REGEX, "UTR / UPI Reference must be exactly 12 digits"),
  screenshotKey: z
    .string()
    .trim()
    .min(10, "Payment screenshot is required")
    .max(300),
});

export const createQnaInputSchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  productId: z.string().trim().min(4).max(128),
  buyerEmail: z.string().trim().email("Enter a valid email to receive the answer").max(160),
  question: z
    .string()
    .trim()
    .min(6, "Question must be at least 6 characters")
    .max(500, "Keep question under 500 characters"),
});

export const userProfileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters")
    .max(80, "Display name must be at most 80 characters"),
  ownerPhone: z
    .string()
    .trim()
    .regex(INDIAN_PHONE_REGEX, "Enter a valid 10-digit Indian mobile number")
    .optional()
    .or(z.literal("")),
});

export const telegramPrefsSchema = z.object({
  orderAlerts: z.boolean(),
  liveBuyerPings: z.boolean(),
  qnaAlerts: z.boolean(),
  monthlyDigest: z.boolean(),
});

export const createReviewInputSchema = z.object({
  reviewToken: z.string().uuid("Invalid review token"),
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .min(4, "Share a brief note about your purchase")
    .max(800, "Review must be under 800 characters"),
});

export const reportStoreInputSchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  reason: z.enum([
    "NON_DELIVERY",
    "FAKE_OR_PROHIBITED",
    "WRONG_UPI_SCAM",
    "OTHER",
  ]),
  reporterEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email if provided")
    .max(160)
    .optional()
    .or(z.literal("")),
  orderRef: z.string().trim().max(40).optional().or(z.literal("")),
  details: z
    .string()
    .trim()
    .min(10, "Please describe the issue in at least 10 characters")
    .max(800, "Keep report details under 800 characters"),
});
