import { randomUUID } from "crypto";
import { CACHE_TTLS } from "@/config/constants";
import { isSellerProActive, PLAN_LIMITS } from "@/config/plans";
import { cacheDel, cacheKeys, withCache } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { notifyStoreSubscribersOfNewProduct } from "@/lib/notifications/push";
import { touchSellerPresence } from "@/modules/sellers/seller.service";
import {
  productInputBaseSchema,
  productInputSchema,
  type Product,
  type SellerProfile,
} from "@/types/domain";

export async function listSellerProducts(
  sellerId: string,
  options?: { onlyInStock?: boolean; bypassCache?: boolean }
): Promise<Product[]> {
  const fetcher = async () => {
    const db = getAdminDb();
    const snap = await db
      .collection("sellers")
      .doc(sellerId)
      .collection("products")
      .orderBy("createdAt", "desc")
      .get();

    return snap.docs.map((d) => d.data() as Product);
  };

  const allProducts = options?.bypassCache
    ? await fetcher()
    : await withCache(
        cacheKeys.sellerProducts(sellerId),
        CACHE_TTLS.SELLER_PRODUCTS_SECONDS,
        fetcher
      );

  if (options?.onlyInStock) {
    return allProducts.filter(
      (p) => p.inStock && (p.stockCount === null || p.stockCount > 0)
    );
  }

  return allProducts;
}

export async function createProduct(
  sellerId: string,
  rawInput: unknown
): Promise<Product> {
  const input = productInputSchema.parse(rawInput);
  const db = getAdminDb();

  const sellerSnap = await db.collection("sellers").doc(sellerId).get();
  if (!sellerSnap.exists) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Complete your storefront profile settings before adding products.",
      400
    );
  }

  const seller = sellerSnap.data() as SellerProfile;
  const isPro = isSellerProActive(seller);
  const maxProducts = isPro
    ? PLAN_LIMITS.PRO.maxProducts
    : PLAN_LIMITS.FREE.maxProducts;

  const existingSnap = await db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .get();
  if (existingSnap.size >= maxProducts) {
    throw new AppError(
      "FORBIDDEN",
      isPro
        ? `Studio Pro supports up to ${PLAN_LIMITS.PRO.maxProducts} products per store. Remove an existing product to add a new one.`
        : `Starter plan includes up to ${PLAN_LIMITS.FREE.maxProducts} products. Upgrade to Studio Pro for up to ${PLAN_LIMITS.PRO.maxProducts} products.`,
      403
    );
  }

  const rawImages =
    input.imageUrls !== undefined
      ? input.imageUrls.filter(Boolean)
      : input.imageUrl
        ? [input.imageUrl]
        : [];
  const rawVideos =
    input.videoUrls !== undefined
      ? input.videoUrls.filter(Boolean)
      : input.videoUrl
        ? [input.videoUrl]
        : [];

  if (!isPro) {
    if (rawVideos.length > 0) {
      throw new AppError(
        "FORBIDDEN",
        "Product videos are included in Studio Pro. Upgrade to add up to 5 photos or videos per product.",
        403
      );
    }
    if (rawImages.length > PLAN_LIMITS.FREE.maxMediaPerProduct) {
      throw new AppError(
        "FORBIDDEN",
        "Starter plan supports 1 photo per product. Upgrade to Studio Pro for up to 5 photos & videos.",
        403
      );
    }
  }

  const maxMedia = isPro
    ? PLAN_LIMITS.PRO.maxMediaPerProduct
    : PLAN_LIMITS.FREE.maxMediaPerProduct;
  const gallery = rawImages.slice(0, maxMedia);
  const videos = isPro
    ? rawVideos.slice(0, Math.max(0, maxMedia - gallery.length))
    : [];

  if (gallery.length + videos.length < 1) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Upload at least 1 product photo or video.",
      422
    );
  }

  const nowIso = new Date().toISOString();
  const id = randomUUID();
  const effectiveInStock =
    input.inStock && (input.stockCount === null || input.stockCount > 0);

  const cleanVariants =
    input.variants && input.variants.length > 0
      ? Array.from(new Set(input.variants.map((v) => v.trim()).filter(Boolean)))
      : undefined;

  const product: Product = {
    id,
    sellerId,
    title: input.title,
    description: input.description,
    priceInr: input.priceInr,
    imageUrl: gallery[0] || "",
    imageUrls: gallery,
    ...(videos[0] ? { videoUrl: videos[0], videoUrls: videos } : {}),
    productType: input.productType,
    ...(cleanVariants ? { variants: cleanVariants } : {}),
    inStock: effectiveInStock,
    stockCount: input.stockCount,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .doc(id)
    .set(product);

  await Promise.all([
    cacheDel(cacheKeys.sellerProducts(sellerId)),
    touchSellerPresence(sellerId),
  ]);

  if (effectiveInStock && isPro) {
    await notifyStoreSubscribersOfNewProduct({
      seller: {
        id: seller.id,
        businessName: seller.businessName,
        slug: seller.slug,
        logoUrl: seller.logoUrl,
      },
      product,
    }).catch(() => undefined);
  }

  return product;
}

