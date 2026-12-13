"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faCircleCheck,
  faCircleXmark,
  faDownload,
  faMagnifyingGlass,
} from "@fortawesome/free-solid-svg-icons";
import { formatInr, formatIstDateTime } from "@/lib/time";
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
    nextStatus: "CONFIRMED" | "SHIPPED" | "REJECTED",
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

export function OrdersAnalyticsTab({
  orders,
  analytics,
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
  const todayIstKey = toIstDateKey(new Date().toISOString());
  const yesterdayIstKey = toIstDateKey(
    new Date(Date.now() - 86400000).toISOString()
  );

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
    if (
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

  const groupedOrdersByDate = Array.from(
    filteredOrders.reduce((map, order) => {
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

  return (
    <div className="space-y-6 py-8">
      {/* Unified Ledger Metric Strip — 2x2 Compact on Phone, 4x1 on Desktop */}
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white lg:grid-cols-4">
        <div className="min-w-0 border-r border-b border-slate-200/80 p-4 sm:p-5 lg:border-b-0">
          <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
            Today · IST
          </p>
          <p className="font-mono-tabular mt-1 text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl">
            {formatInr(analytics.todayRevenueInr)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
            {analytics.todayConfirmedCount} verified{" "}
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
                className={`font-mono-tabular text-[10px] font-semibold sm:text-[11px] ${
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
          <p className="font-mono-tabular mt-1 text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl">
            {formatInr(analytics.monthRevenueInr)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
            {analytics.monthConfirmedCount} confirmed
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
            className={`font-mono-tabular mt-1 text-xl font-bold tracking-tight sm:mt-1.5 sm:text-2xl ${
              analytics.pendingOrdersCount > 0
                ? "text-amber-700"
                : "text-[#0F172A]"
            }`}
          >
            {formatInr(analytics.pendingPipelineInr)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
            {analytics.pendingOrdersCount} awaiting UTR
          </p>
        </div>

        <div className="min-w-0 p-4 sm:p-5">
          <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
            Lifetime
          </p>
          <p className="font-mono-tabular mt-1 text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl">
            {formatInr(analytics.lifetimeRevenueInr)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
            Avg {formatInr(analytics.averageOrderValueInr)} ·{" "}
            {analytics.lifetimeConfirmedCount} total
          </p>
        </div>
      </div>

      {/* Clean Breakdown + Top Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
              Order Funnel
            </h2>
            <span className="font-mono-tabular text-xs text-[#64748B]">
              {orders.length} total
            </span>
          </div>

          {orders.length > 0 && (
            <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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
            <div className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2 text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Confirmed &amp; Shipped
              </span>
              <span className="font-mono-tabular font-medium text-[#0F172A]">
                {analytics.lifetimeConfirmedCount} ·{" "}
                {formatInr(analytics.lifetimeRevenueInr)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2 text-[#475569]">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Pending
              </span>
              <span className="font-mono-tabular font-medium text-[#0F172A]">
                {analytics.pendingOrdersCount} ·{" "}
                {formatInr(analytics.pendingPipelineInr)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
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

        <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-7">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
              Top Products
            </h2>
            <span className="text-xs text-[#64748B]">
              By confirmed revenue
            </span>
          </div>

          {analytics.topProducts.length === 0 ? (
            <p className="mt-4 text-xs text-[#64748B]">
              No confirmed orders yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              {analytics.topProducts.map((tp, idx) => (
                <div
                  key={tp.productId}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono-tabular w-5 shrink-0 text-xs text-[#64748B]">
                      {idx + 1}.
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
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Order Filter, Search & CSV Export */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex w-full gap-1 overflow-x-auto rounded-xl bg-[#F5F5F7] p-1 sm:inline-flex sm:w-auto">
          {(["ALL", "PENDING", "CONFIRMED", "SHIPPED", "REJECTED"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setOrderFilter(st)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
                  orderFilter === st
                    ? "bg-white text-[#0F172A] shadow-2xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {st === "PENDING" && analytics.pendingOrdersCount > 0
                  ? `Pending (${analytics.pendingOrdersCount})`
                  : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            )
          )}
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5">
          <select
            aria-label="Filter orders by month"
            value={orderMonthFilter}
            onChange={(e) => setOrderMonthFilter(e.target.value)}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
          >
            <option value="ALL">All Months</option>
            {(availableOrderMonths.length > 0
              ? availableOrderMonths
              : [todayIstKey.slice(0, 7)]
            ).map((mk) => (
              <option key={mk} value={mk}>
                {formatIstMonthLabel(mk)}
              </option>
            ))}
          </select>

          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 sm:max-w-xs">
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

          <a
            href="/api/seller/orders?format=csv"
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50"
          >
            <FontAwesomeIcon icon={faDownload} className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {orderMonthFilter !== "ALL" && filteredOrders.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-4 py-2 text-xs text-[#475569]">
          <span>
            Showing <strong className="text-[#0F172A]">{filteredOrders.length}</strong>{" "}
            {filteredOrders.length === 1 ? "order" : "orders"} in{" "}
            <strong className="text-[#0F172A]">
              {formatIstMonthLabel(orderMonthFilter)}
            </strong>
          </span>
          <span className="font-mono-tabular font-semibold text-[#0F172A]">
            Confirmed: {formatInr(filteredConfirmedTotal)}
          </span>
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
          No orders matching this filter yet.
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
                      className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-[#FAFAFC] lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0 space-y-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-medium text-[#64748B]">
                            #{order.id.slice(0, 8).toUpperCase()}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              order.status === "CONFIRMED"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                                : order.status === "SHIPPED"
                                  ? "bg-slate-900 text-white"
                                  : order.status === "PENDING"
                                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20"
                                    : "bg-red-50 text-red-700 ring-1 ring-red-600/20"
                            }`}
                          >
                            {order.status}
                          </span>
                          <span className="font-semibold text-[#0F172A]">
                            {order.quantity && order.quantity > 1
                              ? `${order.quantity}× `
                              : ""}
                            {order.productTitle}
                            {order.selectedVariant ? (
                              <span className="ml-1.5 rounded bg-[#F4F4F5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525B]">
                                {order.selectedVariant}
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono-tabular font-bold text-[#0F172A]">
                            {formatInr(order.amountInr)}
                          </span>
                        </div>

                        <p className="break-words text-xs text-[#475569]">
                          UTR:{" "}
                          <code className="font-mono-tabular font-semibold text-[#0F172A]">
                            {order.utrNumber}
                          </code>{" "}
                          · Buyer: <strong>{order.buyerName}</strong> (
                          {order.buyerPhone}, {order.buyerEmail})
                        </p>

                        {order.shippingAddress && (
                          <p className="break-words text-xs text-[#475569]">
                            Deliver to: {order.shippingAddress.line1},{" "}
                            {order.shippingAddress.city},{" "}
                            {order.shippingAddress.state} -{" "}
                            <span className="font-mono-tabular font-medium text-[#0F172A]">
                              {order.shippingAddress.pincode}
                            </span>
                          </p>
                        )}

                        <p className="font-mono-tabular text-[11px] text-[#64748B]">
                          Submitted: {formatIstDateTime(order.createdAt)} IST
                          {order.confirmedAt &&
                            ` · Confirmed: ${formatIstDateTime(order.confirmedAt)} IST`}
                          {order.shippedAt &&
                            ` · Shipped: ${formatIstDateTime(order.shippedAt)} IST`}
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
                          <>
                            <button
                              type="button"
                              disabled={processingOrderId === order.id}
                              onClick={() =>
                                handleVerifyOrder(order.id, "CONFIRMED")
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
                                handleVerifyOrder(order.id, "REJECTED")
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
                        )}

                        {order.status === "CONFIRMED" &&
                          (order.fulfillmentMode || order.productType) !== "PICKUP" &&
                          shippingOrderId !== order.id && (
                            <button
                              type="button"
                              disabled={processingOrderId === order.id}
                              onClick={() => {
                                setShippingOrderId(order.id);
                                setTrackingNumberDraft(order.trackingNumber || "");
                                setTrackingUrlDraft(order.trackingUrl || "");
                              }}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
                            >
                              Mark Shipped
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
