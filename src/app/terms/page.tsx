import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";

export const metadata = {
  title: "Terms of Service — Gloombook",
  description:
    "Platform Terms of Service, zero-custody direct UPI disclosure, and seller responsibilities for Gloombook.",
};

export default function TermsPage() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-white px-5 py-10 text-[#0F172A] sm:px-8 sm:py-14">
      <TopAmbientAurora />

      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Gloombook
        </Link>

        <article className="mt-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-10">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-[#475569]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Terms of Service &amp; Platform Role
          </div>
          <h1 className="font-display-brief mt-3 text-3xl font-bold text-[#0F172A] sm:text-4xl">
            Gloombook Terms of Service
          </h1>
          <p className="mt-2 text-xs text-[#64748B]">
            Last updated: December 2026
          </p>

          <div className="mt-7 space-y-6 text-sm leading-relaxed text-[#334155]">
            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                1. Software-Only Platform (No Payment Custody)
              </h2>
              <p>
                Gloombook provides storefront, catalog, order-logging, and
                notification software tools for independent sellers. Gloombook is{" "}
                <strong>not</strong> a bank, payment gateway, payment aggregator,
                marketplace merchant-of-record, or escrow service. All UPI
                payments go directly from the buyer&apos;s UPI app to the
                seller&apos;s chosen UPI ID or QR code. Gloombook does not hold,
                split, settle, or reverse funds and cannot directly issue
                refunds.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                2. Seller Responsibilities &amp; Legal Compliance
              </h2>
              <p>Each independent seller is solely responsible for:</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Product authenticity, pricing, accurate descriptions, safe
                  packaging, timely dispatch or pickup availability, and
                  customer service.
                </li>
                <li>
                  Handling cancellations, returns, replacements, and direct UPI
                  refunds fairly with their buyers.
                </li>
                <li>
                  Complying with all applicable Indian laws, tax/GST
                  requirements, invoicing, consumer disclosures, and
                  category-specific permits (such as FSSAI for food items).
                </li>
                <li>
                  Using an appropriate merchant/business UPI QR for commercial
                  sales and verifying bank credits before confirming orders.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                3. Prohibited Items &amp; Store Takedowns
              </h2>
              <p>
                Sellers must not list illegal goods, counterfeit/pirated items,
                weapons, tobacco, alcohol, prescription drugs, adult material,
                stolen property, or misleading/fraudulent schemes. Gloombook
                reserves the right to suspend or permanently remove any
                storefront slug upon fraud reports, legal notices, or policy
                violations.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                4. Reporting &amp; Grievance Redressal
              </h2>
              <p>
                Every public storefront displays a <strong>Report Store</strong>{" "}
                option at the bottom of the page so buyers can immediately flag
                non-delivery, counterfeit goods, or suspected fraud. For urgent
                takedown or grievance requests, contact{" "}
                <a
                  href="mailto:grievance@gloombook.com"
                  className="font-medium text-[#0F172A] underline"
                >
                  grievance@gloombook.com
                </a>
                .
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
