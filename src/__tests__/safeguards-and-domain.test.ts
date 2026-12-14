import jsQR from "jsqr";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import * as webpush from "web-push";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import {
  computeNextPlanExpiry,
  getSellerPlanStatus,
  PLAN_LIMITS,
  PLAN_PRICING,
  resolveEffectiveStorefrontTheme,
} from "@/config/plans";
import { normalizeStorefrontTemplate } from "@/config/storefront-templates";
import { aggregateOrdersForAnalytics } from "@/modules/analytics/analytics.service";
import {
  buildCustomerCrmAndTrends,
  getCustomerIdentityKey,
} from "@/lib/crm/customer-crm";
import {
  acquireVisitDedupSlot,
  hashVisitorIdentifier,
} from "@/modules/analytics/studio-visits.service";
import { checkMemoryRateLimit } from "@/lib/cache/ratelimit";
import {
  buildCustomerDirectory,
  buildCustomersTsvForSheets,
  csvCell,
  sanitizeSpreadsheetText,
} from "@/lib/export/seller-reports";
import {
  assertTenantScreenshotKey,
  detectImageMimeFromMagicBytes,
  detectVideoMimeFromMagicBytes,
} from "@/lib/storage/r2";
import { extractUtrFromText } from "@/lib/storage/screenshot-ocr";
import { formatByteSize, getCompressionPreset } from "@/lib/storage/image-webp";
import { getIstPeriodBounds } from "@/lib/time";
import {
  isPlainLocationText,
  isValidGoogleMapsUrl,
  isValidHttpUrl,
  isValidInstagramInput,
  isValidUpiId,
  normalizeGoogleMapsInput,
  parseUpiQrPayload,
} from "@/lib/validation";
import {
  checkoutIntentInputSchema,
  createOrderInputSchema,
  DEFAULT_TELEGRAM_PREFS,
  getLinkedTelegramChats,
  getProductMediaItems,
  mergeVerifiedEmailEntries,
  normalizeTelegramPrefs,
  productInputSchema,
  reportStoreInputSchema,
  sellerProfileInputSchema,
  slugSchema,
  telegramPrefsSchema,
  userProfileUpdateSchema,
} from "@/types/domain";

