import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faQrcode,
  faStore,
} from "@fortawesome/free-solid-svg-icons";
import {
  faInstagram,
  faRedditAlien,
  faTelegram,
  faXTwitter,
} from "@fortawesome/free-brands-svg-icons";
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
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 sm:px-8">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 text-[#0F172A]"
          >
            <FontAwesomeIcon
              icon={faStore}
              className="h-4 w-4 text-[#0F172A] transition-transform duration-300 group-hover:scale-125"
            />
            <span className="font-display-brief text-xl font-bold">Gloombook</span>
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

      <div className="relative z-10 mx-auto max-w-5xl px-6 pt-10 sm:px-8 sm:pt-14">

        {/* Hero Section */}
        <header className="pb-4 text-center sm:pb-6">
          <h1 className="font-display-brief mx-auto max-w-3xl text-4xl font-bold text-[#0F172A] sm:text-6xl">
            Gloombook Seller Studio
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#475569] sm:text-lg">
            A focused workspace for independent sellers. Buyers pay your UPI directly
            while Telegram handles order alerts, payment confirmation, stock, and
            monthly income reports.
          </p>

          {/* Single primary CTA */}
          <div className="mt-7 flex justify-center">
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
        <div className="mx-auto max-w-6xl px-2">
          <HeroHorizontalFlowMarquee />
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-6 py-14 sm:px-8 sm:py-18">
        {/* Feature cards: compact headline-only promises. */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[20px] bg-[#062B2A] p-4 shadow-[0_16px_36px_-24px_rgba(15,23,42,0.38)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_42px_-22px_rgba(15,23,42,0.45)] sm:p-5">
            <div className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=85')" }} />
            <div className="absolute inset-0 bg-gradient-to-t from-[#041A1B]/90 via-[#041A1B]/25 to-[#041A1B]/10" />
            <div className="relative flex items-start justify-between"><FontAwesomeIcon icon={faQrcode} className="h-5 w-5 text-white" /><span className="font-mono-tabular text-[10px] font-medium tracking-[0.2em] text-white/65">01 / PAYMENTS</span></div>
            <h2 className="font-display-brief relative max-w-[15rem] text-2xl font-semibold leading-tight tracking-tight text-white">Direct UPI, straight to you.</h2>
          </article>
          <article className="group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[20px] bg-[#102A43] p-4 shadow-[0_16px_36px_-24px_rgba(15,23,42,0.38)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_42px_-22px_rgba(15,23,42,0.45)] sm:p-5">
            <div className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=85')" }} />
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

        {/* Open Clean Bottom Call-to-Action */}
        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-slate-200/80 pt-12 text-center sm:flex-row sm:text-left">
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
      <footer className="relative z-10 mt-16 border-t border-white/10 bg-[#050505] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-7 text-xs text-white/65 sm:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <span>Gloombook · Direct UPI Commerce</span>
            <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden="true" />
            <div className="flex items-center gap-2" aria-label="Social links">
              <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" aria-label="Instagram" className="footer-social-link"><FontAwesomeIcon icon={faInstagram} /></a>
              <a href="https://www.reddit.com/" target="_blank" rel="noreferrer" aria-label="Reddit" className="footer-social-link"><FontAwesomeIcon icon={faRedditAlien} /></a>
              <a href="https://x.com/" target="_blank" rel="noreferrer" aria-label="X" className="footer-social-link"><FontAwesomeIcon icon={faXTwitter} /></a>
              <a href="https://telegram.org/" target="_blank" rel="noreferrer" aria-label="Telegram" className="footer-social-link"><FontAwesomeIcon icon={faTelegram} /></a>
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
