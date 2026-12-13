"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  RefreshCw,
  Star,
  XCircle,
} from "lucide-react";
import {
  getStorefrontTemplate,
  type StorefrontTemplate,
} from "@/config/storefront-templates";
import { describeSellerPresence, formatInr, formatIstDateTime } from "@/lib/time";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import type { OrderStatus, ProductType } from "@/types/domain";

export interface PublicReceiptData {
  orderId: string;
  shortRef: string;
  status: OrderStatus;
  productTitle: string;
  productType: ProductType;
  fulfillmentMode?: "PHYSICAL" | "PICKUP" | "DIGITAL";
  quantity?: number;
  selectedVariant?: string | null;
  amountInr: number;
  utrNumber: string;
  buyerFirstName: string;
  deliverySummary: string;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippedAt?: string | null;
  createdAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
  reviewToken: string | null;
  reviewUsed: boolean;
  seller: {
    businessName: string;
    slug: string;
    lastActiveAt: string;
    avgConfirmationMinutes: number | null;
    shopLocation?: string;
    shopMapUrl?: string;
    contactPhone?: string;
    template?: StorefrontTemplate;
  };
}

export function LiveOrderReceiptClient({
  orderToken,
  initialReceipt,
}: {
  orderToken: string;
  initialReceipt: PublicReceiptData;
}) {
  const [receipt, setReceipt] = useState<PublicReceiptData>(initialReceipt);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date>(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  async function refreshStatus() {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/orders/status/${orderToken}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json?.ok && json?.data?.receipt) {
        setReceipt(json.data.receipt);
        setLastCheckedAt(new Date());
      }
    } catch {
      // Silent retry on next interval
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCopyReceiptLink() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard permissions
    }
  }

  useEffect(() => {
    if (receipt.status !== "PENDING" && receipt.status !== "CONFIRMED") return;

    let lastFetchMs = 0;
    async function refreshReceipt() {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastFetchMs < 4000) return;
      lastFetchMs = now;
      try {
        const res = await fetch(`/api/orders/status/${orderToken}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (res.ok && json?.ok && json?.data?.receipt) {
          setReceipt(json.data.receipt);
          setLastCheckedAt(new Date());
        }
      } catch {
        // Silent retry on next check
      }
    }

    const interval =
      receipt.status === "PENDING" ? setInterval(refreshReceipt, 5000) : null;

    function onResume() {
      void refreshReceipt();
    }

    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      if (interval) clearInterval(interval);
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [orderToken, receipt.status]);

  const presence = describeSellerPresence(
    receipt.seller.lastActiveAt,
    receipt.seller.avgConfirmationMinutes
  );
  const selectedTheme = getStorefrontTemplate(receipt.seller.template);
  const themeStyles = selectedTheme.styles;
  const isPerformance = selectedTheme.id === "PERFORMANCE_PRO";

  return (
    <main className={`relative isolate min-h-screen overflow-hidden px-5 py-12 sm:py-16 ${themeStyles.page}`}>
      <TopAmbientAurora />
      <div className={`animate-fade-up mx-auto max-w-xl overflow-hidden ${themeStyles.surface}`}>
        {/* Header */}
        <div className={`px-5 py-5 sm:px-8 sm:py-6 ${themeStyles.topBar}`}>
          <div className={`flex items-center justify-between text-xs font-medium ${isPerformance ? "text-slate-300" : themeStyles.muted}`}>
            <div className="flex items-center gap-2.5">
              <Link
                href={`/gloombook/${receipt.seller.slug}`}
                aria-label={`Back to ${receipt.seller.businessName}`}
                className={`p-1 transition-opacity hover:opacity-75 ${themeStyles.topBarText}`}
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <span>Order Receipt</span>
            </div>
            <span className="font-mono-tabular">#{receipt.shortRef}</span>
          </div>
          <h1 className={`mt-1.5 text-2xl sm:text-3xl ${themeStyles.title} ${themeStyles.topBarText}`}>
            {receipt.seller.businessName}
          </h1>

          {/* 3-Step Order Progress */}
          <div className="mt-4 grid grid-cols-3 gap-2 text-[11px] font-medium">
            <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-center text-emerald-800">
              1. UTR Sent
            </div>
            <div
              className={`rounded-lg px-2.5 py-1.5 text-center ${
                receipt.status === "PENDING"
                  ? "bg-amber-100/80 text-amber-900"
                  : receipt.status === "CONFIRMED" || receipt.status === "SHIPPED"
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-red-100/80 text-red-800"
              }`}
            >
              2. Bank Check
            </div>
            <div
              className={`rounded-lg px-2.5 py-1.5 text-center ${
                receipt.status === "CONFIRMED" || receipt.status === "SHIPPED"
                  ? "bg-emerald-600 text-white"
                  : receipt.status === "REJECTED"
                    ? "bg-red-600 text-white"
                    : "bg-slate-100 text-[#64748B]"
              }`}
            >
              {receipt.status === "REJECTED"
                ? "3. Not Matched"
                : receipt.status === "SHIPPED"
                  ? "3. Shipped"
                  : "3. Confirmed"}
            </div>
          </div>
        </div>

        {/* Live Status Banner */}
        <div className="border-b border-slate-200/80 px-5 py-5 sm:px-8">
          {receipt.status === "PENDING" && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Pending Seller Verification
                </p>
                <p className="text-xs leading-relaxed text-[#475569]">
                  Your UTR &amp; payment screenshot have been sent to{" "}
                  <strong>{receipt.seller.businessName}</strong> on Telegram. This page
                  updates automatically as soon as they confirm.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#64748B]">
                  <span className="flex items-center gap-1.5">
                    <RefreshCw
                      className={`h-3 w-3 text-emerald-700 ${
                        refreshing ? "animate-spin" : ""
                      }`}
                    />
                    {presence.headline} · {lastCheckedAt.toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={refreshStatus}
                    disabled={refreshing}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium text-[#0F172A] hover:bg-amber-50 disabled:opacity-50"
                  >
                    {refreshing ? "Checking..." : "Check Now"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {receipt.status === "CONFIRMED" && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-emerald-900">
                  Payment Confirmed by {receipt.seller.businessName}
                </p>
                <p className="text-xs leading-relaxed text-emerald-900/80">
                  Verified on {formatIstDateTime(receipt.confirmedAt)} IST. Your
                  confirmation email and Verified Buyer Review link have been sent.
                </p>
              </div>
            </div>
          )}

          {receipt.status === "SHIPPED" && (
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-[#FAFAFC] p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#111111]" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-[#111111]">
                  Order Shipped by {receipt.seller.businessName}
                </p>
                <p className="text-xs leading-relaxed text-[#52525B]">
                  Dispatched on {formatIstDateTime(receipt.shippedAt || receipt.confirmedAt)} IST.
                  {receipt.trackingNumber ? (
                    <>
                      {" "}
                      Tracking #:{" "}
                      <span className="font-mono-tabular font-semibold text-[#111111]">
                        {receipt.trackingNumber}
                      </span>
                    </>
                  ) : null}
                </p>
                {receipt.trackingUrl && (
                  <a
                    href={receipt.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#27272A]"
                  >
                    Track Package ↗
                  </a>
                )}
              </div>
            </div>
          )}

          {receipt.status === "REJECTED" && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-red-900">
                  Payment Could Not Be Verified
                </p>
                <p className="text-xs leading-relaxed text-red-900/80">
                  {receipt.seller.businessName} could not locate a matching bank credit
                  for UTR <span className="font-mono-tabular">{receipt.utrNumber}</span>.
                  If funds were debited, check your UPI app statement and reach out to
                  the seller with your reference.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="divide-y divide-slate-100 px-6 py-4 text-sm sm:px-8">
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">Buyer</span>
            <span className="font-medium text-[#0F172A]">
              {receipt.buyerFirstName}
            </span>
          </div>
          <div className="flex justify-between gap-3 py-3">
            <span className="text-[#64748B]">Item</span>
            <span className="text-right font-semibold text-[#0F172A]">
              {receipt.quantity && receipt.quantity > 1 ? `${receipt.quantity}× ` : ""}
              {receipt.productTitle}
              {receipt.selectedVariant ? (
                <span className="ml-1.5 rounded bg-[#F4F4F5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525B]">
                  {receipt.selectedVariant}
                </span>
              ) : null}
            </span>
          </div>
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">Amount</span>
            <span className="font-mono-tabular font-bold text-[#0F172A]">
              {formatInr(receipt.amountInr)}
            </span>
          </div>
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">12-Digit UPI UTR</span>
            <span className="font-mono-tabular text-[#0F172A]">
              {receipt.utrNumber}
            </span>
          </div>
          <div className="flex justify-between gap-3 py-3">
            <span className="shrink-0 text-[#64748B]">
              {(receipt.fulfillmentMode || receipt.productType) === "PICKUP"
                ? "Store Pickup"
                : "Delivery"}
            </span>
            <div className="text-right text-[#0F172A]">
              <span>{receipt.deliverySummary}</span>
              {(receipt.fulfillmentMode || receipt.productType) === "PICKUP" &&
                receipt.seller.shopMapUrl && (
                <div>
                  <a
                    href={receipt.seller.shopMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-[#0F172A] underline"
                  >
                    Open Google Maps →
                  </a>
                </div>
              )}
            </div>
          </div>
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">Submitted</span>
            <span className="font-mono-tabular text-xs text-[#475569]">
              {formatIstDateTime(receipt.createdAt)} IST
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/80 bg-[#FAFAFC] px-5 py-4 sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyReceiptLink}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#475569]" />
                  Copy Link
                </>
              )}
            </button>

            {receipt.seller.contactPhone && (
              <a
                href={`https://wa.me/91${receipt.seller.contactPhone}?text=${encodeURIComponent(
                  `Hi ${receipt.seller.businessName}, checking on my order ${receipt.shortRef} (${receipt.productTitle}, UTR: ${receipt.utrNumber}).`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp Seller
              </a>
            )}
          </div>

          {receipt.reviewToken && !receipt.reviewUsed && (
            <Link
              href={`/review/${receipt.reviewToken}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-all hover:bg-[#1E293B]"
            >
              <Star className="h-3.5 w-3.5" />
              Write Verified Review
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
