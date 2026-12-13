import { createHash } from "crypto";
import * as webpush from "web-push";
import { capabilities, env } from "@/config/env";
import { getAdminDb } from "@/lib/firebase/admin";
import { logger } from "@/lib/logger";
import { formatInr } from "@/lib/time";
import type { Product, SellerProfile, StudioSubscriber } from "@/types/domain";

export interface StoredPushSubscription {
  id: string;
  sellerId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
  updatedAt: string;
}

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (!capabilities.hasWebPush()) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(
      env.webPush.subject,
      env.webPush.publicKey,
      env.webPush.privateKey
    );
    vapidConfigured = true;
  }
  return true;
}

function subscriptionDocId(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 40);
}

export async function savePushSubscription(params: {
  sellerId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<{ id: string }> {
  const db = getAdminDb();
  const id = subscriptionDocId(params.endpoint);
  const nowIso = new Date().toISOString();
  const ref = db
    .collection("sellers")
    .doc(params.sellerId)
    .collection("push_subscriptions")
    .doc(id);

  await ref.set(
    {
      id,
      sellerId: params.sellerId,
      endpoint: params.endpoint,
      keys: params.keys,
      updatedAt: nowIso,
      createdAt: nowIso,
    },
    { merge: true }
  );

  return { id };
}

export async function removePushSubscription(params: {
  sellerId: string;
  endpoint: string;
}): Promise<void> {
  const db = getAdminDb();
  const id = subscriptionDocId(params.endpoint);
  await db
    .collection("sellers")
    .doc(params.sellerId)
    .collection("push_subscriptions")
    .doc(id)
    .delete();
}

export async function countPushSubscriptions(sellerId: string): Promise<number> {
  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(sellerId);
  const [subsCountSnap, pushCountSnap] = await Promise.all([
    sellerRef.collection("subscribers").count().get(),
    sellerRef.collection("push_subscriptions").count().get(),
  ]);
  return Math.max(subsCountSnap.data().count, pushCountSnap.data().count);
}

function subscriberDocId(email: string): string {
  return createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 40);
}

export async function saveStudioSubscriber(params: {
  sellerId: string;
  name: string;
  email: string;
  phone?: string | null;
  pushEnabled?: boolean;
}): Promise<StudioSubscriber> {
  const db = getAdminDb();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.name.trim();
  const cleanPhone = params.phone?.trim() || null;
  const id = subscriberDocId(cleanEmail);
  const nowIso = new Date().toISOString();

  const ref = db
    .collection("sellers")
    .doc(params.sellerId)
    .collection("subscribers")
    .doc(id);

  const existingSnap = await ref.get();
  const existing = existingSnap.exists
    ? (existingSnap.data() as StudioSubscriber)
    : null;

  const record: StudioSubscriber = {
    id,
    sellerId: params.sellerId,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone ?? existing?.phone ?? null,
    pushEnabled: Boolean(params.pushEnabled || existing?.pushEnabled),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await ref.set(record, { merge: true });
  return record;
}

export async function removeStudioSubscriber(params: {
  sellerId: string;
  email: string;
}): Promise<void> {
  const db = getAdminDb();
  const id = subscriberDocId(params.email);
  await db
    .collection("sellers")
    .doc(params.sellerId)
    .collection("subscribers")
    .doc(id)
    .delete();
}

export async function listStudioSubscribers(
  sellerId: string
): Promise<StudioSubscriber[]> {
  const db = getAdminDb();
  const snap = await db
    .collection("sellers")
    .doc(sellerId)
    .collection("subscribers")
    .orderBy("createdAt", "desc")
    .limit(250)
    .get();

  return snap.docs.map((d) => d.data() as StudioSubscriber);
}

/**
 * Sends Web Push notifications to all buyers subscribed to `seller.id` when a new in-stock product is added.
 * Automatically removes expired `404`/`410` subscriptions and degrades gracefully on failures.
 */
export async function notifyStoreSubscribersOfNewProduct(params: {
  seller: Pick<SellerProfile, "id" | "businessName" | "slug" | "logoUrl">;
  product: Product;
}): Promise<{ sent: number; removed: number }> {
  if (!ensureVapidConfigured()) {
    logger.warn("WEB_PUSH", "Skipped new-product push — VAPID keys not configured");
    return { sent: 0, removed: 0 };
  }

  const db = getAdminDb();
  const colRef = db
    .collection("sellers")
    .doc(params.seller.id)
    .collection("push_subscriptions");
  const snap = await colRef.get();

  if (snap.empty) {
    return { sent: 0, removed: 0 };
  }

  const subs = snap.docs.map((d) => d.data() as StoredPushSubscription);
  const payload = JSON.stringify({
    title: `${params.seller.businessName}: New Drop`,
    body: `${params.product.title} · ${formatInr(params.product.priceInr)} — tap to view`,
    url: `/gloombook/${params.seller.slug}`,
    icon: params.seller.logoUrl || params.product.imageUrl,
  });

  let sent = 0;
  let removed = 0;
  const expiredIds: string[] = [];

  const batchSize = 20;
  for (let i = 0; i < subs.length; i += batchSize) {
    const batch = subs.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map((sub) =>
        webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          payload,
          { TTL: 3600 }
        )
      )
    );

    results.forEach((res, idx) => {
      const sub = batch[idx]!;
      if (res.status === "fulfilled") {
        sent += 1;
      } else {
        const err = res.reason as { statusCode?: number; message?: string };
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          logger.warn("WEB_PUSH", "Push delivery failed for subscriber", {
            sellerId: params.seller.id,
            statusCode: err?.statusCode,
            reason: err?.message || String(res.reason),
          });
        }
      }
    });
  }

  if (expiredIds.length > 0) {
    await Promise.allSettled(
      expiredIds.map((id) => colRef.doc(id).delete())
    );
    removed = expiredIds.length;
  }

  return { sent, removed };
}
