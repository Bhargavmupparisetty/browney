"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShieldBan,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { StoreReportRecord } from "@/app/api/admin/reports/route";
import { AdminSubscriptionsPanel } from "@/components/admin/AdminSubscriptionsPanel";
import { formatIstDateTime } from "@/lib/time";
import type { SubscriptionPaymentWithSignedProof } from "@/modules/billing/subscription.service";
import type { PlatformBillingConfig } from "@/types/domain";

interface AdminReportsClientProps {
  initialReports: StoreReportRecord[];
  initialBillingConfig: PlatformBillingConfig;
  initialPayments: SubscriptionPaymentWithSignedProof[];
  adminEmail: string;
}

type StatusFilter = "ALL" | "OPEN" | "RESOLVED" | "DISMISSED";

export function AdminReportsClient({
  initialReports,
  initialBillingConfig,
  initialPayments,
  adminEmail,
}: AdminReportsClientProps) {
  const [adminTab, setAdminTab] = useState<"reports" | "subscriptions">(
    initialPayments.some((p) => p.status === "PENDING")
      ? "subscriptions"
      : "reports"
  );
  const [reports, setReports] = useState<StoreReportRecord[]>(initialReports);
  const [filter, setFilter] = useState<StatusFilter>("OPEN");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suspendingId, setSuspendingId] = useState<string | null>(null);
  const [suspendReasonDraft, setSuspendReasonDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const visibleReports = useMemo(() => {
    if (filter === "ALL") return reports;
    return reports.filter((r) => r.status === filter);
  }, [reports, filter]);

  const counts = useMemo(
    () => ({
      ALL: reports.length,
      OPEN: reports.filter((r) => r.status === "OPEN").length,
      RESOLVED: reports.filter((r) => r.status === "RESOLVED").length,
      DISMISSED: reports.filter((r) => r.status === "DISMISSED").length,
    }),
    [reports]
  );

  async function runAction(
    reportId: string,
    sellerId: string,
    action: "RESOLVE" | "DISMISS" | "SUSPEND_STORE" | "RESTORE_STORE",
    suspensionReason?: string
  ) {
    setBusyId(`${reportId}:${action}`);
    setError(null);
    setToast(null);

    try {
      const res = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId,
          action,
          ...(action === "SUSPEND_STORE" && suspensionReason?.trim()
            ? { suspensionReason: suspensionReason.trim() }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message || "Action failed.");
      }

      const nextSuspended: boolean = Boolean(json.data?.sellerSuspended);
      const nextStatus: StoreReportRecord["status"] = json.data?.status;
      const nextReason: string | null = json.data?.sellerSuspensionReason ?? null;

      setReports((prev) =>
        prev.map((r) => {
          if (r.id === reportId) {
            return {
              ...r,
              status: nextStatus || r.status,
              sellerSuspended:
                action === "SUSPEND_STORE" || action === "RESTORE_STORE"
                  ? nextSuspended
                  : r.sellerSuspended,
              sellerSuspensionReason:
                action === "SUSPEND_STORE" || action === "RESTORE_STORE"
                  ? nextReason
                  : r.sellerSuspensionReason,
              ...(action === "RESTORE_STORE"
                ? { sellerAppealMessage: null, sellerAppealSubmittedAt: null }
                : {}),
              resolvedBy: adminEmail,
              resolvedAt: new Date().toISOString(),
            };
          }
          if (
            (action === "SUSPEND_STORE" || action === "RESTORE_STORE") &&
            r.sellerId === sellerId
          ) {
            return {
              ...r,
              sellerSuspended: nextSuspended,
              sellerSuspensionReason: nextReason,
              ...(action === "RESTORE_STORE"
                ? { sellerAppealMessage: null, sellerAppealSubmittedAt: null }
                : {}),
            };
          }
          return r;
        })
      );

      if (action === "SUSPEND_STORE") {
        setSuspendingId(null);
        setSuspendReasonDraft("");
      }

      setToast(
        action === "SUSPEND_STORE"
          ? "Store suspended and hidden from public storefront."
          : action === "RESTORE_STORE"
            ? "Store restored and live again."
            : action === "RESOLVE"
              ? "Report marked as resolved."
              : "Report dismissed."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update report.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111111]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E7] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] text-[#52525B] transition hover:bg-[#F4F4F5] hover:text-[#111111]"
              aria-label="Back to Dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#111111]">
                Admin Console
              </h1>
              <p className="text-xs text-[#52525B]">Moderation &amp; Studio Pro Billing · {adminEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdminTab("subscriptions")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                adminTab === "subscriptions"
                  ? "bg-[#111111] text-white"
                  : "border border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111111]"
              }`}
            >
              Pro Subscriptions (
              {initialPayments.filter((p) => p.status === "PENDING").length} Pending)
            </button>
            <button
              type="button"
              onClick={() => setAdminTab("reports")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                adminTab === "reports"
                  ? "bg-[#111111] text-white"
                  : "border border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111111]"
              }`}
            >
              Reports ({counts.OPEN} Open)
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {adminTab === "subscriptions" ? (
          <AdminSubscriptionsPanel
            initialBillingConfig={initialBillingConfig}
            initialPayments={initialPayments}
          />
        ) : (
          <>
        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {toast && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {toast}
          </div>
        )}

        <div className="mb-5 flex flex-wrap gap-2">
          {(["OPEN", "RESOLVED", "DISMISSED", "ALL"] as StatusFilter[]).map((key) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-[#111111] text-white"
                    : "border border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#111111] hover:text-[#111111]"
                }`}
              >
                {key.charAt(0) + key.slice(1).toLowerCase()} ({counts[key]})
              </button>
            );
          })}
        </div>

        {visibleReports.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] px-6 py-12 text-center">
            <ShieldCheck className="mx-auto mb-2.5 h-6 w-6 text-[#52525B]" />
            <p className="text-sm font-medium text-[#111111]">
              No {filter === "ALL" ? "" : filter.toLowerCase()} reports
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              Submitted storefront abuse reports appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleReports.map((report) => {
              const isBusy = busyId?.startsWith(`${report.id}:`);
              return (
                <article
                  key={report.id}
                  className="rounded-2xl border border-[#E4E4E7] bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 text-[11px] font-medium text-[#111111]">
                          <AlertTriangle className="h-3 w-3 text-[#52525B]" />
                          {report.reason.replace(/_/g, " ")}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            report.status === "OPEN"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : report.status === "RESOLVED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]"
                          }`}
                        >
                          {report.status}
                        </span>
                        {report.sellerSuspended && (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                            Store Suspended
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <h2 className="text-sm font-semibold text-[#111111]">
                          {report.businessName}
                        </h2>
                        <Link
                          href={`/gloombook/${report.sellerSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#52525B] underline decoration-[#E4E4E7] underline-offset-2 hover:text-[#111111]"
                        >
                          /gloombook/{report.sellerSlug}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>

                    <span className="text-xs text-[#52525B]">
                      {formatIstDateTime(report.createdAt)} IST
                    </span>
                  </div>

                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#27272A]">
                    {report.details}
                  </p>

                  {report.sellerAppealMessage && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                      <p className="font-semibold">
                        Seller Appeal
                        {report.sellerAppealSubmittedAt
                          ? ` · ${formatIstDateTime(report.sellerAppealSubmittedAt)} IST`
                          : ""}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                        {report.sellerAppealMessage}
                      </p>
                    </div>
                  )}

                  {report.sellerSuspended && report.sellerSuspensionReason && (
                    <p className="mt-2 text-xs text-red-700">
                      Suspension reason: {report.sellerSuspensionReason}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52525B]">
                    {report.reporterEmail && (
                      <span>Reporter: {report.reporterEmail}</span>
                    )}
                    {report.orderRef && <span>Order Ref: {report.orderRef}</span>}
                    {report.resolvedBy && (
                      <span>
                        Updated by {report.resolvedBy}
                        {report.resolvedAt
                          ? ` · ${formatIstDateTime(report.resolvedAt)} IST`
                          : ""}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#F4F4F5] pt-3">
                    {report.status !== "RESOLVED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(report.id, report.sellerId, "RESOLVE")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#27272A] disabled:opacity-50"
                      >
                        {busyId === `${report.id}:RESOLVE` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Resolve
                      </button>
                    )}

                    {report.status === "OPEN" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(report.id, report.sellerId, "DISMISS")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] transition hover:bg-[#F4F4F5] disabled:opacity-50"
                      >
                        {busyId === `${report.id}:DISMISS` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Dismiss
                      </button>
                    )}

                    {report.sellerSuspended ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(report.id, report.sellerId, "RESTORE_STORE")
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        {busyId === `${report.id}:RESTORE_STORE` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        Restore Store
                      </button>
                    ) : suspendingId === report.id ? (
                      <div className="flex w-full flex-wrap items-center gap-2 pt-1 sm:w-auto">
                        <input
                          type="text"
                          value={suspendReasonDraft}
                          onChange={(e) => setSuspendReasonDraft(e.target.value)}
                          placeholder="Reason shown to seller (optional)"
                          className="h-8 min-w-[200px] flex-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs text-[#111111] focus:border-red-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            runAction(
                              report.id,
                              report.sellerId,
                              "SUSPEND_STORE",
                              suspendReasonDraft
                            )
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {busyId === `${report.id}:SUSPEND_STORE` && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          Confirm Suspend
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSuspendingId(null);
                            setSuspendReasonDraft("");
                          }}
                          className="h-8 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs text-[#52525B] hover:bg-[#F4F4F5]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setSuspendingId(report.id);
                          setSuspendReasonDraft("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        <ShieldBan className="h-3.5 w-3.5" />
                        Suspend Store
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </>
        )}
      </main>
    </div>
  );
}
