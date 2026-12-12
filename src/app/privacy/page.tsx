import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";

export const metadata = {
  title: "Privacy Policy — Gloombook",
  description:
    "How Gloombook collects, isolates, and protects seller and buyer information.",
};

export default function PrivacyPage() {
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
            <Lock className="h-3.5 w-3.5 text-[#0F172A]" />
            Privacy &amp; Data Protection
          </div>
          <h1 className="font-display-brief mt-3 text-3xl font-bold text-[#0F172A] sm:text-4xl">
            Gloombook Privacy Policy
          </h1>
          <p className="mt-2 text-xs text-[#64748B]">
            Last updated: December 2026
          </p>

          <div className="mt-7 space-y-6 text-sm leading-relaxed text-[#334155]">
            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                1. Information We Collect
              </h2>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong>Sellers:</strong> Google Sign-In profile (name, email,
                  avatar), optional private owner phone number, public storefront
                  settings, UPI ID/QR, optional Telegram chat link, and optional
                  internal Telegram phone verification (kept private with no
                  public badge).
                </li>
                <li>
                  <strong>Buyers:</strong> Name, email address, phone number,
                  shipping address (for deliverable orders), 12-digit UPI UTR
                  reference, and payment screenshot uploaded for seller
                  verification. Repeat checkout drafts are stored locally on
                  your browser device so reloads don&apos;t lose your progress.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                2. How Data Is Shared &amp; Isolated
              </h2>
              <p>
                Buyer order details and payment screenshots are accessible{" "}
                <strong>only</strong> to the specific seller you ordered from (to
                verify UPI receipt and fulfill delivery) and Gloombook
                infrastructure services needed to send order receipts and alerts.
                Public tracking links (<code>/order/...</code>) mask full street
                addresses, emails, and buyer phone numbers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                3. Security &amp; Retention
              </h2>
              <p>
                Payment screenshots are kept in private object storage with
                time-limited signed URLs, and database rules isolate private
                records by tenant owner. We do not sell user or buyer contact
                information to advertisers or third-party data brokers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                4. Data Requests &amp; Contact
              </h2>
              <p>
                To request correction or deletion of account or order records,
                write to{" "}
                <a
                  href="mailto:privacy@gloombook.com"
                  className="font-medium text-[#0F172A] underline"
                >
                  privacy@gloombook.com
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
