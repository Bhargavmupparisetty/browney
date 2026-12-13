"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import QRCode from "qrcode";
import {
  faArrowLeft,
  faArrowRight,
  faBoxesStacked,
  faCircleCheck,
  faCloudArrowUp,
  faCopy,
  faEllipsisVertical,
  faLock,
  faMicrophone,
  faPaperclip,
  faPause,
  faPlay,
  faQrcode,
  faRotateRight,
  faSpinner,
  faStar,
  faStore,
  faTruckFast,
  faVolumeHigh,
  faVolumeXmark,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { faTelegram } from "@fortawesome/free-brands-svg-icons";
import { GoogleColorLogo } from "@/components/ui/BrandIcons";

/* ============================================================================
   Stage + timeline
   ============================================================================ */

const STAGE_W = 1200;
const STAGE_H = 680;
const SCENE_MS = 8000;
const TOTAL_SCENES = 6;
const TOTAL_MS = SCENE_MS * TOTAL_SCENES;

interface Chapter {
  label: string;
  title: string;
  subtitle: string;
}

const CHAPTERS: Chapter[] = [
  {
    label: "Set up",
    title: "Sign in with Google and set up your studio in a minute.",
    subtitle:
      "Pick your business name and your own storefront link. No code, no card details.",
  },
  {
    label: "Payments",
    title: "Add your UPI QR and link Telegram.",
    subtitle:
      "Buyers pay straight into your own UPI account. Telegram becomes your order desk.",
  },
  {
    label: "Checkout",
    title: "Buyers pay your QR directly and share the UTR.",
    subtitle:
      "No gateway in between, so zero commission. You get a wake-up ping the moment they open the QR.",
  },
  {
    label: "Confirm",
    title: "Confirm in one tap. The buyer's receipt updates live.",
    subtitle:
      "Match the UTR with your bank SMS, tap Confirm, and a single-use Verified Review unlocks.",
  },
  {
    label: "Analytics",
    title: "Track revenue, orders and best-sellers.",
    subtitle:
      "Confirmed and shipped orders roll into today, this month and lifetime. Export a CSV any time.",
  },
  {
    label: "Telegram",
    title: "Month-end income report and stock control, inside Telegram.",
    subtitle:
      "Get your total income as a DM on the last day of the month, and adjust stock with -1, +1 or +5.",
  },
];

/* ============================================================================
   Math helpers
   ============================================================================ */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const within = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function typed(full: string, p: number, a: number, b: number): string {
  return full.slice(0, Math.round(within(p, a, b) * full.length));
}

function isTyping(p: number, a: number, b: number): boolean {
  return p >= a && p < b;
}

type Keyframe = [number, number, number, boolean?];

function cursorAt(kfs: Keyframe[], p: number) {
  const last = kfs[kfs.length - 1];
  let x = kfs[0][1];
  let y = kfs[0][2];
  if (p >= last[0]) {
    x = last[1];
    y = last[2];
  } else {
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i];
      const b = kfs[i + 1];
      if (p >= a[0] && p < b[0]) {
        const t = easeInOut((p - a[0]) / (b[0] - a[0]));
        x = lerp(a[1], b[1], t);
        y = lerp(a[2], b[2], t);
        break;
      }
    }
  }
  let click = -1;
  for (const k of kfs) {
    if (k[3] && p >= k[0] && p < k[0] + 0.05) click = (p - k[0]) / 0.05;
  }
  return { x, y, click };
}

/* ============================================================================
   Cursor
   ============================================================================ */

