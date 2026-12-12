"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBolt,
  faChartLine,
  faCircleCheck,
  faIndianRupeeSign,
  faLayerGroup,
  faQrcode,
  faStar,
} from "@fortawesome/free-solid-svg-icons";
import { faTelegram } from "@fortawesome/free-brands-svg-icons";

/**
 * Official 4-Color Google "G" Vector Emblem used on industry-standard Google Sign-In buttons.
 */
export function GoogleColorLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.275c0-.85-.075-1.675-.215-2.475H12v4.69h6.45c-.28 1.495-1.125 2.765-2.395 3.615v3.005h3.875c2.265-2.085 3.56-5.16 3.56-8.835Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.955-1.075 7.94-2.91l-3.875-3.005c-1.075.72-2.45 1.15-4.065 1.15-3.125 0-5.77-2.11-6.715-4.945H1.28v3.1C3.255 21.31 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.285 14.29A7.21 7.21 0 0 1 4.91 12c0-.795.135-1.565.375-2.29V6.61H1.28A11.995 11.995 0 0 0 0 12c0 1.935.465 3.765 1.28 5.39l4.005-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.765 0 3.345.605 4.59 1.795l3.44-3.44C17.95 1.165 15.235 0 12 0 7.31 0 3.255 2.69 1.28 6.61l4.005 3.1C6.23 6.86 8.875 4.75 12 4.75Z"
      />
    </svg>
  );
}

/**
 * Soft Animated Top Ambient Aurora Banner over pure `#FFFFFF` canvas.
 */
export function TopAmbientAurora() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 overflow-hidden"
    >
      <div className="animate-aurora absolute -top-28 left-[8%] h-64 w-96 rounded-full bg-sky-200/45 blur-3xl" />
      <div className="animate-aurora-delayed absolute -top-24 right-[10%] h-64 w-96 rounded-full bg-emerald-200/40 blur-3xl" />
      <div className="animate-aurora absolute -top-32 left-[40%] h-56 w-80 rounded-full bg-indigo-200/35 blur-3xl" />
      <div
        className="absolute inset-0 opacity-[0.28]"
        style={{
          backgroundImage:
            "radial-gradient(#94A3B8 0.85px, transparent 0.85px)",
          backgroundSize: "20px 20px",
          maskImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0) 85%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0) 85%)",
        }}
      />
    </div>
  );
}

const MARQUEE_ITEMS = [
  {
    icon: faBolt,
    iconClass: "text-amber-500",
    step: "Step 1 · Live QR Heads-Up",
    detail: "Ananya is scanning Seller UPI QR · Indigo Overshirt ₹1,450",
  },
  {
    icon: faTelegram,
    iconClass: "text-[#229ED9]",
    step: "Step 2 · Telegram Bot OS",
    detail: "UTR 434512987654 + Screenshot delivered as 1-tap photo card",
  },
  {
    icon: faCircleCheck,
    iconClass: "text-emerald-600",
    step: "Step 3 · Verified in 14s",
    detail: "Payment Confirmed · Live Receipt auto-flipped in buyer's browser",
  },
  {
    icon: faStar,
    iconClass: "text-amber-400",
    step: "Verified Buyer Proof",
    detail: "Single-use cryptographic review link dispatched via email",
  },
  {
    icon: faIndianRupeeSign,
    iconClass: "text-emerald-600",
    step: "0% Commission",
    detail: "Direct bank-to-bank UPI · Seller keeps 100% of ₹1,450",
  },
  {
    icon: faChartLine,
    iconClass: "text-sky-600",
    step: "Month-End Income Auto-DM",
    detail: "Total monthly income & top sellers DM'd automatically on the last day of every month",
  },
  {
    icon: faLayerGroup,
    iconClass: "text-indigo-600",
    step: "Telegram Inventory Control",
    detail: "Tap -1, +1, +5, or reply an exact unit count right inside Telegram /stock",
  },
  {
    icon: faQrcode,
    iconClass: "text-slate-700",
    step: "Device Draft Recovery",
    detail: "Auto-restores buyer address if mobile browser reloads on GPay switch",
  },
] as const;

/**
 * Continuous Seamless Horizontal Scrolling Live Details Strip.
 * Edge-masked with smooth infinite motion; pauses gently when hovered so users can read any card.
 */
export function HeroHorizontalFlowMarquee() {
  const doubled = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS];

  return (
    <div
      className="relative w-full overflow-hidden py-2"
      style={{
        maskImage:
          "linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)",
      }}
    >
      <div className="animate-marquee flex w-max gap-3.5">
        {doubled.map((item, idx) => (
          <div
            key={`${item.step}-${idx}`}
            className="group flex shrink-0 items-center gap-3.5 rounded-xl border border-slate-200/85 bg-white/95 px-4 py-3 shadow-xs transition-all duration-300 hover:border-slate-300 hover:shadow-md"
          >
            <FontAwesomeIcon
              icon={item.icon}
              className={`h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-125 ${item.iconClass}`}
            />
            <div className="leading-tight">
              <p className="text-[11px] font-semibold tracking-wide text-[#0F172A]">
                {item.step}
              </p>
              <p className="mt-0.5 text-xs text-[#475569]">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