describe("Gloombook V1 — Safeguards, Isolation & Domain Invariants", () => {
  it("enforces 3 calls/min safeguard on checkout intent wake-up ping", () => {
    const key = "test:intent:203.0.113.10";
    const { limit, windowSeconds } = SAFEGUARD_LIMITS.CHECKOUT_INTENT;
    const baseNow = 1_700_000_000_000;

    expect(checkMemoryRateLimit(key, limit, windowSeconds, baseNow).allowed).toBe(true);
    expect(checkMemoryRateLimit(key, limit, windowSeconds, baseNow + 2000).allowed).toBe(true);
    expect(checkMemoryRateLimit(key, limit, windowSeconds, baseNow + 4000).allowed).toBe(true);

    // 4th call inside 60s window MUST be blocked
    const fourth = checkMemoryRateLimit(key, limit, windowSeconds, baseNow + 5000);
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfterSeconds).toBeGreaterThan(0);

    // After 61 seconds, window slides and allows traffic again
    const afterWindow = checkMemoryRateLimit(key, limit, windowSeconds, baseNow + 61_000);
    expect(afterWindow.allowed).toBe(true);
  });

  it("blocks reserved system slugs and validates URL-safe business slugs", () => {
    for (const reserved of ["api", "dashboard", "login", "pricing", "admin", "review", "order"]) {
      expect(slugSchema.safeParse(reserved).success).toBe(false);
    }

    expect(slugSchema.safeParse("bombay-thrift-club").success).toBe(true);
    expect(slugSchema.safeParse("bad--slug").success).toBe(false);
    expect(slugSchema.safeParse("ab").success).toBe(false);
  });

  it("validates 12-digit UTR, 10-digit Indian mobile, and 6-digit PIN code", () => {
    const valid = createOrderInputSchema.safeParse({
      sellerId: "seller_abc123",
      productId: "prod_xyz789",
      intentId: "intent_001",
      buyerName: "Ananya Sharma",
      buyerEmail: "ananya@example.com",
      buyerPhone: "9876543210",
      shippingAddress: {
        line1: "14B Hill Road, Bandra West",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400050",
      },
      utrNumber: "434512987654",
      screenshotKey: "private/seller_abc123/orders/test.webp",
    });
    expect(valid.success).toBe(true);

    // 11-digit UTR must fail
    expect(
      createOrderInputSchema.safeParse({
        ...valid.data,
        utrNumber: "43451298765",
      }).success
    ).toBe(false);
  });

  it("enforces strict Cloudflare R2 tenant key prefix isolation", () => {
    expect(() =>
      assertTenantScreenshotKey("private/seller_A/orders/123.webp", "seller_A")
    ).not.toThrow();

    // Cross-tenant attempt (Seller B trying to read Seller A's screenshot)
    expect(() =>
      assertTenantScreenshotKey("private/seller_A/orders/123.webp", "seller_B")
    ).toThrow();

    // Path traversal attempt
    expect(() =>
      assertTenantScreenshotKey("private/seller_A/orders/../secret.webp", "seller_A")
    ).toThrow();
  });

  it("buckets post-midnight IST orders (01:30 AM IST / 20:00 UTC prev day) into IST today", () => {
    // 2026-12-11T20:00:00Z == 2026-12-12T01:30:00+05:30 (IST)
    const sampleTime = new Date("2026-12-11T20:00:00.000Z");
    const bounds = getIstPeriodBounds(sampleTime);

    // 00:00:00 IST on Dec 12 == 2026-12-11T18:30:00.000Z
    expect(bounds.todayStartIso).toBe("2026-12-11T18:30:00.000Z");
    expect(sampleTime.toISOString() >= bounds.todayStartIso).toBe(true);
    expect(bounds.currentHourIst).toBe(1);
    expect(bounds.isLastDayOfMonthIst).toBe(false);
  });

  it("detects the true final calendar day of the month in Asia/Kolkata (IST) for month-end Telegram income digests", () => {
    // Dec 31, 2026 at 11:00 PM IST == 2026-12-31T17:30:00.000Z
    const dec31Ist = getIstPeriodBounds(new Date("2026-12-31T17:30:00.000Z"));
    expect(dec31Ist.isLastDayOfMonthIst).toBe(true);
    expect(dec31Ist.yearMonthKeyIst).toBe("2026-12");

    // Nov 30, 2026 at 11:00 PM IST == 2026-11-30T17:30:00.000Z (30-day month)
    const nov30Ist = getIstPeriodBounds(new Date("2026-11-30T17:30:00.000Z"));
    expect(nov30Ist.isLastDayOfMonthIst).toBe(true);
    expect(nov30Ist.yearMonthKeyIst).toBe("2026-11");

    // Feb 28, 2026 at 11:00 PM IST (non-leap year)
    const feb28Ist = getIstPeriodBounds(new Date("2026-02-28T17:30:00.000Z"));
    expect(feb28Ist.isLastDayOfMonthIst).toBe(true);

    // Nov 29, 2026 at 11:00 PM IST (NOT last day)
    const nov29Ist = getIstPeriodBounds(new Date("2026-11-29T17:30:00.000Z"));
    expect(nov29Ist.isLastDayOfMonthIst).toBe(false);
  });

  it("assigns scope-optimized image compression targets and formats byte sizes", () => {
    expect(getCompressionPreset("seller_logo")).toEqual({
      maxDimension: 512,
      targetBytes: 150 * 1024,
    });
    expect(getCompressionPreset("seller_upi")).toEqual({
      maxDimension: 1024,
      targetBytes: 250 * 1024,
    });
    expect(getCompressionPreset("buyer_screenshot")).toEqual({
      maxDimension: 1280,
      targetBytes: 350 * 1024,
    });
    expect(getCompressionPreset("seller_product")).toEqual({
      maxDimension: 1400,
      targetBytes: 400 * 1024,
    });

    expect(formatByteSize(512)).toBe("512 B");
    expect(formatByteSize(65 * 1024)).toBe("65 KB");
    expect(formatByteSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });

  it("validates Google Maps URLs, UPI VPAs, Instagram handles, and rejects unsafe schemes", () => {
    expect(isValidGoogleMapsUrl("https://maps.app.goo.gl/xyz123")).toBe(true);
    expect(isValidGoogleMapsUrl("https://www.google.com/maps/place/Mumbai")).toBe(true);
    expect(isValidGoogleMapsUrl("https://maps.google.com/?q=19.076,72.877")).toBe(true);
    expect(isValidGoogleMapsUrl("https://evil.example.com/maps")).toBe(false);
    expect(isValidGoogleMapsUrl("javascript:alert(1)")).toBe(false);

    expect(isValidUpiId("gloombook.store@okaxis")).toBe(true);
    expect(isValidUpiId("bad upi@ok")).toBe(false);
    expect(isValidUpiId("@okaxis")).toBe(false);

    expect(isValidInstagramInput("@bombay.archive")).toBe(true);
    expect(isValidInstagramInput("https://instagram.com/bombayarchive")).toBe(true);
    expect(isValidInstagramInput("javascript:alert(1)")).toBe(false);

    expect(isValidHttpUrl("https://gloombook.com")).toBe(true);
    expect(isValidHttpUrl("ftp://gloombook.com")).toBe(false);

    const validProfile = sellerProfileInputSchema.safeParse({
      slug: "bombay-archive",
      businessName: "Bombay Archive",
      contactEmail: "hello@bombayarchive.in",
      contactPhone: "9876543210",
      upiId: "bombay@okaxis",
      upiQrUrl: "/api/storage/public/public/seller/upi/qr.webp",
      shopMapUrl: "https://maps.app.goo.gl/xyz123",
    });
    expect(validProfile.success).toBe(true);

    const badEmail = sellerProfileInputSchema.safeParse({
      slug: "bombay-archive",
      businessName: "Bombay Archive",
      contactEmail: "not-an-email",
      contactPhone: "9876543210",
      upiId: "bombay@okaxis",
      upiQrUrl: "/api/storage/public/public/seller/upi/qr.webp",
    });
    expect(badEmail.success).toBe(false);

    const badPhone = sellerProfileInputSchema.safeParse({
      slug: "bombay-archive",
      businessName: "Bombay Archive",
      contactEmail: "hello@bombayarchive.in",
      contactPhone: "12345",
      upiId: "bombay@okaxis",
      upiQrUrl: "/api/storage/public/public/seller/upi/qr.webp",
    });
    expect(badPhone.success).toBe(false);

    const badMaps = sellerProfileInputSchema.safeParse({
      slug: "bombay-archive",
      businessName: "Bombay Archive",
      contactEmail: "hello@bombayarchive.in",
      contactPhone: "9876543210",
      upiId: "bombay@okaxis",
      upiQrUrl: "/api/storage/public/public/seller/upi/qr.webp",
      shopMapUrl: "https://not-google-maps.example/place",
    });
    expect(badMaps.success).toBe(false);

    // Plain location text or bare maps.app.goo.gl links auto-normalize cleanly without demanding a raw Maps URL
    expect(isPlainLocationText("Indiranagar, Bengaluru")).toBe(true);
    expect(isPlainLocationText("https://maps.app.goo.gl/abc123")).toBe(false);
    expect(normalizeGoogleMapsInput("maps.app.goo.gl/abc123")).toBe(
      "https://maps.app.goo.gl/abc123"
    );
    expect(normalizeGoogleMapsInput("12.9716, 77.5946")).toBe(
      "https://www.google.com/maps?q=12.9716,77.5946"
    );

    const plainLocationInMapField = sellerProfileInputSchema.safeParse({
      slug: "bombay-archive",
      businessName: "Bombay Archive",
      contactEmail: "hello@bombayarchive.in",
      contactPhone: "9876543210",
      upiId: "bombay@okaxis",
      upiQrUrl: "/api/storage/public/public/seller/upi/qr.webp",
      shopMapUrl: "Indiranagar 100ft Road, Bengaluru",
    });
    expect(plainLocationInMapField.success).toBe(true);
    if (plainLocationInMapField.success) {
      expect(plainLocationInMapField.data.shopMapUrl).toContain(
        "https://www.google.com/maps/search/?api=1&query="
      );
    }
  });

  it("decodes genuine UPI QR matrices via jsQR and rejects non-UPI payloads", () => {
    const qr = QRCode.create("upi://pay?pa=bhargav@okaxis&pn=Bhargav&cu=INR", {
      errorCorrectionLevel: "M",
    });
    const scale = 4;
    const margin = 4;
    const modules = qr.modules.size;
    const size = (modules + margin * 2) * scale;
    const rgba = new Uint8ClampedArray(size * size * 4);
    rgba.fill(255);

    for (let y = 0; y < modules; y++) {
      for (let x = 0; x < modules; x++) {
        if (qr.modules.get(y, x)) {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const px = (x + margin) * scale + sx;
              const py = (y + margin) * scale + sy;
              const idx = (py * size + px) * 4;
              rgba[idx] = 0;
              rgba[idx + 1] = 0;
              rgba[idx + 2] = 0;
              rgba[idx + 3] = 255;
            }
          }
        }
      }
    }

    const decoded = jsQR(rgba, size, size);
    expect(decoded?.data).toBe("upi://pay?pa=bhargav@okaxis&pn=Bhargav&cu=INR");
    expect(parseUpiQrPayload(decoded!.data)).toEqual({
      isUpi: true,
      upiId: "bhargav@okaxis",
      payeeName: "Bhargav",
    });

    expect(parseUpiQrPayload("https://gloombook.com")).toEqual({
      isUpi: false,
      upiId: null,
      payeeName: null,
    });
  });

  it("supports Deliverable (PHYSICAL), Store Pickup (PICKUP), and optional stockCount on products", () => {
    const pickupProd = productInputSchema.safeParse({
      title: "Bandhani Dupatta",
      description: "Available for stall pickup only",
      priceInr: 899,
      imageUrl: "/api/storage/public/public/seller/products/img.webp",
      imageUrls: [
        "/api/storage/public/public/seller/products/img.webp",
        "/api/storage/public/public/seller/products/img2.webp",
        "/api/storage/public/public/seller/products/img3.webp",
      ],
      productType: "PICKUP",
      stockCount: null,
    });
    expect(pickupProd.success).toBe(true);

    const tooManyImages = productInputSchema.safeParse({
      title: "Bandhani Dupatta",
      description: "Too many photos test (> 5 max media)",
      priceInr: 899,
      imageUrl: "/api/storage/public/public/seller/products/img1.webp",
      imageUrls: [
        "/api/storage/public/public/seller/products/img1.webp",
        "/api/storage/public/public/seller/products/img2.webp",
        "/api/storage/public/public/seller/products/img3.webp",
        "/api/storage/public/public/seller/products/img4.webp",
        "/api/storage/public/public/seller/products/img5.webp",
        "/api/storage/public/public/seller/products/img6.webp",
      ],
      productType: "PHYSICAL",
    });
    expect(tooManyImages.success).toBe(false);

    const deliverableProd = productInputSchema.safeParse({
      title: "Block Print Shirt",
      description: "Ships across India",
      priceInr: 1299,
      imageUrl: "/api/storage/public/public/seller/products/shirt.webp",
      productType: "PHYSICAL",
      stockCount: 5,
    });
    expect(deliverableProd.success).toBe(true);

    const invalidType = productInputSchema.safeParse({
      title: "Test Item",
      description: "Invalid type check",
      priceInr: 500,
      imageUrl: "/api/storage/public/public/seller/products/x.webp",
      productType: "INVALID_TYPE",
    });
    expect(invalidType.success).toBe(false);
  });

  it("normalizes and validates seller Telegram alert preferences", () => {
    expect(normalizeTelegramPrefs(undefined)).toEqual(DEFAULT_TELEGRAM_PREFS);
    expect(normalizeTelegramPrefs({ liveBuyerPings: false })).toEqual({
      orderAlerts: true,
      liveBuyerPings: false,
      qnaAlerts: true,
      monthlyDigest: true,
    });

    const parsed = telegramPrefsSchema.safeParse({
      orderAlerts: true,
      liveBuyerPings: false,
      qnaAlerts: true,
      monthlyDigest: false,
    });
    expect(parsed.success).toBe(true);
  });

  it("deduplicates and normalizes multiple linked Telegram chats per seller", () => {
    const chats = getLinkedTelegramChats({
      telegramChatId: "111",
      telegramUsername: "owner_bot",
      telegramChats: [
        { chatId: "111", username: "owner_bot", linkedAt: "2026-12-12T00:00:00Z" },
        { chatId: "222", username: "staff_bot", linkedAt: "2026-12-12T01:00:00Z" },
        { chatId: "111", username: "duplicate", linkedAt: "2026-12-12T02:00:00Z" },
      ],
      updatedAt: "2026-12-12T00:00:00Z",
    });

    expect(chats).toHaveLength(2);
    expect(chats[0]?.chatId).toBe("111");
    expect(chats[1]?.chatId).toBe("222");
  });

  it("merges and deduplicates verified emails under UserProfile", () => {
    const merged = mergeVerifiedEmailEntries({
      primaryEmail: "Owner@Gmail.com ",
      primaryVerified: true,
      existing: [
        { email: "orders@brand.in", source: "OTP", verifiedAt: "2026-12-12T01:00:00Z" },
      ],
      extraEmail: { email: "ORDERS@brand.in", source: "OTP", verifiedAt: "2026-12-12T02:00:00Z" },
    });

    expect(merged).toHaveLength(2);
    expect(merged[0]?.email).toBe("owner@gmail.com");
    expect(merged[0]?.source).toBe("GOOGLE");
    expect(merged[1]?.email).toBe("orders@brand.in");
    expect(merged[1]?.source).toBe("OTP");

    const duplicatePrimary = mergeVerifiedEmailEntries({
      primaryEmail: "owner@gmail.com",
      primaryVerified: true,
      existing: merged,
      extraEmail: { email: "owner@gmail.com", source: "OTP", verifiedAt: "2026-12-12T03:00:00Z" },
    });
    expect(duplicatePrimary).toHaveLength(2);
  });

  it("validates userProfileUpdateSchema fields cleanly", () => {
    expect(
      userProfileUpdateSchema.safeParse({
        displayName: "Niranjan Store Owner",
        ownerPhone: "9876543210",
      }).success
    ).toBe(true);

    expect(
      userProfileUpdateSchema.safeParse({
        displayName: "Niranjan Store Owner",
        ownerPhone: "",
      }).success
    ).toBe(true);

    expect(
      userProfileUpdateSchema.safeParse({
        displayName: "N",
        ownerPhone: "9876543210",
      }).success
    ).toBe(false);

    expect(
      userProfileUpdateSchema.safeParse({
        displayName: "Niranjan",
        ownerPhone: "12345",
      }).success
    ).toBe(false);
  });

  it("verifies real image magic bytes and rejects spoofed payloads", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const spoofedHtml = new TextEncoder().encode("<html><script>alert(1)</script></html>");

    expect(detectImageMimeFromMagicBytes(png)).toBe("image/png");
    expect(detectImageMimeFromMagicBytes(jpg)).toBe("image/jpeg");
    expect(detectImageMimeFromMagicBytes(webp)).toBe("image/webp");
    expect(detectImageMimeFromMagicBytes(spoofedHtml)).toBeNull();
    expect(detectImageMimeFromMagicBytes(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it("allows UPI ID only, UPI QR only, or both, and rejects neither", () => {
    const idOnly = sellerProfileInputSchema.safeParse({
      slug: "chai-stall",
      businessName: "Chai Stall",
      contactEmail: "chai@example.com",
      contactPhone: "9876543210",
      upiId: "chaistall@okaxis",
      upiQrUrl: "",
    });
    expect(idOnly.success).toBe(true);

    const qrOnly = sellerProfileInputSchema.safeParse({
      slug: "chai-stall",
      businessName: "Chai Stall",
      contactEmail: "chai@example.com",
      contactPhone: "9876543210",
      upiId: "",
      upiQrUrl: "/api/storage/public/public/seller/upi/qr.webp",
    });
    expect(qrOnly.success).toBe(true);

    const neither = sellerProfileInputSchema.safeParse({
      slug: "chai-stall",
      businessName: "Chai Stall",
      contactEmail: "chai@example.com",
      contactPhone: "9876543210",
      upiId: "",
      upiQrUrl: "",
    });
    expect(neither.success).toBe(false);
  });

  it("validates storefront abuse report submissions", () => {
    expect(
      reportStoreInputSchema.safeParse({
        sellerId: "seller_1234",
        reason: "NON_DELIVERY",
        reporterEmail: "buyer@example.com",
        orderRef: "AB12CD34",
        details: "Paid 499 via UPI 5 days ago and received no dispatch reply.",
      }).success
    ).toBe(true);

    expect(
      reportStoreInputSchema.safeParse({
        sellerId: "seller_1234",
        reason: "OTHER",
        details: "short",
      }).success
    ).toBe(false);
  });

  it("supports BOTH fulfillment type, product variants, quantity, and selectedVariant", () => {
    const bothProduct = productInputSchema.safeParse({
      title: "Cotton Kurta",
      description: "Available for courier delivery or stall pickup",
      priceInr: 799,
      imageUrl: "/api/storage/public/public/seller/products/kurta.webp",
      productType: "BOTH",
      variants: ["S", "M", "L", "XL"],
      stockCount: 10,
    });
    expect(bothProduct.success).toBe(true);

    const intentOk = checkoutIntentInputSchema.safeParse({
      sellerId: "seller_1234",
      productId: "prod_1234",
      fulfillmentMode: "PICKUP",
      quantity: 3,
      selectedVariant: "M",
      buyerName: "Asha Rao",
      buyerEmail: "asha@example.com",
      buyerPhone: "9876543210",
    });
    expect(intentOk.success).toBe(true);
    if (intentOk.success) {
      expect(intentOk.data.quantity).toBe(3);
      expect(intentOk.data.fulfillmentMode).toBe("PICKUP");
      expect(intentOk.data.selectedVariant).toBe("M");
    }

    const intentZeroQty = checkoutIntentInputSchema.safeParse({
      sellerId: "seller_1234",
      productId: "prod_1234",
      quantity: 0,
      buyerName: "Asha Rao",
      buyerEmail: "asha@example.com",
      buyerPhone: "9876543210",
    });
    expect(intentZeroQty.success).toBe(false);

    const intentTooManyQty = checkoutIntentInputSchema.safeParse({
      sellerId: "seller_1234",
      productId: "prod_1234",
      quantity: 25,
      buyerName: "Asha Rao",
      buyerEmail: "asha@example.com",
      buyerPhone: "9876543210",
    });
    expect(intentTooManyQty.success).toBe(false);
  });

  it("includes both CONFIRMED and SHIPPED orders and multi-unit quantities in analytics totals", () => {
    const now = new Date("2026-12-13T08:00:00.000Z");
    const todayIso = "2026-12-13T04:00:00.000Z";

    const baseOrder = {
      id: "00000000-0000-4000-8000-000000000001",
      sellerId: "seller_1",
      productId: "prod_1",
      productTitle: "Cotton Kurta",
      productType: "PHYSICAL" as const,
      buyerName: "Asha Rao",
      buyerEmail: "asha@example.com",
      buyerPhone: "9876543210",
      shippingAddress: null,
      amountInr: 1500,
      utrNumber: "123456789012",
      screenshotKey: "private/seller_1/orders/a.webp",
      orderToken: "00000000-0000-4000-8000-000000000011",
      reviewToken: "00000000-0000-4000-8000-000000000012",
      reviewUsed: false,
      verifiedVia: "TELEGRAM" as const,
      telegramMessageId: null,
      createdAt: todayIso,
      confirmedAt: todayIso,
      rejectedAt: null,
    };

    const stats = aggregateOrdersForAnalytics(
      [
        { ...baseOrder, status: "CONFIRMED", quantity: 1, amountInr: 500 },
        {
          ...baseOrder,
          id: "00000000-0000-4000-8000-000000000002",
          status: "SHIPPED",
          quantity: 3,
          amountInr: 1500,
          shippedAt: "2026-12-13T06:00:00.000Z",
        },
        {
          ...baseOrder,
          id: "00000000-0000-4000-8000-000000000003",
          status: "PENDING",
          quantity: 2,
          amountInr: 1000,
          confirmedAt: null,
        },
      ],
      now
    );

    expect(stats.todayRevenueInr).toBe(2000);
    expect(stats.todayConfirmedCount).toBe(2);
    expect(stats.monthRevenueInr).toBe(2000);
    expect(stats.lifetimeRevenueInr).toBe(2000);
    expect(stats.lifetimeConfirmedCount).toBe(2);
    expect(stats.pendingPipelineInr).toBe(1000);
    expect(stats.pendingOrdersCount).toBe(1);
    expect(stats.topProducts[0]?.unitsSold).toBe(4);
    expect(stats.topProducts[0]?.revenueInr).toBe(2000);
  });

  it("resolves web-push v4 ESM named exports cleanly at runtime", () => {
    expect(typeof webpush.setVapidDetails).toBe("function");
    expect(typeof webpush.sendNotification).toBe("function");
  });

  it("computes previous calendar month IST keys cleanly including Jan -> Dec year rollover", () => {
    const dec2026 = getIstPeriodBounds(new Date("2026-12-13T05:00:00.000Z"));
    expect(dec2026.yearMonthKeyIst).toBe("2026-12");
    expect(dec2026.prevYearMonthKeyIst).toBe("2026-11");
    expect(dec2026.prevMonthLabelIst).toBe("November 2026");

    // Jan 1, 2027 at 01:00 AM IST == 2026-12-31T19:30:00.000Z
    const jan2027 = getIstPeriodBounds(new Date("2026-12-31T19:30:00.000Z"));
    expect(jan2027.yearMonthKeyIst).toBe("2027-01");
    expect(jan2027.prevYearMonthKeyIst).toBe("2026-12");
    expect(jan2027.prevMonthLabelIst).toBe("December 2026");
  });

  it("deduplicates studio visits per hashed IP over a 6-hour window", async () => {
    const ipHashA = hashVisitorIdentifier("203.0.113.45");
    const ipHashB = hashVisitorIdentifier("198.51.100.22");
    expect(ipHashA).toHaveLength(24);
    expect(ipHashA).not.toBe(ipHashB);

    const t0 = 1_800_000_000_000;
    // First visit counts
    expect(await acquireVisitDedupSlot("seller_top_1", ipHashA, t0)).toBe(true);
    // Page refresh 30 seconds later from same visitor is ignored
    expect(await acquireVisitDedupSlot("seller_top_1", ipHashA, t0 + 30_000)).toBe(false);
    // Different visitor IP on same studio counts
    expect(await acquireVisitDedupSlot("seller_top_1", ipHashB, t0 + 30_000)).toBe(true);
    // Same visitor visiting a DIFFERENT studio counts
    expect(await acquireVisitDedupSlot("seller_top_2", ipHashA, t0 + 30_000)).toBe(true);
    // After 6 hours + 1 second, same visitor counts again
    expect(
      await acquireVisitDedupSlot("seller_top_1", ipHashA, t0 + 6 * 60 * 60 * 1000 + 1000)
    ).toBe(true);
  });

  it("extracts 12-digit UTRs from UPI app OCR text and skips timestamps", () => {
    expect(
      extractUtrFromText("Payment successful\nUPI transaction ID\n4345 1298 7654\nGoogle Pay")
    ).toBe("434512987654");
    expect(extractUtrFromText("PhonePe\nUTR: 512345678901\nPaid ₹899")).toBe(
      "512345678901"
    );
    expect(
      extractUtrFromText("Timestamp 202612131430\nRef No 609876543210")
    ).toBe("609876543210");
    expect(extractUtrFromText("202612131430\n598765432109")).toBe("598765432109");
    expect(extractUtrFromText("No reference number here")).toBeNull();
  });

  it("verifies real video magic bytes (MP4, MOV, WebM) and rejects spoofed files", () => {
    const mp4 = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    const mov = new Uint8Array([
      0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20,
    ]);
    const webm = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81,
    ]);
    const spoofed = new TextEncoder().encode("<html>not a video</html>");

    expect(detectVideoMimeFromMagicBytes(mp4)).toBe("video/mp4");
    expect(detectVideoMimeFromMagicBytes(mov)).toBe("video/quicktime");
    expect(detectVideoMimeFromMagicBytes(webm)).toBe("video/webm");
    expect(detectVideoMimeFromMagicBytes(spoofed)).toBeNull();
    expect(detectVideoMimeFromMagicBytes(new Uint8Array([0, 1, 2]))).toBeNull();
  });

  it("normalizes legacy storefront themes into the 9 core themes cleanly", () => {
    expect(normalizeStorefrontTemplate("APPLE_MINIMAL")).toBe("MINIMAL_STUDIO");
    expect(normalizeStorefrontTemplate("AMAZON_MARKET")).toBe("PASTEL_CURIO");
    expect(normalizeStorefrontTemplate("GLOOMBOOK_GALLERY")).toBe("WARM_EDITORIAL");
    expect(normalizeStorefrontTemplate("NIKE_EDITORIAL")).toBe("STREET_DROP");
    expect(normalizeStorefrontTemplate("NEON_MARKET")).toBe("STREET_DROP");
    expect(normalizeStorefrontTemplate("PASTEL_CURIO")).toBe("PASTEL_CURIO");
    expect(normalizeStorefrontTemplate("TECH_MODULAR")).toBe("TECH_MODULAR");
    expect(normalizeStorefrontTemplate("PERFORMANCE_PRO")).toBe("PERFORMANCE_PRO");
    expect(normalizeStorefrontTemplate("ATELIER_GALLERY")).toBe("ATELIER_GALLERY");
    expect(normalizeStorefrontTemplate("PHYGITAL_LAB")).toBe("PHYGITAL_LAB");
    expect(normalizeStorefrontTemplate("INDIE_ZINE")).toBe("INDIE_ZINE");
    expect(normalizeStorefrontTemplate(null)).toBe("MINIMAL_STUDIO");
    expect(normalizeStorefrontTemplate(undefined)).toBe("MINIMAL_STUDIO");
  });

  it("neutralizes spreadsheet formula injection in CSV and Excel cells", () => {
    expect(sanitizeSpreadsheetText('=HYPERLINK("https://evil.test","Click")')).toBe(
      `'=HYPERLINK("https://evil.test","Click")`
    );
    expect(sanitizeSpreadsheetText("+1+1")).toBe("'+1+1");
    expect(sanitizeSpreadsheetText("-2+3")).toBe("'-2+3");
    expect(sanitizeSpreadsheetText("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeSpreadsheetText("Ananya Sharma")).toBe("Ananya Sharma");
    expect(csvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(csvCell(1450)).toBe("1450");
  });

  it("enforces Starter (20 products, 1 photo) vs Studio Pro (300 products max, ₹199/mo or ₹149/mo × 6m, 5 mixed media) plan rules and early-renewal extension", () => {
    expect(PLAN_LIMITS.FREE.maxProducts).toBe(20);
    expect(PLAN_LIMITS.PRO.maxProducts).toBe(300);
    expect(PLAN_LIMITS.FREE.maxMediaPerProduct).toBe(1);
    expect(PLAN_LIMITS.PRO.maxMediaPerProduct).toBe(5);
    expect(PLAN_PRICING.MONTHLY.totalAmountInr).toBe(199);
    expect(PLAN_PRICING.SIX_MONTHS.pricePerMonthInr).toBe(149);
    expect(PLAN_PRICING.SIX_MONTHS.totalAmountInr).toBe(894);

    const nowMs = Date.parse("2026-12-13T10:00:00.000Z");
    const activeProExpiry = "2026-12-16T10:00:00.000Z"; // 3 days left
    const status = getSellerPlanStatus(
      { planTier: "PRO", planExpiresAt: activeProExpiry },
      nowMs
    );
    expect(status.isPro).toBe(true);
    expect(status.daysRemaining).toBe(3);
    expect(status.isExpiringSoon).toBe(true);

    // Early renewal extends on top of active remaining expiry (Dec 16 + 180d)
    const extended = computeNextPlanExpiry({
      cycle: "SIX_MONTHS",
      currentExpiresAt: activeProExpiry,
      nowMs,
    });
    expect(Date.parse(extended)).toBe(
      Date.parse(activeProExpiry) + 180 * 24 * 60 * 60 * 1000
    );

    // Expired Pro falls back gracefully to Free theme without deleting saved Pro theme
    const expiredPro = {
      planTier: "PRO" as const,
      planExpiresAt: "2026-12-10T10:00:00.000Z",
      template: "INDIE_ZINE" as const,
    };
    expect(getSellerPlanStatus(expiredPro, nowMs).isPro).toBe(false);
    expect(getSellerPlanStatus(expiredPro, nowMs).isExpiredPro).toBe(true);
    expect(resolveEffectiveStorefrontTheme(expiredPro, nowMs)).toBe("MINIMAL_STUDIO");
    expect(
      resolveEffectiveStorefrontTheme(
        { ...expiredPro, planExpiresAt: activeProExpiry },
        nowMs
      )
    ).toBe("INDIE_ZINE");
  });

  it("supports up to 5 mixed photos and videos per product and rejects >5 or 0 media items", () => {
    const mixedFive = productInputSchema.safeParse({
      title: "Handcrafted Brass Lamp",
      description: "Solid spun brass pendant lamp",
      priceInr: 3499,
      imageUrls: [
        "/api/storage/public/public/s1/products/1.webp",
        "/api/storage/public/public/s1/products/2.webp",
        "/api/storage/public/public/s1/products/3.webp",
      ],
      videoUrls: [
        "/api/storage/public/public/s1/products/v1.mp4",
        "/api/storage/public/public/s1/products/v2.webm",
      ],
      productType: "PHYSICAL",
    });
    expect(mixedFive.success).toBe(true);

    const videoOnly = productInputSchema.safeParse({
      title: "Drop Reel Item",
      description: "Showcased with 2 studio videos",
      priceInr: 999,
      imageUrls: [],
      videoUrls: [
        "/api/storage/public/public/s1/products/v1.mp4",
        "/api/storage/public/public/s1/products/v2.mp4",
      ],
      productType: "PHYSICAL",
    });
    expect(videoOnly.success).toBe(true);

    const tooMany = productInputSchema.safeParse({
      title: "Too Many Media",
      description: "4 photos + 2 videos = 6 (> 5 limit)",
      priceInr: 999,
      imageUrls: [
        "/api/storage/public/public/s1/products/1.webp",
        "/api/storage/public/public/s1/products/2.webp",
        "/api/storage/public/public/s1/products/3.webp",
        "/api/storage/public/public/s1/products/4.webp",
      ],
      videoUrls: [
        "/api/storage/public/public/s1/products/v1.mp4",
        "/api/storage/public/public/s1/products/v2.mp4",
      ],
    });
    expect(tooMany.success).toBe(false);

    const none = productInputSchema.safeParse({
      title: "Empty Media",
      description: "0 photos and 0 videos",
      priceInr: 499,
      imageUrl: "",
      imageUrls: [],
      videoUrls: [],
    });
    expect(none.success).toBe(false);

    const normalizedMedia = getProductMediaItems({
      imageUrl: "/api/storage/public/public/s1/products/1.webp",
      imageUrls: [
        "/api/storage/public/public/s1/products/1.webp",
        "/api/storage/public/public/s1/products/2.webp",
      ],
      videoUrls: ["/api/storage/public/public/s1/products/v1.mp4"],
    });
    expect(normalizedMedia).toHaveLength(3);
    expect(normalizedMedia[0]?.kind).toBe("image");
    expect(normalizedMedia[2]?.kind).toBe("video");
  });

  it("computes real-time CRM customer profiles, repeat buyers, and 14-day repeat vs new trend points", () => {
    const now = new Date("2026-12-14T10:00:00.000Z");
    const commonOrderFields = {
      sellerId: "s1",
      productType: "PHYSICAL" as const,
      screenshotKey: "k",
      orderToken: "tok1",
      reviewToken: "rev1",
      reviewUsed: false,
      verifiedVia: "DASHBOARD" as const,
      telegramMessageId: null,
      shippingAddress: { line1: "12 MG Rd", city: "Bengaluru", state: "KA", pincode: "560001" },
      rejectedAt: null,
    };
    const orders = [
      {
        ...commonOrderFields,
        id: "o1",
        productId: "p1",
        productTitle: "Ceramic Bowl",
        quantity: 2,
        amountInr: 1200,
        utrNumber: "111111111111",
        buyerName: "Ananya",
        buyerEmail: "ananya@example.com",
        buyerPhone: "9876543210",
        status: "CONFIRMED" as const,
        createdAt: "2026-12-12T08:00:00.000Z",
        confirmedAt: "2026-12-12T08:05:00.000Z",
      },
      {
        ...commonOrderFields,
        id: "o2",
        productId: "p2",
        productTitle: "Matcha Whisk",
        quantity: 1,
        amountInr: 800,
        utrNumber: "222222222222",
        buyerName: "Ananya",
        buyerEmail: "ananya@example.com",
        buyerPhone: "9876543210",
        status: "SHIPPED" as const,
        createdAt: "2026-12-14T07:00:00.000Z",
        confirmedAt: "2026-12-14T07:10:00.000Z",
      },
      {
        ...commonOrderFields,
        id: "o3",
        productId: "p1",
        productTitle: "Ceramic Bowl",
        quantity: 1,
        amountInr: 600,
        utrNumber: "333333333333",
        buyerName: "Rohan",
        buyerEmail: "rohan@example.com",
        buyerPhone: "9123456789",
        status: "CONFIRMED" as const,
        createdAt: "2026-12-14T09:00:00.000Z",
        confirmedAt: "2026-12-14T09:05:00.000Z",
      },
    ];

    const crm = buildCustomerCrmAndTrends(orders, now);
    expect(crm.totalCustomersCount).toBe(2);
    expect(crm.repeatCustomersCount).toBe(1);
    expect(crm.repeatRatePercent).toBe(50);
    expect(crm.customers[0]?.name).toBe("Ananya");
    expect(crm.customers[0]?.isRepeat).toBe(true);
    expect(crm.customers[0]?.ordersCount).toBe(2);
    expect(crm.customers[0]?.totalSpentInr).toBe(2000);
    expect(crm.customers[0]?.city).toBe("Bengaluru");
    expect(crm.customers[0]?.state).toBe("KA");
    expect(crm.customers[0]?.products.map((p) => p.title)).toEqual([
      "Ceramic Bowl",
      "Matcha Whisk",
    ]);

    expect(buildCustomerCrmAndTrends(orders, now, 7).dailyTrends).toHaveLength(7);
    expect(buildCustomerCrmAndTrends(orders, now, 30).dailyTrends).toHaveLength(30);
    expect(
      getCustomerIdentityKey({
        id: "x",
        buyerEmail: " Ananya@Example.com ",
        buyerPhone: "9876543210",
        buyerName: "Ananya",
      })
    ).toBe("ananya@example.com");

    const todayPoint = crm.dailyTrends[crm.dailyTrends.length - 1]!;
    expect(todayPoint.orders).toBe(2);
    expect(todayPoint.repeatOrders).toBe(1);
    expect(todayPoint.newOrders).toBe(1);

    const directory = buildCustomerDirectory(orders);
    expect(directory).toHaveLength(2);
    expect(directory[0]?.unitsBought).toBe(3);
    expect(directory[0]?.productsBought).toContain("Matcha Whisk x1");
    expect(directory[0]?.productsBought).toContain("Ceramic Bowl x2");

    const tsv = buildCustomersTsvForSheets([
      ...orders,
      {
        ...commonOrderFields,
        id: "o4",
        productId: "p3",
        productTitle: "Terracotta Cup",
        quantity: 1,
        amountInr: 450,
        utrNumber: "444444444444",
        buyerName: "=SUM(1,2)",
        buyerEmail: "safe@example.com",
        buyerPhone: "9999999999",
        status: "CONFIRMED" as const,
        createdAt: "2026-12-14T09:30:00.000Z",
        confirmedAt: "2026-12-14T09:35:00.000Z",
      },
    ]);
    const tsvLines = tsv.split("\n");
    expect(tsvLines[0]).toContain("Customer Type\tPhone");
    expect(tsvLines[0]).toContain("Products Purchased");
    expect(tsvLines.some((line) => line.includes("Repeat (2 orders)"))).toBe(true);
    expect(tsvLines.some((line) => line.includes("1st Order"))).toBe(true);
    expect(tsvLines.some((line) => line.startsWith("'=SUM(1,2)\t"))).toBe(true);
  });
});
