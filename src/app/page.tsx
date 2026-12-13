import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faCheck,
  faQrcode,
  faStore,
} from "@fortawesome/free-solid-svg-icons";
import { faInstagram, faTelegram } from "@fortawesome/free-brands-svg-icons";
import { AppDemoVideoPlayer } from "@/components/ui/AppDemoVideoPlayer";
import {
  GoogleColorLogo,
  HeroHorizontalFlowMarquee,
  TopAmbientAurora,
} from "@/components/ui/BrandIcons";
import { HeroWatercolorDiffusion } from "@/components/ui/HeroWatercolorDiffusion";
import { TopVisitedStudiosRow } from "@/components/ui/TopVisitedStudiosRow";
import { getTopVisitedStudiosForHomepage } from "@/modules/analytics/studio-visits.service";

export const revalidate = 300;

export default async function HomePage() {
  const leaderboard = await getTopVisitedStudiosForHomepage(10);

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-white text-[#0F172A]">
      <TopAmbientAurora />

      <HeroWatercolorDiffusion />

      {/* Full-width navigation rail */}
      <nav className="relative z-20 border-b border-slate-200/80 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-5 lg:px-8">
          <Link
            href="/"
            className="group inline-flex min-w-0 items-center gap-2 text-[#0F172A]"
          >
            <FontAwesomeIcon
              icon={faStore}
              className="h-4 w-4 shrink-0 text-[#0F172A] transition-transform duration-300 group-hover:scale-125"
            />
            <span className="font-display-brief truncate text-[clamp(1.05rem,4vw,1.25rem)] font-bold">
              Gloombook
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/login"
              className="group inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white/90 px-3 text-xs font-medium text-[#0F172A] shadow-2xs backdrop-blur-xs transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] sm:px-4"
            >
              <GoogleColorLogo className="h-3.5 w-3.5 shrink-0 transition-transform duration-300 group-hover:scale-110" />
              <span>Sign In</span>
            </Link>
          </div>
        </div>
      </nav>

      <div className="relative z-10 mx-auto max-w-[1360px] px-4 pt-6 sm:px-6 sm:pt-12 lg:px-8">

        {/* Hero Section */}
        <header className="pb-3 text-center sm:pb-6">
          <h1 className="font-display-brief mx-auto max-w-3xl text-3xl font-bold text-[#0F172A] sm:text-6xl">
            Gloombook Seller Studio
          </h1>
          <p className="mx-auto mt-3.5 max-w-2xl text-sm leading-relaxed text-[#475569] sm:mt-5 sm:text-lg">
            A focused workspace for independent sellers. Buyers pay your UPI directly
            while Telegram handles order alerts, payment confirmation, stock, and
            monthly income reports.
          </p>

          {/* Single primary CTA */}
          <div className="mt-5 flex justify-center sm:mt-7">
            <Link
              href="/login"
              className="group inline-flex h-10 items-center justify-center gap-2.5 rounded-lg border border-slate-300/90 bg-white px-6 text-sm font-medium text-[#0F172A] shadow-[0_5px_18px_-10px_rgba(15,23,42,0.4)] transition-all hover:border-slate-400 hover:bg-slate-50 hover:shadow-sm active:scale-[0.99]"
            >
              <GoogleColorLogo className="h-4 w-4" />
              <span>Sign up with Google</span>
            </Link>
          </div>
        </header>

        {/* Hero product film — the product story starts immediately below the promise. */}
        <AppDemoVideoPlayer />
      </div>

      {/* Full-Width Horizontal Scrolling Live Details Marquee */}
      <section aria-label="Live Commerce Stream" className="mt-12 border-y border-[#262626] bg-[#050505] py-3.5 sm:mt-16">
        <div className="mx-auto max-w-[1440px] px-2">
          <HeroHorizontalFlowMarquee />
        </div>
      </section>

      <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        {/* Feature cards: compact headline-only promises. */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[20px] bg-[#062B2A] p-4 shadow-[0_16px_36px_-24px_rgba(15,23,42,0.38)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_42px_-22px_rgba(15,23,42,0.45)] sm:p-5">
            <div className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105" style={{ backgroundImage: "url('/images/home-upi-card.svg')" }} />
            <div className="absolute inset-0 bg-gradient-to-t from-[#041A1B]/90 via-[#041A1B]/25 to-[#041A1B]/10" />
            <div className="relative flex items-start justify-between"><FontAwesomeIcon icon={faQrcode} className="h-5 w-5 text-white" /><span className="font-mono-tabular text-[10px] font-medium tracking-[0.2em] text-white/65">01 / PAYMENTS</span></div>
            <h2 className="font-display-brief relative max-w-[15rem] text-2xl font-semibold leading-tight tracking-tight text-white">Direct UPI, straight to you.</h2>
          </article>
          <article className="group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[20px] bg-[#102A43] p-4 shadow-[0_16px_36px_-24px_rgba(15,23,42,0.38)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_42px_-22px_rgba(15,23,42,0.45)] sm:p-5">
            <div className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105" style={{ backgroundImage: "url('/images/home-telegram-card.svg')" }} />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071D32]/90 via-[#071D32]/25 to-[#071D32]/10" />
            <div className="relative flex items-start justify-between"><FontAwesomeIcon icon={faTelegram} className="h-5 w-5 text-white" /><span className="font-mono-tabular text-[10px] font-medium tracking-[0.2em] text-white/65">02 / OPERATIONS</span></div>
            <h2 className="font-display-brief relative max-w-[15rem] text-2xl font-semibold leading-tight tracking-tight text-white">Your studio, managed in Telegram.</h2>
          </article>
        </section>

        {/* ===================================================================
            BOTTOM ROW: LAST MONTH'S TOP 10 VISITED STUDIOS
            =================================================================== */}
        <TopVisitedStudiosRow
          periodLabel={leaderboard.periodLabel}
          isLastMonthData={leaderboard.isLastMonthData}
          studios={leaderboard.studios}
        />

        {/* ===================================================================
            PRICING PLANS: STARTER (FREE) vs STUDIO PRO
            =================================================================== */}
        <section
          id="pricing"
          aria-labelledby="pricing-heading"
          className="mt-10 border-t border-slate-200/80 pt-10 sm:mt-12 sm:pt-12"
        >
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-emerald-700 uppercase">
              Studio Membership · 0% Commission
            </p>
            <h2
              id="pricing-heading"
              className="font-display-brief mt-2.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl"
            >
              Keep 100% of every UPI sale.
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-[#475569] sm:text-[15px]">
              Launch free forever with direct UPI checkout, Smart UTR OCR, and
              accounting exports. Step up to Studio Pro anytime via one-time
              Razorpay QR — never auto-debited.
            </p>
          </div>

          <div className="mx-auto mt-9 grid max-w-[840px] grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:gap-7">
            {/* Tier 1: Starter (Free) */}
            <article className="flex flex-col justify-between rounded-[26px] border border-slate-200/90 bg-[#FAFAFC] p-7 shadow-[0_18px_44px_-24px_rgba(15,23,42,0.22)] sm:p-8">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold tracking-[0.16em] text-[#475569] uppercase">
                    Starter
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#334155] uppercase">
                    Free Forever
                  </span>
                </div>

                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-display-brief text-2xl font-semibold text-[#64748B]">
                    ₹
                  </span>
                  <span className="font-display-brief text-5xl font-bold tracking-tight text-[#0F172A]">
                    0
                  </span>
                  <span className="ml-1.5 text-xs font-medium text-[#64748B]">
                    forever · 0% fee
                  </span>
                </div>

                <p className="mt-2.5 text-[13px] leading-relaxed text-[#475569]">
                  Every essential tool to publish your catalog and verify direct
                  UPI orders.
                </p>

                <div className="mt-6 border-t border-slate-100 pt-5">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#64748B] uppercase">
                    Included Free
                  </p>
                  <ul className="mt-3.5 space-y-2.5 text-[13px] leading-snug text-[#334155]">
                    {[
                      "Direct UPI QR & ID checkout (0% commission)",
                      "Smart OCR auto-extraction for 12-digit UTRs",
                      "Up to 20 active products · 1 photo per item",
                      "2 signature storefront themes (Minimal & Curio)",
                      "1 Telegram chat for 1-tap order Confirm / Reject",
                      "PDF, Excel (.xlsx) & CSV accounting exports",
                      "Verified Buyer Reviews, Q&A & live receipts",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <FontAwesomeIcon
                          icon={faCheck}
                          className="mt-1 h-3 w-3 shrink-0 text-[#0F172A]"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-8">
                <Link
                  href="/login"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1E293B] px-5 text-xs font-semibold tracking-wide text-white shadow-[0_12px_26px_-12px_rgba(15,23,42,0.55)] transition hover:bg-[#0F172A] active:scale-[0.99]"
                >
                  Start Free Studio
                </Link>
              </div>
            </article>

            {/* Tier 2: Studio Pro (Full-card live watercolor diffusion) */}
            <article className="relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-slate-200/90 bg-white p-7 text-[#0F172A] shadow-[0_24px_60px_-24px_rgba(14,165,233,0.32),0_18px_44px_-24px_rgba(15,23,42,0.18)] sm:p-8">
              <HeroWatercolorDiffusion variant="card" />

              <div className="relative z-10">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold tracking-[0.16em] text-[#0F172A] uppercase">
                    Studio Pro
                  </span>
                  <span className="rounded-full border border-slate-900/12 bg-white/85 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#0F172A] uppercase backdrop-blur-xs">
                    Save 25% · 6 Months
                  </span>
                </div>

                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-display-brief text-2xl font-semibold text-[#475569]">
                    ₹
                  </span>
                  <span className="font-display-brief text-5xl font-bold tracking-tight text-[#0F172A]">
                    149
                  </span>
                  <span className="ml-1.5 text-xs font-medium text-[#475569]">
                    / month
                  </span>
                </div>

                <p className="mt-2 text-xs font-medium text-[#334155]">
                  ₹894 for 6 months · or{" "}
                  <span className="font-semibold text-[#0F172A] underline decoration-slate-400/60 underline-offset-4">
                    ₹199 / month
                  </span>{" "}
                  billed monthly
                </p>
                <p className="mt-1 text-[11.5px] text-[#475569]">
                  Pay via Razorpay QR · Friendly Email &amp; Telegram renewal ping
                </p>

                <div className="mt-6 border-t border-slate-900/10 pt-5">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#475569] uppercase">
                    Everything in Starter, Plus
                  </p>
                  <ul className="mt-3.5 space-y-2.5 text-[13px] leading-snug text-[#1E293B]">
                    {[
                      "Unlimited products in your studio catalog",
                      "Up to 5 media files per product — mix photos & videos (25 MB/video)",
                      "All 9 distinct architectural themes (Street Drop, Atelier, Zine & more)",
                      "Daily Telegram sales trend graphs & Live Buyer-at-QR alerts",
                      "Interactive Visit Studio map tile & Logo-branded QR card",
                      "Customer CRM directory, Push drop alerts & Order undo",
                      "Automated month-end revenue digest on Telegram",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <FontAwesomeIcon
                          icon={faCheck}
                          className="mt-1 h-3 w-3 shrink-0 text-[#0F172A]"
                        />
                        <span className="font-medium">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="relative z-10 mt-8">
                <Link
                  href="/dashboard?upgrade=pro"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-xs font-semibold tracking-wide text-white shadow-sm transition hover:bg-[#1E293B]"
                >
                  <span>Upgrade to Studio Pro</span>
                  <FontAwesomeIcon icon={faArrowRight} className="h-3 w-3" />
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* Open Clean Bottom Call-to-Action */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200/80 pt-10 text-center sm:mt-12 sm:flex-row sm:pt-12 sm:text-left">
          <div>
            <h3 className="font-display-brief text-2xl font-bold text-[#0F172A]">
              Ready to launch your studio?
            </h3>
            <p className="mt-1 text-sm text-[#475569]">
              Sign in with Google, upload your UPI QR, and connect Telegram in two minutes.
            </p>
          </div>
          <Link
            href="/login"
            className="group inline-flex h-10 shrink-0 items-center gap-2.5 rounded-lg bg-[#0F172A] px-6 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99]"
          >
            <GoogleColorLogo className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
            <span>Get Started Free</span>
          </Link>
        </div>

      </div>

      {/* Previous compact footer rail, with the requested social contact icons. */}
      <footer className="relative z-10 mt-8 border-t border-white/10 bg-[#050505] text-white sm:mt-10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-5 px-4 py-7 text-xs text-white/65 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <span>Gloombook · Direct UPI Commerce</span>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden="true" />
            <div className="flex items-center gap-2" aria-label="Contact links">
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="footer-social-link"
              >
                <FontAwesomeIcon icon={faInstagram} />
              </a>
              <a
                href={`https://t.me/${(process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "gloombook_orders_bot").replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                aria-label="Gloombook Telegram Bot"
                title="Gloombook Seller Studio Bot"
                className="footer-social-link"
              >
                <FontAwesomeIcon icon={faTelegram} />
              </a>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/terms" className="transition-colors hover:text-white">Terms</Link>
            <Link href="/privacy" className="transition-colors hover:text-white">Privacy</Link>
            <Link href="/login" className="transition-colors hover:text-white">Sign In</Link>
            <Link href="/dashboard" className="transition-colors hover:text-white">Seller Studio</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
