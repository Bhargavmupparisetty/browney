"use client";

/**
 * Fault-Tolerant User Device Cache (`localStorage` + In-Memory Fallback).
 *
 * Solves 3 critical Indian mobile WebView / Chrome real-world failure modes:
 *   1. Tab-Kill Draft Recovery: When a buyer switches from Instagram's in-app browser
 *      or mobile Chrome to GPay/PhonePe to scan the QR, Android frequently kills the
 *      background browser tab. Persisting Step 1 details + active `intentId` restores
 *      their checkout right where they left off without re-typing their address.
 *   2. Recent Order Receipt Persistence: Saves completed `orderToken` receipts locally
 *      so if a buyer closes their receipt tab before opening their email, the storefront
 *      shows a one-tap "View Your Recent Order Status" strip.
 *   3. Storefront Catalog Device Snapshot: Caches storefront data locally with TTL and
 *      stale-on-offline resilience; never throws even in Safari Private Mode or strict WebViews.
 */

import { CACHE_TTLS } from "@/config/constants";
import type { ShippingAddress } from "@/types/domain";

const memoryFallback = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Blocked storage (Safari Private / strict WebView) -> use in-memory map
  }
  return memoryFallback.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Quota exceeded or blocked storage -> fall back cleanly
  }
  memoryFallback.set(key, value);
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage block
  }
  memoryFallback.delete(key);
}

// ----------------------------------------------------------------------------
// 1. Checkout Draft Persistence (Step 1 -> Step 2 Mobile Tab-Kill Recovery)
// ----------------------------------------------------------------------------

export interface DeviceCheckoutDraft {
  step: 1 | 2;
  intentId: string | null;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  shippingAddress: ShippingAddress;
  utrNumber: string;
  savedAt: number;
}

function draftKey(slug: string, productId: string): string {
  return `gb:device:v1:draft:${slug.toLowerCase()}:${productId}`;
}

export function saveCheckoutDraft(
  slug: string,
  productId: string,
  draft: Omit<DeviceCheckoutDraft, "savedAt">
): void {
  const payload: DeviceCheckoutDraft = {
    ...draft,
    savedAt: Date.now(),
  };
  safeSetItem(draftKey(slug, productId), JSON.stringify(payload));
}

export function loadCheckoutDraft(
  slug: string,
  productId: string
): DeviceCheckoutDraft | null {
  const raw = safeGetItem(draftKey(slug, productId));
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as DeviceCheckoutDraft;
    if (Date.now() - parsed.savedAt > CACHE_TTLS.DEVICE_CHECKOUT_DRAFT_TTL_MS) {
      safeRemoveItem(draftKey(slug, productId));
      return null;
    }
    return parsed;
  } catch {
    safeRemoveItem(draftKey(slug, productId));
    return null;
  }
}

export function clearCheckoutDraft(slug: string, productId: string): void {
  safeRemoveItem(draftKey(slug, productId));
}

// ----------------------------------------------------------------------------
// 1b. Saved Repeat Buyer Details on Device (Auto-fill across products/stores)
// ----------------------------------------------------------------------------

export interface DeviceBuyerProfile {
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  shippingAddress: ShippingAddress;
  savedAt: number;
}

const BUYER_PROFILE_KEY = "gb:device:v1:buyer_profile";

export function saveBuyerProfileOnDevice(
  profile: Omit<DeviceBuyerProfile, "savedAt">
): void {
  const payload: DeviceBuyerProfile = {
    ...profile,
    savedAt: Date.now(),
  };
  safeSetItem(BUYER_PROFILE_KEY, JSON.stringify(payload));
}

export function loadBuyerProfileOnDevice(): DeviceBuyerProfile | null {
  const raw = safeGetItem(BUYER_PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DeviceBuyerProfile;
  } catch {
    safeRemoveItem(BUYER_PROFILE_KEY);
    return null;
  }
}

// ----------------------------------------------------------------------------
// 2. Buyer's Recent Order Receipts on Device (Zero-Anxiety Recovery Banner)
// ----------------------------------------------------------------------------

export interface DeviceRecentOrder {
  orderToken: string;
  orderId: string;
  slug: string;
  businessName: string;
  productTitle: string;
  amountInr: number;
  createdAt: string;
}

const RECENT_ORDERS_KEY = "gb:device:v1:recent_orders";

export function saveRecentOrderOnDevice(entry: DeviceRecentOrder): void {
  const all = getAllRecentOrdersOnDevice().filter(
    (item) => item.orderToken !== entry.orderToken
  );
  const updated = [entry, ...all].slice(0, 10);
  safeSetItem(RECENT_ORDERS_KEY, JSON.stringify(updated));
}

export function getAllRecentOrdersOnDevice(): DeviceRecentOrder[] {
  const raw = safeGetItem(RECENT_ORDERS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DeviceRecentOrder[]) : [];
  } catch {
    return [];
  }
}

export function getRecentOrdersForStore(slug: string): DeviceRecentOrder[] {
  const target = slug.toLowerCase();
  return getAllRecentOrdersOnDevice().filter(
    (o) => o.slug.toLowerCase() === target
  );
}

// ----------------------------------------------------------------------------
// 3. Storefront Catalog Device Snapshot (Fast Repeat Visits & Offline Resilience)
// ----------------------------------------------------------------------------

interface DeviceSnapshotEnvelope<T> {
  savedAt: number;
  data: T;
}

function snapshotKey(slug: string): string {
  return `gb:device:v1:storefront:${slug.toLowerCase()}`;
}

export function saveDeviceStorefrontSnapshot<T>(slug: string, data: T): void {
  const envelope: DeviceSnapshotEnvelope<T> = {
    savedAt: Date.now(),
    data,
  };
  safeSetItem(snapshotKey(slug), JSON.stringify(envelope));
}

export function loadDeviceStorefrontSnapshot<T>(
  slug: string,
  allowStaleOffline = false
): T | null {
  const raw = safeGetItem(snapshotKey(slug));
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as DeviceSnapshotEnvelope<T>;
    const isFresh = Date.now() - parsed.savedAt <= CACHE_TTLS.DEVICE_CATALOG_TTL_MS;
    if (isFresh || allowStaleOffline) {
      return parsed.data;
    }
    return null;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// 4. Monthly Studio Visit Beacon (Once per Browser Session per Studio)
// ----------------------------------------------------------------------------

const sessionPingedStudios = new Set<string>();

export function pingStorefrontVisitOnce(sellerId: string): void {
  if (!sellerId || typeof window === "undefined") return;
  const sessionKey = `gb:visit:pinged:${sellerId}`;

  try {
    if (window.sessionStorage && window.sessionStorage.getItem(sessionKey) === "1") {
      return;
    }
    window.sessionStorage?.setItem(sessionKey, "1");
  } catch {
    if (sessionPingedStudios.has(sellerId)) return;
  }

  sessionPingedStudios.add(sellerId);

  fetch("/api/visits/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sellerId }),
    keepalive: true,
  }).catch(() => undefined);
}
