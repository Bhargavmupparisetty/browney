import { randomBytes } from "crypto";
import { CACHE_TTLS } from "@/config/constants";
import { env } from "@/config/env";
import { cacheDel, cacheKeys, withCache } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  sellerProfileInputSchema,
  type SellerProfile,
  type SellerSecrets,
  type SlugRegistryRecord,
} from "@/types/domain";

export type SlugResolutionResult =
  | { status: "ACTIVE"; seller: SellerProfile }
  | { status: "REDIRECT"; targetSlug: string }
  | { status: "NOT_FOUND" };

export async function getSellerById(
  sellerId: string,
  bypassCache = false
): Promise<SellerProfile | null> {
  const fetcher = async () => {
    const db = getAdminDb();
    const snap = await db.collection("sellers").doc(sellerId).get();
    if (!snap.exists) return null;
    return snap.data() as SellerProfile;
  };

  if (bypassCache) {
    return fetcher();
  }

  return withCache(
    cacheKeys.sellerProfile(sellerId),
    CACHE_TTLS.SELLER_PROFILE_SECONDS,
    fetcher
  );
}

/**
 * Resolves `/gloombook/[slug]` with O(1) Firestore lookup + Upstash Redis caching.
 * Automatically handles 308 permanent redirects via `slug_registry/{oldSlug}` when a seller rebrands.
 */
export async function resolveStorefrontBySlug(
  rawSlug: string
): Promise<SlugResolutionResult> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) return { status: "NOT_FOUND" };

  const registry = await withCache<SlugRegistryRecord | null>(
    cacheKeys.slugLookup(slug),
    CACHE_TTLS.SELLER_PROFILE_SECONDS,
    async () => {
      const db = getAdminDb();
      const snap = await db.collection("slug_registry").doc(slug).get();
      return snap.exists ? (snap.data() as SlugRegistryRecord) : null;
    }
  );

  if (!registry) {
    return { status: "NOT_FOUND" };
  }

  const seller = await getSellerById(registry.sellerId);
  if (!seller) {
    return { status: "NOT_FOUND" };
  }

  if (registry.isRedirect || seller.slug !== slug) {
    return {
      status: "REDIRECT",
      targetSlug: seller.slug,
    };
  }

  return {
    status: "ACTIVE",
    seller,
  };
}

/**
 * Atomically creates or updates a Seller Profile and manages `slug_registry`
 * so old Instagram bio URLs redirect permanently without loops or cross-tenant collisions.
 */
export async function upsertSellerProfile(
  sellerId: string,
  ownerEmail: string,
  rawInput: unknown
): Promise<SellerProfile> {
  const input = sellerProfileInputSchema.parse(rawInput);
  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  let previousSlug: string | null = null;

  const updatedProfile = await db.runTransaction(async (tx) => {
    const sellerRef = db.collection("sellers").doc(sellerId);
    const secretsRef = db.collection("seller_secrets").doc(sellerId);
    const newSlugRef = db.collection("slug_registry").doc(input.slug);

    const [sellerSnap, newSlugSnap, secretsSnap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(newSlugRef),
      tx.get(secretsRef),
    ]);

    if (newSlugSnap.exists) {
      const existingRegistry = newSlugSnap.data() as SlugRegistryRecord;
      if (existingRegistry.sellerId !== sellerId) {
        throw new AppError(
          "SLUG_TAKEN",
          `The URL /gloombook/${input.slug} is already taken by another business.`,
          409
        );
      }
    }

    const existingSeller = sellerSnap.exists
      ? (sellerSnap.data() as SellerProfile)
      : null;

    previousSlug = existingSeller?.slug ?? null;

    // If renaming slug, convert previous slug into a 308 redirect entry owned by this seller
    if (previousSlug && previousSlug !== input.slug) {
      const oldSlugRef = db.collection("slug_registry").doc(previousSlug);
      const redirectRecord: SlugRegistryRecord = {
        slug: previousSlug,
        sellerId,
        isRedirect: true,
        updatedAt: nowIso,
      };
      tx.set(oldSlugRef, redirectRecord);
    }

    // Activate new slug (also clears `isRedirect` if switching back to a previously owned slug)
    const activeSlugRecord: SlugRegistryRecord = {
      slug: input.slug,
      sellerId,
      isRedirect: false,
      updatedAt: nowIso,
    };
    tx.set(newSlugRef, activeSlugRecord);

    const profile: SellerProfile = {
      id: sellerId,
      slug: input.slug,
      businessName: input.businessName,
      bio: input.bio,
      goals: input.goals,
      socialLinks: input.socialLinks,
      upiId: input.upiId,
      upiQrUrl: input.upiQrUrl,
      lastActiveAt: nowIso,
      avgConfirmationMinutes: existingSeller?.avgConfirmationMinutes ?? null,
      confirmedCountForAvg: existingSeller?.confirmedCountForAvg ?? 0,
      ratingAvg: existingSeller?.ratingAvg ?? 0,
      reviewCount: existingSeller?.reviewCount ?? 0,
      createdAt: existingSeller?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    tx.set(sellerRef, profile);

    if (!secretsSnap.exists) {
      const initialSecrets: SellerSecrets = {
        sellerId,
        ownerEmail,
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkToken: null,
        telegramLinkExpiresAt: null,
        updatedAt: nowIso,
      };
      tx.set(secretsRef, initialSecrets);
    } else {
      tx.update(secretsRef, {
        ownerEmail,
        updatedAt: nowIso,
      });
    }

    return profile;
  });

  const keysToBust = [
    cacheKeys.sellerProfile(sellerId),
    cacheKeys.slugLookup(input.slug),
    ...(previousSlug ? [cacheKeys.slugLookup(previousSlug)] : []),
  ];
  await cacheDel(...keysToBust);

  return updatedProfile;
}

