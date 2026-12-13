"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowTrendUp,
  faArrowUpRightFromSquare,
  faBoxOpen,
  faChartColumn,
  faChevronDown,
  faCircleCheck,
  faCircleNotch,
  faCircleXmark,
  faDownload,
  faFileLines,
  faMagnifyingGlass,
  faReceipt,
  faRotateLeft,
  faTable,
  faTrophy,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import {
  exportSellerReport,
  type ReportFormat,
  type ReportScope,
  type ReportSellerMeta,
} from "@/lib/export/seller-reports";
import {
  formatCompactCount,
  formatCompactInr,
  formatInr,
  formatIstDateTime,
} from "@/lib/time";
import type { Order, SellerAnalyticsSummary } from "@/types/domain";

export type OrderWithSignedUrl = Order & { signedScreenshotUrl: string | null };
export type OrderStatusFilter =
  | "ALL"
  | "PENDING"
  | "CONFIRMED"
  | "SHIPPED"
  | "REJECTED";

export interface OrdersAnalyticsTabProps {
  orders: OrderWithSignedUrl[];
  analytics: SellerAnalyticsSummary;
  sellerMeta: ReportSellerMeta;
  orderFilter: OrderStatusFilter;
  setOrderFilter: (next: OrderStatusFilter) => void;
  orderMonthFilter: string;
  setOrderMonthFilter: (next: string) => void;
  orderSearch: string;
  setOrderSearch: (next: string) => void;
  processingOrderId: string | null;
  shippingOrderId: string | null;
  setShippingOrderId: (id: string | null) => void;
  trackingNumberDraft: string;
  setTrackingNumberDraft: (val: string) => void;
  trackingUrlDraft: string;
  setTrackingUrlDraft: (val: string) => void;
  handleVerifyOrder: (
    orderId: string,
    nextStatus: "PENDING" | "CONFIRMED" | "SHIPPED" | "REJECTED",
    tracking?: { trackingNumber?: string; trackingUrl?: string }
  ) => Promise<void>;
}

const toIstDateKey = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const toIstMonthKey = (iso: string) => toIstDateKey(iso).slice(0, 7);

