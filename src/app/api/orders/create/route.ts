import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { createOrder } from "@/modules/checkout/order.service";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.ORDER_CREATE);
    const body = await request.json();
    const result = await createOrder(body);

    return NextResponse.json(
      {
        ok: true,
        data: {
          orderId: result.order.id,
          orderToken: result.order.orderToken,
          status: result.order.status,
          amountInr: result.order.amountInr,
          productTitle: result.order.productTitle,
          sellerSlug: result.sellerSlug,
          businessName: result.businessName,
          createdAt: result.order.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err, "API_ORDERS_CREATE");
  }
}
