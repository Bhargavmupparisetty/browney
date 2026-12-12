import { randomUUID } from "crypto";
import { CACHE_TTLS } from "@/config/constants";
import { cacheDel, cacheKeys, withCache } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  createReviewInputSchema,
  type Order,
  type SellerProfile,
  type VerifiedReview,
} from "@/types/domain";

export async function listSellerVerifiedReviews(
  sellerId: string
): Promise<VerifiedReview[]> {
  return withCache(
    cacheKeys.sellerReviews(sellerId),
    CACHE_TTLS.SELLER_REVIEWS_SECONDS,
    async () => {
      const db = getAdminDb();
      const snap = await db
        .collection("sellers")
        .doc(sellerId)
        .collection("reviews")
        .orderBy("createdAt", "desc")
        .limit(80)
        .get();

      return snap.docs.map((d) => d.data() as VerifiedReview);
    }
  );
}

export async function inspectReviewToken(reviewToken: string): Promise<{
  valid: boolean;
  alreadyUsed: boolean;
  businessName?: string;
  sellerSlug?: string;
  productTitle?: string;
  buyerName?: string;
}> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      reviewToken
    )
  ) {
    return { valid: false, alreadyUsed: false };
  }
  const db = getAdminDb();
  const tokenSnap = await db.collection("review_tokens").doc(reviewToken).get();
  if (!tokenSnap.exists) {
    return { valid: false, alreadyUsed: false };
  }

  const tokenData = tokenSnap.data() as {
    sellerId: string;
    orderId: string;
    used: boolean;
  };

  const sellerRef = db.collection("sellers").doc(tokenData.sellerId);
  const [sellerSnap, orderSnap] = await Promise.all([
    sellerRef.get(),
    sellerRef.collection("orders").doc(tokenData.orderId).get(),
  ]);

  if (!sellerSnap.exists || !orderSnap.exists) {
    return { valid: false, alreadyUsed: false };
  }

  const seller = sellerSnap.data() as SellerProfile;
  const order = orderSnap.data() as Order;

  if (tokenData.used || order.reviewUsed) {
    return {
      valid: false,
      alreadyUsed: true,
      businessName: seller.businessName,
      sellerSlug: seller.slug,
      productTitle: order.productTitle,
    };
  }

  if (order.status !== "CONFIRMED" && order.status !== "SHIPPED") {
    return {
      valid: false,
      alreadyUsed: false,
      businessName: seller.businessName,
      sellerSlug: seller.slug,
    };
  }

  return {
    valid: true,
    alreadyUsed: false,
    businessName: seller.businessName,
    sellerSlug: seller.slug,
    productTitle: order.productTitle,
    buyerName: order.buyerName,
  };
}

/**
 * Atomically consumes a single-use `reviewToken` on a `CONFIRMED` order,
 * writes the immutable `VerifiedReview`, updates seller aggregate rating,
 * and invalidates the storefront's review cache.
 */
export async function submitVerifiedReview(rawInput: unknown): Promise<{
  review: VerifiedReview;
  sellerSlug: string;
}> {
  const input = createReviewInputSchema.parse(rawInput);
  const db = getAdminDb();
  const tokenRef = db.collection("review_tokens").doc(input.reviewToken);
  const nowIso = new Date().toISOString();

  const txResult = await db.runTransaction(async (tx) => {
    const tokenSnap = await tx.get(tokenRef);
    if (!tokenSnap.exists) {
      throw new AppError(
        "TOKEN_INVALID_OR_USED",
        "This review invitation link is invalid.",
        404
      );
    }

    const tokenData = tokenSnap.data() as {
      sellerId: string;
      orderId: string;
      productId: string;
      used: boolean;
    };

    if (tokenData.used) {
      throw new AppError(
        "TOKEN_INVALID_OR_USED",
        "This Verified Buyer Review link has already been used.",
        409
      );
    }

    const sellerRef = db.collection("sellers").doc(tokenData.sellerId);
    const orderRef = sellerRef.collection("orders").doc(tokenData.orderId);

    const [sellerSnap, orderSnap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(orderRef),
    ]);

    if (!sellerSnap.exists || !orderSnap.exists) {
      throw new AppError("NOT_FOUND", "Order record not found.", 404);
    }

    const seller = sellerSnap.data() as SellerProfile;
    const order = orderSnap.data() as Order;

    if (order.status !== "CONFIRMED" && order.status !== "SHIPPED") {
      throw new AppError(
        "FORBIDDEN",
        "Reviews can only be submitted after payment is confirmed by the seller.",
        403
      );
    }

    if (order.reviewUsed) {
      throw new AppError(
        "TOKEN_INVALID_OR_USED",
        "A review has already been recorded for this order.",
        409
      );
    }

    const reviewId = randomUUID();
    const review: VerifiedReview = {
      id: reviewId,
      sellerId: seller.id,
      productId: order.productId,
      productTitle: order.productTitle,
      orderId: order.id,
      buyerName: order.buyerName,
      rating: input.rating,
      comment: input.comment,
      createdAt: nowIso,
    };

    const prevCount = seller.reviewCount || 0;
    const prevAvg = seller.ratingAvg || 0;
    const nextCount = prevCount + 1;
    const nextAvg =
      Math.round(((prevAvg * prevCount + input.rating) / nextCount) * 100) / 100;

    tx.set(sellerRef.collection("reviews").doc(reviewId), review);
    tx.update(orderRef, { reviewUsed: true });
    tx.update(tokenRef, { used: true, usedAt: nowIso });
    tx.update(sellerRef, {
      ratingAvg: nextAvg,
      reviewCount: nextCount,
      updatedAt: nowIso,
    });

    return {
      review,
      sellerId: seller.id,
      sellerSlug: seller.slug,
    };
  });

  await cacheDel(
    cacheKeys.sellerReviews(txResult.sellerId),
    cacheKeys.sellerProfile(txResult.sellerId)
  );

  return {
    review: txResult.review,
    sellerSlug: txResult.sellerSlug,
  };
}
