import {
  buildCustomerCrmAndTrends,
  isConfirmedRevenueOrder,
} from "@/lib/crm/customer-crm";
import { getAdminDb } from "@/lib/firebase/admin";
import { formatIstDateTime, getIstPeriodBounds } from "@/lib/time";
import type { Order, SellerAnalyticsSummary } from "@/types/domain";

/**
 * Pure IST (`Asia/Kolkata`) financial ledger & CRM aggregator.
 * Counts both `CONFIRMED` and `SHIPPED` orders as bank-verified revenue (anchored to `confirmedAt`)
 * so marking an order as shipped never drops revenue from Today, Month, Lifetime, CRM, or Top Products.
 */
export function aggregateOrdersForAnalytics(
  orders: Order[],
  now: Date = new Date()
): SellerAnalyticsSummary {
  const { todayStartIso, monthStartIso, prevMonthStartIso } =
    getIstPeriodBounds(now);

  let todayRevenueInr = 0;
  let todayConfirmedCount = 0;
  let monthRevenueInr = 0;
  let monthConfirmedCount = 0;
  let prevMonthRevenueInr = 0;
  let lifetimeRevenueInr = 0;
  let lifetimeConfirmedCount = 0;
  let pendingPipelineInr = 0;
  let pendingOrdersCount = 0;
  let rejectedOrdersCount = 0;

  const productMap = new Map<
    string,
    { productId: string; title: string; unitsSold: number; revenueInr: number }
  >();

  for (const order of orders) {
    if (isConfirmedRevenueOrder(order)) {
      const confirmedStamp =
        order.confirmedAt || order.shippedAt || order.createdAt;
      const units = Math.max(1, order.quantity ?? 1);

      lifetimeRevenueInr += order.amountInr;
      lifetimeConfirmedCount += 1;

      if (confirmedStamp >= todayStartIso) {
        todayRevenueInr += order.amountInr;
        todayConfirmedCount += 1;
      }

      if (confirmedStamp >= monthStartIso) {
        monthRevenueInr += order.amountInr;
        monthConfirmedCount += 1;
      } else if (
        confirmedStamp >= prevMonthStartIso &&
        confirmedStamp < monthStartIso
      ) {
        prevMonthRevenueInr += order.amountInr;
      }

      const existing = productMap.get(order.productId) || {
        productId: order.productId,
        title: order.productTitle,
        unitsSold: 0,
        revenueInr: 0,
      };
      existing.unitsSold += units;
      existing.revenueInr += order.amountInr;
      productMap.set(order.productId, existing);
    } else if (order.status === "PENDING") {
      pendingPipelineInr += order.amountInr;
      pendingOrdersCount += 1;
    } else if (order.status === "REJECTED") {
      rejectedOrdersCount += 1;
    }
  }

  const crm = buildCustomerCrmAndTrends(orders, now);

  const momGrowthPercent =
    prevMonthRevenueInr > 0
      ? Math.round(
          ((monthRevenueInr - prevMonthRevenueInr) / prevMonthRevenueInr) * 1000
        ) / 10
      : null;

  const averageOrderValueInr =
    lifetimeConfirmedCount > 0
      ? Math.round(lifetimeRevenueInr / lifetimeConfirmedCount)
      : 0;

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenueInr - a.revenueInr || b.unitsSold - a.unitsSold)
    .slice(0, 5);

  return {
    todayRevenueInr,
    todayConfirmedCount,
    monthRevenueInr,
    monthConfirmedCount,
    prevMonthRevenueInr,
    momGrowthPercent,
    lifetimeRevenueInr,
    lifetimeConfirmedCount,
    pendingPipelineInr,
    pendingOrdersCount,
    rejectedOrdersCount,
    averageOrderValueInr,
    totalCustomersCount: crm.totalCustomersCount,
    repeatCustomersCount: crm.repeatCustomersCount,
    repeatRatePercent: crm.repeatRatePercent,
    topProducts,
    dailyTrends: crm.dailyTrends,
  };
}

/**
 * Computes Tenant-Isolated Financial Ledger Totals strictly in `Asia/Kolkata` (IST).
 */
export async function computeSellerAnalytics(
  sellerId: string
): Promise<SellerAnalyticsSummary> {
  const db = getAdminDb();
  const snap = await db
    .collection("sellers")
    .doc(sellerId)
    .collection("orders")
    .get();

  const orders = snap.docs.map((d) => d.data() as Order);
  return aggregateOrdersForAnalytics(orders);
}

function csvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportSellerLedgerCsv(sellerId: string): Promise<string> {
  const db = getAdminDb();
  const snap = await db
    .collection("sellers")
    .doc(sellerId)
    .collection("orders")
    .orderBy("createdAt", "desc")
    .get();

  const headers = [
    "Order ID",
    "Status",
    "Created (IST)",
    "Confirmed (IST)",
    "Shipped (IST)",
    "Product",
    "Variant",
    "Quantity",
    "Type",
    "Fulfillment",
    "Amount (INR)",
    "12-Digit UTR",
    "Buyer Name",
    "Buyer Email",
    "Buyer Phone",
    "Address",
    "City",
    "State",
    "PIN Code",
    "Tracking Number",
    "Verified Via",
  ];

  const rows = [headers.join(",")];

  for (const doc of snap.docs) {
    const o = doc.data() as Order;
    const effectiveFulfillment =
      o.fulfillmentMode ||
      (o.productType === "BOTH"
        ? o.shippingAddress
          ? "PHYSICAL"
          : "PICKUP"
        : o.productType);

    rows.push(
      [
        csvCell(o.id),
        csvCell(o.status),
        csvCell(formatIstDateTime(o.createdAt)),
        csvCell(o.confirmedAt ? formatIstDateTime(o.confirmedAt) : ""),
        csvCell(o.shippedAt ? formatIstDateTime(o.shippedAt) : ""),
        csvCell(o.productTitle),
        csvCell(o.selectedVariant || ""),
        csvCell(Math.max(1, o.quantity ?? 1)),
        csvCell(o.productType),
        csvCell(effectiveFulfillment),
        csvCell(o.amountInr),
        csvCell(o.utrNumber),
        csvCell(o.buyerName),
        csvCell(o.buyerEmail),
        csvCell(o.buyerPhone),
        csvCell(o.shippingAddress?.line1 || ""),
        csvCell(o.shippingAddress?.city || ""),
        csvCell(o.shippingAddress?.state || ""),
        csvCell(o.shippingAddress?.pincode || ""),
        csvCell(o.trackingNumber || ""),
        csvCell(o.verifiedVia || ""),
      ].join(",")
    );
  }

  return "\uFEFF" + rows.join("\r\n");
}
