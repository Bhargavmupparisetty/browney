import type {
  CrmCustomerRecord,
  DailyAnalyticsPoint,
  Order,
} from "@/types/domain";

export function toIstDateKey(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function formatShortDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function isConfirmedRevenueOrder(order: Pick<Order, "status">): boolean {
  return order.status === "CONFIRMED" || order.status === "SHIPPED";
}

export function getCustomerIdentityKey(
  order: Pick<Order, "id" | "buyerEmail" | "buyerPhone" | "buyerName">
): string {
  const email = (order.buyerEmail || "").trim().toLowerCase();
  if (email) return email;
  const phone = (order.buyerPhone || "").replace(/\D/g, "").slice(-10);
  if (phone) return `tel:${phone}`;
  return `name:${(order.buyerName || order.id).trim().toLowerCase()}`;
}

export interface CustomerCrmAggregation {
  customers: CrmCustomerRecord[];
  totalCustomersCount: number;
  repeatCustomersCount: number;
  repeatRatePercent: number;
  dailyTrends: DailyAnalyticsPoint[];
}

/**
 * Pure real-time CRM aggregator for confirmed/shipped orders.
 * Safely usable on both server (`analytics.service`) and client (`OrdersAnalyticsTab`)
 * so customer counts, repeat-buyer loyalty graphs, and purchase histories update live.
 */
export function buildCustomerCrmAndTrends(
  orders: Order[],
  now: Date = new Date(),
  days: number = 14
): CustomerCrmAggregation {
  const windowDays = Math.min(90, Math.max(1, Math.round(days)));
  const trendBuckets = new Map<string, DailyAnalyticsPoint>();
  const istNowMs = now.getTime();
  for (let offset = windowDays - 1; offset >= 0; offset -= 1) {
    const key = toIstDateKey(new Date(istNowMs - offset * 86_400_000));
    if (!trendBuckets.has(key)) {
      trendBuckets.set(key, {
        dateKey: key,
        label: formatShortDayLabel(key),
        orders: 0,
        revenueInr: 0,
        newOrders: 0,
        repeatOrders: 0,
      });
    }
  }

  // Sort chronologically ascending so 1st purchase vs 2nd+ repeat purchase is exact per customer
  const confirmedChronological = orders
    .filter(isConfirmedRevenueOrder)
    .map((order) => ({
      order,
      confirmedStamp: order.confirmedAt || order.shippedAt || order.createdAt,
    }))
    .sort((a, b) => a.confirmedStamp.localeCompare(b.confirmedStamp));

  const customerMap = new Map<
    string,
    {
      key: string;
      name: string;
      email: string;
      phone: string;
      city: string;
      state: string;
      ordersCount: number;
      unitsCount: number;
      totalSpentInr: number;
      firstOrderAt: string;
      lastOrderAt: string;
      productMap: Map<
        string,
        { productId: string; title: string; quantity: number; spentInr: number }
      >;
    }
  >();

  for (const { order, confirmedStamp } of confirmedChronological) {
    const key = getCustomerIdentityKey(order);
    const units = Math.max(1, order.quantity ?? 1);
    const existing = customerMap.get(key);
    const isRepeatPurchase = Boolean(existing);

    const dayBucket = trendBuckets.get(toIstDateKey(confirmedStamp));
    if (dayBucket) {
      dayBucket.orders += 1;
      dayBucket.revenueInr += order.amountInr;
      if (isRepeatPurchase) {
        dayBucket.repeatOrders += 1;
      } else {
        dayBucket.newOrders += 1;
      }
    }

    if (!existing) {
      const productMap = new Map<
        string,
        { productId: string; title: string; quantity: number; spentInr: number }
      >();
      productMap.set(order.productId, {
        productId: order.productId,
        title: order.productTitle,
        quantity: units,
        spentInr: order.amountInr,
      });
      customerMap.set(key, {
        key,
        name: order.buyerName || "Customer",
        email: order.buyerEmail || "",
        phone: order.buyerPhone || "",
        city: order.shippingAddress?.city || "",
        state: order.shippingAddress?.state || "",
        ordersCount: 1,
        unitsCount: units,
        totalSpentInr: order.amountInr,
        firstOrderAt: confirmedStamp,
        lastOrderAt: confirmedStamp,
        productMap,
      });
    } else {
      existing.ordersCount += 1;
      existing.unitsCount += units;
      existing.totalSpentInr += order.amountInr;
      if (order.shippingAddress?.city) {
        existing.city = order.shippingAddress.city;
        existing.state = order.shippingAddress.state || existing.state;
      }
      if (confirmedStamp > existing.lastOrderAt) {
        existing.lastOrderAt = confirmedStamp;
        if (order.buyerName) existing.name = order.buyerName;
        if (order.buyerPhone) existing.phone = order.buyerPhone;
      }
      const prodEntry = existing.productMap.get(order.productId);
      if (prodEntry) {
        prodEntry.quantity += units;
        prodEntry.spentInr += order.amountInr;
      } else {
        existing.productMap.set(order.productId, {
          productId: order.productId,
          title: order.productTitle,
          quantity: units,
          spentInr: order.amountInr,
        });
      }
    }
  }

  const customers: CrmCustomerRecord[] = Array.from(customerMap.values())
    .map((c) => ({
      key: c.key,
      name: c.name,
      email: c.email,
      phone: c.phone,
      ...(c.city ? { city: c.city } : {}),
      ...(c.state ? { state: c.state } : {}),
      ordersCount: c.ordersCount,
      unitsCount: c.unitsCount,
      totalSpentInr: c.totalSpentInr,
      firstOrderAt: c.firstOrderAt,
      lastOrderAt: c.lastOrderAt,
      isRepeat: c.ordersCount >= 2,
      products: Array.from(c.productMap.values()).sort(
        (a, b) => b.spentInr - a.spentInr || b.quantity - a.quantity
      ),
    }))
    .sort(
      (a, b) =>
        Number(b.isRepeat) - Number(a.isRepeat) ||
        b.totalSpentInr - a.totalSpentInr ||
        b.lastOrderAt.localeCompare(a.lastOrderAt)
    );

  const totalCustomersCount = customers.length;
  const repeatCustomersCount = customers.filter((c) => c.isRepeat).length;
  const repeatRatePercent =
    totalCustomersCount > 0
      ? Math.round((repeatCustomersCount / totalCustomersCount) * 100)
      : 0;

  return {
    customers,
    totalCustomersCount,
    repeatCustomersCount,
    repeatRatePercent,
    dailyTrends: Array.from(trendBuckets.values()),
  };
}
