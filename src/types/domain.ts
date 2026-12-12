import { z } from "zod";
import {
  INDIAN_PHONE_REGEX,
  INDIAN_PINCODE_REGEX,
  RESERVED_SLUGS,
  SLUG_REGEX,
  UTR_REGEX,
} from "@/config/constants";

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
  lastActiveAt: string; // ISO timestamp updated on dashboard/Telegram actions
  avgConfirmationMinutes: number | null;
  confirmedCountForAvg: number;
  ratingAvg: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Private Seller Secrets stored in `seller_secrets/{sellerId}` (NEVER exposed publicly) */
export interface SellerSecrets {
  sellerId: string;
  ownerEmail: string;
  telegramChatId: string | null;
  telegramUsername: string | null;
  telegramLinkToken: string | null;
  telegramLinkExpiresAt: string | null;
  updatedAt: string;
}

export interface SlugRegistryRecord {
  slug: string;
  sellerId: string;
  isRedirect: boolean;
  updatedAt: string;
}

export type ProductType = "PHYSICAL" | "DIGITAL";

/** Stored in `sellers/{sellerId}/products/{productId}` */
export interface Product {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  priceInr: number;
  imageUrl: string;
  productType: ProductType;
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
  consumedByOrderId: string | null;
  createdAt: string;
}

export type OrderStatus = "PENDING" | "CONFIRMED" | "REJECTED";

/** Stored in `sellers/{sellerId}/orders/{orderId}` */
export interface Order {
  id: string;
  sellerId: string;
  productId: string;
  productTitle: string;
  productType: ProductType;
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
  topProducts: Array<{
    productId: string;
    title: string;
    unitsSold: number;
    revenueInr: number;
  }>;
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

export const sellerProfileInputSchema = z.object({
  slug: slugSchema,
  businessName: z.string().trim().min(2, "Business name is required").max(80),
  bio: z.string().trim().max(500).default(""),
  goals: z.string().trim().max(300).default(""),
  socialLinks: z
    .object({
      instagram: z.string().trim().max(160).optional().default(""),
      youtube: z.string().trim().max(160).optional().default(""),
      twitter: z.string().trim().max(160).optional().default(""),
      website: z.string().trim().max(200).optional().default(""),
    })
    .default({}),
  upiId: z
    .string()
    .trim()
    .min(3, "UPI ID is required (e.g. merchant@okaxis)")
    .max(100)
    .refine((v) => v.includes("@"), "Enter a valid UPI ID containing '@'"),
  upiQrUrl: z.string().trim().url("Please upload your UPI QR image"),
});

export const productInputSchema = z.object({
  title: z.string().trim().min(2, "Product title is required").max(120),
  description: z.string().trim().min(4, "Add a short product description").max(1500),
  priceInr: z
    .number()
    .int("Price must be a whole rupee amount")
    .min(1, "Price must be at least ₹1")
    .max(500000, "Price cannot exceed ₹5,00,000"),
  imageUrl: z.string().trim().url("Please upload a product photograph"),
  productType: z.enum(["PHYSICAL", "DIGITAL"]).default("PHYSICAL"),
  inStock: z.boolean().default(true),
  stockCount: z
    .number()
    .int("Inventory count must be a whole number")
    .min(0, "Inventory cannot be negative")
    .max(100000)
    .nullable()
    .default(null),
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

export const createReviewInputSchema = z.object({
  reviewToken: z.string().uuid("Invalid review token"),
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .min(4, "Share a brief note about your purchase")
    .max(800, "Review must be under 800 characters"),
});
