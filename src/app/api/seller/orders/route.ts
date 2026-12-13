import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  computeSellerAnalytics,
  exportSellerLedgerCsv,
} from "@/modules/analytics/analytics.service";
import {
  listSellerOrders,
  transitionOrderStatus,
} from "@/modules/checkout/order.service";

const patchOrderSchema = z.object({
  orderId: z.string().uuid(),
  nextStatus: z.enum(["PENDING", "CONFIRMED", "SHIPPED", "REJECTED"]),
  trackingNumber: z.string().trim().max(80).nullable().optional(),
  trackingUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => !val || /^https?:\/\/.+/i.test(val),
      "Tracking URL must start with http:// or https://"
    )
    .nullable()
    .optional(),
});

export async function GET(request: Request) {
  try {
    const session = await requireSellerSession();
    const { searchParams } = new URL(request.url);

    if (searchParams.get("format") === "csv") {
      const csv = await exportSellerLedgerCsv(session.uid);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="gloombook-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    const [orders, analytics] = await Promise.all([
      listSellerOrders(session.uid),
      computeSellerAnalytics(session.uid),
    ]);

    return NextResponse.json({
      ok: true,
      data: { orders, analytics },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_ORDERS_GET");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const body = patchOrderSchema.parse(await request.json());
    const result = await transitionOrderStatus({
      sellerId: session.uid,
      orderId: body.orderId,
      nextStatus: body.nextStatus,
      verifiedVia: "DASHBOARD",
      trackingNumber: body.trackingNumber ?? null,
      trackingUrl: body.trackingUrl ?? null,
    });

    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_ORDERS_PATCH");
  }
}
