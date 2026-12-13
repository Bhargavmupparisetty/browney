"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import {
  getStorefrontTemplate,
  type StorefrontTemplate,
} from "@/config/storefront-templates";
import {
  getAllRecentOrdersOnDevice,
  type DeviceRecentOrder,
} from "@/lib/cache/device-cache";
import { formatInr, formatIstDateTime } from "@/lib/time";
import type { OrderStatus } from "@/types/domain";

interface LiveOrderMeta {
  status: OrderStatus;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}

export function BuyerOrdersDrawer({
  onClose,
  template,
}: {
  onClose: () => void;
  template?: StorefrontTemplate | null;
}) {
  const theme = getStorefrontTemplate(template);
  const themeStyles = theme.styles;
  const isPerformance = theme.id === "PERFORMANCE_PRO";
  const isStreet = theme.id === "STREET_DROP";
  const [orders, setOrders] = useState<DeviceRecentOrder[]>([]);
  const [liveByToken, setLiveByToken] = useState<Record<string, LiveOrderMeta>>({});
  const [refreshing, setRefreshing] = useState(false);

  async function refreshStatuses(list: DeviceRecentOrder[]) {
    if (list.length === 0) return;
    setRefreshing(true);
    try {
      const entries = await Promise.all(
        list.map(async (item) => {
          try {
            const res = await fetch(`/api/orders/status/${item.orderToken}`, {
              cache: "no-store",
            });
            const json = await res.json();
            if (res.ok && json?.ok && json?.data?.receipt) {
              const r = json.data.receipt;
              return [
                item.orderToken,
                {
                  status: r.status as OrderStatus,
                  trackingNumber: r.trackingNumber ?? null,
                  trackingUrl: r.trackingUrl ?? null,
                },
              ] as const;
            }
          } catch {
            // Keep existing status if offline
          }
          return null;
        })
      );
      const next: Record<string, LiveOrderMeta> = {};
      for (const pair of entries) {
        if (pair) next[pair[0]] = pair[1];
      }
      setLiveByToken((prev) => ({ ...prev, ...next }));
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    const local = getAllRecentOrdersOnDevice();
    setOrders(local);
    void refreshStatuses(local);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`flex h-full w-full max-w-md flex-col shadow-2xl ${themeStyles.page} ${
          isStreet ? "border-l-2 border-[#111111]" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Your Orders"
      >
        <div
          className={`flex items-center justify-between px-5 py-4 ${themeStyles.topBar}`}
        >
          <div>
            <h2 className={`text-base font-bold ${themeStyles.title} ${themeStyles.topBarText}`}>
              Your Orders
            </h2>
            <p className={`text-xs ${isPerformance ? "text-slate-300" : themeStyles.muted}`}>
              Live order history saved on this device
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {orders.length > 0 && (
              <button
                type="button"
                onClick={() => void refreshStatuses(orders)}
                disabled={refreshing}
                aria-label="Refresh order statuses"
                className={`p-1 transition-opacity hover:opacity-75 disabled:opacity-40 ${
                  isPerformance ? "text-white/80 hover:text-white" : themeStyles.muted
                }`}
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close orders drawer"
              className={`p-1 transition-opacity hover:opacity-75 ${
                isPerformance ? "text-white/80 hover:text-white" : themeStyles.topBarText
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {orders.length === 0 ? (
            <div className={`px-5 py-12 text-center ${themeStyles.surface}`}>
              <Package className={`mx-auto mb-2.5 h-6 w-6 ${themeStyles.muted}`} />
              <p className={`text-sm font-semibold ${themeStyles.ink}`}>No orders yet</p>
              <p className={`mt-1 text-xs ${themeStyles.muted}`}>
                Orders you place on this device will appear here with live
                verification &amp; shipping status.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => {
                const live = liveByToken[ord.orderToken];
                const status = live?.status || "PENDING";
                return (
                  <Link
                    key={ord.orderToken}
                    href={`/order/${ord.orderToken}`}
                    onClick={onClose}
                    className={`block p-4 transition ${themeStyles.surface} hover:-translate-y-0.5`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-semibold ${themeStyles.ink}`}>
                          {ord.productTitle}
                        </p>
                        <p className={`text-xs ${themeStyles.muted}`}>
                          {ord.businessName} · #{ord.orderId.slice(0, 8).toUpperCase()}
                        </p>
                      </div>
                      <span className={`font-mono-tabular shrink-0 text-sm font-bold ${themeStyles.ink}`}>
                        {formatInr(ord.amountInr)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          status === "CONFIRMED"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : status === "SHIPPED"
                              ? "bg-[#111111] text-white"
                              : status === "REJECTED"
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {status === "CONFIRMED" || status === "SHIPPED" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : status === "REJECTED" ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {status}
                      </span>

                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${themeStyles.muted}`}>
                        {formatIstDateTime(ord.createdAt).split(",")[0]}
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </div>

                    {live?.trackingNumber && (
                      <p className={`mt-2 text-[11px] ${themeStyles.muted}`}>
                        Tracking:{" "}
                        <span className={`font-mono-tabular font-medium ${themeStyles.ink}`}>
                          {live.trackingNumber}
                        </span>
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
