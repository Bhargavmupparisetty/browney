"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  Star,
  XCircle,
} from "lucide-react";
import { describeSellerPresence, formatInr, formatIstDateTime } from "@/lib/time";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import type { OrderStatus } from "@/types/domain";

export interface PublicReceiptData {
  orderId: string;
  shortRef: string;
  status: OrderStatus;
  productTitle: string;
  productType: "PHYSICAL" | "DIGITAL";
  amountInr: number;
  utrNumber: string;
  buyerFirstName: string;
  deliverySummary: string;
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

  useEffect(() => {
    if (receipt.status !== "PENDING") return;

    const interval = setInterval(async () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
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
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [orderToken, receipt.status]);

  const presence = describeSellerPresence(
    receipt.seller.lastActiveAt,
    receipt.seller.avgConfirmationMinutes
  );

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-white px-5 py-12 text-[#0F172A] sm:py-16">
      <TopAmbientAurora />
      <div className="animate-fade-up mx-auto max-w-xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-lg shadow-slate-900/[0.04] backdrop-blur-xs">
        {/* Header */}
        <div className="border-b border-slate-200/80 bg-[#FAFAFC] px-6 py-6 sm:px-8">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Order Receipt</span>
            <span className="font-mono-tabular">#{receipt.shortRef}</span>
          </div>
          <h1 className="font-display-brief mt-1.5 text-2xl font-bold text-[#0F172A] sm:text-3xl">
            {receipt.seller.businessName}
          </h1>
        </div>

        {/* Live Status Banner */}
        <div className="border-b border-slate-200/80 px-6 py-5 sm:px-8">
          {receipt.status === "PENDING" && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Pending Seller Verification
                </p>
                <p className="text-xs leading-relaxed text-[#475569]">
                  Your UTR &amp; payment screenshot have been sent to{" "}
                  <strong>{receipt.seller.businessName}</strong> on Telegram. This page
                  updates automatically as soon as they confirm.
                </p>
                <p className="flex items-center gap-1.5 pt-1 text-[11px] text-[#64748B]">
                  <RefreshCw className="h-3 w-3 animate-spin text-emerald-700" />
                  Live status · {presence.headline} (checked{" "}
                  {lastCheckedAt.toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                  )
                </p>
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
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">Item</span>
            <span className="font-semibold text-[#0F172A]">
              {receipt.productTitle}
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
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">Delivery</span>
            <span className="text-right text-[#0F172A]">
              {receipt.deliverySummary}
            </span>
          </div>
          <div className="flex justify-between py-3">
            <span className="text-[#64748B]">Submitted</span>
            <span className="font-mono-tabular text-xs text-[#475569]">
              {formatIstDateTime(receipt.createdAt)} IST
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-[#FAFAFC] px-6 py-4 sm:px-8">
          <Link
            href={`/gloombook/${receipt.seller.slug}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F5F5F7] px-3.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {receipt.seller.businessName}
          </Link>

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
