"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faCircleCheck,
  faCircleNotch,
  faClock,
  faCloudArrowUp,
  faCopy,
  faQrcode,
  faWandMagicSparkles,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { UTR_REGEX } from "@/config/constants";
import {
  getSellerPlanStatus,
  PLAN_PRICING,
  type SubscriptionBillingCycle,
} from "@/config/plans";
import { uploadImageToR2 } from "@/lib/storage/image-webp";
import { extractUtrFromScreenshot } from "@/lib/storage/screenshot-ocr";
import { formatInr, formatIstDateTime } from "@/lib/time";
import type {
  PlatformBillingConfig,
  SellerProfile,
  SubscriptionPaymentRecord,
} from "@/types/domain";

interface StudioProUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  profile: SellerProfile | null;
  reasonHint?: string | null;
}

export function StudioProUpgradeModal({
  open,
  onClose,
  profile,
  reasonHint,
}: StudioProUpgradeModalProps) {
  const [cycle, setCycle] = useState<SubscriptionBillingCycle>("SIX_MONTHS");
  const [loading, setLoading] = useState(true);
  const [billingConfig, setBillingConfig] =
    useState<PlatformBillingConfig | null>(null);
  const [payments, setPayments] = useState<SubscriptionPaymentRecord[]>([]);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [utrNumber, setUtrNumber] = useState("");
  const [screenshotKey, setScreenshotKey] = useState("");
  const [screenshotPreview, setScreenshotPreview] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [scanningOcr, setScanningOcr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const planMeta = PLAN_PRICING[cycle];
  const planStatus = getSellerPlanStatus(profile);
  const pendingPayment = payments.find((p) => p.status === "PENDING") ?? null;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setFeedback(null);

    fetch("/api/seller/subscription", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.ok && json.data) {
          setBillingConfig(json.data.billingConfig || null);
          setPayments(json.data.payments || []);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const upiDeepLink = billingConfig?.upiId
    ? `upi://pay?pa=${encodeURIComponent(billingConfig.upiId)}&pn=${encodeURIComponent(
        billingConfig.payeeName || "Gloombook Studio"
      )}&am=${planMeta.totalAmountInr}&cu=INR&tn=${encodeURIComponent(
        `Studio Pro ${planMeta.label}`
      )}`
    : "";

  useEffect(() => {
    if (!open || billingConfig?.razorpayQrUrl || !upiDeepLink) {
      setDynamicQrDataUrl("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(upiDeepLink, {
      width: 260,
      margin: 1,
      color: { dark: "#111111", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setDynamicQrDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, billingConfig?.razorpayQrUrl, upiDeepLink]);

  if (!open) return null;

  async function handleProofFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingProof(true);

    const localPreview = URL.createObjectURL(file);
    setScreenshotPreview(localPreview);

    // Run Smart UTR OCR in parallel with R2 upload
    setScanningOcr(true);
    const ocrPromise = extractUtrFromScreenshot(file)
      .then((res) => {
        if (res.utr) {
          setUtrNumber((prev) => (UTR_REGEX.test(prev) ? prev : res.utr!));
        }
      })
      .catch(() => undefined)
      .finally(() => setScanningOcr(false));

    try {
      const uploaded = await uploadImageToR2({
        file,
        scope: "seller_subscription_proof",
      });
      setScreenshotKey(uploaded.objectKey);
      await ocrPromise;
    } catch (err) {
      setScreenshotPreview("");
      setFeedback({
        tone: "err",
        text:
          err instanceof Error
            ? err.message
            : "Could not upload payment screenshot.",
      });
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    const cleanUtr = utrNumber.trim();
    if (!UTR_REGEX.test(cleanUtr)) {
      setFeedback({
        tone: "err",
        text: "Enter a valid 12-digit UPI UTR / Reference number.",
      });
      return;
    }
    if (!screenshotKey) {
      setFeedback({
        tone: "err",
        text: "Attach your Razorpay QR payment screenshot first.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/seller/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycle,
          utrNumber: cleanUtr,
          screenshotKey,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json?.error?.message || "Could not submit subscription payment."
        );
      }

      setPayments((prev) => [json.data.payment, ...prev]);
      setUtrNumber("");
      setScreenshotKey("");
      setFeedback({
        tone: "ok",
        text: "Payment submitted! You'll get an email & Telegram alert as soon as Studio Pro is activated.",
      });
    } catch (err) {
      setFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Payment submission failed.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Upgrade or Renew Studio Pro"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-800 uppercase ring-1 ring-amber-200">
              <FontAwesomeIcon icon={faWandMagicSparkles} className="h-2.5 w-2.5" />
              Studio Pro · 0% Commission
            </span>
            <h2 className="font-display-brief mt-1.5 text-lg font-bold text-[#0F172A] sm:text-xl">
              {planStatus.isPro
                ? "Extend Your Studio Pro Plan"
                : planStatus.isExpiredPro
                  ? "Renew Studio Pro"
                  : "Upgrade to Gloombook Studio Pro"}
            </h2>
            {planStatus.isPro && planStatus.expiresAt && (
              <p className="mt-0.5 text-xs text-emerald-700">
                Currently active until{" "}
                <strong>{formatIstDateTime(planStatus.expiresAt)} IST</strong> —
                renewing early adds full days onto your current expiry.
              </p>
            )}
            {reasonHint && (
              <p className="mt-1 text-xs font-medium text-[#334155]">
                {reasonHint}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="shrink-0 p-1 text-[#64748B] transition-colors hover:text-[#0F172A]"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Pro Highlights */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3 text-[11px] text-[#334155]">
            {[
              "Up to 300 products per studio",
              "Up to 5 photos/videos per item",
              "All 9 distinct storefront themes",
              "Daily Telegram sales trend graphs",
              "Live buyer-at-QR pings & Month-end DM",
              "Interactive Map tile & Customer CRM",
            ].map((feat) => (
              <span key={feat} className="flex items-center gap-1.5">
                <FontAwesomeIcon
                  icon={faCheck}
                  className="h-2.5 w-2.5 shrink-0 text-emerald-600"
                />
                <span>{feat}</span>
              </span>
            ))}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-10 text-xs text-[#475569]">
              <FontAwesomeIcon
                icon={faCircleNotch}
                className="mr-2 h-4 w-4 animate-spin"
              />
              Loading Razorpay QR...
            </div>
          ) : pendingPayment ? (
            <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <FontAwesomeIcon icon={faClock} className="h-4 w-4 text-amber-600" />
                Payment Submitted · Verification in Progress
              </div>
              <p className="leading-relaxed text-amber-900">
                We received your{" "}
                <strong>
                  {PLAN_PRICING[pendingPayment.cycle].label} (
                  {formatInr(pendingPayment.amountInr)})
                </strong>{" "}
                payment proof with UTR{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold">
                  {pendingPayment.utrNumber}
                </code>
                . Once verified, Studio Pro activates automatically and you will
                receive an email &amp; Telegram confirmation.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitPayment} className="space-y-4">
              {/* Billing Cycle Picker */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(["SIX_MONTHS", "MONTHLY"] as const).map((key) => {
                  const opt = PLAN_PRICING[key];
                  const selected = cycle === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCycle(key)}
                      className={`relative flex flex-col rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? "border-[#0F172A] bg-white shadow-xs ring-2 ring-[#0F172A]/10"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          {opt.label}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            key === "SIX_MONTHS"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : "bg-slate-100 text-[#475569]"
                          }`}
                        >
                          {opt.badge}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="font-mono-tabular text-2xl font-extrabold text-[#0F172A]">
                          ₹{opt.pricePerMonthInr}
                        </span>
                        <span className="text-xs text-[#475569]">/ month</span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#475569]">
                        {key === "SIX_MONTHS"
                          ? `Pay ${formatInr(opt.totalAmountInr)} one-time for 6 months`
                          : `Pay ${formatInr(opt.totalAmountInr)} for 30 days`}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Razorpay QR Box */}
              <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-center sm:flex-row sm:text-left">
                <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
                  {billingConfig?.razorpayQrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={billingConfig.razorpayQrUrl}
                      alt="Gloombook Razorpay UPI QR"
                      className="h-full w-full object-contain"
                    />
                  ) : dynamicQrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={dynamicQrDataUrl}
                      alt="Gloombook UPI QR"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="px-2 text-center text-[11px] text-[#475569]">
                      <FontAwesomeIcon
                        icon={faQrcode}
                        className="mb-1.5 h-6 w-6 text-[#0F172A]"
                      />
                      <p>Razorpay QR will appear here once configured by admin</p>
                    </div>
                  )}
                </div>

                <div className="mt-3 min-w-0 flex-1 space-y-2 sm:mt-0 sm:pl-4">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Scan Razorpay QR &amp; Pay{" "}
                    <span className="font-mono-tabular rounded bg-[#0F172A] px-2 py-0.5 text-white">
                      {formatInr(planMeta.totalAmountInr)}
                    </span>
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#475569]">
                    No auto-debit — pay once via GPay, PhonePe, Paytm, or BHIM.
                    Before your plan ends, we&apos;ll send a reminder via Email &amp;
                    Telegram.
                  </p>
                  {billingConfig?.upiId && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 sm:justify-start">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard?.writeText(billingConfig.upiId);
                          setCopiedUpi(true);
                          setTimeout(() => setCopiedUpi(false), 2000);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#0F172A] hover:bg-slate-50"
                      >
                        <FontAwesomeIcon
                          icon={copiedUpi ? faCheck : faCopy}
                          className="h-3 w-3"
                        />
                        {copiedUpi ? "Copied UPI ID" : billingConfig.upiId}
                      </button>
                      {upiDeepLink && (
                        <a
                          href={upiDeepLink}
                          className="inline-flex h-8 items-center rounded-lg bg-[#0F172A] px-3 text-[11px] font-medium text-white hover:bg-[#1E293B] sm:hidden"
                        >
                          Open UPI App →
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Screenshot + Smart OCR UTR */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1E293B]">
                    Payment Screenshot <span className="text-red-500">*</span>
                  </label>
                  <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] transition hover:border-[#0F172A]">
                    <FontAwesomeIcon
                      icon={
                        uploadingProof
                          ? faCircleNotch
                          : screenshotKey
                            ? faCircleCheck
                            : faCloudArrowUp
                      }
                      className={`h-3.5 w-3.5 ${
                        uploadingProof
                          ? "animate-spin"
                          : screenshotKey
                            ? "text-emerald-600"
                            : "text-[#475569]"
                      }`}
                    />
                    <span className="truncate">
                      {uploadingProof
                        ? "Uploading..."
                        : screenshotKey
                          ? "Screenshot Attached ✓"
                          : "Upload UPI Screenshot"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleProofFileChange}
                      className="hidden"
                    />
                  </label>
                  {screenshotPreview && (
                    <p className="mt-1 text-[11px] text-[#475569]">
                      {scanningOcr
                        ? "Auto-reading 12-digit UTR..."
                        : "Screenshot ready"}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1E293B]">
                    12-Digit UPI UTR <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={12}
                    value={utrNumber}
                    onChange={(e) =>
                      setUtrNumber(e.target.value.replace(/\D/g, "").slice(0, 12))
                    }
                    placeholder="e.g. 434512987654"
                    className="font-mono-tabular h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                  />
                </div>
              </div>

              {feedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    feedback.tone === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || uploadingProof}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1E293B] disabled:opacity-50"
              >
                {submitting && (
                  <FontAwesomeIcon
                    icon={faCircleNotch}
                    className="h-4 w-4 animate-spin"
                  />
                )}
                Submit {formatInr(planMeta.totalAmountInr)} Payment for Activation
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
