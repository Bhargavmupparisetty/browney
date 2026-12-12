"use client";

import type { ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBoxesStacked,
  faChartLine,
  faChevronLeft,
  faChevronRight,
  faCircleCheck,
  faComments,
  faCopy,
  faDownload,
  faEllipsisVertical,
  faLayerGroup,
  faLock,
  faPen,
  faQrcode,
  faRotateRight,
  faShieldHalved,
  faStar,
  faSun,
  faTrophy,
  faTruckFast,
} from "@fortawesome/free-solid-svg-icons";
import { faTelegram } from "@fortawesome/free-brands-svg-icons";

/**
 * Authentic macOS Browser Window Chrome wrapping real rendered Gloombook UI.
 */
function BrowserWindowFrame({
  url,
  children,
}: {
  url: string;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="select-none overflow-hidden rounded-xl border border-slate-200/95 bg-white shadow-xl shadow-slate-900/[0.07] ring-1 ring-slate-900/[0.03] transition-transform duration-500 group-hover:scale-[1.01]"
    >
      {/* Realistic Browser Title & Address Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/90 bg-[#F3F4F6] px-3.5 py-2">
        {/* macOS Traffic Lights + Back/Forward */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57] ring-1 ring-black/10" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E] ring-1 ring-black/10" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28C840] ring-1 ring-black/10" />
          </div>
          <div className="hidden items-center gap-1.5 text-slate-400 sm:flex">
            <FontAwesomeIcon icon={faChevronLeft} className="h-2.5 w-2.5" />
            <FontAwesomeIcon icon={faChevronRight} className="h-2.5 w-2.5 opacity-50" />
          </div>
        </div>

        {/* URL Pill */}
        <div className="flex max-w-xs flex-1 items-center justify-between rounded-md border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] text-slate-600 shadow-2xs">
          <span className="flex items-center gap-1.5 truncate">
            <FontAwesomeIcon icon={faLock} className="h-2.5 w-2.5 text-emerald-600" />
            <span className="font-mono-tabular truncate text-[10.5px] text-slate-700">
              {url}
            </span>
          </span>
          <FontAwesomeIcon icon={faRotateRight} className="ml-2 h-2.5 w-2.5 shrink-0 text-slate-400" />
        </div>

        <div className="w-8 sm:w-12" />
      </div>

      {/* Actual Rendered Web Viewport */}
      <div className="bg-white">{children}</div>
    </div>
  );
}

/**
 * Authentic Telegram Desktop / Mobile Chat Window Chrome wrapping real Telegram Bot Cards.
 */
