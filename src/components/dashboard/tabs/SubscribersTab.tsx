"use client";

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faEnvelope,
  faLock,
  faMagnifyingGlass,
  faPhone,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { formatIstDateTime } from "@/lib/time";
import type { StudioSubscriber } from "@/types/domain";

export interface SubscribersTabProps {
  isPro: boolean;
  subscribers: StudioSubscriber[];
  subscriberCount: number;
  onRequestProUpgrade: (reason?: string) => void;
}

export function SubscribersTab({
  isPro,
  subscribers,
  subscriberCount,
  onRequestProUpgrade,
}: SubscribersTabProps) {
  const [query, setQuery] = useState("");
  const totalCount = Math.max(subscriberCount, subscribers.length);

  if (!isPro) {
    return (
      <div className="py-8">
        {totalCount > 0 ? (
          <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_14px_38px_-26px_rgba(15,23,42,0.18)] sm:p-8">
            <div className="flex flex-col items-center text-center">
              <FontAwesomeIcon
                icon={faUsers}
                className="h-8 w-8 text-[#0F172A]"
              />
              <span className="mt-3 rounded-full bg-emerald-50 px-3 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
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
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-400">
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
                  <span className="text-[11px] font-medium text-[#64748B]">
                    Locked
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
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1E293B]"
              >
                Upgrade to Know Your Subscribers →
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/90 bg-[#FAFAFC] px-6 py-14 text-center">
            <FontAwesomeIcon
              icon={faUsers}
              className="h-7 w-7 text-slate-300"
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

  return (
    <div className="space-y-5 py-8">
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
          <div className="flex h-9 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] sm:w-64">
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
          {filtered.map((sub) => (
            <div
              key={sub.id}
              className="flex flex-col justify-between gap-2.5 px-1 py-4 sm:flex-row sm:items-center sm:px-2"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
                  {(sub.name || sub.email || "S").charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {sub.name}
                    </p>
                    {sub.pushEnabled && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                        <FontAwesomeIcon icon={faBell} className="h-2.5 w-2.5" />
                        Push Active
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569]">
                    <a
                      href={`mailto:${sub.email}`}
                      className="inline-flex items-center gap-1.5 hover:text-[#0F172A] hover:underline"
                    >
                      <FontAwesomeIcon
                        icon={faEnvelope}
                        className="h-3 w-3 opacity-60"
                      />
                      {sub.email}
                    </a>
                    {sub.phone && (
                      <a
                        href={`tel:+91${sub.phone}`}
                        className="font-mono-tabular inline-flex items-center gap-1.5 hover:text-[#0F172A] hover:underline"
                      >
                        <FontAwesomeIcon
                          icon={faPhone}
                          className="h-3 w-3 opacity-60"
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
