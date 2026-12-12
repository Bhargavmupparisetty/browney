import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { createCheckoutIntent } from "@/modules/checkout/order.service";

/**
 * Step 1 -> Step 2 Wake-Up Ping Endpoint.
 * Protected by strict `3 calls / 60s` IP rate-limit safeguard (`SAFEGUARD_LIMITS.CHECKOUT_INTENT`).
 */
export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.CHECKOUT_INTENT);
    const body = await request.json();
    const result = await createCheckoutIntent(body);

    return NextResponse.json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return toErrorResponse(err, "API_CHECKOUT_INTENT");
  }
}