export async function getSellerSecrets(
  sellerId: string
): Promise<SellerSecrets | null> {
  const db = getAdminDb();
  const snap = await db.collection("seller_secrets").doc(sellerId).get();
  return snap.exists ? (snap.data() as SellerSecrets) : null;
}

/**
 * Generates a 30-minute single-use Telegram start token (`https://t.me/<BOT>?start=<token>`).
 */
export async function generateTelegramConnectLink(
  sellerId: string,
  ownerEmail: string
): Promise<{ token: string; deepLink: string; expiresAt: string }> {
  const db = getAdminDb();
  const token = randomBytes(16).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

  await db.runTransaction(async (tx) => {
    const secretsRef = db.collection("seller_secrets").doc(sellerId);
    const secretsSnap = await tx.get(secretsRef);

    if (secretsSnap.exists) {
      const prev = secretsSnap.data() as SellerSecrets;
      if (prev.telegramLinkToken) {
        tx.delete(
          db.collection("telegram_link_tokens").doc(prev.telegramLinkToken)
        );
      }
      tx.update(secretsRef, {
        telegramLinkToken: token,
        telegramLinkExpiresAt: expiresAt,
        updatedAt: now.toISOString(),
      });
    } else {
      const fresh: SellerSecrets = {
        sellerId,
        ownerEmail,
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkToken: token,
        telegramLinkExpiresAt: expiresAt,
        updatedAt: now.toISOString(),
      };
      tx.set(secretsRef, fresh);
    }

    tx.set(db.collection("telegram_link_tokens").doc(token), {
      sellerId,
      expiresAt,
      createdAt: now.toISOString(),
    });
  });

  return {
    token,
    deepLink: `https://t.me/${env.telegram.botUsername}?start=${token}`,
    expiresAt,
  };
}

/**
 * Consumes a `/start <token>` command from Telegram and binds `chatId` exclusively to `sellerId`.
 */
export async function consumeTelegramLinkToken(params: {
  token: string;
  chatId: string;
  telegramUsername: string | null;
}): Promise<SellerProfile | null> {
  const db = getAdminDb();
  const cleanToken = params.token.trim();
  if (!cleanToken) return null;

  const nowIso = new Date().toISOString();

  const linkedSellerId = await db.runTransaction(async (tx) => {
    const tokenRef = db.collection("telegram_link_tokens").doc(cleanToken);
    const tokenSnap = await tx.get(tokenRef);
    if (!tokenSnap.exists) return null;

    const { sellerId, expiresAt } = tokenSnap.data() as {
      sellerId: string;
      expiresAt: string;
    };

    if (expiresAt < nowIso) {
      tx.delete(tokenRef);
      return null;
    }

    const secretsRef = db.collection("seller_secrets").doc(sellerId);
    const sellerRef = db.collection("sellers").doc(sellerId);
    const [secretsSnap, sellerSnap] = await Promise.all([
      tx.get(secretsRef),
      tx.get(sellerRef),
    ]);

    if (!sellerSnap.exists) return null;

    if (secretsSnap.exists) {
      const prevSecrets = secretsSnap.data() as SellerSecrets;
      if (
        prevSecrets.telegramChatId &&
        prevSecrets.telegramChatId !== params.chatId
      ) {
        tx.delete(
          db.collection("telegram_chats").doc(prevSecrets.telegramChatId)
        );
      }
    }

    tx.delete(tokenRef);
    tx.set(db.collection("telegram_chats").doc(params.chatId), {
      sellerId,
      linkedAt: nowIso,
    });
    tx.set(
      secretsRef,
      {
        sellerId,
        telegramChatId: params.chatId,
        telegramUsername: params.telegramUsername,
        telegramLinkToken: null,
        telegramLinkExpiresAt: null,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    tx.update(sellerRef, {
      lastActiveAt: nowIso,
      updatedAt: nowIso,
    });

    return sellerId;
  });

  if (!linkedSellerId) return null;

  await cacheDel(cacheKeys.sellerProfile(linkedSellerId));
  return getSellerById(linkedSellerId, true);
}

/**
 * O(1) Webhook Tenant Lookup: resolves `chatId` -> `sellerId` and updates live presence heartbeat.
 */
export async function resolveSellerByTelegramChatId(
  chatId: string
): Promise<SellerProfile | null> {
  const db = getAdminDb();
  const snap = await db.collection("telegram_chats").doc(chatId).get();
  if (!snap.exists) return null;

  const { sellerId } = snap.data() as { sellerId: string };
  await touchSellerPresence(sellerId);
  return getSellerById(sellerId, true);
}

export async function touchSellerPresence(sellerId: string): Promise<void> {
  try {
    const db = getAdminDb();
    const nowIso = new Date().toISOString();
    await db.collection("sellers").doc(sellerId).update({
      lastActiveAt: nowIso,
    });
    await cacheDel(cacheKeys.sellerProfile(sellerId));
  } catch {
    // Best-effort heartbeat; never fail primary operation
  }
}