export async function updateProduct(
  sellerId: string,
  productId: string,
  rawInput: unknown
): Promise<Product> {
  const input = productInputBaseSchema.partial().parse(rawInput);
  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(sellerId);
  const productRef = sellerRef.collection("products").doc(productId);

  const updated = await db.runTransaction(async (tx) => {
    const [sellerSnap, snap] = await Promise.all([
      tx.get(sellerRef),
      tx.get(productRef),
    ]);
    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Product not found in your catalog.", 404);
    }

    const seller = sellerSnap.exists
      ? (sellerSnap.data() as SellerProfile)
      : null;
    const isPro = isSellerProActive(seller);
    const existing = snap.data() as Product;
    const nextStockCount =
      input.stockCount !== undefined ? input.stockCount : existing.stockCount;
    const requestedInStock =
      input.inStock !== undefined ? input.inStock : existing.inStock;

    const effectiveInStock =
      requestedInStock && (nextStockCount === null || nextStockCount > 0);

    const existingImages =
      existing.imageUrls && existing.imageUrls.length > 0
        ? existing.imageUrls.filter(Boolean)
        : existing.imageUrl
          ? [existing.imageUrl]
          : [];
    const existingVideos =
      existing.videoUrls && existing.videoUrls.length > 0
        ? existing.videoUrls.filter(Boolean)
        : existing.videoUrl
          ? [existing.videoUrl]
          : [];

    const nextImages =
      input.imageUrls !== undefined
        ? input.imageUrls.filter(Boolean)
        : input.imageUrl !== undefined
          ? input.imageUrl
            ? [input.imageUrl]
            : []
          : existingImages;

    const nextVideos =
      input.videoUrls !== undefined
        ? input.videoUrls.filter(Boolean)
        : input.videoUrl !== undefined
          ? input.videoUrl
            ? [input.videoUrl]
            : []
          : existingVideos;

    const mediaChanged =
      input.imageUrls !== undefined ||
      input.imageUrl !== undefined ||
      input.videoUrls !== undefined ||
      input.videoUrl !== undefined;

    if (mediaChanged) {
      if (!isPro) {
        if (nextVideos.length > 0) {
          throw new AppError(
            "FORBIDDEN",
            "Product videos require Studio Pro. Upgrade to add up to 5 photos or videos per product.",
            403
          );
        }
        if (nextImages.length > PLAN_LIMITS.FREE.maxMediaPerProduct) {
          throw new AppError(
            "FORBIDDEN",
            "Starter plan supports 1 photo per product. Upgrade to Studio Pro for up to 5 photos & videos.",
            403
          );
        }
      }
      if (nextImages.length + nextVideos.length < 1) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Keep at least 1 product photo or video.",
          422
        );
      }
      if (nextImages.length + nextVideos.length > PLAN_LIMITS.PRO.maxMediaPerProduct) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Maximum 5 media items (photos + videos combined) allowed per product.",
          422
        );
      }
    }

    const merged: Product = {
      ...existing,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priceInr !== undefined ? { priceInr: input.priceInr } : {}),
      imageUrl: nextImages[0] || "",
      imageUrls: nextImages,
      videoUrl: nextVideos[0] || "",
      videoUrls: nextVideos,
      ...(input.productType !== undefined ? { productType: input.productType } : {}),
      ...(input.variants !== undefined
        ? {
            variants: Array.from(
              new Set(input.variants.map((v) => v.trim()).filter(Boolean))
            ),
          }
        : {}),
      stockCount: nextStockCount,
      inStock: effectiveInStock,
      updatedAt: new Date().toISOString(),
    };

    tx.set(productRef, merged);
    return merged;
  });

  await Promise.all([
    cacheDel(cacheKeys.sellerProducts(sellerId)),
    touchSellerPresence(sellerId),
  ]);

  return updated;
}

