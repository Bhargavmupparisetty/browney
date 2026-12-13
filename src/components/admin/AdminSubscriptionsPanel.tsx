"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  QrCode,
  Upload,
  XCircle,
} from "lucide-react";
import { PLAN_PRICING } from "@/config/plans";
import { uploadImageToR2 } from "@/lib/storage/image-webp";
import { formatInr, formatIstDateTime } from "@/lib/time";
import type { SubscriptionPaymentWithSignedProof } from "@/modules/billing/subscription.service";
import type { PlatformBillingConfig } from "@/types/domain";

interface AdminSubscriptionsPanelProps {
  initialBillingConfig: PlatformBillingConfig;
  initialPayments: SubscriptionPaymentWithSignedProof[];
}

export function AdminSubscriptionsPanel({
  initialBillingConfig,
  initialPayments,
}: AdminSubscriptionsPanelProps) {
  const [qrUrl, setQrUrl] = useState(initialBillingConfig.razorpayQrUrl || "");
  const [upiId, setUpiId] = useState(initialBillingConfig.upiId || "");
  const [payeeName, setPayeeName] = useState(
    initialBillingConfig.payeeName || "Gloombook Studio"
  );
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const [payments, setPayments] =
    useState<SubscriptionPaymentWithSignedProof[]>(initialPayments);
  const [statusFilter, setStatusFilter] = useState<
    "PENDING" | "APPROVED" | "REJECTED" | "ALL"
  >("PENDING");
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const visiblePayments =
    statusFilter === "ALL"
      ? payments
      : payments.filter((p) => p.status === statusFilter);

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    setFeedback(null);
    try {
      const uploaded = await uploadImageToR2({
        file,
        scope: "admin_billing_qr",
      });
      if (uploaded.publicUrl) {
        setQrUrl(uploaded.publicUrl);
        setFeedback({
          tone: "ok",
          text: "Razorpay QR uploaded. Click Save Billing QR Settings to publish.",
        });
      }
    } catch (err) {
      setFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "QR upload failed.",
      });
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleSaveBillingConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpayQrUrl: qrUrl,
          upiId,
          payeeName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to save QR config.");
      }
      setFeedback({
        tone: "ok",
        text: "Platform Razorpay QR settings saved.",
      });
    } catch (err) {
      setFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to save QR config.",
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleReview(
    paymentId: string,
    action: "APPROVE" | "REJECT"
  ) {
    setBusyPaymentId(`${paymentId}:${action}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, action }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not update payment.");
      }
      const updated = json.data.payment;
      setPayments((prev) =>
        prev.map((item) =>
          item.id === paymentId ? { ...item, ...updated } : item
        )
      );
      setFeedback({
        tone: "ok",
        text:
          action === "APPROVE"
            ? "Studio Pro activated & seller notified via Email + Telegram!"
            : "Payment marked rejected & seller notified.",
      });
    } catch (err) {
      setFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Review action failed.",
      });
    } finally {
      setBusyPaymentId(null);
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Platform Razorpay QR Configuration */}
      <form
        onSubmit={handleSaveBillingConfig}
        className="rounded-2xl border border-[#E4E4E7] bg-white p-5"
      >
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[#111111]" />
          <h2 className="text-sm font-semibold text-[#111111]">
            Platform Razorpay QR Configuration
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[#52525B]">
          Shown to sellers when upgrading or renewing Studio Pro (₹199/mo or ₹894
          for 6 months).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="flex items-center gap-3 sm:col-span-5">
            {qrUrl && (
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrUrl}
                  alt="Platform Razorpay QR"
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <label className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#FAFAFA] px-3 text-xs font-medium text-[#111111] hover:border-[#111111]">
              <Upload className="h-3.5 w-3.5" />
              <span className="truncate">
                {uploadingQr
                  ? "Uploading..."
                  : qrUrl
                    ? "Replace Razorpay QR"
                    : "Upload Razorpay QR Image"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleQrUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="sm:col-span-4">
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="Optional UPI ID (e.g. gloombook@icici)"
              className="h-10 w-full rounded-xl border border-[#E4E4E7] px-3 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={savingConfig || uploadingQr}
              className="flex h-10 w-full items-center justify-center rounded-xl bg-[#111111] px-4 text-xs font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
            >
              {savingConfig ? "Saving..." : "Save Billing QR"}
            </button>
          </div>
        </div>
      </form>

      {/* Subscription Payment Queue */}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(["PENDING", "APPROVED", "REJECTED", "ALL"] as const).map((key) => {
            const count =
              key === "ALL"
                ? payments.length
                : payments.filter((p) => p.status === key).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  statusFilter === key
                    ? "bg-[#111111] text-white"
                    : "border border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#111111] hover:text-[#111111]"
                }`}
              >
                {key.charAt(0) + key.slice(1).toLowerCase()} ({count})
              </button>
            );
          })}
        </div>

        {visiblePayments.length === 0 ? (
          <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-10 text-center text-xs text-[#52525B]">
            No subscription payments in this tab.
          </div>
        ) : (
          <div className="space-y-3">
            {visiblePayments.map((p) => {
              const meta = PLAN_PRICING[p.cycle];
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E4E4E7] bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#111111]">
                        {p.businessName}
                      </span>
                      {p.sellerSlug && (
                        <a
                          href={`/gloombook/${p.sellerSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#52525B] hover:underline"
                        >
                          /gloombook/{p.sellerSlug}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200">
                        {meta.label} · {formatInr(p.amountInr)}
                      </span>
                    </div>
                    <p className="text-[#52525B]">
                      {p.sellerEmail} · UTR{" "}
                      <code className="rounded bg-[#F4F4F5] px-1.5 py-0.5 font-mono font-semibold text-[#111111]">
                        {p.utrNumber}
                      </code>{" "}
                      · Submitted {formatIstDateTime(p.createdAt)} IST
                    </p>
                    {p.activatedExpiresAt && (
                      <p className="font-medium text-emerald-700">
                        Activated until {formatIstDateTime(p.activatedExpiresAt)} IST
                      </p>
                    )}
                    {p.signedScreenshotUrl && (
                      <a
                        href={p.signedScreenshotUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#111111] underline"
                      >
                        View Payment Screenshot ↗
                      </a>
                    )}
                  </div>

                  {p.status === "PENDING" ? (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={busyPaymentId !== null}
                        onClick={() => void handleReview(p.id, "APPROVE")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {busyPaymentId === `${p.id}:APPROVE` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve &amp; Activate Pro
                      </button>
                      <button
                        type="button"
                        disabled={busyPaymentId !== null}
                        onClick={() => void handleReview(p.id, "REJECT")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {busyPaymentId === `${p.id}:REJECT` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                        p.status === "APPROVED"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {p.status}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