function Cursor({ x, y, click }: { x: number; y: number; click: number }) {
  return (
    <div className="pointer-events-none absolute z-50" style={{ left: x, top: y }}>
      {click >= 0 && (
        <span
          className="absolute rounded-full border border-sky-500/70 bg-sky-400/30"
          style={{
            width: 38,
            height: 38,
            left: -19,
            top: -19,
            transform: `scale(${0.3 + click * 1.1})`,
            opacity: 1 - click,
          }}
        />
      )}
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        style={{
          transform: `translate(-3px, -2px) scale(${click >= 0 && click < 0.5 ? 0.88 : 1})`,
          filter: "drop-shadow(0 3px 4px rgba(15,23,42,0.35))",
        }}
      >
        <path
          d="M4 2.5L19.5 11.2L12.3 13.1L9.6 20.2L4 2.5Z"
          fill="#111111"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/* ============================================================================
   Devices: Chrome-style browser + iPhone
   ============================================================================ */

const CHROME_H = 82; // tab strip 38 + toolbar 44

function Browser({
  x,
  y,
  w,
  h,
  url,
  tab,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  url: string;
  tab: string;
  children: ReactNode;
}) {
  return (
    <div
      className="absolute overflow-hidden rounded-[14px] bg-white"
      style={{
        left: x,
        top: y,
        width: w,
        height: h,
        boxShadow:
          "0 44px 90px -28px rgba(15,23,42,0.34), 0 0 0 1px rgba(15,23,42,0.12)",
      }}
    >
      {/* Tab strip */}
      <div className="relative h-[38px] bg-[#DEE1E6]">
        <div className="absolute top-[13px] left-[14px] flex gap-[8px]">
          <span className="h-[12px] w-[12px] rounded-full bg-[#FF5F57]" />
          <span className="h-[12px] w-[12px] rounded-full bg-[#FEBC2E]" />
          <span className="h-[12px] w-[12px] rounded-full bg-[#28C840]" />
        </div>
        <div className="absolute bottom-0 left-[88px] flex h-[31px] w-[236px] items-center gap-2 rounded-t-[10px] bg-white px-3">
          <span className="flex h-[16px] w-[16px] items-center justify-center rounded-[4px] bg-[#111111]">
            <FontAwesomeIcon icon={faStore} className="h-[9px] w-[9px] text-white" />
          </span>
          <span className="flex-1 truncate text-[12.5px] font-medium text-slate-700">
            {tab}
          </span>
          <FontAwesomeIcon icon={faXmark} className="h-[10px] w-[10px] text-slate-400" />
        </div>
        <span className="absolute top-[7px] left-[336px] text-[20px] leading-none text-slate-500">
          +
        </span>
      </div>

      {/* Toolbar */}
      <div className="flex h-[44px] items-center gap-3.5 border-b border-[#E5E7EB] bg-white px-4">
        <FontAwesomeIcon icon={faArrowLeft} className="h-[13px] w-[13px] text-slate-500" />
        <FontAwesomeIcon icon={faArrowRight} className="h-[13px] w-[13px] text-slate-300" />
        <FontAwesomeIcon icon={faRotateRight} className="h-[13px] w-[13px] text-slate-500" />
        <div className="flex h-[30px] flex-1 items-center gap-2 rounded-full bg-[#F1F3F4] px-4">
          <FontAwesomeIcon icon={faLock} className="h-[10px] w-[10px] text-slate-500" />
          <span className="truncate text-[13.5px] text-slate-700">{url}</span>
        </div>
        <span className="flex h-[24px] w-[24px] items-center justify-center rounded-full bg-[#111111] text-[11px] font-semibold text-white">
          B
        </span>
        <FontAwesomeIcon
          icon={faEllipsisVertical}
          className="h-[14px] w-[14px] text-slate-500"
        />
      </div>

      <div className="relative bg-white" style={{ height: h - CHROME_H }}>
        {children}
      </div>
    </div>
  );
}

function StatusBarIcons() {
  return (
    <svg width="68" height="12" viewBox="0 0 68 12" fill="#111111">
      <rect x="0" y="7" width="3" height="4" rx="1" />
      <rect x="5" y="5" width="3" height="6" rx="1" />
      <rect x="10" y="3" width="3" height="8" rx="1" />
      <rect x="15" y="0.5" width="3" height="10.5" rx="1" />
      <path
        d="M24 4.2a8.2 8.2 0 0 1 11 0M26.4 6.8a4.8 4.8 0 0 1 6.2 0"
        stroke="#111111"
        strokeWidth="1.7"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="29.5" cy="9.4" r="1.4" />
      <rect
        x="42"
        y="0.8"
        width="22"
        height="10.4"
        rx="3"
        fill="none"
        stroke="#111111"
        strokeOpacity="0.4"
      />
      <rect x="43.8" y="2.6" width="18.4" height="6.8" rx="1.8" />
      <rect x="65" y="4" width="1.6" height="4" rx="0.8" fill="#111111" fillOpacity="0.45" />
    </svg>
  );
}

function Phone({
  x,
  y,
  title,
  subtitle,
  children,
  footer,
}: {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div
      className="absolute"
      style={{
        left: x,
        top: y,
        width: 300,
        height: 620,
        filter: "drop-shadow(0 46px 60px rgba(15,23,42,0.30))",
      }}
    >
      {/* Side buttons */}
      <span className="absolute top-[110px] -left-[3px] h-[28px] w-[4px] rounded-l bg-[#2B2D31]" />
      <span className="absolute top-[160px] -left-[3px] h-[52px] w-[4px] rounded-l bg-[#2B2D31]" />
      <span className="absolute top-[224px] -left-[3px] h-[52px] w-[4px] rounded-l bg-[#2B2D31]" />
      <span className="absolute top-[180px] -right-[3px] h-[84px] w-[4px] rounded-r bg-[#2B2D31]" />

      {/* Titanium body */}
      <div className="h-full w-full rounded-[54px] bg-[#1A1B1E] p-[9px] ring-1 ring-[#4A4C52]">
        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[45px] bg-white">
          {/* Status bar */}
          <div className="flex h-[48px] shrink-0 items-end justify-between bg-[#F7F7F7] px-[26px] pb-[7px]">
            <span className="text-[14.5px] font-semibold text-black">9:41</span>
            <StatusBarIcons />
          </div>
          <div className="absolute top-[10px] left-1/2 h-[26px] w-[88px] -translate-x-1/2 rounded-full bg-black" />

          {/* Telegram header */}
          <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-black/10 bg-[#F7F7F7] px-3">
            <div className="flex items-center gap-1 text-[#3390EC]">
              <FontAwesomeIcon icon={faArrowLeft} className="h-[13px] w-[13px]" />
              <span className="rounded-full bg-[#3390EC] px-[6px] text-[11px] font-semibold text-white">
                2
              </span>
            </div>
            <div className="text-center leading-tight">
              <p className="text-[14.5px] font-semibold text-black">{title}</p>
              <p className="text-[11.5px] text-[#8A8A8E]">{subtitle}</p>
            </div>
            <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-gradient-to-b from-[#4FB6EC] to-[#229ED9]">
              <FontAwesomeIcon icon={faTelegram} className="h-[18px] w-[18px] text-white" />
            </span>
          </div>

          {/* Chat canvas */}
          <div
            className="relative flex flex-1 flex-col justify-end gap-[6px] overflow-hidden p-[10px]"
            style={{
              background:
                "radial-gradient(rgba(255,255,255,0.35) 1.2px, transparent 1.2px) 0 0/22px 22px, linear-gradient(165deg,#DCE9C9 0%,#BFD8D2 45%,#A9CBE4 100%)",
            }}
          >
            {children}
          </div>

          {/* Footer (input bar or START) */}
          <div className="relative h-[58px] shrink-0 border-t border-black/10 bg-[#F7F7F7]">
            {footer}
            <span className="absolute bottom-[7px] left-1/2 h-[4.5px] w-[104px] -translate-x-1/2 rounded-full bg-black" />
          </div>
        </div>
      </div>
    </div>
  );
}

function TgInputBar() {
  return (
    <div className="flex h-[40px] items-center gap-2 px-3 pt-[6px]">
      <FontAwesomeIcon icon={faPaperclip} className="h-[16px] w-[16px] text-[#8A8A8E]" />
      <div className="flex h-[30px] flex-1 items-center rounded-full border border-black/10 bg-white px-3 text-[13.5px] text-[#B0B0B5]">
        Message
      </div>
      <FontAwesomeIcon icon={faMicrophone} className="h-[16px] w-[16px] text-[#8A8A8E]" />
    </div>
  );
}

function InBubble({
  children,
  time,
  className = "",
}: {
  children: ReactNode;
  time?: string;
  className?: string;
}) {
  return (
    <div
      className={`max-w-[262px] self-start rounded-[17px] rounded-bl-[5px] bg-white px-[11px] py-[8px] text-[13.5px] leading-[1.4] text-black shadow-[0_1px_1.5px_rgba(0,0,0,0.14)] ${className}`}
    >
      {children}
      {time && (
        <p className="mt-0.5 text-right text-[10.5px] text-[#9A9AA0]">{time}</p>
      )}
    </div>
  );
}

function OutBubble({ children, time }: { children: ReactNode; time?: string }) {
  return (
    <div className="max-w-[240px] self-end rounded-[17px] rounded-br-[5px] bg-[#EFFDDE] px-[11px] py-[8px] text-[13.5px] leading-[1.4] text-black shadow-[0_1px_1.5px_rgba(0,0,0,0.14)]">
      {children}
      {time && (
        <p className="mt-0.5 text-right text-[10.5px] text-[#5FAE4F]">{time} ✓✓</p>
      )}
    </div>
  );
}

function TgKey({
  children,
  pressed = false,
  className = "",
}: {
  children: ReactNode;
  pressed?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex h-[34px] items-center justify-center rounded-[10px] text-[13.5px] font-medium text-white backdrop-blur-sm ${className}`}
      style={{
        background: pressed ? "rgba(20,34,52,0.78)" : "rgba(32,52,75,0.52)",
        transform: pressed ? "scale(0.97)" : "none",
      }}
    >
      {children}
    </div>
  );
}

/* ============================================================================
   Shared dashboard pieces
   ============================================================================ */

const TABS = ["Setup", "Products", "Orders", "Analytics"];

function DashNav({ active, width }: { active: string; width: number }) {
  return (
    <div
      className="flex h-[56px] items-center gap-8 border-b border-[#E5E7EB] px-8"
      style={{ width }}
    >
      <span className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-[#111111]">
        <FontAwesomeIcon icon={faStore} className="h-[15px] w-[15px]" />
        Gloombook
      </span>
      <div className="flex items-center gap-7">
        {TABS.map((t) => (
          <span
            key={t}
            className={`relative text-[14.5px] ${
              t === active ? "font-semibold text-[#111111]" : "text-[#71717A]"
            }`}
          >
            {t}
            {t === active && (
              <span className="absolute -bottom-[19px] left-0 h-[2px] w-full bg-[#111111]" />
            )}
          </span>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-2.5">
        <span className="text-[13px] text-[#71717A]">bombay.archive@gmail.com</span>
        <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-[#111111] text-[12px] font-semibold text-white">
          B
        </span>
      </div>
    </div>
  );
}

function Caret() {
  return (
    <span className="ml-[1px] inline-block h-[1.05em] w-[2px] translate-y-[2px] animate-pulse bg-[#111111]" />
  );
}

function InputBox({
  value,
  placeholder,
  active,
  mono = false,
  suffix,
  className = "",
}: {
  value: string;
  placeholder?: string;
  active: boolean;
  mono?: boolean;
  suffix?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex h-[34px] items-center rounded-[8px] border bg-white px-3 text-[13.5px] text-[#111111] ${
        mono ? "font-mono-tabular" : ""
      } ${className}`}
      style={{
        borderColor: active ? "#111111" : "#D4D4D8",
        boxShadow: active ? "0 0 0 2px rgba(17,17,17,0.08)" : "none",
      }}
    >
      {value ? (
        <span>{value}</span>
      ) : (
        <span className="text-[#A1A1AA]">{placeholder}</span>
      )}
      {active && <Caret />}
      {suffix && <span className="ml-auto">{suffix}</span>}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-[4px] text-[11.5px] font-medium tracking-[0.01em] text-[#52525B]">{children}</p>;
}

function QrArt({ size }: { size: number }) {
  const qr = QRCode.create(
    "upi://pay?pa=gloombook@upi&pn=Gloombook%20Seller&am=1450&cu=INR&tn=GB-ORDER-1042",
    { errorCorrectionLevel: "M" },
  );
  const moduleSize = 100 / (qr.modules.size + 8);
  let path = "";
  for (let row = 0; row < qr.modules.size; row += 1) {
    for (let col = 0; col < qr.modules.size; col += 1) {
      if (qr.modules.get(row, col)) {
        const x = (col + 4) * moduleSize;
        const y = (row + 4) * moduleSize;
        path += `M${x},${y}h${moduleSize}v${moduleSize}h-${moduleSize}z`;
      }
    }
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="Sample UPI QR code">
      <rect width="100" height="100" fill="#fff" />
      <path d={path} fill="#111" shapeRendering="crispEdges" />
    </svg>
  );
}

function ProductArt({ kind, id }: { kind: "shirt" | "ring" | "bowl"; id: string }) {
  const bg =
    kind === "shirt"
      ? ["#1E293B", "#1E1B4B"]
      : kind === "ring"
        ? ["#E7E9EE", "#C9CED8"]
        : ["#E8DCCB", "#CDB79A"];
  return (
    <svg viewBox="0 0 288 210" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`pa-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bg[0]} />
          <stop offset="100%" stopColor={bg[1]} />
        </linearGradient>
        <pattern id={`pw-${id}`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 5H10M5 0V10" stroke="#fff" strokeOpacity="0.07" />
        </pattern>
      </defs>
      <rect width="288" height="210" fill={`url(#pa-${id})`} />
      {kind === "shirt" && (
        <>
          <rect width="288" height="210" fill={`url(#pw-${id})`} />
          <path
            d="M104 52 L124 40 H164 L184 52 L224 76 L206 112 L186 100 V176 H102 V100 L82 112 L64 76 Z"
            fill="#3730A3"
            fillOpacity="0.75"
            stroke="#A5B4FC"
            strokeOpacity="0.6"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M144 48 V176" stroke="#C7D2FE" strokeOpacity="0.45" strokeWidth="2" />
          {[70, 96, 122, 148].map((cy) => (
            <circle key={cy} cx="144" cy={cy} r="2.4" fill="#E0E7FF" />
          ))}
        </>
      )}
      {kind === "ring" && (
        <>
          <ellipse cx="144" cy="132" rx="62" ry="14" fill="#000" fillOpacity="0.1" />
          <circle cx="144" cy="108" r="44" fill="none" stroke="#9AA3B2" strokeWidth="16" />
          <circle cx="144" cy="108" r="44" fill="none" stroke="#F8FAFC" strokeWidth="5" strokeOpacity="0.8" />
          <rect x="122" y="52" width="44" height="26" rx="8" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="2" />
          <circle cx="144" cy="65" r="6" fill="#38BDF8" />
        </>
      )}
      {kind === "bowl" && (
        <>
          <ellipse cx="144" cy="162" rx="76" ry="12" fill="#000" fillOpacity="0.1" />
          <path d="M66 96 H222 C222 142 190 164 144 164 C98 164 66 142 66 96 Z" fill="#F4EBDD" stroke="#B89B78" strokeWidth="3" />
          <ellipse cx="144" cy="96" rx="78" ry="14" fill="#7C9A6B" stroke="#B89B78" strokeWidth="3" />
          <ellipse cx="144" cy="96" rx="60" ry="9" fill="#9DB88C" />
        </>
      )}
    </svg>
  );
}

/* ============================================================================
   Scene 1 — Sign in & studio setup (browser)
   ============================================================================ */

const K1: Keyframe[] = [
  [0, 820, 330],
  [0.1, 600, 451],
  [0.16, 600, 451, true],
  [0.3, 620, 270],
  [0.5, 770, 346],
  [0.68, 660, 442],
  [0.86, 985, 526],
  [0.9, 985, 526, true],
  [1, 985, 526],
];

function Scene1({ p }: { p: number }) {
  const showLogin = p < 0.24;
  const loginPressed = p >= 0.16 && p < 0.24;
  const name = typed("Bombay Archive", p, 0.3, 0.46);
  const slug = typed("bombay-archive", p, 0.5, 0.64);
  const bio = typed("Handloom indigo overshirts and 925 silver, made in Mumbai.", p, 0.68, 0.84);
  const saved = p >= 0.9;

  const steps = [
    { t: "Sign in with Google", done: true },
    { t: "Studio details", done: saved },
    { t: "Payments & UPI QR", done: false },
    { t: "Connect Telegram", done: false },
  ];
  const currentStep = saved ? 2 : 1;

  return (
    <Browser
      x={90}
      y={16}
      w={1020}
      h={640}
      url={showLogin ? "gloombook.app/login" : "gloombook.app/dashboard"}
      tab={showLogin ? "Sign in · Gloombook" : "Setup · Gloombook"}
    >
      {showLogin ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white">
          <span className="flex items-center gap-2.5 text-[22px] font-bold tracking-tight text-[#111111]">
            <FontAwesomeIcon icon={faStore} className="h-[20px] w-[20px]" />
            Gloombook
          </span>
          <h3 className="font-display-brief mt-5 text-[32px] font-bold text-[#111111]">
            Sign in to your studio
          </h3>
          <p className="mt-2 text-[15.5px] text-[#71717A]">
            Create your zero-commission storefront in under a minute.
          </p>
          <div
            className="mt-7 flex h-[38px] w-[286px] items-center justify-center gap-3 rounded-[9px] border border-[#D4D4D8] bg-white text-[14px] font-medium text-[#111111] shadow-sm"
            style={{ transform: loginPressed ? "scale(0.98)" : "none" }}
          >
            <GoogleColorLogo className="h-[18px] w-[18px]" />
            Continue with Google
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 bg-white">
          <DashNav active="Setup" width={1020} />

          {/* Stepper */}
          <div className="absolute top-[88px] left-[40px] w-[250px]">
            <p className="text-[12px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
              Get started
            </p>
            <div className="mt-4 space-y-[22px]">
              {steps.map((s, i) => {
                const active = i === currentStep;
                return (
                  <div key={s.t} className="flex items-center gap-3">
                    <span
                      className={`flex h-[24px] w-[24px] items-center justify-center rounded-full text-[12px] font-semibold ${
                        s.done
                          ? "bg-emerald-600 text-white"
                          : active
                            ? "bg-[#111111] text-white"
                            : "bg-[#F4F4F5] text-[#A1A1AA]"
                      }`}
                    >
                      {s.done ? (
                        <FontAwesomeIcon icon={faCircleCheck} className="h-[12px] w-[12px]" />
                      ) : (
                        i + 1
                      )}
                    </span>
                    <span
                      className={`text-[15px] ${
                        active ? "font-semibold text-[#111111]" : s.done ? "text-[#3F3F46]" : "text-[#A1A1AA]"
                      }`}
                    >
                      {s.t}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Form */}
          <div className="absolute top-[88px] left-[330px] w-[650px]">
            <h3 className="font-display-brief text-[24px] font-bold text-[#111111]">
              Studio details
            </h3>

            <div className="absolute top-[44px] w-full">
              <Label>Business name</Label>
              <InputBox value={name} placeholder="Your studio name" active={isTyping(p, 0.3, 0.48)} />
            </div>

            <div className="absolute top-[120px] w-full">
              <Label>Storefront link</Label>
              <div className="flex items-center">
                <span className="flex h-[34px] items-center rounded-l-[8px] border border-r-0 border-[#D4D4D8] bg-[#F4F4F5] px-3 text-[12.5px] text-[#71717A]">
                  gloombook.app/gloombook/
                </span>
                <InputBox
                  value={slug}
                  placeholder="your-studio"
                  active={isTyping(p, 0.5, 0.66)}
                  className="flex-1 !rounded-l-none"
                  suffix={
                    p >= 0.66 ? (
                      <span className="flex items-center gap-1 text-[12.5px] font-semibold text-emerald-700">
                        <FontAwesomeIcon icon={faCircleCheck} className="h-[12px] w-[12px]" />
                        Available
                      </span>
                    ) : null
                  }
                />
              </div>
            </div>

            <div className="absolute top-[196px] w-full">
              <Label>Short bio</Label>
              <div
                className="h-[68px] rounded-[8px] border bg-white px-3 py-2 text-[13.5px] leading-[1.4] text-[#111111]"
                style={{
                  borderColor: isTyping(p, 0.68, 0.86) ? "#111111" : "#D4D4D8",
                  boxShadow: isTyping(p, 0.68, 0.86) ? "0 0 0 2px rgba(17,17,17,0.08)" : "none",
                }}
              >
                {bio || <span className="text-[#A1A1AA]">Tell buyers what you make</span>}
                {isTyping(p, 0.68, 0.86) && <Caret />}
              </div>
            </div>

            <div
              className="absolute top-[322px] left-[480px] flex h-[34px] w-[170px] items-center justify-center gap-2 rounded-[8px] text-[13.5px] font-medium text-white"
              style={{
                background: saved ? "#059669" : "#111111",
                transform: p >= 0.9 && p < 0.94 ? "scale(0.97)" : "none",
              }}
            >
              {saved ? (
                <>
                  <FontAwesomeIcon icon={faCircleCheck} className="h-[13px] w-[13px]" />
                  Saved
                </>
              ) : (
                "Save and continue"
              )}
            </div>
          </div>
        </div>
      )}
    </Browser>
  );
}

/* ============================================================================
   Scene 2 — UPI QR + Telegram connect (browser + phone)
   ============================================================================ */

const K2: Keyframe[] = [
  [0, 560, 200],
  [0.06, 282, 244],
  [0.12, 282, 244],
  [0.34, 410, 376],
  [0.4, 410, 376, true],
  [0.54, 157, 517],
  [0.58, 157, 517, true],
  [0.7, 1000, 598],
  [0.74, 1000, 598, true],
  [1, 1000, 598],
];

function Scene2({ p }: { p: number }) {
  const upi = typed("bombay@okaxis", p, 0.08, 0.26);
  const uploaded = p >= 0.42;
  const connecting = p >= 0.58 && p < 0.86;
  const connected = p >= 0.86;
  const started = p >= 0.74;

  return (
    <>
      <Browser
        x={30}
        y={40}
        w={760}
        h={600}
        url="gloombook.app/dashboard"
        tab="Payments · Gloombook"
      >
        <div className="absolute inset-0 bg-white">
          <DashNav active="Setup" width={760} />

          <div className="absolute top-[80px] left-[32px] w-[696px]">
            <h3 className="font-display-brief text-[22px] font-bold text-[#111111]">
              Get paid directly
            </h3>

            <div className="absolute top-[40px] w-[440px]">
              <Label>UPI ID</Label>
              <InputBox
                value={upi}
                placeholder="yourname@bank"
                mono
                active={isTyping(p, 0.08, 0.28)}
                suffix={
                  p >= 0.28 ? (
                    <span className="flex items-center gap-1 font-sans text-[12.5px] font-semibold text-emerald-700">
                      <FontAwesomeIcon icon={faCircleCheck} className="h-[12px] w-[12px]" />
                      Valid
                    </span>
                  ) : null
                }
              />
            </div>

            <div className="absolute top-[120px] w-full">
              <Label>UPI QR code</Label>
              <div
                className="flex h-[124px] items-center justify-center rounded-[10px] border-[1.5px] border-dashed"
                style={{
                  borderColor: uploaded ? "#10B981" : "#D4D4D8",
                  background: uploaded ? "#F0FDF9" : "#FAFAFA",
                }}
              >
                {uploaded ? (
                  <div
                    className="flex items-center gap-5"
                    style={{ opacity: easeOut(within(p, 0.42, 0.5)) }}
                  >
                    <div className="rounded-[10px] border border-[#E4E4E7] bg-white p-1.5">
                      <QrArt size={92} />
                    </div>
                    <div>
                      <p className="text-[15px] font-semibold text-[#111111]">
                        bombay-upi-qr.png
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[13.5px] font-medium text-emerald-700">
                        <FontAwesomeIcon icon={faCircleCheck} className="h-[13px] w-[13px]" />
                        Valid UPI QR detected
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center text-[#71717A]">
                    <FontAwesomeIcon icon={faCloudArrowUp} className="h-[26px] w-[26px] text-[#A1A1AA]" />
                    <p className="mt-2 text-[14.5px] font-medium">Upload your UPI QR</p>
                  </div>
                )}
              </div>
            </div>

            <div className="absolute top-[290px] w-full">
              <p className="text-[13px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
                Telegram
              </p>
              <div className="mt-3 flex items-center gap-4">
                <div
                  className="flex h-[34px] w-[196px] items-center justify-center gap-2 rounded-[8px] text-[13.5px] font-medium text-white"
                  style={{
                    background: connected ? "#059669" : "#229ED9",
                    transform: p >= 0.58 && p < 0.62 ? "scale(0.97)" : "none",
                  }}
                >
                  {connected ? (
                    <>
                      <FontAwesomeIcon icon={faCircleCheck} className="h-[14px] w-[14px]" />
                      Telegram connected
                    </>
                  ) : connecting ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} className="h-[14px] w-[14px] animate-spin" />
                      Waiting for Telegram
                    </>
                  ) : (
                    <>
                      <FontAwesomeIcon icon={faTelegram} className="h-[16px] w-[16px]" />
                      Connect Telegram
                    </>
                  )}
                </div>
                <p className="text-[13.5px] text-[#71717A]">
                  {connected
                    ? "Order alerts are now live."
                    : "Opens the bot with a one-time link."}
                </p>
              </div>
            </div>

            <p className="absolute top-[392px] w-full text-[13.5px] leading-[1.5] text-[#71717A]">
              Tip: a free Business UPI QR (Google Pay, PhonePe or BharatPe) avoids the
              payment caps some apps put on personal accounts.
            </p>
          </div>
        </div>
      </Browser>

      <Phone
        x={850}
        y={30}
        title="Gloombook Seller OS"
        subtitle="bot"
        footer={
          started ? (
            <TgInputBar />
          ) : (
            <div className="flex h-[44px] items-center justify-center text-[15px] font-semibold tracking-wide text-[#3390EC]">
              START
            </div>
          )
        }
      >
        {!started && p >= 0.04 && (
          <div
            className="absolute inset-x-[16px] top-[34px] flex flex-col items-center"
            style={{ opacity: easeOut(within(p, 0.04, 0.12)) }}
          >
            <span className="flex h-[78px] w-[78px] items-center justify-center rounded-full bg-gradient-to-b from-[#4FB6EC] to-[#229ED9] shadow-md">
              <FontAwesomeIcon icon={faTelegram} className="h-[40px] w-[40px] text-white" />
            </span>
            <p className="mt-3 text-[17px] font-semibold text-black">Gloombook Seller OS</p>
            <div className="mt-4 rounded-[14px] bg-white/85 px-4 py-3 text-center backdrop-blur-sm">
              <p className="text-[13.5px] font-semibold text-black">What can this bot do?</p>
              <p className="mt-1 text-[13px] leading-[1.45] text-[#3C3C43]">
                Order alerts, one-tap payment confirmation, stock control and income
                reports for your studio.
              </p>
            </div>
          </div>
        )}
        {started && (
          <OutBubble time="9:41">/start gb_7F3A91</OutBubble>
        )}
        {p >= 0.8 && (
          <InBubble time="9:41">
            <p className="font-semibold">✅ Connected to Bombay Archive</p>
            <p className="mt-1.5 text-[13px] text-[#3C3C43]">
              You will receive orders with the payment screenshot, stock alerts and
              your month-end income report here.
            </p>
            <p className="mt-1.5 text-[13px] text-[#229ED9]">
              /today /pending /stock /analytics
            </p>
          </InBubble>
        )}
      </Phone>
    </>
  );
}

/* ============================================================================
   Scene 3 — Buyer storefront + UPI checkout (browser)
   ============================================================================ */

const K3: Keyframe[] = [
  [0, 760, 300],
  [0.14, 282, 548],
  [0.2, 282, 548, true],
  [0.36, 762, 311],
  [0.6, 762, 311],
  [0.74, 762, 519],
  [0.8, 762, 519, true],
  [1, 762, 519],
];

function Scene3({ p }: { p: number }) {
  const modalOpen = p >= 0.2;
  const modalIn = easeOut(within(p, 0.2, 0.3));
  const utrRaw = typed("434512987654", p, 0.38, 0.58);
  const utr = utrRaw.replace(/(\d{4})(?=\d)/g, "$1 ");
  const attached = p >= 0.62;
  const submitted = p >= 0.8 && p < 0.86;
  const done = p >= 0.86;

  return (
    <Browser
      x={90}
      y={16}
      w={1020}
      h={640}
      url="gloombook.app/gloombook/bombay-archive"
      tab="Bombay Archive · Gloombook"
    >
      <div className="absolute inset-0 bg-white">
        {/* Storefront header */}
        <div className="absolute top-[28px] right-[48px] left-[48px] flex items-center gap-4">
          <span className="font-display-brief flex h-[60px] w-[60px] items-center justify-center rounded-[16px] bg-[#111111] text-[22px] font-bold text-white">
            BA
          </span>
          <div>
            <h3 className="font-display-brief flex items-center gap-2 text-[28px] font-bold text-[#111111]">
              Bombay Archive
              <FontAwesomeIcon icon={faCircleCheck} className="h-[18px] w-[18px] text-emerald-600" />
            </h3>
            <p className="text-[14.5px] text-[#71717A]">
              Handloom indigo overshirts and 925 silver, made in Mumbai.
            </p>
          </div>
          <span className="ml-auto flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-800">
            <span className="h-[7px] w-[7px] rounded-full bg-emerald-500" />
            Seller active 2m ago
          </span>
        </div>

        <div className="absolute top-[112px] right-[48px] left-[48px] border-t border-[#E5E7EB] pt-5">
          <p className="text-[12.5px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
            Featured goods
          </p>
        </div>

        {/* Products */}
        <div className="absolute top-[150px] left-[48px] flex gap-[30px]">
          {[
            { kind: "shirt" as const, t: "Handloom Indigo Overshirt", price: "₹1,450", badge: "1 of 1" },
            { kind: "ring" as const, t: "925 Silver Signet Ring", price: "₹2,200", badge: "14 in stock" },
            { kind: "bowl" as const, t: "Kaveri Matcha Bowl", price: "₹1,050", badge: "6 in stock" },
          ].map((item, i) => (
            <div
              key={item.t}
              className="group w-[288px] overflow-hidden rounded-[16px] border border-[#E3E6EA] bg-white shadow-[0_12px_28px_-20px_rgba(15,23,42,0.38)] transition-all duration-500 hover:-translate-y-2 hover:border-[#CBD5E1] hover:shadow-[0_24px_42px_-22px_rgba(15,23,42,0.34)]"
            >
              <div className="relative h-[186px] overflow-hidden bg-[#F4F6F8]">
                <div className="h-full transition-transform duration-700 group-hover:scale-[1.035]">
                  <ProductArt kind={item.kind} id={`s3-${i}`} />
                </div>
                <span className="absolute top-3 left-3 rounded-full border border-white/80 bg-white/90 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-[#475569] shadow-sm">
                  {item.kind === "shirt" ? "HANDLOOM" : item.kind === "ring" ? "925 SILVER" : "SMALL BATCH"}
                </span>
                <span className="absolute top-3 right-3 rounded-full bg-[#111827]/90 px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm">
                  {item.badge}
                </span>
              </div>
              <div className="p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#111111]">{item.t}</p>
                    <p className="mt-1 text-[10.5px] text-[#8A8F98]">Direct UPI · seller verified</p>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[14px] font-bold text-[#111111]">
                    {item.price}
                  </span>
                </div>
                <div
                  className="mt-3 flex h-[32px] items-center justify-center rounded-[8px] bg-[#111827] text-[12px] font-semibold text-white transition-colors group-hover:bg-[#273449]"
                  style={{
                    transform: i === 0 && p >= 0.2 && p < 0.24 ? "scale(0.97)" : "none",
                  }}
                >
                  Buy now <FontAwesomeIcon icon={faArrowRight} className="ml-1.5 h-2.5 w-2.5" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Checkout modal */}
        {modalOpen && (
          <>
            <div
              className="absolute inset-0 bg-[#0F172A]"
              style={{ opacity: 0.38 * modalIn }}
            />
            <div
              className="absolute top-[59px] left-[120px] h-[440px] w-[780px] overflow-hidden rounded-[18px] bg-white"
              style={{
                opacity: modalIn,
                transform: `translateY(${(1 - modalIn) * 18}px)`,
                boxShadow: "0 40px 90px -20px rgba(15,23,42,0.5)",
              }}
            >
              {/* QR panel */}
              <div className="absolute top-0 left-0 h-full w-[330px] border-r border-[#E5E7EB] bg-[#FAFAFA]">
                <p className="mt-7 text-center text-[13px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
                  Scan with any UPI app
                </p>
                <div className="mx-auto mt-4 w-fit rounded-[14px] border border-[#E4E4E7] bg-white p-2.5">
                  <QrArt size={176} />
                </div>
                <div className="mx-auto mt-4 flex w-[240px] items-center justify-between rounded-[10px] border border-[#E4E4E7] bg-white px-3 py-2">
                  <span className="font-mono-tabular text-[13.5px] text-[#111111]">
                    bombay@okaxis
                  </span>
                  <FontAwesomeIcon icon={faCopy} className="h-[13px] w-[13px] text-[#71717A]" />
                </div>
                <div className="mx-auto mt-3 grid w-[240px] grid-cols-2 gap-2 text-center text-[13px] font-medium text-[#111111]">
                  <span className="rounded-[9px] border border-[#E4E4E7] bg-white py-2">
                    Open UPI app
                  </span>
                  <span className="rounded-[9px] border border-[#E4E4E7] bg-white py-2">
                    Save QR
                  </span>
                </div>
              </div>

              {/* Form panel */}
              {!done ? (
                <div className="absolute top-0 left-[362px] w-[386px]">
                  <p className="mt-[28px] text-[12.5px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
                    Step 2 of 2 · Direct UPI payment
                  </p>
                  <h4 className="font-display-brief mt-1 text-[24px] font-bold text-[#111111]">
                    Pay{" "}
                    <span className="font-mono-tabular">₹1,450</span> to Bombay Archive
                  </h4>

                  <div className="absolute top-[110px] w-full">
                    <Label>12-digit UTR from your payment app</Label>
                    <InputBox
                      value={utr}
                      placeholder="0000 0000 0000"
                      mono
                      active={isTyping(p, 0.38, 0.6)}
                      className="!h-[34px]"
                      suffix={
                        utrRaw.length === 12 ? (
                          <FontAwesomeIcon icon={faCircleCheck} className="h-[15px] w-[15px] text-emerald-600" />
                        ) : null
                      }
                    />
                  </div>

                  <div className="absolute top-[190px] w-full">
                    <Label>Payment screenshot</Label>
                    <div
                      className="flex h-[34px] items-center justify-between rounded-[8px] border px-3 text-[13px]"
                      style={{
                        borderColor: attached ? "#A7F3D0" : "#D4D4D8",
                        background: attached ? "#F0FDF9" : "#FAFAFA",
                        borderStyle: attached ? "solid" : "dashed",
                      }}
                    >
                      <span className={attached ? "font-medium text-[#111111]" : "text-[#A1A1AA]"}>
                        {attached ? "GPay_receipt_1450.png" : "Attach screenshot"}
                      </span>
                      {attached && (
                        <FontAwesomeIcon icon={faCircleCheck} className="h-[14px] w-[14px] text-emerald-600" />
                      )}
                    </div>
                  </div>

                  <p className="absolute top-[260px] w-full text-[12.5px] leading-[1.45] text-[#71717A]">
                    Direct UPI payment to the seller, verified by the seller.
                  </p>

                  <div
                    className="absolute top-[340px] flex h-[36px] w-full items-center justify-center rounded-[9px] text-[13.5px] font-medium text-white"
                    style={{
                      background: submitted ? "#059669" : "#111111",
                      transform: p >= 0.8 && p < 0.84 ? "scale(0.98)" : "none",
                    }}
                  >
                    {submitted ? (
                      <>
                        <FontAwesomeIcon icon={faSpinner} className="mr-2 h-[14px] w-[14px] animate-spin" />
                        Sending to seller
                      </>
                    ) : (
                      "I have paid, submit order"
                    )}
                  </div>
                </div>
              ) : (
                <div
                  className="absolute top-0 left-[362px] flex h-full w-[386px] flex-col items-center justify-center text-center"
                  style={{ opacity: easeOut(within(p, 0.86, 0.94)) }}
                >
                  <span className="flex h-[64px] w-[64px] items-center justify-center rounded-full bg-emerald-50">
                    <FontAwesomeIcon icon={faCircleCheck} className="h-[34px] w-[34px] text-emerald-600" />
                  </span>
                  <h4 className="font-display-brief mt-4 text-[24px] font-bold text-[#111111]">
                    Sent to the seller
                  </h4>
                  <p className="mt-2 text-[14.5px] leading-[1.5] text-[#71717A]">
                    Waiting for Bombay Archive to confirm your payment. This page
                    updates live, no refresh needed.
                  </p>
                  <p className="font-mono-tabular mt-4 rounded-full bg-[#F4F4F5] px-3.5 py-1 text-[13px] text-[#52525B]">
                    Order #8F3A19
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Browser>
  );
}

/* ============================================================================
   Scene 4 — Seller confirms in Telegram, buyer receipt flips live
   ============================================================================ */

const K4: Keyframe[] = [
  [0, 330, 330],
  [0.3, 330, 330],
  [0.5, 193, 556],
  [0.58, 193, 556, true],
  [0.8, 640, 430],
  [1, 640, 430],
];

function Scene4({ p }: { p: number }) {
  const card = p >= 0.2;
  const confirmed = p >= 0.58;
  const flipped = p >= 0.62;
  const stars = Math.round(within(p, 0.78, 0.92) * 5);

  return (
    <>
      <Phone
        x={110}
        y={30}
        title="Gloombook Seller OS"
        subtitle="bot"
        footer={<TgInputBar />}
      >
        {p >= 0.06 && !card && (
          <InBubble time="12:39">
            <p>
              🔔 <span className="font-semibold">Ananya</span> opened the payment QR for{" "}
              <span className="font-semibold">Handloom Indigo Overshirt</span> (₹1,450).
            </p>
            <p className="mt-1 text-[12.5px] text-[#8A8A8E]">Keep an eye on your bank app.</p>
          </InBubble>
        )}
        {card && (
          <>
            <div className="w-[262px] self-start overflow-hidden rounded-[17px] rounded-bl-[5px] bg-white shadow-[0_1px_1.5px_rgba(0,0,0,0.14)]">
              <div className="relative flex h-[128px] items-center justify-center bg-gradient-to-b from-[#F3F4F6] to-[#E3E6EB]">
                <div className="w-[150px] rounded-[12px] bg-white px-3 py-2.5 text-center shadow-md">
                  <span className="mx-auto flex h-[24px] w-[24px] items-center justify-center rounded-full bg-emerald-500">
                    <FontAwesomeIcon icon={faCircleCheck} className="h-[14px] w-[14px] text-white" />
                  </span>
                  <p className="font-mono-tabular mt-1 text-[16px] font-bold text-black">₹1,450</p>
                  <p className="text-[10.5px] text-[#6B7280]">Paid to Bombay Archive</p>
                  <p className="font-mono-tabular text-[9.5px] text-[#9CA3AF]">
                    UPI Ref 434512987654
                  </p>
                </div>
              </div>
              <div className="px-[11px] py-[8px] text-[13px] leading-[1.45] text-black">
                <p className="font-semibold">
                  🧾 Order #8F3A19{confirmed ? " · ✅ Confirmed" : ""}
                </p>
                <p>Handloom Indigo Overshirt · ₹1,450</p>
                <p className="text-[#3C3C43]">Ananya Sharma · 98765 43210</p>
                <p className="text-[#3C3C43]">Bandra West, Mumbai 400050</p>
                <p className="font-mono-tabular text-[12px] text-[#3C3C43]">UTR 434512987654</p>
                <p className="mt-0.5 text-right text-[10.5px] text-[#9A9AA0]">12:41</p>
              </div>
            </div>
            {!confirmed ? (
              <div className="grid w-[262px] grid-cols-2 gap-[6px] self-start">
                <TgKey pressed={p >= 0.5}>✅ Confirm ₹1,450</TgKey>
                <TgKey>❌ Not received</TgKey>
              </div>
            ) : (
              <div className="w-[262px] self-start">
                <TgKey>📦 Mark as shipped</TgKey>
              </div>
            )}
          </>
        )}
      </Phone>

      <Browser
        x={470}
        y={70}
        w={680}
        h={540}
        url="gloombook.app/order/8f3a19c2"
        tab="Your order · Gloombook"
      >
        <div className="absolute inset-0 bg-white">
          <div className="absolute top-[26px] right-[36px] left-[36px] flex items-center justify-between">
            <div>
              <p className="text-[12.5px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
                Your order
              </p>
              <h3 className="font-display-brief text-[24px] font-bold text-[#111111]">
                Bombay Archive
              </h3>
            </div>
            <span className="font-mono-tabular rounded-full bg-[#F4F4F5] px-3 py-1 text-[13px] text-[#52525B]">
              #8F3A19
            </span>
          </div>

          <div
            className="absolute top-[100px] right-[36px] left-[36px] flex items-start gap-4 rounded-[14px] border px-5 py-4"
            style={{
              background: flipped ? "#ECFDF5" : "#FFFBEB",
              borderColor: flipped ? "#A7F3D0" : "#FDE68A",
            }}
          >
            <span
              className="mt-0.5 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-white"
              style={{ background: flipped ? "#10B981" : "#F59E0B" }}
            >
              <FontAwesomeIcon
                icon={flipped ? faCircleCheck : faSpinner}
                className={`h-[17px] w-[17px] ${flipped ? "" : "animate-spin"}`}
              />
            </span>
            <div>
              <p
                className="text-[17px] font-semibold"
                style={{ color: flipped ? "#064E3B" : "#78350F" }}
              >
                {flipped
                  ? "Payment confirmed by Bombay Archive"
                  : "Waiting for Bombay Archive to confirm"}
              </p>
              <p
                className="mt-0.5 text-[14px] leading-[1.45]"
                style={{ color: flipped ? "#047857" : "#92400E" }}
              >
                {flipped
                  ? "Updated live. A single-use Verified Review link was emailed to you."
                  : "Your 1-of-1 piece is reserved. This page updates by itself."}
              </p>
            </div>
          </div>

          <div className="absolute top-[222px] right-[36px] left-[36px] text-[14.5px]">
            {[
              ["Piece", "Handloom Indigo Overshirt"],
              ["Amount paid", "₹1,450"],
              ["UTR", "434512987654"],
              ["Delivering to", "Bandra West, Mumbai 400050"],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between border-b border-[#EEF0F2] py-[9px]">
                <span className="text-[#71717A]">{k}</span>
                <span
                  className={`font-medium text-[#111111] ${
                    k === "Amount paid" || k === "UTR" ? "font-mono-tabular" : ""
                  }`}
                >
                  {v}
                </span>
              </div>
            ))}
          </div>

          <div
            className="absolute top-[392px] right-[36px] left-[36px]"
            style={{
              opacity: easeOut(within(p, 0.7, 0.8)),
              transform: `translateY(${(1 - easeOut(within(p, 0.7, 0.8))) * 12}px)`,
            }}
          >
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-semibold text-[#111111]">Leave a review</p>
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[12.5px] font-semibold text-emerald-700">
                <FontAwesomeIcon icon={faCircleCheck} className="h-[11px] w-[11px]" />
                Verified buyer
              </span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <FontAwesomeIcon
                  key={i}
                  icon={faStar}
                  className="h-[22px] w-[22px]"
                  style={{ color: i < stars ? "#F59E0B" : "#E4E4E7" }}
                />
              ))}
            </div>
          </div>
        </div>
      </Browser>
    </>
  );
}

/* ============================================================================
   Scene 5 — Analytics dashboard (browser)
   ============================================================================ */

const K5: Keyframe[] = [
  [0, 820, 320],
  [0.05, 614, 126],
  [0.08, 614, 126, true],
  [0.55, 760, 420],
  [0.9, 940, 150],
  [1, 940, 150],
];

const CHART_DATA = [
  4, 6, 5, 9, 8, 12, 10, 14, 13, 18, 16, 15, 21, 19, 24, 22, 27, 25, 31, 29,
  34, 33, 38, 36, 42, 40, 46, 49, 52, 58,
];

function Scene5({ p }: { p: number }) {
  const onAnalytics = p >= 0.08;
  const count = easeOut(within(p, 0.12, 0.42));
  const draw = easeOut(within(p, 0.2, 0.58));
  const bars = easeOut(within(p, 0.3, 0.6));
  const newRow = easeOut(within(p, 0.62, 0.72));

  const W = 580;
  const H = 130;
  const max = 60;
  const pts = CHART_DATA.map((v, i) => [
    (i / (CHART_DATA.length - 1)) * W,
    H - (v / max) * (H - 10) - 4,
  ]);
  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;

  const stats = [
    { label: "Today", value: 4350, sub: "3 orders" },
    { label: "This month", value: 68200, sub: "44 orders · +18.4%" },
    { label: "Lifetime", value: 241900, sub: "162 orders" },
    { label: "Awaiting confirmation", value: 1450, sub: "1 pending" },
  ];

  const products = [
    { n: "Handloom Indigo Overshirt", v: "₹21,750", w: 100 },
    { n: "925 Silver Signet Ring", v: "₹19,800", w: 91 },
    { n: "Kaveri Matcha Bowl", v: "₹9,450", w: 43 },
  ];

  const rows = [
    { b: "Ananya S.", i: "Indigo Overshirt", a: "₹1,450", s: "Confirmed", c: "#047857", bg: "#ECFDF5", isNew: true },
    { b: "Rohit K.", i: "Silver Signet Ring", a: "₹2,200", s: "Shipped", c: "#0369A1", bg: "#F0F9FF", isNew: false },
    { b: "Meera P.", i: "Matcha Bowl", a: "₹1,050", s: "Pending", c: "#B45309", bg: "#FFFBEB", isNew: false },
  ];

  return (
    <Browser
      x={90}
      y={16}
      w={1020}
      h={640}
      url={onAnalytics ? "gloombook.app/dashboard?tab=analytics" : "gloombook.app/dashboard?tab=orders"}
      tab="Analytics · Gloombook"
    >
      <div className="absolute inset-0 bg-white">
        <DashNav active={onAnalytics ? "Analytics" : "Orders"} width={1020} />

        <div className="absolute top-[76px] right-[40px] left-[40px] flex items-center justify-between">
          <h3 className="font-display-brief text-[26px] font-bold text-[#111111]">Analytics</h3>
          <div className="flex items-center gap-2.5">
            <span className="rounded-full bg-[#F4F4F5] px-3.5 py-1.5 text-[13px] font-medium text-[#52525B]">
              December 2026
            </span>
            <span className="rounded-[9px] border border-[#D4D4D8] px-3.5 py-1.5 text-[13px] font-medium text-[#111111]">
              Export CSV
            </span>
          </div>
        </div>

        {/* Stats */}
        <div className="absolute top-[134px] right-[40px] left-[40px] grid grid-cols-4">
          {stats.map((s, i) => (
            <div
              key={s.label}
              className={`${i > 0 ? "border-l border-[#E5E7EB] pl-6" : ""}`}
            >
              <p className="text-[13px] text-[#71717A]">{s.label}</p>
              <p className="font-mono-tabular mt-1 text-[30px] leading-none font-bold tracking-tight text-[#111111]">
                {inr(s.value * count)}
              </p>
              <p className="mt-1.5 text-[12.5px] font-medium text-emerald-700">{s.sub}</p>
            </div>
          ))}
        </div>

        {/* Chart */}
        <div className="absolute top-[232px] left-[40px] w-[580px]">
          <p className="text-[13px] font-semibold text-[#111111]">Confirmed revenue by day</p>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="mt-2 overflow-visible">
            <defs>
              <linearGradient id="a5-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="#EEF0F2" />
            ))}
            <path d={area} fill="url(#a5-area)" opacity={draw} />
            <path
              d={line}
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - draw}
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="mt-1 flex justify-between text-[11.5px] text-[#A1A1AA]">
            <span>1 Dec</span>
            <span>15 Dec</span>
            <span>31 Dec</span>
          </div>
        </div>

        {/* Top products */}
        <div className="absolute top-[232px] left-[664px] w-[316px]">
          <p className="text-[13px] font-semibold text-[#111111]">Top products</p>
          <div className="mt-3 space-y-[14px]">
            {products.map((r) => (
              <div key={r.n}>
                <div className="flex items-center justify-between text-[13.5px]">
                  <span className="text-[#3F3F46]">{r.n}</span>
                  <span className="font-mono-tabular font-semibold text-[#111111]">{r.v}</span>
                </div>
                <div className="mt-1.5 h-[6px] rounded-full bg-[#F1F5F9]">
                  <div
                    className="h-full rounded-full bg-[#111111]"
                    style={{ width: `${r.w * bars}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Orders */}
        <div className="absolute top-[416px] right-[40px] left-[40px]">
          <div className="grid grid-cols-[1.1fr_1.5fr_0.8fr_0.9fr] border-b border-[#E5E7EB] pb-2 text-[12px] font-semibold tracking-wider text-[#A1A1AA] uppercase">
            <span>Buyer</span>
            <span>Piece</span>
            <span>Amount</span>
            <span>Status</span>
          </div>
          {rows.map((r) => (
            <div
              key={r.b}
              className="grid grid-cols-[1.1fr_1.5fr_0.8fr_0.9fr] items-center border-b border-[#F1F5F9] text-[14px]"
              style={{
                height: r.isNew ? 40 * newRow : 40,
                opacity: r.isNew ? newRow : 1,
                overflow: "hidden",
              }}
            >
              <span className="font-medium text-[#111111]">{r.b}</span>
              <span className="text-[#52525B]">{r.i}</span>
              <span className="font-mono-tabular text-[#111111]">{r.a}</span>
              <span>
                <span
                  className="rounded-full px-2.5 py-[3px] text-[12px] font-semibold"
                  style={{ color: r.c, background: r.bg }}
                >
                  {r.s}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </Browser>
  );
}

/* ============================================================================
   Scene 6 — Month-end digest + /stock (two phones)
   ============================================================================ */

const K6: Keyframe[] = [
  [0, 560, 300],
  [0.38, 850, 516],
  [0.44, 850, 516, true],
  [0.66, 906, 516],
  [0.72, 906, 516, true],
  [1, 906, 516],
];

function Scene6({ p }: { p: number }) {
  const income = 68200 * easeOut(within(p, 0.1, 0.4));
  const stock = p >= 0.72 ? 20 : p >= 0.44 ? 15 : 14;

  return (
    <>
      <Phone
        x={250}
        y={30}
        title="Gloombook Seller OS"
        subtitle="bot"
        footer={<TgInputBar />}
      >
        <div className="self-center rounded-full bg-black/25 px-3 py-[3px] text-[11.5px] font-medium text-white">
          31 December
        </div>
        {p >= 0.06 && (
          <InBubble
            time="11:59 PM"
            className=""
          >
            <p className="font-semibold">📬 December income · Bombay Archive</p>
            <p className="font-mono-tabular mt-1.5 text-[30px] leading-none font-bold tracking-tight text-black">
              {inr(income)}
            </p>
            <p className="mt-1.5 text-[13px] text-[#3C3C43]">
              44 orders · <span className="font-semibold text-emerald-700">+18.4%</span> vs
              November
            </p>
            <p className="mt-1 text-[13px] text-[#3C3C43]">
              🏆 Top: Handloom Indigo Overshirt (15 sold)
            </p>
            <p className="mt-1 text-[12.5px] text-[#8A8A8E]">
              0% commission deducted. Settled directly to your bank.
            </p>
          </InBubble>
        )}
        {p >= 0.06 && (
          <div className="grid w-[262px] grid-cols-3 gap-[6px] self-start">
            <TgKey className="!text-[12.5px]">📊 Analytics</TgKey>
            <TgKey className="!text-[12.5px]">☀️ Today</TgKey>
            <TgKey className="!text-[12.5px]">🏆 Top 5</TgKey>
          </div>
        )}
      </Phone>

      <Phone
        x={650}
        y={30}
        title="Gloombook Seller OS"
        subtitle="bot"
        footer={<TgInputBar />}
      >
        {p >= 0.04 && <OutBubble time="9:12">/stock</OutBubble>}
        {p >= 0.1 && (
          <>
            <InBubble time="9:12">
              <p className="flex items-center gap-1.5 font-semibold">
                <FontAwesomeIcon icon={faBoxesStacked} className="h-[13px] w-[13px] text-[#229ED9]" />
                Live inventory
              </p>
              <p className="mt-1.5">925 Silver Signet Ring · ₹2,200</p>
              <p className="font-mono-tabular mt-0.5 text-[15px] font-bold text-emerald-700">
                {stock} in stock
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-[12px] text-[#8A8A8E]">
                <FontAwesomeIcon icon={faTruckFast} className="h-[11px] w-[11px]" />
                Storefront updates instantly
              </p>
            </InBubble>
            <div className="w-[262px] self-start space-y-[6px]">
              <div className="flex gap-[6px]">
                <TgKey className="w-[50px] shrink-0">−1</TgKey>
                <TgKey className="flex-1">Signet ({stock})</TgKey>
                <TgKey className="w-[50px] shrink-0" pressed={p >= 0.44 && p < 0.5}>
                  +1
                </TgKey>
                <TgKey className="w-[50px] shrink-0" pressed={p >= 0.72 && p < 0.78}>
                  +5
                </TgKey>
              </div>
              <div className="grid grid-cols-2 gap-[6px]">
                <TgKey className="!text-[12.5px]">Mark sold out</TgKey>
                <TgKey className="!text-[12.5px]">✎ Set exact count</TgKey>
              </div>
            </div>
          </>
        )}
      </Phone>
    </>
  );
}

/* ============================================================================
   Player
   ============================================================================ */

const CURSORS: Keyframe[][] = [K1, K2, K3, K4, K5, K6];

export function AppDemoVideoPlayer() {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [scale, setScale] = useState(0.85);
  const [soundOn, setSoundOn] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const accRef = useRef(0);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => setScale(el.getBoundingClientRect().width / STAGE_W);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIsPlaying(false);
      setElapsedMs(4 * SCENE_MS + 0.9 * SCENE_MS);
    }
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }
    let raf = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        accRef.current += Math.min(80, now - lastFrameRef.current);
        if (accRef.current >= 32) {
          const dt = accRef.current;
          accRef.current = 0;
          setElapsedMs((prev) => (prev + dt) % TOTAL_MS);
        }
      }
      lastFrameRef.current = now;
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying]);

  const sceneIdx = Math.min(TOTAL_SCENES - 1, Math.floor(elapsedMs / SCENE_MS));
  const p = clamp01((elapsedMs - sceneIdx * SCENE_MS) / SCENE_MS);
  const chapter = CHAPTERS[sceneIdx];

  const fadeIn = easeOut(p / 0.05);
  const fadeOut = 1 - easeOut((p - 0.95) / 0.05);
  const sceneOpacity = Math.min(fadeIn, fadeOut);

  const cursor = cursorAt(CURSORS[sceneIdx], p);

  function selectChapter(idx: number) {
    setElapsedMs(idx * SCENE_MS + 60);
    lastFrameRef.current = null;
  }

  // Recorded neural-voice narration (public/audio/scene-N.wav). Starts only after the
  // viewer taps Sound, since browsers block autoplay audio.
  useEffect(() => {
    if (!soundOn || !isPlaying) return;
    const audio = new Audio(`/audio/scene-${sceneIdx + 1}.wav`);
    audio.preload = "auto";
    audio.volume = 1;
    audio.play().catch(() => setSoundOn(false));
    return () => {
      audio.pause();
      audio.src = "";
    };
  }, [sceneIdx, soundOn, isPlaying]);

  const scenes = [Scene1, Scene2, Scene3, Scene4, Scene5, Scene6];
  const ActiveScene = scenes[sceneIdx];

  const scenePresence = Math.min(fadeIn, fadeOut);

  return (
    <div className="mt-3 select-none sm:-mx-6 lg:-mx-14">
      <div
        className="relative overflow-hidden border-y border-slate-200/80 bg-[#F8FAFC]/55 py-3 sm:py-5"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 28%, rgba(255,255,255,0.98) 0%, rgba(248,250,252,0.72) 42%, rgba(241,245,249,0.2) 100%)",
        }}
      >
        <div
          ref={wrapRef}
          className="relative w-full overflow-hidden"
          style={{
            height: STAGE_H * scale,
            background:
              "radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.58), transparent 62%)",
          }}
          role="img"
          aria-label={`Gloombook product walkthrough: ${chapter.title}`}
        >
          <div
            className="absolute top-0 left-0 origin-top-left will-change-transform"
            style={{
              width: STAGE_W,
              height: STAGE_H,
              transform: `scale(${scale})`,
            }}
          >
            <div
              className="absolute inset-0 will-change-transform"
              style={{
                opacity: sceneOpacity,
                transform: `scale(${0.985 + scenePresence * 0.015}) translateY(${(1 - scenePresence) * 7}px)`,
                transformOrigin: "50% 48%",
                filter: `blur(${(1 - scenePresence) * 0.35}px)`,
              }}
            >
              <ActiveScene p={p} />
              <Cursor x={cursor.x} y={cursor.y} click={cursor.click} />
            </div>
          </div>
        </div>
      </div>

      {/* Timeline + controls */}
      <div className="mx-auto mt-6 max-w-3xl px-6">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            aria-label={isPlaying ? "Pause walkthrough" : "Play walkthrough"}
            className="mt-[-9px] flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111111] text-white shadow-sm transition-transform hover:scale-105 active:scale-95"
          >
            <FontAwesomeIcon icon={isPlaying ? faPause : faPlay} className="h-3 w-3" />
          </button>

          <div className="grid min-w-0 flex-1 grid-cols-6 gap-2 sm:gap-3" role="tablist" aria-label="Walkthrough chapters">
            {CHAPTERS.map((c, i) => {
              const active = i === sceneIdx;
              const fill = i < sceneIdx ? 100 : active ? p * 100 : 0;
              return (
                <button
                  key={c.label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectChapter(i)}
                  className="group min-w-0 text-left"
                >
                  <span className="block h-[3px] w-full overflow-hidden rounded-full bg-[#E4E4E7]">
                    <span
                      className="block h-full rounded-full bg-[#111111]"
                      style={{ width: `${fill}%` }}
                    />
                  </span>
                  <span
                    className={`mt-2.5 block truncate text-[12px] font-medium transition-colors ${
                      active ? "text-[#111111]" : "text-[#A1A1AA] group-hover:text-[#52525B]"
                    }`}
                  >
                    <span className="font-mono-tabular mr-1 hidden text-[10.5px] sm:inline">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {c.label}
                  </span>
                </button>
              );
            })}
          </div>

          {(
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              aria-pressed={soundOn}
              aria-label={soundOn ? "Turn narration off" : "Turn narration on"}
              className={`mt-[-9px] flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border px-3.5 text-[12.5px] font-medium transition-all active:scale-95 ${
                soundOn
                  ? "border-[#111111] bg-[#111111] text-white"
                  : "border-[#D4D4D8] bg-white text-[#111111] hover:border-[#A1A1AA]"
              }`}
            >
              <FontAwesomeIcon
                icon={soundOn ? faVolumeHigh : faVolumeXmark}
                className="h-[14px] w-[14px]"
              />
              <span className="hidden sm:inline">{soundOn ? "Narration on" : "Play with sound"}</span>
            </button>
          )}
        </div>

        <div className="mt-8 text-center">
          <p className="font-display-brief text-xl font-bold text-[#111111] sm:text-2xl">
            {chapter.title}
          </p>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#6E6E73] sm:text-base">
            {chapter.subtitle}
          </p>
        </div>
      </div>
    </div>
  );
}