export async function deleteProduct(
  sellerId: string,
  productId: string
): Promise<void> {
  const db = getAdminDb();
  const productRef = db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .doc(productId);

  const snap = await productRef.get();
  if (!snap.exists) {
    throw new AppError("NOT_FOUND", "Product not found in your catalog.", 404);
  }

  await productRef.delete();
  await Promise.all([
    cacheDel(cacheKeys.sellerProducts(sellerId)),
    touchSellerPresence(sellerId),
  ]);
}

/**
 * 1-Tap Stock Toggle (used by both Seller Dashboard and Telegram `/stock` inline button).
 * If a finite-inventory item had reached `0` and the seller toggles it back ON,
 * sets `stockCount = 1` automatically so 1-of-1 restocks work in one tap.
 */
export async function toggleProductStock(
  sellerId: string,
  productId: string
): Promise<Product> {
  const db = getAdminDb();
  const productRef = db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .doc(productId);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(productRef);
    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Product not found.", 404);
    }

    const existing = snap.data() as Product;
    const turningOn = !existing.inStock;
    const nextStockCount =
      turningOn && existing.stockCount !== null && existing.stockCount <= 0
        ? 1
        : existing.stockCount;

    const merged: Product = {
      ...existing,
      inStock: turningOn,
      stockCount: nextStockCount,
      updatedAt: new Date().toISOString(),
    };

    tx.set(productRef, merged);
    return merged;
  });

  await cacheDel(cacheKeys.sellerProducts(sellerId));
  return updated;
}

/**
 * Atomically adjusts a product's finite inventory count by `delta` (e.g. -1, +1, +5)
 * directly from Telegram inline buttons, clamping at 0 and keeping `inStock` synchronized.
 */
export async function adjustProductStockDelta(
  sellerId: string,
  productId: string,
  delta: number
): Promise<Product> {
  const db = getAdminDb();
  const productRef = db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .doc(productId);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(productRef);
    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Product not found.", 404);
    }

    const existing = snap.data() as Product;
    const baseCount =
      existing.stockCount !== null
        ? existing.stockCount
        : existing.inStock
          ? 1
          : 0;
    const nextCount = Math.max(0, Math.min(100000, baseCount + delta));

    const merged: Product = {
      ...existing,
      stockCount: nextCount,
      inStock: nextCount > 0,
      updatedAt: new Date().toISOString(),
    };

    tx.set(productRef, merged);
    return merged;
  });

  await Promise.all([
    cacheDel(cacheKeys.sellerProducts(sellerId)),
    touchSellerPresence(sellerId),
  ]);
  return updated;
}

/**
 * Sets an exact inventory count (`0..100000` or `null` for Unlimited) directly from Telegram.
 */
export async function setExactProductStockCount(
  sellerId: string,
  productId: string,
  exactCount: number | null
): Promise<Product> {
  if (exactCount !== null && (!Number.isInteger(exactCount) || exactCount < 0 || exactCount > 100000)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Inventory count must be a whole number between 0 and 100000 (or 'unlimited').",
      422
    );
  }

  const db = getAdminDb();
  const productRef = db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .doc(productId);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(productRef);
    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Product not found.", 404);
    }

    const existing = snap.data() as Product;
    const merged: Product = {
      ...existing,
      stockCount: exactCount,
      inStock: exactCount === null ? true : exactCount > 0,
      updatedAt: new Date().toISOString(),
    };

    tx.set(productRef, merged);
    return merged;
  });

  await Promise.all([
    cacheDel(cacheKeys.sellerProducts(sellerId)),
    touchSellerPresence(sellerId),
  ]);
  return updated;
}
