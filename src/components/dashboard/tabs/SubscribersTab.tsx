"use client";

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faBell,
  faCheck,
  faCopy,
  faDownload,
  faEnvelope,
  faFileExcel,
  faLock,
  faMagnifyingGlass,
  faPhone,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import {
  exportSubscribersReport,
  type ReportSellerMeta,
} from "@/lib/export/seller-reports";
import { formatIstDateTime } from "@/lib/time";
import type { StudioSubscriber } from "@/types/domain";

const AVATAR_PASTELS = [
  "bg-[#F3E8FD] text-[#681DA8]",
  "bg-[#E8F0FE] text-[#174EA6]",
  "bg-[#E6F4EA] text-[#0D652D]",
  "bg-[#E4F7FB] text-[#005766]",
  "bg-[#FEF7E0] text-[#8F4D00]",
] as const;

export interface SubscribersTabProps {
  isPro: boolean;
  subscribers: StudioSubscriber[];
  subscriberCount: number;
  sellerMeta?: ReportSellerMeta;
  onRequestProUpgrade: (reason?: string) => void;
}

export function SubscribersTab({
  isPro,
  subscribers,
  subscriberCount,
  sellerMeta,
  onRequestProUpgrade,
}: SubscribersTabProps) {
  const [query, setQuery] = useState("");
  const [copiedSheets, setCopiedSheets] = useState(false);
  const [exporting, setExporting] = useState(false);
  const totalCount = Math.max(subscriberCount, subscribers.length);

  if (!isPro) {
    return (
      <div className="py-8">
        {totalCount > 0 ? (
          <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-purple-200/70 bg-white p-6 shadow-[0_14px_38px_-26px_rgba(147,52,230,0.22)] sm:p-8">
            <div className="flex flex-col items-center text-center">
              <FontAwesomeIcon
                icon={faUsers}
                className="h-8 w-8 text-[#9334E6]"
              />
              <span className="mt-3 rounded-full bg-[#F3E8FD] px-3 py-0.5 text-[11px] font-semibold text-[#681DA8]">
                {totalCount === 1
                  ? "1 Studio Subscriber"
                  : `${totalCount} Studio Subscribers`}
              </span>
              <h2 className="font-display-brief mt-3 text-xl font-bold text-[#0F172A] sm:text-2xl">
                {totalCount === 1
                  ? "Someone subscribed to your studio"
                  : `${totalCount} people subscribed to your studio`}
              </h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[#475569] sm:text-sm">
                Upgrade to Studio Pro to know about them — view their name,
                email, and phone details to turn them into your regular
                customers.
              </p>
            </div>

            {/* Masked Preview Rows */}
            <div className="mt-6 divide-y divide-slate-200/70 border-y border-slate-200/80">
              {Array.from({ length: Math.min(totalCount, 3) }, (_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 py-3.5 select-none"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3E8FD] text-xs font-semibold text-[#9334E6]">
                      <FontAwesomeIcon icon={faLock} className="h-3 w-3" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold tracking-wider text-slate-400 blur-[3px]">
                        Studio Subscriber {idx + 1}
                      </p>
                      <p className="text-xs text-slate-400 blur-[3px]">
                        subscriber{idx + 1}@example.com
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#F3E8FD] px-2 py-0.5 text-[10px] font-semibold text-[#681DA8]">
                    Pro Unlock
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  onRequestProUpgrade(
                    "Someone subscribed to your studio — upgrade to Studio Pro to see your subscribers and turn them into regular customers."
                  )
                }
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#9334E6] px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#7B1FA2]"
              >
                Upgrade to Know Your Subscribers →
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-purple-200/80 bg-[#F3E8FD]/30 px-6 py-14 text-center">
            <FontAwesomeIcon
              icon={faUsers}
              className="h-7 w-7 text-[#9334E6]/60"
            />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              No studio subscribers yet
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#64748B]">
              When buyers tap <strong>Subscribe</strong> on your storefront or
              product pages, you&apos;ll be notified right here. Upgrade to
              Studio Pro anytime to view their full contact details.
            </p>
          </div>
        )}
      </div>
    );
  }

  const cleanQ = query.trim().toLowerCase();
  const filtered = cleanQ
    ? subscribers.filter(
        (s) =>
          s.name.toLowerCase().includes(cleanQ) ||
          s.email.toLowerCase().includes(cleanQ) ||
          (s.phone || "").includes(cleanQ)
      )
    : subscribers;

  const anonymousPushOnlyCount = Math.max(0, totalCount - subscribers.length);
  const pushEnabledCount = subscribers.filter((s) => s.pushEnabled).length;
  const phoneReachableCount = subscribers.filter((s) => Boolean(s.phone)).length;
  const reportSeller: ReportSellerMeta = sellerMeta || {
    businessName: "Gloombook Studio",
    slug: "studio",
  };

  async function handleExport(format: "excel" | "csv") {
    if (filtered.length === 0) return;
    setExporting(true);
    try {
      await exportSubscribersReport({
        format,
        subscribers: filtered,
        seller: reportSeller,
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleCopySheets() {
    if (filtered.length === 0) return;
    const tsv = await exportSubscribersReport({
      format: "tsv",
      subscribers: filtered,
      seller: reportSeller,
    });
    if (typeof tsv === "string" && tsv.length > 0) {
      await navigator.clipboard?.writeText(tsv);
      setCopiedSheets(true);
      setTimeout(() => setCopiedSheets(false), 3000);
    }
  }

  return (
    <div className="space-y-5 py-8">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-3.5">
        <div className="rounded-2xl bg-[#F3E8FD] p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#681DA8]">
              Total Subscribers
            </span>
            <FontAwesomeIcon
              icon={faUsers}
              className="h-3.5 w-3.5 text-[#9334E6]"
            />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#3E0F66]">
            {totalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#681DA8]/80">
            Restock &amp; new-drop followers
          </p>
        </div>

        <div className="rounded-2xl bg-[#E6F4EA] p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0D652D]">
              Push Enabled
            </span>
            <FontAwesomeIcon
              icon={faBell}
              className="h-3.5 w-3.5 text-[#1E8E3E]"
            />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#063B1A]">
            {pushEnabledCount + anonymousPushOnlyCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#0D652D]/80">
            Instant browser alert subscribers
          </p>
        </div>

        <div className="rounded-2xl bg-[#E8F0FE] p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#174EA6]">
              Phone Reachable
            </span>
            <FontAwesomeIcon
              icon={faPhone}
              className="h-3.5 w-3.5 text-[#1A73E8]"
            />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0D2B5C]">
            {phoneReachableCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#174EA6]/80">
            Direct WhatsApp / call leads
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
            Studio Subscribers ({totalCount})
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Buyers who subscribed to your studio for new drops and restock
            updates.
          </p>
        </div>

        {subscribers.length > 0 && (
          <div className="flex h-9 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#9334E6] sm:w-64">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, phone..."
              className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
            />
          </div>
        )}
      </div>

      {subscribers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[#475569]">
            <FontAwesomeIcon
              icon={faFileExcel}
              className="h-3.5 w-3.5 shrink-0 text-[#1E8E3E]"
            />
            <span>
              Export {filtered.length}{" "}
              {filtered.length === 1 ? "subscriber" : "subscribers"} to spreadsheet
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={exporting || filtered.length === 0}
              onClick={() => handleExport("excel")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#E6F4EA] px-2.5 text-[11px] font-semibold text-[#0D652D] transition-colors hover:bg-[#CEEAD6] disabled:opacity-50"
            >
              <FontAwesomeIcon icon={faFileExcel} className="h-3 w-3 shrink-0" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={exporting || filtered.length === 0}
              onClick={() => handleExport("csv")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#E8F0FE] px-2.5 text-[11px] font-semibold text-[#174EA6] transition-colors hover:bg-[#D2E3FC] disabled:opacity-50"
            >
              <FontAwesomeIcon icon={faDownload} className="h-3 w-3 shrink-0" />
              CSV
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleCopySheets}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                copiedSheets
                  ? "bg-[#E6F4EA] text-[#0D652D]"
                  : "bg-[#F3E8FD] text-[#681DA8] hover:bg-[#E9D2FD]"
              }`}
            >
              <FontAwesomeIcon
                icon={copiedSheets ? faCheck : faCopy}
                className="h-3 w-3 shrink-0"
              />
              {copiedSheets ? "Copied! Paste in Sheets" : "Copy for Google Sheets"}
            </button>
            <a
              href="https://sheets.new"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-medium text-[#1A73E8] ring-1 ring-slate-200 transition-colors hover:bg-[#E8F0FE]"
            >
              Google Sheets
              <FontAwesomeIcon
                icon={faArrowUpRightFromSquare}
                className="h-2.5 w-2.5 shrink-0"
              />
            </a>
          </div>
        </div>
      )}

      {subscribers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/90 bg-[#FAFAFC] px-6 py-14 text-center">
          <FontAwesomeIcon icon={faUsers} className="h-7 w-7 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            {anonymousPushOnlyCount > 0
              ? `${anonymousPushOnlyCount} browser push ${
                  anonymousPushOnlyCount === 1 ? "subscriber" : "subscribers"
                }`
              : "No studio subscribers yet"}
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#64748B]">
            {anonymousPushOnlyCount > 0
              ? "New subscribers who tap Subscribe on your storefront will appear here with their name, email, and phone."
              : "Buyers who tap Subscribe on your storefront or product pages appear here with their contact details."}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#64748B]">
          No subscribers match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 border-y border-slate-200/80">
          {filtered.map((sub, idx) => (
            <div
              key={sub.id}
              className="flex flex-col justify-between gap-2.5 px-1 py-4 sm:flex-row sm:items-center sm:px-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    AVATAR_PASTELS[idx % AVATAR_PASTELS.length]
                  }`}
                >
                  {(sub.name || sub.email || "S").charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {sub.name}
                    </p>
                    {sub.pushEnabled && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#0D652D]">
                        <FontAwesomeIcon icon={faBell} className="h-2.5 w-2.5" />
                        Push Active
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569]">
                    <a
                      href={`mailto:${sub.email}`}
                      className="inline-flex items-center gap-1.5 hover:text-[#1A73E8] hover:underline"
                    >
                      <FontAwesomeIcon
                        icon={faEnvelope}
                        className="h-3 w-3 text-[#1A73E8]/70"
                      />
                      {sub.email}
                    </a>
                    {sub.phone && (
                      <a
                        href={`tel:+91${sub.phone}`}
                        className="font-mono-tabular inline-flex items-center gap-1.5 hover:text-[#1E8E3E] hover:underline"
                      >
                        <FontAwesomeIcon
                          icon={faPhone}
                          className="h-3 w-3 text-[#1E8E3E]/75"
                        />
                        +91 {sub.phone}
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <span className="font-mono-tabular shrink-0 text-[11px] text-[#64748B]">
                Subscribed {formatIstDateTime(sub.createdAt)} IST
              </span>
            </div>
          ))}
        </div>
      )}

      {anonymousPushOnlyCount > 0 && subscribers.length > 0 && (
        <p className="text-xs text-[#64748B]">
          + {anonymousPushOnlyCount} earlier browser push{" "}
          {anonymousPushOnlyCount === 1 ? "subscriber" : "subscribers"} receiving
          new-drop notifications.
        </p>
      )}
    </div>
  );
}
