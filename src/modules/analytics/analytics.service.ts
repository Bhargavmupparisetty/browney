import { getAdminDb } from "@/lib/firebase/admin";
import { formatIstDateTime, getIstPeriodBounds } from "@/lib/time";
import type { Order, SellerAnalyticsSummary } from "@/types/domain";

/**
 * Computes Tenant-Isolated Financial Ledger Totals strictly in `Asia/Kolkata` (IST).
 * Separates Confirmed Bank-Verified Revenue (`CONFIRMED`) from Unverified Pipeline (`PENDING`)
 * and Excluded (`REJECTED`) orders so revenue totals are never polluted.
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
  const { todayStartIso, monthStartIso, prevMonthStartIso } = getIstPeriodBounds();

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
    if (order.status === "CONFIRMED") {
      const confirmedStamp = order.confirmedAt || order.createdAt;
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
      existing.unitsSold += 1;
      existing.revenueInr += order.amountInr;
      productMap.set(order.productId, existing);
    } else if (order.status === "PENDING") {
      pendingPipelineInr += order.amountInr;
      pendingOrdersCount += 1;
    } else if (order.status === "REJECTED") {
      rejectedOrdersCount += 1;
    }
  }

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
    topProducts,
  };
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
    "Product",
    "Type",
    "Amount (INR)",
    "12-Digit UTR",
    "Buyer Name",
    "Buyer Email",
    "Buyer Phone",
    "City",
    "State",
    "PIN Code",
    "Verified Via",
  ];

  const rows = [headers.join(",")];

  for (const doc of snap.docs) {
    const o = doc.data() as Order;
    rows.push(
      [
        csvCell(o.id),
        csvCell(o.status),
        csvCell(formatIstDateTime(o.createdAt)),
        csvCell(o.confirmedAt ? formatIstDateTime(o.confirmedAt) : ""),
        csvCell(o.productTitle),
        csvCell(o.productType),
        csvCell(o.amountInr),
        csvCell(o.utrNumber),
        csvCell(o.buyerName),
        csvCell(o.buyerEmail),
        csvCell(o.buyerPhone),
        csvCell(o.shippingAddress?.city || ""),
        csvCell(o.shippingAddress?.state || ""),
        csvCell(o.shippingAddress?.pincode || ""),
        csvCell(o.verifiedVia || ""),
      ].join(",")
    );
  }

  return rows.join("\n");
}
