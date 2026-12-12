import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { StorefrontClient } from "@/components/storefront/StorefrontClient";
import { capabilities, env } from "@/config/env";
import { listSellerProducts } from "@/modules/products/product.service";
import { listPublicQna } from "@/modules/qna/qna.service";
import { listSellerVerifiedReviews } from "@/modules/reviews/review.service";
import { resolveStorefrontBySlug } from "@/modules/sellers/seller.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!capabilities.hasFirebaseAdmin()) {
    return { title: `${slug} — Gloombook` };
  }

  try {
    const resolved = await resolveStorefrontBySlug(slug);
    if (resolved.status !== "ACTIVE") {
      return { title: "Storefront — Gloombook" };
    }
    const description =
      resolved.seller.bio ||
      `Explore products & verified buyer reviews from ${resolved.seller.businessName} on Gloombook.`;
    const ogImage = resolved.seller.logoUrl
      ? resolved.seller.logoUrl.startsWith("http")
        ? resolved.seller.logoUrl
        : `${env.appUrl}${resolved.seller.logoUrl}`
      : undefined;

    return {
      title: `${resolved.seller.businessName} — Gloombook`,
      description,
      openGraph: {
        title: `${resolved.seller.businessName} — Gloombook`,
        description,
        type: "website",
        ...(ogImage ? { images: [{ url: ogImage }] } : {}),
      },
      twitter: {
        card: ogImage ? "summary_large_image" : "summary",
        title: `${resolved.seller.businessName} — Gloombook`,
        description,
        ...(ogImage ? { images: [ogImage] } : {}),
      },
    };
  } catch {
    return { title: "Gloombook Storefront" };
  }
}

export default async function PublicStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!capabilities.hasFirebaseAdmin()) {
    return (
      <main className="mx-auto max-w-xl px-6 py-20 text-center">
        <p className="text-xs font-medium text-[#64748B]">Setup Pending</p>
        <h1 className="font-display-brief mt-2 text-3xl font-bold text-[#0F172A]">
          Firebase Backend Not Configured Yet
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#475569]">
          Add <code>FIREBASE_PROJECT_ID</code>, <code>FIREBASE_CLIENT_EMAIL</code>,
          and <code>FIREBASE_PRIVATE_KEY</code> to <code>.env.local</code> to serve live
          storefronts.
        </p>
      </main>
    );
  }

  const resolved = await resolveStorefrontBySlug(slug);

  if (resolved.status === "REDIRECT") {
    permanentRedirect(`/gloombook/${resolved.targetSlug}`);
  }

  if (resolved.status === "NOT_FOUND") {
    notFound();
  }

  const { seller } = resolved;
  const [products, publicQna, reviews] = await Promise.all([
    listSellerProducts(seller.id).catch(() => []),
    listPublicQna(seller.id).catch(() => []),
    listSellerVerifiedReviews(seller.id).catch(() => []),
  ]);

  return (
    <StorefrontClient
      seller={seller}
      products={products}
      publicQna={publicQna}
      reviews={reviews}
    />
  );
}