function TelegramWindowFrame({
  subtitle,
  children,
}: {
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="select-none overflow-hidden rounded-xl border border-slate-200/95 bg-white shadow-xl shadow-slate-900/[0.07] ring-1 ring-slate-900/[0.03] transition-transform duration-500 group-hover:scale-[1.01]"
    >
      {/* Telegram Chat Top Bar */}
      <div className="flex items-center justify-between border-b border-slate-200/90 bg-white px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#229ED9] text-white shadow-2xs">
            <FontAwesomeIcon icon={faTelegram} className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-[#0F172A]">
                Gloombook Seller OS
              </span>
              <span className="rounded bg-sky-50 px-1.5 py-0.2 text-[9px] font-semibold text-[#229ED9] ring-1 ring-sky-500/20">
                BOT
              </span>
            </div>
            <p className="text-[10.5px] text-[#229ED9]">{subtitle}</p>
          </div>
        </div>
        <FontAwesomeIcon icon={faEllipsisVertical} className="h-3.5 w-3.5 text-slate-400" />
      </div>

      {/* Telegram Chat Wallpaper Canvas */}
      <div
        className="space-y-3 bg-[#E7EBF0] p-3.5 sm:p-4"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15, 23, 42, 0.04) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Crisp Vector QR Code rendered inside the real HTML Checkout Modal.
 */
function RealisticQrMatrix() {
  return (
    <svg viewBox="0 0 100 100" className="h-24 w-24 text-[#0F172A]">
      <rect width="100" height="100" rx="6" fill="#FFFFFF" />
      {/* 3 Corner Finder Squares */}
      <rect x="8" y="8" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
      <rect x="14" y="14" width="12" height="12" rx="1.5" fill="currentColor" />
      <rect x="68" y="8" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
      <rect x="74" y="14" width="12" height="12" rx="1.5" fill="currentColor" />
      <rect x="8" y="68" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
      <rect x="14" y="74" width="12" height="12" rx="1.5" fill="currentColor" />
      {/* High-density QR modules */}
      <rect x="38" y="8" width="6" height="6" fill="currentColor" />
      <rect x="50" y="8" width="10" height="6" fill="currentColor" />
      <rect x="38" y="20" width="12" height="6" fill="currentColor" />
      <rect x="56" y="20" width="6" height="12" fill="currentColor" />
      <rect x="8" y="38" width="12" height="6" fill="currentColor" />
      <rect x="26" y="38" width="6" height="12" fill="currentColor" />
      <rect x="8" y="50" width="6" height="10" fill="currentColor" />
      <rect x="38" y="38" width="24" height="24" rx="5" fill="#0F172A" />
      <text x="50" y="54" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="monospace">
        ₹
      </text>
      <rect x="68" y="38" width="10" height="6" fill="currentColor" />
      <rect x="84" y="38" width="8" height="12" fill="currentColor" />
      <rect x="68" y="50" width="6" height="14" fill="currentColor" />
      <rect x="38" y="68" width="10" height="6" fill="currentColor" />
      <rect x="54" y="68" width="12" height="6" fill="currentColor" />
      <rect x="72" y="68" width="20" height="6" fill="currentColor" />
      <rect x="38" y="80" width="6" height="12" fill="currentColor" />
      <rect x="50" y="80" width="16" height="6" fill="currentColor" />
      <rect x="72" y="80" width="8" height="12" fill="currentColor" />
      <rect x="86" y="80" width="6" height="12" fill="currentColor" />
    </svg>
  );
}

/**
 * SCREEN 01: Real Rendered Browser Screen of `/gloombook/bombay-archive` + Step 2 Direct UPI QR Modal.
 */
export function StorefrontQrScreenSvg() {
  return (
    <BrowserWindowFrame url="gloombook.app/gloombook/bombay-archive">
      <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-12 sm:divide-x sm:divide-y-0">
        {/* Left: Real Storefront Surface */}
        <div className="p-4 sm:col-span-6 sm:p-5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#F8FAFC] px-2.5 py-0.5 text-[10px] font-medium text-[#0F172A]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Seller active 4m ago
          </div>

          <h4 className="font-display-brief mt-2 text-lg font-bold text-[#0F172A]">
            Bombay Archive Studio
          </h4>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569]">
            Small-batch handloom overshirts &amp; 925 silver.
          </p>

          {/* Real Product Card inside Storefront */}
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200/85 bg-white shadow-2xs">
            {/* Realistic Woven Indigo Fabric Preview Header */}
            <div className="relative flex h-24 items-end justify-between bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 p-2.5">
              <div className="flex gap-1">
                <span className="inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-0.5 text-[9.5px] font-medium text-[#0F172A]">
                  <FontAwesomeIcon icon={faTruckFast} className="h-2.5 w-2.5 text-sky-600" />
                  Courier
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#0F172A]/90 px-2 py-0.5 text-[9.5px] font-medium text-white ring-1 ring-white/15">
                  <FontAwesomeIcon icon={faLayerGroup} className="h-2.5 w-2.5 text-emerald-400" />
                  1 of 1
                </span>
              </div>
              <span className="font-mono-tabular rounded-md bg-white/95 px-2 py-0.5 text-[10.5px] font-bold text-[#0F172A]">
                ₹1,450
              </span>
            </div>

            <div className="p-3">
              <p className="font-display-brief text-xs font-bold text-[#0F172A]">
                Handloom Indigo Overshirt
              </p>
              <div className="mt-2 flex flex-wrap gap-1 text-[9.5px] font-medium text-[#475569]">
                <span className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-1.5 py-0.5 ring-1 ring-slate-200/70">
                  <FontAwesomeIcon icon={faQrcode} className="h-2 w-2 text-emerald-600" />
                  0% Fee UPI
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-1.5 py-0.5 ring-1 ring-slate-200/70">
                  <FontAwesomeIcon icon={faShieldHalved} className="h-2 w-2 text-indigo-600" />
                  UTR Receipt
                </span>
              </div>

              <div className="mt-2.5 space-y-1.5">
                <div className="flex h-7 items-center justify-center gap-1.5 rounded-md bg-[#0F172A] text-[10.5px] font-medium text-white">
                  <span>Buy Now · ₹1,450</span>
                  <FontAwesomeIcon icon={faArrowRight} className="h-2.5 w-2.5" />
                </div>
                <div className="flex h-6 items-center justify-center gap-1.5 rounded-md bg-[#F5F5F7] text-[10px] font-medium text-[#0F172A]">
                  <FontAwesomeIcon icon={faComments} className="h-2.5 w-2.5 text-[#475569]" />
                  <span>Ask a Question</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Real Rendered Step 2 Direct UPI Checkout Modal */}
        <div className="bg-[#FAFAFC] p-4 sm:col-span-6 sm:p-5">
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <p className="text-[9.5px] font-medium text-[#64748B]">
                  Step 2 of 2 · Direct UPI Checkout
                </p>
                <p className="font-display-brief text-xs font-bold text-[#0F172A]">
                  Scan &amp; Pay Exact Amount
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-bold text-[#0F172A]">
                ₹1,450
              </span>
            </div>

            <div className="my-2.5 flex flex-col items-center rounded-lg border border-slate-200/70 bg-[#FAFAFC] py-2.5">
              <RealisticQrMatrix />
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[9.5px] font-medium text-[#0F172A] ring-1 ring-slate-200">
                  <FontAwesomeIcon icon={faDownload} className="h-2.5 w-2.5" />
                  Save QR
                </span>
                <span className="font-mono-tabular inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[9.5px] text-[#0F172A] ring-1 ring-slate-200">
                  <FontAwesomeIcon icon={faCopy} className="h-2.5 w-2.5 text-slate-500" />
                  bombay@okaxis
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-[9.5px] font-medium text-[#475569]">
                  <span>12-Digit UPI UTR</span>
                  <span className="font-mono-tabular text-emerald-700">12/12 ✓</span>
                </div>
                <div className="font-mono-tabular mt-0.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium tracking-wider text-[#0F172A]">
                  434512987654
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[10px] font-medium text-[#0F172A]">
                <span className="truncate">GPay_Screenshot_1450.png</span>
                <span className="text-emerald-700">Attached ✓</span>
              </div>

              <div className="flex h-8 items-center justify-center rounded-lg bg-[#0F172A] text-[11px] font-medium text-white shadow-2xs">
                I&apos;ve Paid — Submit Order
              </div>
            </div>
          </div>
        </div>
      </div>
    </BrowserWindowFrame>
  );
}

/**
 * SCREEN 02: Real Rendered Telegram App Window showing 1-Tap Photo Order Verification.
 */
export function TelegramBotScreenSvg() {
  return (
    <TelegramWindowFrame subtitle="bot · Instant Order & Stock Alerts">
      <div className="max-w-md">
        {/* Telegram Photo Message Bubble */}
        <div className="overflow-hidden rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white shadow-xs">
          {/* Simulated Attached GPay UPI Payment Screenshot Header */}
          <div className="border-b border-slate-100 bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/70 p-3">
            <div className="flex items-center justify-between rounded-xl border border-emerald-200/70 bg-white px-3 py-2 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <FontAwesomeIcon icon={faCircleCheck} className="h-4 w-4" />
                </span>
                <div className="leading-tight">
                  <p className="text-[11px] font-bold text-[#0F172A]">
                    Paid ₹1,450 to Bombay Archive
                  </p>
                  <p className="font-mono-tabular text-[9.5px] text-slate-500">
                    UPI Ref / UTR: 434512987654
                  </p>
                </div>
              </div>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                UPI
              </span>
            </div>
          </div>

          {/* Real Telegram Caption Content */}
          <div className="space-y-1 px-3.5 py-3 text-[11.5px] leading-relaxed text-[#0F172A]">
            <p className="font-bold">
              🧾 Order #8F3A19 — Payment Verification
            </p>
            <div className="space-y-0.5 text-[11px] text-slate-700">
              <p>
                <strong className="text-[#0F172A]">Item:</strong> Handloom Indigo Overshirt
              </p>
              <p>
                <strong className="text-[#0F172A]">Amount:</strong>{" "}
                <code className="font-mono-tabular rounded bg-slate-100 px-1 py-0.5 font-semibold text-[#0F172A]">
                  ₹1,450
                </code>{" "}
                · <strong className="text-[#0F172A]">UTR:</strong>{" "}
                <code className="font-mono-tabular rounded bg-slate-100 px-1 py-0.5 font-semibold text-[#0F172A]">
                  434512987654
                </code>
              </p>
              <p>
                <strong className="text-[#0F172A]">Buyer:</strong> Ananya Sharma (9876543210)
              </p>
              <p>
                <strong className="text-[#0F172A]">Deliver To:</strong> 14B Hill Road, Bandra W, Mumbai - 400050
              </p>
            </div>
            <div className="flex items-center justify-between pt-1 text-[10px] text-emerald-700">
              <span>✓ 1-of-1 stock reserved · Wake-up ping replaced</span>
              <span className="font-mono-tabular text-slate-400">12:41 PM</span>
            </div>
          </div>
        </div>

        {/* Authentic Telegram Inline Keyboard Buttons */}
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <div className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-slate-800/80 text-[11px] font-semibold text-white backdrop-blur-xs">
            <FontAwesomeIcon icon={faCircleCheck} className="h-3 w-3 text-emerald-400" />
            <span>Confirm ₹1,450</span>
          </div>
          <div className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-slate-800/75 text-[11px] font-semibold text-white backdrop-blur-xs">
            <span>✕ Not Received</span>
          </div>
        </div>
      </div>
    </TelegramWindowFrame>
  );
}

/**
 * SCREEN 03: Real Rendered Browser Window of `/order/[token]` Auto-Flipped Receipt + Verified Review.
 */
export function LiveReceiptReviewScreenSvg() {
  return (
    <BrowserWindowFrame url="gloombook.app/order/8f3a19c2-live-receipt">
      <div className="p-4 sm:p-5">
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
          {/* Receipt Header */}
          <div className="flex items-center justify-between border-b border-slate-200/80 bg-[#FAFAFC] px-4 py-2.5">
            <div>
              <p className="text-[10px] font-medium text-[#64748B]">
                Order Receipt · Auto-Updated Live
              </p>
              <p className="font-display-brief text-sm font-bold text-[#0F172A]">
                Bombay Archive Studio
              </p>
            </div>
            <span className="font-mono-tabular rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              #8F3A19
            </span>
          </div>

          <div className="space-y-3 p-4">
            {/* Confirmed Status Banner (Exact Match to LiveOrderReceiptClient) */}
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3">
              <FontAwesomeIcon
                icon={faCircleCheck}
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              />
              <div>
                <p className="text-xs font-semibold text-emerald-950">
                  Payment Confirmed by Bombay Archive Studio
                </p>
                <p className="mt-0.5 text-[10.5px] text-emerald-900/80">
                  Flipped live in 14 seconds · Confirmation &amp; single-use review link emailed.
                </p>
              </div>
            </div>

            {/* Tabular Ledger Rows */}
            <div className="divide-y divide-slate-100 text-[11px]">
              <div className="flex justify-between py-1.5">
                <span className="text-[#64748B]">Item</span>
                <span className="font-semibold text-[#0F172A]">
                  Handloom Indigo Overshirt
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#64748B]">Confirmed Amount</span>
                <span className="font-mono-tabular font-bold text-[#0F172A]">
                  ₹1,450
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#64748B]">12-Digit UPI UTR</span>
                <span className="font-mono-tabular text-[#0F172A]">
                  434512987654
                </span>
              </div>
            </div>

            {/* Resulting Verified Buyer Review Card */}
            <div className="rounded-xl border border-slate-200/80 bg-[#FAFAFC] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-0.5 text-amber-400">
                  <FontAwesomeIcon icon={faStar} className="h-3 w-3" />
                  <FontAwesomeIcon icon={faStar} className="h-3 w-3" />
                  <FontAwesomeIcon icon={faStar} className="h-3 w-3" />
                  <FontAwesomeIcon icon={faStar} className="h-3 w-3" />
                  <FontAwesomeIcon icon={faStar} className="h-3 w-3" />
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                  <FontAwesomeIcon icon={faCircleCheck} className="h-2.5 w-2.5" />
                  Verified Buyer
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#0F172A]">
                &ldquo;Crisp handloom weave and instant confirmation!&rdquo;
              </p>
            </div>
          </div>
        </div>
      </div>
    </BrowserWindowFrame>
  );
}

/**
 * SCREEN 04: Real Rendered Telegram App Window showing Month-End Income Auto-DM + Live Inventory Count Controls.
 */
export function TelegramAnalyticsAndStockSvg() {
  return (
    <TelegramWindowFrame subtitle="bot · Monthly Income Statements & Live Inventory">
      <div className="max-w-md space-y-3">
        {/* Bubble 1: Month-End Total Income Statement Auto-DM */}
        <div>
          <div className="rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-3.5 py-3 text-[11px] leading-relaxed text-[#0F172A] shadow-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0F172A]">
                📬 Month-End Income Statement · Dec 2026
              </span>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                Auto-DM
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-lg bg-[#F8FAFC] p-2 ring-1 ring-slate-200/70">
              <div>
                <p className="text-[9.5px] text-slate-500">Total Month Income</p>
                <p className="font-mono-tabular text-sm font-bold text-emerald-700">
                  ₹68,200
                </p>
              </div>
              <div>
                <p className="text-[9.5px] text-slate-500">Confirmed Orders</p>
                <p className="font-mono-tabular text-sm font-bold text-[#0F172A]">
                  44{" "}
                  <span className="font-sans text-[10px] font-semibold text-emerald-600">
                    (+18.4%)
                  </span>
                </p>
              </div>
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500">
              0% commission deducted · 100% settled directly to your UPI bank account.
            </p>
          </div>

          {/* Inline Telegram Analytics Switcher Buttons */}
          <div className="mt-1 grid grid-cols-3 gap-1">
            <div className="flex h-7 items-center justify-center gap-1 rounded-md bg-slate-800/80 text-[10px] font-medium text-white">
              <FontAwesomeIcon icon={faChartLine} className="h-2.5 w-2.5 text-sky-300" />
              <span>Analytics</span>
            </div>
            <div className="flex h-7 items-center justify-center gap-1 rounded-md bg-slate-800/75 text-[10px] font-medium text-white">
              <FontAwesomeIcon icon={faSun} className="h-2.5 w-2.5 text-amber-300" />
              <span>Today</span>
            </div>
            <div className="flex h-7 items-center justify-center gap-1 rounded-md bg-slate-800/75 text-[10px] font-medium text-white">
              <FontAwesomeIcon icon={faTrophy} className="h-2.5 w-2.5 text-amber-400" />
              <span>Top 5</span>
            </div>
          </div>
        </div>

        {/* Bubble 2: Live Inventory Count Updater (/stock) */}
        <div>
          <div className="rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-3.5 py-2.5 text-[11px] text-[#0F172A] shadow-xs">
            <p className="flex items-center gap-1.5 font-bold">
              <FontAwesomeIcon icon={faBoxesStacked} className="h-3 w-3 text-[#229ED9]" />
              <span>Live Inventory Manager (/stock)</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-700">
              • <strong>Silver Signet Ring</strong> (₹2,200) —{" "}
              <span className="font-semibold text-emerald-700">14 in stock</span>
            </p>
          </div>

          {/* Inline Inventory Count Stepper Buttons */}
          <div className="mt-1 space-y-1">
            <div className="grid grid-cols-12 gap-1">
              <div className="col-span-2 flex h-7 items-center justify-center rounded-md bg-slate-800/80 font-mono text-[10.5px] font-bold text-white">
                −1
              </div>
              <div className="col-span-6 flex h-7 items-center justify-center rounded-md bg-slate-800/80 text-[10px] font-medium text-white">
                Silver Signet (14)
              </div>
              <div className="col-span-2 flex h-7 items-center justify-center rounded-md bg-slate-800/80 font-mono text-[10.5px] font-bold text-emerald-300">
                +1
              </div>
              <div className="col-span-2 flex h-7 items-center justify-center rounded-md bg-slate-800/80 font-mono text-[10.5px] font-bold text-emerald-300">
                +5
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <div className="flex h-7 items-center justify-center rounded-md bg-slate-800/75 text-[10px] font-medium text-rose-200">
                Mark Sold Out
              </div>
              <div className="flex h-7 items-center justify-center gap-1 rounded-md bg-slate-800/80 text-[10px] font-medium text-white">
                <FontAwesomeIcon icon={faPen} className="h-2.5 w-2.5 text-sky-300" />
                <span>Set Exact Count</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </TelegramWindowFrame>
  );
}
