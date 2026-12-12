import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { getPublicOrderReceiptByToken } from "@/modules/checkout/order.service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.ORDER_STATUS_POLL);
    const { token } = await context.params;
    const receipt = await getPublicOrderReceiptByToken(token);

    if (!receipt) {
      throw new AppError("NOT_FOUND", "Order receipt not found.", 404);
    }

    return NextResponse.json(
      { ok: true, data: { receipt } },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (err) {
    return toErrorResponse(err, "API_ORDER_STATUS");
  }
}
