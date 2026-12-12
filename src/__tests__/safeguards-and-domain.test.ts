import { describe, expect, it } from "vitest";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { checkMemoryRateLimit } from "@/lib/cache/ratelimit";
import { assertTenantScreenshotKey } from "@/lib/storage/r2";
import { getIstPeriodBounds } from "@/lib/time";
import {
  createOrderInputSchema,
  slugSchema,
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
});
