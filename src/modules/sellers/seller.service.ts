import { createHash, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { normalizeStorefrontTemplate } from "@/config/storefront-templates";
import {
  isFreeStorefrontTheme,
  isSellerProActive,
  PLAN_LIMITS,
} from "@/config/plans";
import {
  CACHE_TTLS,
  MAX_TELEGRAM_CHATS_PER_SELLER,
} from "@/config/constants";
import { env } from "@/config/env";
import { cacheDel, cacheKeys, withCache } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { sendSellerEmailOtpEmail } from "@/lib/notifications/email";
import { getIstPeriodBounds } from "@/lib/time";
import {
  getLinkedTelegramChats,
  mergeVerifiedEmailEntries,
  normalizeTelegramPrefs,
  sellerLogoUrlSchema,
  sellerProfileInputSchema,
  telegramPrefsSchema,
  userProfileUpdateSchema,
  type SellerProfile,
  type SellerSecrets,
  type SellerTelegramPrefs,
  type SellerTelegramRecipient,
  type SlugRegistryRecord,
  type UserProfile,
  type VerifiedEmailEntry,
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
  if (!seller || seller.suspended) {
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
  rawInput: unknown,
  ownerEmailVerified = true
): Promise<SellerProfile> {
  const input = sellerProfileInputSchema.parse(rawInput);
  const db = getAdminDb();
  const nowIso = new Date().toISOString();

  let previousSlug: string | null = null;

  const updatedProfile = await db.runTransaction(async (tx) => {
    const sellerRef = db.collection("sellers").doc(sellerId);
    const secretsRef = db.collection("seller_secrets").doc(sellerId);
    const userProfileRef = db.collection("user_profiles").doc(sellerId);
    const newSlugRef = db.collection("slug_registry").doc(input.slug);

    const [sellerSnap, newSlugSnap, secretsSnap, userProfileSnap] =
      await Promise.all([
        tx.get(sellerRef),
        tx.get(newSlugRef),
        tx.get(secretsRef),
        tx.get(userProfileRef),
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

    const existingSecrets = secretsSnap.exists
      ? (secretsSnap.data() as SellerSecrets)
      : null;
    const existingUserProfile = userProfileSnap.exists
      ? (userProfileSnap.data() as UserProfile)
      : null;

    const cleanOwnerEmail = ownerEmail.trim().toLowerCase();
    const matchesVerifiedOwnerEmail =
      ownerEmailVerified &&
      Boolean(cleanOwnerEmail) &&
      input.contactEmail === cleanOwnerEmail;
    const matchesUserProfileMergedEmail = Boolean(
      existingUserProfile?.mergedEmails?.some(
        (entry) => entry.email.toLowerCase() === input.contactEmail
      )
    );
    const matchesOtpVerifiedExtraEmail = Boolean(
      existingSecrets?.verifiedEmail &&
        existingSecrets.verifiedEmail === input.contactEmail
    );

    if (
      !matchesVerifiedOwnerEmail &&
      !matchesUserProfileMergedEmail &&
      !matchesOtpVerifiedExtraEmail
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Verify and merge this email inside User Profile first before using it on your store.",
        422
      );
    }

    const requestedTemplate = normalizeStorefrontTemplate(
      input.template ?? existingSeller?.template
    );
    const prevNormalizedTemplate = normalizeStorefrontTemplate(
      existingSeller?.template
    );
    if (
      !isSellerProActive(existingSeller) &&
      !isFreeStorefrontTheme(requestedTemplate) &&
      requestedTemplate !== prevNormalizedTemplate
    ) {
      throw new AppError(
        "FORBIDDEN",
        "This storefront theme is part of Studio Pro. Upgrade to unlock all 9 signature themes.",
        403
      );
    }

    const profile: SellerProfile = {
      id: sellerId,
      slug: input.slug,
      businessName: input.businessName,
      bio: input.bio,
      goals: input.goals,
      socialLinks: input.socialLinks,
      upiId: input.upiId,
      upiQrUrl: input.upiQrUrl,
      ...(input.upiPayeeName ? { upiPayeeName: input.upiPayeeName } : {}),
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
      showPhonePublicly: input.showPhonePublicly ?? true,
      emailVerified: true,
      ...(input.logoUrl ? { logoUrl: input.logoUrl } : {}),
      ...(input.shopLocation ? { shopLocation: input.shopLocation } : {}),
      ...(input.shopMapUrl ? { shopMapUrl: input.shopMapUrl } : {}),
      defaultDeliveryType: input.defaultDeliveryType ?? "PHYSICAL",
      template: requestedTemplate,
      ...(existingSeller?.planTier ? { planTier: existingSeller.planTier } : {}),
      ...(existingSeller?.planBillingCycle !== undefined
        ? { planBillingCycle: existingSeller.planBillingCycle }
        : {}),
      ...(existingSeller?.planActivatedAt !== undefined
        ? { planActivatedAt: existingSeller.planActivatedAt }
        : {}),
      ...(existingSeller?.planExpiresAt !== undefined
        ? { planExpiresAt: existingSeller.planExpiresAt }
        : {}),
      ...(existingSeller?.suspended !== undefined
        ? { suspended: existingSeller.suspended }
        : {}),
      ...(existingSeller?.suspensionReason !== undefined
        ? { suspensionReason: existingSeller.suspensionReason }
        : {}),
      ...(existingSeller?.appealMessage !== undefined
        ? { appealMessage: existingSeller.appealMessage }
        : {}),
      ...(existingSeller?.appealSubmittedAt !== undefined
        ? { appealSubmittedAt: existingSeller.appealSubmittedAt }
        : {}),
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

  const { prevYearMonthKeyIst, yearMonthKeyIst } = getIstPeriodBounds();
  const keysToBust = [
    cacheKeys.sellerProfile(sellerId),
    cacheKeys.slugLookup(input.slug),
    cacheKeys.topStudiosLeaderboard(prevYearMonthKeyIst),
    cacheKeys.topStudiosLeaderboard(yearMonthKeyIst),
    ...(previousSlug ? [cacheKeys.slugLookup(previousSlug)] : []),
  ];
  await cacheDel(...keysToBust);

  return updatedProfile;
}

/**
 * Updates only the seller's brand logo immediately on upload/removal for an existing storefront,
 * busting both seller profile and homepage Most Visited Studios caches right away.
 */
export async function updateSellerLogo(
  sellerId: string,
  rawLogoUrl: unknown
): Promise<SellerProfile | null> {
  const parsedLogo = sellerLogoUrlSchema.parse(rawLogoUrl ?? "");
  const nextLogoUrl = parsedLogo || undefined;
  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(sellerId);
  const snap = await sellerRef.get();
  if (!snap.exists) {
    return null;
  }

  const existing = snap.data() as SellerProfile;
  const nowIso = new Date().toISOString();
  await sellerRef.update({
    logoUrl: nextLogoUrl ?? FieldValue.delete(),
    updatedAt: nowIso,
  });

  const { prevYearMonthKeyIst, yearMonthKeyIst } = getIstPeriodBounds();
  await cacheDel(
    cacheKeys.sellerProfile(sellerId),
    cacheKeys.slugLookup(existing.slug),
    cacheKeys.topStudiosLeaderboard(prevYearMonthKeyIst),
    cacheKeys.topStudiosLeaderboard(yearMonthKeyIst)
  );

  const { logoUrl: _prevLogo, ...rest } = existing;
  return {
    ...rest,
    ...(nextLogoUrl ? { logoUrl: nextLogoUrl } : {}),
    updatedAt: nowIso,
  };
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
): Promise<{
  token: string;
  deepLink: string;
  appDeepLink: string;
  expiresAt: string;
  botUsername: string;
}> {
  const db = getAdminDb();
  const token = randomBytes(16).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();

  await db.runTransaction(async (tx) => {
    const secretsRef = db.collection("seller_secrets").doc(sellerId);
    const sellerRef = db.collection("sellers").doc(sellerId);
    const [secretsSnap, sellerSnap] = await Promise.all([
      tx.get(secretsRef),
      tx.get(sellerRef),
    ]);
    const sellerData = sellerSnap.exists
      ? (sellerSnap.data() as SellerProfile)
      : null;
    const maxChats = isSellerProActive(sellerData)
      ? PLAN_LIMITS.PRO.maxTelegramChats
      : PLAN_LIMITS.FREE.maxTelegramChats;

    if (secretsSnap.exists) {
      const prev = secretsSnap.data() as SellerSecrets;
      if (getLinkedTelegramChats(prev).length >= maxChats) {
        throw new AppError(
          "FORBIDDEN",
          "Your store already has a linked Telegram account. Disconnect it first to connect another.",
          403
        );
      }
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
        telegramChats: [],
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
    appDeepLink: `tg://resolve?domain=${encodeURIComponent(env.telegram.botUsername)}&start=${encodeURIComponent(token)}`,
    expiresAt,
    botUsername: env.telegram.botUsername,
  };
}

export async function updateSellerTelegramPrefs(
  sellerId: string,
  ownerEmail: string,
  rawInput: unknown
): Promise<SellerTelegramPrefs> {
  const prefs = telegramPrefsSchema.parse(rawInput);
  const db = getAdminDb();
  const secretsRef = db.collection("seller_secrets").doc(sellerId);
  const nowIso = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(secretsRef);
    if (snap.exists) {
      tx.update(secretsRef, {
        telegramPrefs: prefs,
        updatedAt: nowIso,
      });
    } else {
      const fresh: SellerSecrets = {
        sellerId,
        ownerEmail,
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkToken: null,
        telegramLinkExpiresAt: null,
        telegramPrefs: prefs,
        updatedAt: nowIso,
      };
      tx.set(secretsRef, fresh);
    }
  });

  return normalizeTelegramPrefs(prefs);
}

export async function disconnectSellerTelegram(
  sellerId: string,
  chatIdToRemove?: string
): Promise<SellerTelegramRecipient[]> {
  const db = getAdminDb();
  const secretsRef = db.collection("seller_secrets").doc(sellerId);
  const nowIso = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(secretsRef);
    if (!snap.exists) return [];
    const prev = snap.data() as SellerSecrets;
    const existingChats = getLinkedTelegramChats(prev);

    const remaining: SellerTelegramRecipient[] = chatIdToRemove
      ? existingChats.filter((c) => c.chatId !== chatIdToRemove)
      : [];

    for (const chat of existingChats) {
      if (!chatIdToRemove || chat.chatId === chatIdToRemove) {
        tx.delete(db.collection("telegram_chats").doc(chat.chatId));
      }
    }

    if (!chatIdToRemove && prev.telegramLinkToken) {
      tx.delete(db.collection("telegram_link_tokens").doc(prev.telegramLinkToken));
    }

    tx.update(secretsRef, {
      telegramChatId: remaining[0]?.chatId ?? null,
      telegramUsername: remaining[0]?.username ?? null,
      telegramChats: remaining,
      ...(!chatIdToRemove
        ? { telegramLinkToken: null, telegramLinkExpiresAt: null }
        : {}),
      updatedAt: nowIso,
    });

    return remaining;
  });
}

/**
 * Consumes a `/start <token>` command from Telegram and binds `chatId` (up to 5 chats per store) to `sellerId`.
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
    const sellerData = sellerSnap.data() as SellerProfile;
    const maxChats = isSellerProActive(sellerData)
      ? PLAN_LIMITS.PRO.maxTelegramChats
      : PLAN_LIMITS.FREE.maxTelegramChats;

    const prevSecrets = secretsSnap.exists
      ? (secretsSnap.data() as SellerSecrets)
      : null;
    const existingChats = getLinkedTelegramChats(prevSecrets);
    const existingIndex = existingChats.findIndex(
      (c) => c.chatId === params.chatId
    );

    if (existingIndex === -1 && existingChats.length >= maxChats) {
      tx.delete(tokenRef);
      return null;
    }

    const nextEntry: SellerTelegramRecipient = {
      chatId: params.chatId,
      username: params.telegramUsername,
      linkedAt:
        existingIndex >= 0
          ? existingChats[existingIndex]!.linkedAt
          : nowIso,
    };

    tx.delete(tokenRef);
    tx.set(db.collection("telegram_chats").doc(params.chatId), {
      sellerId,
      linkedAt: nowIso,
    });
    tx.set(
      secretsRef,
      {
        sellerId,
        telegramChatId: nextEntry.chatId,
        telegramUsername: nextEntry.username,
        telegramChats: [nextEntry],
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

function hashOtpWithSalt(
  salt: string,
  sellerId: string,
  email: string,
  code: string
): string {
  return createHash("sha256")
    .update(`${salt}:${sellerId}:${email}:${code}`)
    .digest("hex");
}

export async function sendSellerEmailOtp(params: {
  sellerId: string;
  ownerEmail: string;
  contactEmail: string;
  businessName: string;
}): Promise<void> {
  const cleanEmail = z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid contact email address")
    .max(160)
    .parse(params.contactEmail);

  const code = String(randomInt(100000, 1000000));
  const salt = randomBytes(8).toString("hex");
  const emailOtpHash = `${salt}:${hashOtpWithSalt(salt, params.sellerId, cleanEmail, code)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

  const db = getAdminDb();
  const secretsRef = db.collection("seller_secrets").doc(params.sellerId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(secretsRef);
    if (snap.exists) {
      tx.update(secretsRef, {
        emailOtpHash,
        emailOtpTarget: cleanEmail,
        emailOtpExpiresAt: expiresAt,
        emailOtpAttempts: 0,
        updatedAt: now.toISOString(),
      });
    } else {
      const fresh: SellerSecrets = {
        sellerId: params.sellerId,
        ownerEmail: params.ownerEmail,
        telegramChatId: null,
        telegramUsername: null,
        telegramChats: [],
        telegramLinkToken: null,
        telegramLinkExpiresAt: null,
        emailOtpHash,
        emailOtpTarget: cleanEmail,
        emailOtpExpiresAt: expiresAt,
        emailOtpAttempts: 0,
        updatedAt: now.toISOString(),
      };
      tx.set(secretsRef, fresh);
    }
  });

  const emailRes = await sendSellerEmailOtpEmail({
    to: cleanEmail,
    businessName: params.businessName,
    code,
  });

  if (!emailRes.ok) {
    throw new AppError(
      "INTERNAL_ERROR",
      emailRes.error || "Could not send Email OTP verification code.",
      503
    );
  }
}

export async function getOrCreateUserProfile(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}): Promise<UserProfile> {
  const db = getAdminDb();
  const userProfileRef = db.collection("user_profiles").doc(params.uid);
  const secretsRef = db.collection("seller_secrets").doc(params.uid);
  const sellerRef = db.collection("sellers").doc(params.uid);

  const [profileSnap, secretsSnap, sellerSnap] = await Promise.all([
    userProfileRef.get(),
    secretsRef.get(),
    sellerRef.get(),
  ]);

  const nowIso = new Date().toISOString();
  const existing = profileSnap.exists ? (profileSnap.data() as UserProfile) : null;
  const secrets = secretsSnap.exists ? (secretsSnap.data() as SellerSecrets) : null;
  const seller = sellerSnap.exists ? (sellerSnap.data() as SellerProfile) : null;

  const cleanPrimary = params.email.trim().toLowerCase();
  const legacySecretEmail: VerifiedEmailEntry | null = secrets?.verifiedEmail
    ? {
        email: secrets.verifiedEmail.trim().toLowerCase(),
        source: "OTP",
        verifiedAt: secrets.updatedAt || nowIso,
      }
    : null;

  const mergedEmails = mergeVerifiedEmailEntries({
    primaryEmail: cleanPrimary || existing?.primaryEmail || "",
    primaryVerified: params.emailVerified,
    existing: existing?.mergedEmails,
    extraEmail: legacySecretEmail,
  });

  const nextProfile: UserProfile = {
    uid: params.uid,
    displayName:
      existing?.displayName ||
      seller?.businessName ||
      params.name ||
      "Store Owner",
    primaryEmail: cleanPrimary || existing?.primaryEmail || "",
    ...(params.picture || existing?.photoURL
      ? { photoURL: params.picture || existing?.photoURL }
      : {}),
    ...(existing?.ownerPhone
      ? { ownerPhone: existing.ownerPhone }
      : seller?.contactPhone
        ? { ownerPhone: seller.contactPhone }
        : {}),
    mergedEmails,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const needsSave =
    !existing ||
    existing.primaryEmail !== nextProfile.primaryEmail ||
    existing.photoURL !== nextProfile.photoURL ||
    existing.mergedEmails.length !== nextProfile.mergedEmails.length;

  if (needsSave) {
    await userProfileRef.set(nextProfile, { merge: true });
  }

  return nextProfile;
}

export async function updateSellerUserProfile(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
  rawInput: unknown;
}): Promise<UserProfile> {
  const input = userProfileUpdateSchema.parse(params.rawInput);
  const current = await getOrCreateUserProfile({
    uid: params.uid,
    email: params.email,
    emailVerified: params.emailVerified,
    name: params.name,
    picture: params.picture,
  });

  const nowIso = new Date().toISOString();
  const db = getAdminDb();
  const updated: UserProfile = {
    ...current,
    displayName: input.displayName,
    ...(input.ownerPhone
      ? { ownerPhone: input.ownerPhone }
      : { ownerPhone: "" }),
    updatedAt: nowIso,
  };

  await db.collection("user_profiles").doc(params.uid).set(updated);
  return updated;
}

export async function removeMergedUserEmail(params: {
  uid: string;
  primaryEmail: string;
  emailToRemove: string;
}): Promise<{ mergedEmails: VerifiedEmailEntry[]; updatedStoreEmail?: string }> {
  const cleanTarget = z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .parse(params.emailToRemove);
  const cleanPrimary = params.primaryEmail.trim().toLowerCase();

  if (cleanTarget === cleanPrimary) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Your primary Google Sign-In email cannot be removed.",
      400
    );
  }

  const db = getAdminDb();
  const userProfileRef = db.collection("user_profiles").doc(params.uid);
  const secretsRef = db.collection("seller_secrets").doc(params.uid);
  const sellerRef = db.collection("sellers").doc(params.uid);
  const nowIso = new Date().toISOString();

  const res = await db.runTransaction(async (tx) => {
    const [profileSnap, secretsSnap, sellerSnap] = await Promise.all([
      tx.get(userProfileRef),
      tx.get(secretsRef),
      tx.get(sellerRef),
    ]);

    const currentProfile = profileSnap.exists
      ? (profileSnap.data() as UserProfile)
      : null;
    const nextEmails = (currentProfile?.mergedEmails || []).filter(
      (entry) => entry.email.toLowerCase() !== cleanTarget
    );

    if (profileSnap.exists) {
      tx.update(userProfileRef, {
        mergedEmails: nextEmails,
        updatedAt: nowIso,
      });
    }

    if (secretsSnap.exists) {
      const secrets = secretsSnap.data() as SellerSecrets;
      if (secrets.verifiedEmail?.toLowerCase() === cleanTarget) {
        tx.update(secretsRef, {
          verifiedEmail: null,
          updatedAt: nowIso,
        });
      }
    }

    let updatedStoreEmail: string | undefined;
    if (sellerSnap.exists) {
      const seller = sellerSnap.data() as SellerProfile;
      if (seller.contactEmail?.toLowerCase() === cleanTarget && cleanPrimary) {
        tx.update(sellerRef, {
          contactEmail: cleanPrimary,
          emailVerified: true,
          updatedAt: nowIso,
        });
        updatedStoreEmail = cleanPrimary;
      }
    }

    return { mergedEmails: nextEmails, updatedStoreEmail };
  });

  if (res.updatedStoreEmail) {
    await cacheDel(cacheKeys.sellerProfile(params.uid));
  }

  return res;
}

export async function verifySellerEmailOtp(params: {
  sellerId: string;
  contactEmail: string;
  code: string;
  ownerEmail?: string;
  ownerEmailVerified?: boolean;
  ownerName?: string;
}): Promise<{ verifiedEmail: string; mergedEmails: VerifiedEmailEntry[] }> {
  const cleanEmail = z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid contact email")
    .max(160)
    .parse(params.contactEmail);
  const cleanCode = params.code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new AppError("VALIDATION_ERROR", "Enter the 6-digit email code.", 422);
  }

  const db = getAdminDb();
  const secretsRef = db.collection("seller_secrets").doc(params.sellerId);
  const sellerRef = db.collection("sellers").doc(params.sellerId);
  const userProfileRef = db.collection("user_profiles").doc(params.sellerId);
  const nowIso = new Date().toISOString();

  const outcome = await db.runTransaction(async (tx) => {
    const [secretsSnap, sellerSnap, profileSnap] = await Promise.all([
      tx.get(secretsRef),
      tx.get(sellerRef),
      tx.get(userProfileRef),
    ]);

    if (!secretsSnap.exists) {
      return { ok: false as const, error: "Request a fresh Email OTP first." };
    }

    const secrets = secretsSnap.data() as SellerSecrets;
    if (
      !secrets.emailOtpHash ||
      !secrets.emailOtpTarget ||
      !secrets.emailOtpExpiresAt ||
      secrets.emailOtpTarget !== cleanEmail
    ) {
      return {
        ok: false as const,
        error: "No active OTP for this email. Click Send OTP first.",
      };
    }

    if (secrets.emailOtpExpiresAt < nowIso) {
      return { ok: false as const, error: "Email OTP expired. Request a new code." };
    }

    const attempts = secrets.emailOtpAttempts ?? 0;
    if (attempts >= 5) {
      return {
        ok: false as const,
        error: "Too many wrong attempts. Request a new Email OTP.",
      };
    }

    const [salt, storedDigest] = secrets.emailOtpHash.split(":");
    const computedDigest = salt
      ? hashOtpWithSalt(salt, params.sellerId, cleanEmail, cleanCode)
      : "";
    const matched =
      Boolean(storedDigest) &&
      storedDigest.length === computedDigest.length &&
      timingSafeEqual(
        Buffer.from(storedDigest, "hex"),
        Buffer.from(computedDigest, "hex")
      );

    if (!matched) {
      tx.update(secretsRef, {
        emailOtpAttempts: attempts + 1,
        updatedAt: nowIso,
      });
      return {
        ok: false as const,
        error: `Incorrect code (${Math.max(0, 4 - attempts)} attempts left).`,
      };
    }

    const existingUserProfile = profileSnap.exists
      ? (profileSnap.data() as UserProfile)
      : null;
    const mergedEmails = mergeVerifiedEmailEntries({
      primaryEmail:
        params.ownerEmail ||
        existingUserProfile?.primaryEmail ||
        secrets.ownerEmail,
      primaryVerified: params.ownerEmailVerified ?? true,
      existing: existingUserProfile?.mergedEmails,
      extraEmail: {
        email: cleanEmail,
        source: "OTP",
        verifiedAt: nowIso,
      },
    });

    tx.update(secretsRef, {
      verifiedEmail: cleanEmail,
      emailOtpHash: null,
      emailOtpTarget: null,
      emailOtpExpiresAt: null,
      emailOtpAttempts: 0,
      updatedAt: nowIso,
    });

    const nextUserProfile: UserProfile = {
      uid: params.sellerId,
      displayName:
        existingUserProfile?.displayName || params.ownerName || "Store Owner",
      primaryEmail:
        (params.ownerEmail ||
          existingUserProfile?.primaryEmail ||
          secrets.ownerEmail ||
          "")
          .trim()
          .toLowerCase(),
      ...(existingUserProfile?.photoURL
        ? { photoURL: existingUserProfile.photoURL }
        : {}),
      ...(existingUserProfile?.ownerPhone
        ? { ownerPhone: existingUserProfile.ownerPhone }
        : {}),
      mergedEmails,
      createdAt: existingUserProfile?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    tx.set(userProfileRef, nextUserProfile, { merge: true });

    let updatedProfileFlag = false;
    if (sellerSnap.exists) {
      const seller = sellerSnap.data() as SellerProfile;
      if (seller.contactEmail === cleanEmail) {
        tx.update(sellerRef, { emailVerified: true, updatedAt: nowIso });
        updatedProfileFlag = true;
      }
    }

    return { ok: true as const, updatedProfileFlag, mergedEmails };
  });

  if (!outcome.ok) {
    throw new AppError("VALIDATION_ERROR", outcome.error, 422);
  }

  if (outcome.updatedProfileFlag) {
    await cacheDel(cacheKeys.sellerProfile(params.sellerId));
  }

  return { verifiedEmail: cleanEmail, mergedEmails: outcome.mergedEmails };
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

export async function setTelegramSessionClosed(
  sellerId: string,
  closed: boolean
): Promise<void> {
  const db = getAdminDb();
  await db
    .collection("seller_secrets")
    .doc(sellerId)
    .set(
      {
        telegramSessionClosed: closed,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
}

/**
 * Privately records a Telegram-verified contact phone number inside `seller_secrets/{sellerId}`.
 * Never exposes any public verification badge on the storefront or dashboard.
 */
export async function saveTelegramVerifiedPhone(params: {
  sellerId: string;
  rawPhoneNumber: string;
}): Promise<string> {
  const digitsOnly = params.rawPhoneNumber.replace(/\D/g, "");
  const normalizedPhone =
    digitsOnly.length === 12 && digitsOnly.startsWith("91")
      ? digitsOnly.slice(2)
      : digitsOnly.length > 10
        ? digitsOnly.slice(-10)
        : digitsOnly;

  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  await Promise.all([
    db.collection("seller_secrets").doc(params.sellerId).set(
      {
        verifiedTelegramPhone: normalizedPhone,
        verifiedTelegramPhoneAt: nowIso,
        verifiedTelegramPhones: FieldValue.arrayUnion(normalizedPhone),
        updatedAt: nowIso,
      },
      { merge: true }
    ),
    db.collection("user_profiles").doc(params.sellerId).set(
      {
        telegramVerifiedPhone: normalizedPhone,
        telegramVerifiedPhones: FieldValue.arrayUnion(normalizedPhone),
        updatedAt: nowIso,
      },
      { merge: true }
    ),
  ]);

  return normalizedPhone;
}
