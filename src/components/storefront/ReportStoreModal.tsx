"use client";

import { useState } from "react";
import { CheckCircle2, Flag, Loader2, X } from "lucide-react";
import type { SellerProfile } from "@/types/domain";

const REPORT_REASONS = [
  { id: "NON_DELIVERY", label: "Paid via UPI, order not delivered" },
  { id: "FAKE_OR_PROHIBITED", label: "Counterfeit, scam, or prohibited items" },
  { id: "WRONG_UPI_SCAM", label: "Misleading payment / impersonation" },
  { id: "OTHER", label: "Other safety or legal concern" },
] as const;

export function ReportStoreModal({
  seller,
  onClose,
}: {
  seller: SellerProfile;
  onClose: () => void;
}) {
  const [reason, setReason] =
    useState<(typeof REPORT_REASONS)[number]["id"]>("NON_DELIVERY");
  const [orderRef, setOrderRef] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/reports/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId: seller.id,
          reason,
          orderRef: orderRef.trim(),
          reporterEmail: reporterEmail.trim(),
          details: details.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not submit report.");
      }
      setSubmittedId(json.data.reportId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-slate-200/80 bg-white text-[#0F172A] shadow-2xl shadow-slate-900/15 sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-5">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
              <Flag className="h-3 w-3 text-red-600" />
              Grievance &amp; Safety Report
            </p>
            <h3 className="font-display-brief mt-0.5 text-lg font-bold text-[#0F172A]">
              Report {seller.businessName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="rounded-xl bg-[#F5F5F7] p-2 text-[#475569] transition-colors hover:bg-[#E8E8ED] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {submittedId ? (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
              <h4 className="font-display-brief text-xl font-bold">
                Report Logged
              </h4>
              <p className="text-xs leading-relaxed text-[#475569]">
                Reference <code className="font-semibold">{submittedId.slice(0, 8).toUpperCase()}</code>{" "}
                has been saved for safety review. For urgent bank/UPI disputes,
                also report the transaction inside your UPI app.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 h-10 w-full rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B]"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Reason <span className="text-red-500">*</span>
                </label>
                <select
                  value={reason}
                  onChange={(e) =>
                    setReason(e.target.value as (typeof REPORT_REASONS)[number]["id"])
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#334155]">
                    Order / UTR Ref{" "}
                    <span className="font-normal text-[#94A3B8]">(optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={orderRef}
                    onChange={(e) => setOrderRef(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155]">
                    Your Email{" "}
                    <span className="font-normal text-[#94A3B8]">(optional)</span>
                  </label>
                  <input
                    type="email"
                    maxLength={160}
                    value={reporterEmail}
                    onChange={(e) => setReporterEmail(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#334155]">
                    Details <span className="text-red-500">*</span>
                  </label>
                  <span className="font-mono-tabular text-[11px] text-[#64748B]">
                    {details.length}/800
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  maxLength={800}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Submit Report"
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
