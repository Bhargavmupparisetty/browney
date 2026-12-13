/**
 * Centralized Platform Constants, Safeguard Thresholds & Cache TTLs.
 * Keeping every limit in one file makes operational tuning & troubleshooting trivial.
 */

export const RESERVED_SLUGS = new Set([
  "api",
  "dashboard",
  "login",
  "logout",
  "signup",
  "auth",
  "pricing",
  "admin",
  "review",
  "order",
  "orders",
  "gloombook",
  "settings",
  "health",
  "webhook",
  "terms",
  "privacy",
  "support",
  "static",
  "_next",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
]);

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const UTR_REGEX = /^\d{12}$/;
export const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
export const INDIAN_PINCODE_REGEX = /^[1-9]\d{5}$/;

/**
 * Explicit Rate-Limit Safeguards (Enforced via Upstash Redis with automatic In-Memory Fallback)
 */
export const SAFEGUARD_LIMITS = {
  /** Step 1 -> Step 2 Wake-Up Telegram Ping: max 3 calls / 60s per IP to prevent seller notification spam */
  CHECKOUT_INTENT: { limit: 3, windowSeconds: 60, prefix: "rl:intent" },
  /** Step 2 Final Order Creation: max 5 calls / 10 mins per IP */
  ORDER_CREATE: { limit: 5, windowSeconds: 600, prefix: "rl:order" },
  /** Presigned R2 Upload URL generation: max 15 calls / 60s per IP */
  STORAGE_PRESIGN: { limit: 15, windowSeconds: 60, prefix: "rl:presign" },
  /** Buyer Ask-a-Question: max 3 questions / 10 mins per IP */
  QNA_CREATE: { limit: 3, windowSeconds: 600, prefix: "rl:qna" },
  /** Verified Review Submission: max 5 attempts / 15 mins per IP */
  REVIEW_CREATE: { limit: 5, windowSeconds: 900, prefix: "rl:review" },
  /** Live Order Status Polling: max 30 polls / 60s per IP (supports 5s live receipt auto-flip) */
  ORDER_STATUS_POLL: { limit: 30, windowSeconds: 60, prefix: "rl:poll" },
  /** Seller Profile / Product Mutations: max 30 calls / 60s per seller UID */
  SELLER_MUTATION: { limit: 30, windowSeconds: 60, prefix: "rl:seller" },
  /** Auth Session Exchange: max 10 calls / 60s per IP */
  AUTH_SESSION: { limit: 10, windowSeconds: 60, prefix: "rl:auth" },
  /** Web Push Subscribe / Unsubscribe: max 15 calls / 60s per IP */
  PUSH_SUBSCRIBE: { limit: 15, windowSeconds: 60, prefix: "rl:push" },
  /** Buyer Contact OTP Send/Verify: max 8 calls / 10 mins per seller */
  CONTACT_OTP: { limit: 8, windowSeconds: 600, prefix: "rl:otp" },
  /** Storefront Abuse / Fraud Report: max 5 reports / hour per IP */
  REPORT_CREATE: { limit: 5, windowSeconds: 3600, prefix: "rl:report" },
  /** Storefront Unique Visit Beacon: max 25 pings / 60s per IP */
  VISIT_TRACK: { limit: 25, windowSeconds: 60, prefix: "rl:visit" },
  /** Storefront Slug Availability Check: max 30 checks / 60s per seller UID */
  SLUG_CHECK: { limit: 30, windowSeconds: 60, prefix: "rl:slug" },
  /** Studio Pro Subscription Payment Submission: max 6 submissions / 15 mins per seller UID */
  SUBSCRIPTION_SUBMIT: { limit: 6, windowSeconds: 900, prefix: "rl:sub" },
} as const;

export const MAX_TELEGRAM_CHATS_PER_SELLER = 1;

/**
 * Server (Upstash Redis) & Client (Device Storage) Cache TTLs
 */
export const CACHE_TTLS = {
  /** Storefront public profile & slug mapping (seconds) */
  SELLER_PROFILE_SECONDS: 3600,
  /** Seller product catalog & stock counts (seconds) — busted immediately on mutation */
  SELLER_PRODUCTS_SECONDS: 900,
  /** Public published Q&As (seconds) — busted immediately on FAQ publish */
  SELLER_QNA_SECONDS: 3600,
  /** Verified Buyer Reviews (seconds) — busted immediately on new review */
  SELLER_REVIEWS_SECONDS: 3600,
  /** Home page Top 10 Most Visited Studios leaderboard cache (seconds — 15 minutes) */
  TOP_STUDIOS_LEADERBOARD_SECONDS: 900,
  /** Redis operation hard circuit-breaker timeout (milliseconds; allows cold TLS handshakes) */
  REDIS_TIMEOUT_MS: 1500,
  /** Browser device cache TTL for storefront catalog snapshot (milliseconds) */
  DEVICE_CATALOG_TTL_MS: 5 * 60 * 1000,
  /** Browser device checkout Step 1 draft retention (milliseconds — 2 hours) */
  DEVICE_CHECKOUT_DRAFT_TTL_MS: 2 * 60 * 60 * 1000,
  /** Presigned PUT upload URL expiry (seconds) */
  R2_UPLOAD_URL_TTL_SECONDS: 120,
  /** Presigned GET private screenshot read URL expiry (seconds — 15 minutes) */
  R2_PRIVATE_READ_TTL_SECONDS: 900,
} as const;

export const UPLOAD_LIMITS = {
  /** Client WebP target ceiling (500 KB) */
  TARGET_WEBP_BYTES: 500 * 1024,
  /** Hard server presign ceiling (5 MB fallback if older browser cannot WebP-compress) */
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
  ALLOWED_IMAGE_MIMES: ["image/webp", "image/jpeg", "image/png"] as const,
  /** Hard product video upload ceiling (25 MB) */
  MAX_VIDEO_UPLOAD_BYTES: 25 * 1024 * 1024,
  ALLOWED_VIDEO_MIMES: ["video/mp4", "video/webm", "video/quicktime"] as const,
} as const;

export const SESSION_COOKIE_NAME = "gloombook_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