const formatIstMonthLabel = (monthKey: string) => {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

function formatOrderAddress(addr: {
  line1: string;
  city: string;
  state: string;
  pincode: string;
}): string {
  const line = addr.line1.trim();
  const city = addr.city.trim();
  const state = addr.state.trim();
  const pin = addr.pincode.trim();
  if (pin && line.includes(pin)) {
    return line;
  }
  return [line, city, state && pin ? `${state} - ${pin}` : state || pin]
    .filter(Boolean)
    .join(", ");
}

function formatCompactTimeOnly(iso: string): string {
  const full = formatIstDateTime(iso);
  const commaIdx = full.indexOf(",");
  return commaIdx >= 0 ? full.slice(commaIdx + 1).trim() : full;
}

export function OrdersAnalyticsTab({
  orders,
  analytics,
  sellerMeta,
  orderFilter,
  setOrderFilter,
  orderMonthFilter,
  setOrderMonthFilter,
  orderSearch,
  setOrderSearch,
  processingOrderId,
  shippingOrderId,
  setShippingOrderId,
  trackingNumberDraft,
  setTrackingNumberDraft,
  trackingUrlDraft,
  setTrackingUrlDraft,
  handleVerifyOrder,
}: OrdersAnalyticsTabProps) {
  const [confirmAction, setConfirmAction] = useState<{
    orderId: string;
    nextStatus: "CONFIRMED" | "REJECTED" | "PENDING";
  } | null>(null);
  const todayIstKey = toIstDateKey(new Date().toISOString());
  const yesterdayIstKey = toIstDateKey(
    new Date(Date.now() - 86400000).toISOString()
  );
  const [rangeFrom, setRangeFrom] = useState(() => `${todayIstKey.slice(0, 7)}-01`);
  const [rangeTo, setRangeTo] = useState(() => todayIstKey);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);
  const [visibleOrderCount, setVisibleOrderCount] = useState(25);
  const [chartMetric, setChartMetric] = useState<"revenue" | "orders">("revenue");
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleOrderCount(25);
  }, [orderFilter, orderMonthFilter, rangeFrom, rangeTo, orderSearch]);

  async function runReportExport(scope: ReportScope, format: ReportFormat) {
    setExportMenuOpen(false);
    setExportingReport(true);
    try {
      await exportSellerReport({
        scope,
        format,
        orders: filteredOrders,
        seller: sellerMeta,
        periodLabel: exportPeriodLabel,
        periodSlug: exportPeriodSlug,
        statusLabel: exportStatusLabel,
      });
    } finally {
      setExportingReport(false);
    }
  }

  useEffect(() => {
    if (!exportMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [exportMenuOpen]);

  const formatIstDayHeader = (dateKey: string) => {
    const [y, m, d] = dateKey.split("-").map(Number);
    if (!y || !m || !d) return dateKey;
    const formatted = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(
      "en-IN",
      { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }
    );
    if (dateKey === todayIstKey) return `Today · ${formatted}`;
    if (dateKey === yesterdayIstKey) return `Yesterday · ${formatted}`;
    return formatted;
  };

  const availableOrderMonths = Array.from(
    new Set(orders.map((o) => toIstMonthKey(o.createdAt)))
  ).sort((a, b) => b.localeCompare(a));

  const normalizedQuery = orderSearch.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== "ALL" && o.status !== orderFilter) return false;
    if (orderMonthFilter === "RANGE") {
      const dateKey = toIstDateKey(o.createdAt);
      if (rangeFrom && dateKey < rangeFrom) return false;
      if (rangeTo && dateKey > rangeTo) return false;
    } else if (
      orderMonthFilter !== "ALL" &&
      toIstMonthKey(o.createdAt) !== orderMonthFilter
    ) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      o.utrNumber.toLowerCase().includes(normalizedQuery) ||
      o.buyerName.toLowerCase().includes(normalizedQuery) ||
      o.buyerPhone.includes(normalizedQuery) ||
      o.productTitle.toLowerCase().includes(normalizedQuery)
    );
  });

  const exportPeriodLabel =
    orderMonthFilter === "ALL"
      ? "All Time"
      : orderMonthFilter === "RANGE"
        ? `${rangeFrom || "Start"} to ${rangeTo || "Today"}`
        : formatIstMonthLabel(orderMonthFilter);
  const exportPeriodSlug =
    orderMonthFilter === "ALL"
      ? "all-time"
      : orderMonthFilter === "RANGE"
        ? `${rangeFrom || "start"}-to-${rangeTo || todayIstKey}`
        : orderMonthFilter;
  const exportStatusLabel =
    orderFilter === "ALL"
      ? "All"
      : orderFilter.charAt(0) + orderFilter.slice(1).toLowerCase();

  const visibleOrders = filteredOrders.slice(0, visibleOrderCount);
  const hasMoreOrders = filteredOrders.length > visibleOrderCount;

  const groupedOrdersByDate = Array.from(
    visibleOrders.reduce((map, order) => {
      const key = toIstDateKey(order.createdAt);
      const list = map.get(key) || [];
      list.push(order);
      map.set(key, list);
      return map;
    }, new Map<string, OrderWithSignedUrl[]>())
  ).sort((a, b) => b[0].localeCompare(a[0]));

  const filteredConfirmedTotal = filteredOrders
    .filter((o) => o.status === "CONFIRMED" || o.status === "SHIPPED")
    .reduce((sum, o) => sum + o.amountInr, 0);

  // Build 14-day trend series (uses server-computed dailyTrends or falls back cleanly from orders)
  const dailyTrendSeries =
    analytics.dailyTrends && analytics.dailyTrends.length > 0
      ? analytics.dailyTrends
      : Array.from({ length: 14 }, (_, idx) => {
          const d = new Date(Date.now() - (13 - idx) * 86_400_000);
          const dateKey = toIstDateKey(d.toISOString());
          const label = d.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            timeZone: "Asia/Kolkata",
          });
          const dayConfirmed = orders.filter(
            (o) =>
              (o.status === "CONFIRMED" || o.status === "SHIPPED") &&
              toIstDateKey(o.confirmedAt || o.shippedAt || o.createdAt) === dateKey
          );
          return {
            dateKey,
            label,
            orders: dayConfirmed.length,
            revenueInr: dayConfirmed.reduce((s, o) => s + o.amountInr, 0),
          };
        });

  const trendTotalRevenue = dailyTrendSeries.reduce((s, d) => s + d.revenueInr, 0);
  const trendTotalOrders = dailyTrendSeries.reduce((s, d) => s + d.orders, 0);
  const maxTrendValue = Math.max(
    ...dailyTrendSeries.map((d) =>
      chartMetric === "revenue" ? d.revenueInr : d.orders
    ),
    1
  );
  const activeDayPoint =
    dailyTrendSeries.find((d) => d.dateKey === hoveredDayKey) || null;
  const maxTopProductRev = Math.max(
    ...analytics.topProducts.map((p) => p.revenueInr),
    1
  );

  return (
    <div className="space-y-6 py-8">
      {/* Unified Ledger Metric Strip — 2x2 Compact on Phone, 4x1 on Desktop */}
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white lg:grid-cols-4">
        <div className="min-w-0 border-r border-b border-slate-200/80 p-4 sm:p-5 lg:border-b-0">
          <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
            Today · IST
          </p>
          <p
            title={formatInr(analytics.todayRevenueInr)}
            className="font-mono-tabular mt-1 truncate text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl"
          >
            {formatCompactInr(analytics.todayRevenueInr)}
          </p>
          <p className="mt-1 truncate text-[11px] text-[#64748B] sm:text-xs">
            {formatCompactCount(analytics.todayConfirmedCount)} verified{" "}
            {analytics.todayConfirmedCount === 1 ? "order" : "orders"}
          </p>
        </div>

        <div className="min-w-0 border-b border-slate-200/80 p-4 sm:p-5 lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
              This Month
            </p>
            {analytics.momGrowthPercent !== null && (
              <span
                className={`font-mono-tabular shrink-0 text-[10px] font-semibold sm:text-[11px] ${
                  analytics.momGrowthPercent >= 0
                    ? "text-emerald-700"
                    : "text-red-700"
                }`}
              >
                {analytics.momGrowthPercent >= 0 ? "+" : ""}
                {analytics.momGrowthPercent}%
              </span>
            )}
          </div>
          <p
            title={formatInr(analytics.monthRevenueInr)}
            className="font-mono-tabular mt-1 truncate text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl"
          >
            {formatCompactInr(analytics.monthRevenueInr)}
          </p>
          <p className="mt-1 truncate text-[11px] text-[#64748B] sm:text-xs">
            {formatCompactCount(analytics.monthConfirmedCount)} confirmed
          </p>
        </div>

        <div className="min-w-0 border-r border-slate-200/80 p-4 sm:p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] sm:text-xs">
            {analytics.pendingOrdersCount > 0 && (
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
            )}
            Pending Check
          </p>
          <p
            title={formatInr(analytics.pendingPipelineInr)}
            className={`font-mono-tabular mt-1 truncate text-xl font-bold tracking-tight sm:mt-1.5 sm:text-2xl ${
              analytics.pendingOrdersCount > 0
                ? "text-amber-700"
                : "text-[#0F172A]"
            }`}
          >
            {formatCompactInr(analytics.pendingPipelineInr)}
          </p>
          <p className="mt-1 truncate text-[11px] text-[#64748B] sm:text-xs">
            {formatCompactCount(analytics.pendingOrdersCount)} awaiting UTR
          </p>
        </div>

        <div className="min-w-0 p-4 sm:p-5">
          <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
            Lifetime
          </p>
          <p
            title={formatInr(analytics.lifetimeRevenueInr)}
            className="font-mono-tabular mt-1 truncate text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl"
          >
            {formatCompactInr(analytics.lifetimeRevenueInr)}
          </p>
          <p className="mt-1 truncate text-[11px] text-[#64748B] sm:text-xs">
            Avg {formatCompactInr(analytics.averageOrderValueInr)} ·{" "}
            {formatCompactCount(analytics.lifetimeConfirmedCount)} total
          </p>
        </div>
      </div>

      {/* 14-Day Sales & Purchase Trend Graph */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.18)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <FontAwesomeIcon
                icon={faArrowTrendUp}
                className="h-3.5 w-3.5 text-emerald-600"
              />
              <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
                14-Day Sales Trend
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {activeDayPoint ? (
                <>
                  <strong className="font-semibold text-[#0F172A]">
                    {activeDayPoint.label}
                  </strong>
                  {" · "}
                  <span className="font-mono-tabular font-semibold text-[#0F172A]">
                    {formatInr(activeDayPoint.revenueInr)}
                  </span>
                  {" · "}
                  <span className="font-mono-tabular">
                    {activeDayPoint.orders}{" "}
                    {activeDayPoint.orders === 1 ? "purchase" : "purchases"}
                  </span>
                </>
              ) : (
                <>
                  Last 14 days (IST) ·{" "}
                  <span className="font-mono-tabular font-semibold text-[#0F172A]">
                    {formatInr(trendTotalRevenue)}
                  </span>{" "}
                  across{" "}
                  <span className="font-mono-tabular font-semibold text-[#0F172A]">
                    {trendTotalOrders}
                  </span>{" "}
                  {trendTotalOrders === 1 ? "order" : "orders"}
                </>
              )}
            </p>
          </div>

          <div className="inline-flex self-start border-b border-slate-200 sm:self-auto">
            {(
              [
                { id: "revenue" as const, label: "Revenue (₹)" },
                { id: "orders" as const, label: "Purchases" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartMetric(opt.id)}
                className={`-mb-px px-3 py-1.5 text-xs font-medium transition-colors ${
                  chartMetric === opt.id
                    ? "border-b-2 border-[#0F172A] text-[#0F172A]"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {trendTotalOrders === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 bg-[#FAFAFC] px-6 py-10 text-center">
            <FontAwesomeIcon
              icon={faChartColumn}
              className="h-7 w-7 text-slate-300"
            />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              No sales trend yet
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#64748B]">
              Daily revenue and purchase graphs will appear here as soon as your
              first UPI order is confirmed.
            </p>
          </div>
        ) : (
          <div className="mt-6">
            <div className="relative h-44 w-full sm:h-48">
              {/* Subtle horizontal reference lines */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-6"
              >
                <div className="border-t border-dashed border-slate-100" />
                <div className="border-t border-dashed border-slate-100" />
                <div className="border-t border-slate-200/80" />
              </div>

              <div className="relative flex h-full items-end gap-1.5 sm:gap-2.5">
                {dailyTrendSeries.map((point, idx) => {
                  const val =
                    chartMetric === "revenue" ? point.revenueInr : point.orders;
                  const heightPct =
                    val > 0 ? Math.max(8, Math.round((val / maxTrendValue) * 100)) : 0;
                  const isHovered = hoveredDayKey === point.dateKey;
                  const showTick =
                    idx === 0 ||
                    idx === dailyTrendSeries.length - 1 ||
                    idx % 3 === 0;

                  return (
                    <button
                      key={point.dateKey}
                      type="button"
                      onMouseEnter={() => setHoveredDayKey(point.dateKey)}
                      onMouseLeave={() => setHoveredDayKey(null)}
                      onFocus={() => setHoveredDayKey(point.dateKey)}
                      onBlur={() => setHoveredDayKey(null)}
                      aria-label={`${point.label}: ${point.orders} purchases, ${formatInr(point.revenueInr)}`}
                      className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 focus:outline-none"
                    >
                      <div className="flex w-full flex-1 items-end justify-center">
                        <div
                          style={{
                            height: val > 0 ? `${heightPct}%` : "4px",
                          }}
                          className={`w-full max-w-[30px] rounded-t-md transition-all duration-200 ${
                            val === 0
                              ? "bg-slate-100"
                              : isHovered
                                ? "bg-emerald-600 shadow-sm"
                                : "bg-[#0F172A]/85 group-hover:bg-[#0F172A]"
                          }`}
                        />
                      </div>
                      <span
                        className={`font-mono-tabular h-4 truncate text-[10px] transition-colors ${
                          isHovered
                            ? "font-semibold text-[#0F172A]"
                            : showTick
                              ? "text-[#64748B]"
                              : "text-transparent sm:text-[#94A3B8]"
                        }`}
                      >
                        {point.label.split(" ")[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Clean Breakdown + Top Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.16)] lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
              Order Funnel
            </h2>
            <span className="font-mono-tabular text-xs text-[#64748B]">
              {orders.length} total
            </span>
          </div>

          {orders.length > 0 && (
            <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="bg-emerald-600"
                style={{
                  width: `${(analytics.lifetimeConfirmedCount / orders.length) * 100}%`,
                }}
              />
              <div
                className="bg-amber-400"
                style={{
                  width: `${(analytics.pendingOrdersCount / orders.length) * 100}%`,
                }}
              />
              <div
                className="bg-red-400"
                style={{
                  width: `${(analytics.rejectedOrdersCount / orders.length) * 100}%`,
                }}
              />
            </div>
          )}

          <div className="mt-4 divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-2 text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Confirmed &amp; Shipped
              </span>
              <span className="font-mono-tabular font-medium text-[#0F172A]">
                {analytics.lifetimeConfirmedCount} ·{" "}
                {formatInr(analytics.lifetimeRevenueInr)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-2 text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Pending
              </span>
              <span className="font-mono-tabular font-medium text-[#0F172A]">
                {analytics.pendingOrdersCount} ·{" "}
                {formatInr(analytics.pendingPipelineInr)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-2 text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-red-400" />
                Not Received
              </span>
              <span className="font-mono-tabular font-medium text-[#0F172A]">
                {analytics.rejectedOrdersCount}
              </span>
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.16)] lg:col-span-7">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
              Top Products
            </h2>
            <span className="text-xs text-[#64748B]">
              By confirmed revenue
            </span>
          </div>

          {analytics.topProducts.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 bg-[#FAFAFC] px-6 py-8 text-center">
              <FontAwesomeIcon
                icon={faTrophy}
                className="h-6 w-6 text-slate-300"
              />
              <p className="mt-2.5 text-sm font-semibold text-[#0F172A]">
                No top products yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#64748B]">
                Your best-selling items will rank here once buyers complete
                confirmed orders.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              {analytics.topProducts.map((tp, idx) => {
                const barPct = Math.max(
                  6,
                  Math.round((tp.revenueInr / maxTopProductRev) * 100)
                );
                return (
                  <div key={tp.productId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="font-mono-tabular w-5 shrink-0 text-xs font-semibold text-[#64748B]">
                          0{idx + 1}
                        </span>
                        <span className="truncate font-medium text-[#0F172A]">
                          {tp.title}
                        </span>
                      </span>
                      <span className="font-mono-tabular shrink-0 text-xs text-[#64748B]">
                        <strong className="font-semibold text-[#0F172A]">
                          {formatInr(tp.revenueInr)}
                        </strong>{" "}
                        · {tp.unitsSold} sold
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#0F172A]/80"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Order Filter Dropdowns, Search & Export — Clean Mobile & Web Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {/* Full-width Search Bar on mobile so it never gets squished */}
        <div className="flex h-9 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10 sm:w-64">
          <FontAwesomeIcon
            icon={faMagnifyingGlass}
            className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
          />
          <input
            type="search"
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder="Search UTR, name, phone..."
            className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <select
            aria-label="Filter orders by status"
            value={orderFilter}
            onChange={(e) => setOrderFilter(e.target.value as OrderStatusFilter)}
            className="h-9 min-w-[126px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#111111] focus:border-slate-400 focus:outline-none sm:flex-initial"
          >
            <option value="ALL">Status: All</option>
            <option value="PENDING">
              {analytics.pendingOrdersCount > 0
                ? `Pending (${analytics.pendingOrdersCount})`
                : "Pending"}
            </option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="SHIPPED">Shipped</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <select
            aria-label="Filter orders by month or date range"
            value={orderMonthFilter}
            onChange={(e) => setOrderMonthFilter(e.target.value)}
            className="h-9 min-w-[126px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#111111] focus:border-slate-400 focus:outline-none sm:flex-initial"
          >
            <option value="ALL">All Months</option>
            <option value="RANGE">Custom Date Range</option>
            {(availableOrderMonths.length > 0
              ? availableOrderMonths
              : [todayIstKey.slice(0, 7)]
            ).map((mk) => (
              <option key={mk} value={mk}>
                {formatIstMonthLabel(mk)}
              </option>
            ))}
          </select>

          {orderMonthFilter === "RANGE" && (
            <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
              <input
                type="date"
                aria-label="From date"
                value={rangeFrom}
                max={rangeTo || undefined}
                onChange={(e) => setRangeFrom(e.target.value)}
                className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-[#111111] focus:border-slate-400 focus:outline-none sm:flex-initial"
              />
              <span className="text-xs text-[#52525B]">to</span>
              <input
                type="date"
                aria-label="To date"
                value={rangeTo}
                min={rangeFrom || undefined}
                onChange={(e) => setRangeTo(e.target.value)}
                className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-[#111111] focus:border-slate-400 focus:outline-none sm:flex-initial"
              />
            </div>
          )}

          <div ref={exportMenuRef} className="relative shrink-0">
            <button
              type="button"
              disabled={exportingReport}
              onClick={() => setExportMenuOpen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#111111] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              {exportingReport ? (
                <FontAwesomeIcon
                  icon={faCircleNotch}
                  className="h-3.5 w-3.5 animate-spin"
                />
              ) : (
                <FontAwesomeIcon icon={faDownload} className="h-3.5 w-3.5" />
              )}
              <span>{exportingReport ? "Exporting..." : "Export"}</span>
              <FontAwesomeIcon
                icon={faChevronDown}
                className="h-2.5 w-2.5 text-[#52525B]"
              />
            </button>

            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-black/25 sm:hidden"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div className="fixed inset-x-3 bottom-3 z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:z-30 sm:mt-2 sm:w-80 sm:shadow-lg">
                <div className="border-b border-slate-100 px-2.5 pb-2">
                  <p className="text-[11px] font-medium text-[#111111]">
                    {exportPeriodLabel}
                    {exportStatusLabel !== "All" ? ` · ${exportStatusLabel}` : ""}
                  </p>
                  <p className="text-[10px] text-[#52525B]">
                    {filteredOrders.length}{" "}
                    {filteredOrders.length === 1 ? "order" : "orders"} in current
                    selection
                  </p>
                </div>

                <div className="mt-1.5 space-y-1">
                  {(
                    [
                      {
                        scope: "full" as const,
                        icon: faFileLines,
                        title: "Full Business Report",
                        desc: "Summary, products, orders & customers",
                      },
                      {
                        scope: "orders" as const,
                        icon: faTable,
                        title: "Orders Data",
                        desc: "Amounts, UTR, shipping address & tracking",
                      },
                      {
                        scope: "customers" as const,
                        icon: faUsers,
                        title: "Customers Data",
                        desc: "Unique buyers, phone, email & total spend",
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.scope}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-start gap-2">
                        <FontAwesomeIcon
                          icon={item.icon}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#52525B]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#111111]">
                            {item.title}
                          </p>
                          <p className="truncate text-[10px] text-[#52525B]">
                            {item.desc}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {(
                          [
                            { fmt: "pdf" as const, label: "PDF" },
                            { fmt: "excel" as const, label: "Excel" },
                            { fmt: "csv" as const, label: "CSV" },
                          ] as const
                        ).map((btn) => (
                          <button
                            key={btn.fmt}
                            type="button"
                            onClick={() => runReportExport(item.scope, btn.fmt)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-[#111111] transition hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {orderMonthFilter !== "ALL" && filteredOrders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-4 py-2 text-xs text-[#475569]">
          <span>
            Showing <strong className="text-[#0F172A]">{filteredOrders.length}</strong>{" "}
            {filteredOrders.length === 1 ? "order" : "orders"} in{" "}
            <strong className="text-[#0F172A]">{exportPeriodLabel}</strong>
          </span>
          <span className="font-mono-tabular font-semibold text-[#0F172A]">
            Confirmed: {formatInr(filteredConfirmedTotal)}
          </span>
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/90 bg-[#FAFAFC] px-6 py-12 text-center">
          <FontAwesomeIcon
            icon={orderFilter === "ALL" ? faReceipt : faBoxOpen}
            className="h-7 w-7 text-slate-300"
          />
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            {orderFilter === "ALL"
              ? "No orders yet"
              : `No ${orderFilter.toLowerCase()} orders`}
          </p>
          <p className="mt-1 max-w-xs text-xs text-[#64748B]">
            Share your storefront link so buyers can check out directly via UPI.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedOrdersByDate.map(([dateKey, dayOrders]) => {
            const dayConfirmed = dayOrders
              .filter((o) => o.status === "CONFIRMED" || o.status === "SHIPPED")
              .reduce((sum, o) => sum + o.amountInr, 0);
            return (
              <section key={dateKey} className="space-y-2">
                <div className="flex items-center justify-between gap-2 px-1 text-xs">
                  <h3 className="font-semibold text-[#0F172A]">
                    {formatIstDayHeader(dateKey)}
                  </h3>
                  <span className="font-mono-tabular text-[#64748B]">
                    {dayOrders.length} {dayOrders.length === 1 ? "order" : "orders"}
                    {dayConfirmed > 0 ? ` · ${formatInr(dayConfirmed)}` : ""}
                  </span>
                </div>
                <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                  {dayOrders.map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-col justify-between gap-4 p-4 transition-colors hover:bg-[#FAFAFC] sm:p-5 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#111111]">
                            {order.quantity && order.quantity > 1
                              ? `${order.quantity}× `
                              : ""}
                            {order.productTitle}
                          </span>
                          {order.selectedVariant && (
                            <span className="rounded-md bg-[#F4F4F5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525B]">
                              {order.selectedVariant}
                            </span>
                          )}
                          <span className="tabular-nums text-sm font-semibold text-[#111111]">
                            {formatInr(order.amountInr)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              order.status === "CONFIRMED"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                                : order.status === "SHIPPED"
                                  ? "bg-[#111111] text-white"
                                  : order.status === "PENDING"
                                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20"
                                    : "bg-red-50 text-red-700 ring-1 ring-red-600/20"
                            }`}
                          >
                            {order.status}
                          </span>
                          <span className="tabular-nums text-[11px] text-[#71717A]">
                            #{order.id.slice(0, 8).toUpperCase()}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#52525B]">
                          <span className="tabular-nums font-medium text-[#111111]">
                            UTR {order.utrNumber}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-medium text-[#111111]">
                            {order.buyerName}
                          </span>
                          <span className="tabular-nums">{order.buyerPhone}</span>
                          <span className="truncate text-[#71717A]">
                            {order.buyerEmail}
                          </span>
                        </div>

                        {order.shippingAddress && (
                          <p className="break-words text-xs text-[#52525B]">
                            {formatOrderAddress(order.shippingAddress)}
                          </p>
                        )}

                        <p className="tabular-nums text-[11px] text-[#71717A]">
                          Placed {formatIstDateTime(order.createdAt)} IST
                          {order.confirmedAt &&
                            ` · Confirmed ${formatCompactTimeOnly(order.confirmedAt)}`}
                          {order.shippedAt &&
                            ` · Shipped ${formatCompactTimeOnly(order.shippedAt)}`}
                        </p>

                        {order.status === "SHIPPED" &&
                          (order.trackingNumber || order.trackingUrl) && (
                            <p className="text-xs text-[#334155]">
                              {order.trackingNumber && (
                                <>
                                  Tracking:{" "}
                                  <span className="font-mono-tabular font-semibold text-[#0F172A]">
                                    {order.trackingNumber}
                                  </span>
                                </>
                              )}
                              {order.trackingUrl && (
                                <a
                                  href={order.trackingUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="ml-2 font-medium text-[#0F172A] underline"
                                >
                                  Track ↗
                                </a>
                              )}
                            </p>
                          )}

                        {shippingOrderId === order.id && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-[#FAFAFC] p-2.5">
                            <input
                              type="text"
                              value={trackingNumberDraft}
                              onChange={(e) => setTrackingNumberDraft(e.target.value)}
                              placeholder="AWB / Tracking number"
                              className="h-8 min-w-[140px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A]"
                            />
                            <input
                              type="url"
                              value={trackingUrlDraft}
                              onChange={(e) => setTrackingUrlDraft(e.target.value)}
                              placeholder="Tracking link (https://...)"
                              className="h-8 min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A]"
                            />
                            <button
                              type="button"
                              disabled={processingOrderId === order.id}
                              onClick={() =>
                                handleVerifyOrder(order.id, "SHIPPED", {
                                  trackingNumber: trackingNumberDraft,
                                  trackingUrl: trackingUrlDraft,
                                })
                              }
                              className="h-8 rounded-lg bg-[#111111] px-3 text-xs font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
                            >
                              Save Shipped
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShippingOrderId(null);
                                setTrackingNumberDraft("");
                                setTrackingUrlDraft("");
                              }}
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#52525B] hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {order.signedScreenshotUrl && (
                          <a
                            href={order.signedScreenshotUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F5F5F7] px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
                          >
                            Screenshot
                            <FontAwesomeIcon
                              icon={faArrowUpRightFromSquare}
                              className="h-3 w-3"
                            />
                          </a>
                        )}

                        {order.status === "PENDING" && (
                          confirmAction?.orderId === order.id ? (
                            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-[#FAFAFC] px-2.5 py-1">
                              <span className="text-[11px] font-medium text-[#111111]">
                                {confirmAction.nextStatus === "CONFIRMED"
                                  ? `Confirm ${formatInr(order.amountInr)}?`
                                  : "Reject order?"}
                              </span>
                              <button
                                type="button"
                                disabled={processingOrderId === order.id}
                                onClick={async () => {
                                  const next = confirmAction.nextStatus;
                                  setConfirmAction(null);
                                  await handleVerifyOrder(order.id, next);
                                }}
                                className={`h-7 rounded-md px-2.5 text-[11px] font-medium text-white transition disabled:opacity-50 ${
                                  confirmAction.nextStatus === "CONFIRMED"
                                    ? "bg-[#111111] hover:bg-black"
                                    : "bg-red-600 hover:bg-red-700"
                                }`}
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction(null)}
                                className="h-7 rounded-md px-2 text-[11px] font-medium text-[#52525B] hover:text-[#111111]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={processingOrderId === order.id}
                                onClick={() =>
                                  setConfirmAction({
                                    orderId: order.id,
                                    nextStatus: "CONFIRMED",
                                  })
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E1B5E] px-3.5 text-xs font-medium text-white transition-all hover:bg-[#161448] disabled:opacity-50"
                              >
                                <FontAwesomeIcon
                                  icon={faCircleCheck}
                                  className="h-3.5 w-3.5 text-emerald-400"
                                />
                                Confirm Payment
                              </button>
                              <button
                                type="button"
                                disabled={processingOrderId === order.id}
                                onClick={() =>
                                  setConfirmAction({
                                    orderId: order.id,
                                    nextStatus: "REJECTED",
                                  })
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 disabled:opacity-50"
                              >
                                <FontAwesomeIcon
                                  icon={faCircleXmark}
                                  className="h-3.5 w-3.5"
                                />
                                Not Received
                              </button>
                            </>
                          )
                        )}

                        {order.status === "CONFIRMED" &&
                          (order.fulfillmentMode || order.productType) !== "PICKUP" &&
                          shippingOrderId !== order.id && (
                            <button
                              type="button"
                              disabled={processingOrderId === order.id}
                              onClick={() => {
                                setConfirmAction(null);
                                setShippingOrderId(order.id);
                                setTrackingNumberDraft(order.trackingNumber || "");
                                setTrackingUrlDraft(order.trackingUrl || "");
                              }}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
                            >
                              Mark Shipped
                            </button>
                          )}

                        {(order.status === "CONFIRMED" ||
                          order.status === "REJECTED") &&
                          (order.undoCount ?? 0) < 2 &&
                          shippingOrderId !== order.id && (
                            confirmAction?.orderId === order.id &&
                            confirmAction.nextStatus === "PENDING" ? (
                              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-[#FAFAFC] px-2.5 py-1">
                                <span className="text-[11px] font-medium text-[#111111]">
                                  Re-open?
                                </span>
                                <button
                                  type="button"
                                  disabled={processingOrderId === order.id}
                                  onClick={async () => {
                                    setConfirmAction(null);
                                    await handleVerifyOrder(order.id, "PENDING");
                                  }}
                                  className="h-7 rounded-md bg-[#111111] px-2.5 text-[11px] font-medium text-white hover:bg-black disabled:opacity-50"
                                >
                                  Undo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction(null)}
                                  className="h-7 rounded-md px-2 text-[11px] font-medium text-[#52525B] hover:text-[#111111]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={processingOrderId === order.id}
                                onClick={() =>
                                  setConfirmAction({
                                    orderId: order.id,
                                    nextStatus: "PENDING",
                                  })
                                }
                                title="Mistake? Revert order back to Pending"
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#52525B] transition-colors hover:bg-slate-50 hover:text-[#111111] disabled:opacity-50"
                              >
                                <FontAwesomeIcon
                                  icon={faRotateLeft}
                                  className="h-3 w-3"
                                />
                                Undo
                              </button>
                            )
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
          {hasMoreOrders && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleOrderCount((c) => c + 25)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-[#111111] transition hover:bg-slate-50"
              >
                Show 25 more ({filteredOrders.length - visibleOrderCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
