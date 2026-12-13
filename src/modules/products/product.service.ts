import { randomUUID } from "crypto";
import { CACHE_TTLS } from "@/config/constants";
import { cacheDel, cacheKeys, withCache } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { notifyStoreSubscribersOfNewProduct } from "@/lib/notifications/push";
import { touchSellerPresence } from "@/modules/sellers/seller.service";
import { productInputSchema, type Product, type SellerProfile } from "@/types/domain";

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

  const nowIso = new Date().toISOString();
  const id = randomUUID();
  const effectiveInStock =
    input.inStock && (input.stockCount === null || input.stockCount > 0);
  const gallery =
    input.imageUrls && input.imageUrls.length > 0
      ? input.imageUrls.slice(0, 3)
      : [input.imageUrl];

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
    imageUrl: gallery[0]!,
    imageUrls: gallery,
    ...(input.videoUrl ? { videoUrl: input.videoUrl } : {}),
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

  if (effectiveInStock) {
    const seller = sellerSnap.data() as SellerProfile;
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
  const input = productInputSchema.partial().parse(rawInput);
  const db = getAdminDb();
  const productRef = db
    .collection("sellers")
    .doc(sellerId)
    .collection("products")
    .doc(productId);

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(productRef);
    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Product not found in your catalog.", 404);
    }

    const existing = snap.data() as Product;
    const nextStockCount =
      input.stockCount !== undefined ? input.stockCount : existing.stockCount;
    const requestedInStock =
      input.inStock !== undefined ? input.inStock : existing.inStock;

    const effectiveInStock =
      requestedInStock && (nextStockCount === null || nextStockCount > 0);

    const nextGallery =
      input.imageUrls && input.imageUrls.length > 0
        ? input.imageUrls.slice(0, 3)
        : input.imageUrl !== undefined
          ? [input.imageUrl]
          : existing.imageUrls && existing.imageUrls.length > 0
            ? existing.imageUrls
            : [existing.imageUrl];

    const merged: Product = {
      ...existing,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priceInr !== undefined ? { priceInr: input.priceInr } : {}),
      ...(input.imageUrls !== undefined || input.imageUrl !== undefined
        ? {
            imageUrl: input.imageUrl ?? nextGallery[0]!,
            imageUrls: nextGallery,
          }
        : {}),
      ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl } : {}),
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
