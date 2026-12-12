import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";
import { capabilities, env } from "@/config/env";
import { listSellerProducts } from "@/modules/products/product.service";
import { listPublicQna } from "@/modules/qna/qna.service";
import { listSellerVerifiedReviews } from "@/modules/reviews/review.service";
import { resolveStorefrontBySlug } from "@/modules/sellers/seller.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}): Promise<Metadata> {
  const { slug, productId } = await params;
  if (!capabilities.hasFirebaseAdmin()) {
    return { title: "Product — Gloombook" };
  }

  try {
    const resolved = await resolveStorefrontBySlug(slug);
    if (resolved.status !== "ACTIVE") {
      return { title: "Product — Gloombook" };
    }
    const products = await listSellerProducts(resolved.seller.id);
    const product = products.find((p) => p.id === productId);
    if (!product) {
      return { title: `${resolved.seller.businessName} — Gloombook` };
    }

    const ogImage = product.imageUrl.startsWith("http")
      ? product.imageUrl
      : `${env.appUrl}${product.imageUrl}`;

    return {
      title: `${product.title} — ${resolved.seller.businessName}`,
      description: product.description.slice(0, 160),
      openGraph: {
        title: `${product.title} · ₹${product.priceInr}`,
        description: product.description.slice(0, 160),
        images: [{ url: ogImage }],
      },
    };
  } catch {
    return { title: "Product — Gloombook" };
  }
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  if (!capabilities.hasFirebaseAdmin()) {
    notFound();
  }

  const resolved = await resolveStorefrontBySlug(slug);
  if (resolved.status === "REDIRECT") {
    permanentRedirect(`/gloombook/${resolved.targetSlug}/${productId}`);
  }
  if (resolved.status === "NOT_FOUND") {
    notFound();
  }

  const { seller } = resolved;
  const [products, reviews, publicQna] = await Promise.all([
    listSellerProducts(seller.id),
    listSellerVerifiedReviews(seller.id),
    listPublicQna(seller.id),
  ]);

  const product = products.find((p) => p.id === productId);
  if (!product) {
    notFound();
  }

  return (
    <ProductDetailClient
      seller={seller}
      product={product}
      reviews={reviews.filter((r) => r.productId === product.id)}
      publicQna={publicQna.filter((q) => q.productId === product.id)}
    />
  );
}
