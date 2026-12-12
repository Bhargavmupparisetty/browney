import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { ReviewFormClient } from "@/components/storefront/ReviewFormClient";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import { capabilities } from "@/config/env";
import { inspectReviewToken } from "@/modules/reviews/review.service";

export const dynamic = "force-dynamic";

export default async function VerifiedReviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const state = capabilities.hasFirebaseAdmin()
    ? await inspectReviewToken(token)
    : { valid: false, alreadyUsed: false };

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-white px-5 py-12 text-[#0F172A] sm:py-16">
      <TopAmbientAurora />
      <div className="animate-fade-up mx-auto max-w-lg overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-lg shadow-slate-900/[0.04] backdrop-blur-xs">
        <div className="border-b border-slate-200/80 bg-[#FAFAFC] px-6 py-6 sm:px-8">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            <span>Single-Use Verified Buyer Link</span>
          </div>
          <h1 className="font-display-brief mt-1.5 text-2xl font-bold text-[#0F172A] sm:text-3xl">
            {state.businessName
              ? `Review ${state.businessName}`
              : "Verified Buyer Review"}
          </h1>
        </div>

        <div className="p-6 sm:p-8">
          {state.valid ? (
            <ReviewFormClient
              reviewToken={token}
              businessName={state.businessName || "Storefront"}
              sellerSlug={state.sellerSlug || ""}
              productTitle={state.productTitle || "Order"}
              buyerName={state.buyerName || "Verified Buyer"}
            />
          ) : state.alreadyUsed ? (
            <div className="space-y-4 text-center">
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Review Already Submitted
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                This single-use Verified Buyer link has already been used for{" "}
                <strong>{state.productTitle}</strong>.
              </p>
              {state.sellerSlug && (
                <Link
                  href={`/gloombook/${state.sellerSlug}`}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B]"
                >
                  Visit {state.businessName} →
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Invalid or Unconfirmed Review Link
              </h2>
              <p className="text-sm leading-relaxed text-[#475569]">
                Verified Review links become active only after a seller confirms a UPI
                payment and can only be used once.
              </p>
              <Link
                href="/"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#F5F5F7] px-5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
              >
                Gloombook Home
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
