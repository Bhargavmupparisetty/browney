import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBolt,
  faBoxesStacked,
  faChartLine,
  faCircleCheck,
  faIndianRupeeSign,
  faLayerGroup,
  faLock,
  faQrcode,
  faShieldHalved,
  faStore,
} from "@fortawesome/free-solid-svg-icons";
import { faTelegram } from "@fortawesome/free-brands-svg-icons";
import {
  GoogleColorLogo,
  HeroHorizontalFlowMarquee,
  TopAmbientAurora,
} from "@/components/ui/BrandIcons";
import {
  LiveReceiptReviewScreenSvg,
  StorefrontQrScreenSvg,
  TelegramAnalyticsAndStockSvg,
  TelegramBotScreenSvg,
} from "@/components/ui/FlowScreenIllustrations";

export default function HomePage() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-white text-[#0F172A]">
      <TopAmbientAurora />

      <div className="mx-auto max-w-5xl px-6 py-7 sm:px-8 sm:py-10">
        {/* Top Nav — Slim Apple-Style Buttons */}
        <nav className="flex items-center justify-between pb-10 sm:pb-14">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 text-[#0F172A]"
          >
            <FontAwesomeIcon
              icon={faStore}
              className="h-4 w-4 text-[#0F172A] transition-transform duration-300 group-hover:scale-125"
            />
            <span className="font-display-brief text-xl font-bold">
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
            <Link
              href="/dashboard"
              className="group inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white shadow-2xs transition-all hover:bg-[#1E293B] active:scale-[0.99] sm:px-4"
            >
              <span>Seller Studio</span>
              <FontAwesomeIcon
                icon={faArrowRight}
                className="h-2.5 w-2.5 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5"
              />
            </Link>
          </div>
        </nav>

        {/* Hero Section */}
        <header className="pb-12 sm:pb-16">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/85 px-3.5 py-1 text-xs font-medium text-[#0F172A] shadow-2xs backdrop-blur-xs">
            <FontAwesomeIcon
              icon={faTelegram}
              className="h-3.5 w-3.5 text-[#229ED9]"
            />
            <span>Telegram-First Storefront OS</span>
            <span className="text-slate-300">·</span>
            <span className="text-emerald-700">0% UPI Commission</span>
          </div>

          <h1 className="font-display-brief max-w-3xl text-4xl font-bold text-[#0F172A] sm:text-6xl">
            Zero-commission storefronts, run effortlessly from Telegram.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#475569] sm:text-lg">
            Built for Indian Instagram sellers, thrift stores, artists, and creators.
            Buyers scan your direct UPI QR on a clean, high-trust storefront while you
            confirm orders, manage stock, and reply to questions in one tap on Telegram.
          </p>

          {/* Slim, Wide Apple-Style Rectangular CTA Buttons (h-10) */}
          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Link
              href="/dashboard"
              className="group inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-6 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99]"
            >
              <span>Create Your Storefront</span>
              <FontAwesomeIcon
                icon={faArrowRight}
                className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-1"
              />
            </Link>
            <Link
              href="/login"
              className="group inline-flex h-10 items-center justify-center gap-2.5 rounded-lg border border-slate-200/90 bg-white px-6 text-sm font-medium text-[#0F172A] shadow-2xs transition-all hover:border-slate-300 hover:bg-[#F8FAFC] active:scale-[0.99]"
            >
              <GoogleColorLogo className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
              <span>Continue with Google</span>
            </Link>
          </div>
        </header>
      </div>

      {/* Full-Width Horizontal Scrolling Live Details Marquee */}
      <section aria-label="Live Commerce Stream" className="border-y border-slate-200/70 bg-[#FAFAFC]/70 py-3.5">
        <div className="mx-auto max-w-6xl px-2">
          <HeroHorizontalFlowMarquee />
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-6 py-14 sm:px-8 sm:py-18">
        {/* Three Feature Cards — Open Icons (No Padding Box) Scaling Smoothly on Whole-Card Hover */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* Card 1 */}
          <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/[0.05]">
            <div>
              <div className="mb-4">
                <FontAwesomeIcon
                  icon={faQrcode}
                  className="h-6 w-6 origin-left text-emerald-600 transition-transform duration-300 ease-out group-hover:scale-125"
                />
              </div>
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Direct Zero-Fee UPI
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Keep 100% of every rupee. Buyers pay your own UPI QR directly with atomic
                12-digit UTR deduplication and 1-of-1 stock protection.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-4 text-[11px] font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-200/80">
                <FontAwesomeIcon
                  icon={faIndianRupeeSign}
                  className="h-2.5 w-2.5 text-emerald-600"
                />
                0% MDR Fee
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-200/80">
                <FontAwesomeIcon
                  icon={faLayerGroup}
                  className="h-2.5 w-2.5 text-slate-600"
                />
                1-of-1 Stock Lock
              </span>
            </div>
          </article>

          {/* Card 2 */}
          <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/[0.05]">
            <div>
              <div className="mb-4">
                <FontAwesomeIcon
                  icon={faTelegram}
                  className="h-6 w-6 origin-left text-[#229ED9] transition-transform duration-300 ease-out group-hover:scale-125"
                />
              </div>
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Telegram OS &amp; Auto-Analytics
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Confirm orders in 1 tap, adjust exact stock counts (<code>-1 / +1 / +5</code>),
                and receive your total monthly income report via Telegram DM at month-end.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-4 text-[11px] font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-200/80">
                <FontAwesomeIcon
                  icon={faChartLine}
                  className="h-2.5 w-2.5 text-emerald-600"
                />
                Month-End Income DM
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-200/80">
                <FontAwesomeIcon
                  icon={faBoxesStacked}
                  className="h-2.5 w-2.5 text-[#229ED9]"
                />
                Live Stock Count
              </span>
            </div>
          </article>

          {/* Card 3 */}
          <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:bg-white hover:shadow-xl hover:shadow-slate-900/[0.05]">
            <div>
              <div className="mb-4">
                <FontAwesomeIcon
                  icon={faShieldHalved}
                  className="h-6 w-6 origin-left text-indigo-600 transition-transform duration-300 ease-out group-hover:scale-125"
                />
              </div>
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Verified Buyer Proof
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Every confirmed payment mints a single-use review invitation. Sellers
                cannot edit or fabricate Verified Buyer reviews.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-4 text-[11px] font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-200/80">
                <FontAwesomeIcon
                  icon={faCircleCheck}
                  className="h-2.5 w-2.5 text-emerald-600"
                />
                Single-Use Token
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 ring-1 ring-slate-200/80">
                <FontAwesomeIcon
                  icon={faLock}
                  className="h-2.5 w-2.5 text-indigo-600"
                />
                Tenant Isolated
              </span>
            </div>
          </article>
        </section>

        {/* ===================================================================
            EXTENDED VISUAL SCREEN FLOW: HOW GLOOMBOOK WORKS (REAL SVG SCREENS)
            =================================================================== */}
        <section className="mt-20 border-t border-slate-200/80 pt-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
              End-to-End Visual Walkthrough
            </p>
            <h2 className="font-display-brief mt-2 text-3xl font-bold text-[#0F172A] sm:text-4xl">
              From buyer scan to verified receipt in seconds.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#475569]">
              See how every order moves across your storefront, your Telegram bot, and
              your buyer&apos;s live receipt—with zero payment gateway middleman.
            </p>
          </div>

          <div className="mt-14 space-y-20 sm:space-y-24">
            {/* Step 1 Real Screen Row — Open directly on white background */}
            <div className="group grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="flex items-center gap-2.5">
                  <FontAwesomeIcon
                    icon={faQrcode}
                    className="h-5 w-5 origin-left text-emerald-600 transition-transform duration-300 group-hover:scale-125"
                  />
                  <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
                    01 · BUYER STOREFRONT
                  </span>
                </div>
                <h3 className="font-display-brief text-2xl font-bold text-[#0F172A]">
                  Buyer fills delivery details &amp; scans your UPI QR
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  The moment a buyer enters their address and opens your QR screen,
                  Gloombook sends you a quiet wake-up ping so you&apos;re ready. They pay
                  your QR directly, paste the 12-digit UTR, and attach their screenshot.
                </p>
              </div>
              <div className="lg:col-span-7">
                <StorefrontQrScreenSvg />
              </div>
            </div>

            {/* Step 2 Real Screen Row — Open directly on white background */}
            <div className="group grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="order-2 lg:order-1 lg:col-span-7">
                <TelegramBotScreenSvg />
              </div>
              <div className="order-1 space-y-3 lg:order-2 lg:col-span-5">
                <div className="flex items-center gap-2.5">
                  <FontAwesomeIcon
                    icon={faTelegram}
                    className="h-5 w-5 origin-left text-[#229ED9] transition-transform duration-300 group-hover:scale-125"
                  />
                  <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
                    02 · SELLER TELEGRAM OS
                  </span>
                </div>
                <h3 className="font-display-brief text-2xl font-bold text-[#0F172A]">
                  Wake-up ping upgrades into a clean 1-tap photo card
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Inventory locks atomically so 1-of-1 pieces never double-sell. You check
                  your bank SMS against the 12-digit UTR and tap{" "}
                  <strong className="text-[#0F172A]">Confirm ₹1,450</strong> right inside
                  Telegram—no dashboard login required.
                </p>
              </div>
            </div>

            {/* Step 3 Real Screen Row — Open directly on white background */}
            <div className="group grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="flex items-center gap-2.5">
                  <FontAwesomeIcon
                    icon={faCircleCheck}
                    className="h-5 w-5 origin-left text-indigo-600 transition-transform duration-300 group-hover:scale-125"
                  />
                  <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
                    03 · LIVE RECEIPT &amp; PROOF
                  </span>
                </div>
                <h3 className="font-display-brief text-2xl font-bold text-[#0F172A]">
                  Buyer&apos;s receipt flips live &amp; unlocks a Verified Review
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  While the buyer is still watching their receipt screen, the status flips
                  live to Confirmed and emails a single-use Verified Buyer Review link
                  that builds permanent trust on your storefront.
                </p>
              </div>
              <div className="lg:col-span-7">
                <LiveReceiptReviewScreenSvg />
              </div>
            </div>

            {/* Step 4 Real Screen Row — Open directly on white background */}
            <div className="group grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="order-2 lg:order-1 lg:col-span-7">
                <TelegramAnalyticsAndStockSvg />
              </div>
              <div className="order-1 space-y-3 lg:order-2 lg:col-span-5">
                <div className="flex items-center gap-2.5">
                  <FontAwesomeIcon
                    icon={faChartLine}
                    className="h-5 w-5 origin-left text-emerald-600 transition-transform duration-300 group-hover:scale-125"
                  />
                  <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
                    04 · TELEGRAM ANALYTICS &amp; INVENTORY
                  </span>
                </div>
                <h3 className="font-display-brief text-2xl font-bold text-[#0F172A]">
                  Month-end income statements &amp; exact stock updates in Telegram
                </h3>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Check live analytics anytime with <strong className="text-[#0F172A]">/analytics</strong>,
                  receive your automatic <strong className="text-[#0F172A]">Month-End Total Income Statement</strong>{" "}
                  directly in your Telegram DM on the last day of every month, and update
                  exact product stock counts (<strong className="text-[#0F172A]">−1, +1, +5, or exact count</strong>)
                  without opening a browser.
                </p>
              </div>
            </div>
          </div>

          {/* Open Clean Bottom Call-to-Action */}
          <div className="mt-20 flex flex-col items-center justify-between gap-4 border-t border-slate-200/80 pt-12 text-center sm:flex-row sm:text-left">
            <div>
              <h3 className="font-display-brief text-2xl font-bold text-[#0F172A]">
                Ready to launch your zero-commission store?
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
        </section>

        {/* Clean Minimal Footer (Removed /gloombook/[your-business]) */}
        <footer className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 pt-6 text-xs text-[#64748B]">
          <span>Gloombook · Zero-Commission Direct UPI Commerce</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/terms" className="hover:text-[#0F172A]">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#0F172A]">
              Privacy
            </Link>
            <Link href="/login" className="hover:text-[#0F172A]">
              Sign In
            </Link>
            <Link href="/dashboard" className="hover:text-[#0F172A]">
              Seller Studio
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
