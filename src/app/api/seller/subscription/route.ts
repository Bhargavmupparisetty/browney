import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  getPlatformBillingConfig,
  listSellerSubscriptionPayments,
  submitSubscriptionPayment,
} from "@/modules/billing/subscription.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await requireSellerSession();
    const [billingConfig, payments] = await Promise.all([
      getPlatformBillingConfig(),
      listSellerSubscriptionPayments(session.uid),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        billingConfig,
        payments,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_SUBSCRIPTION_GET");
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(
      request,
      SAFEGUARD_LIMITS.SUBSCRIPTION_SUBMIT,
      session.uid
    );
    const body = await request.json();
    const payment = await submitSubscriptionPayment({
      sellerId: session.uid,
      sellerEmail: session.email,
      rawInput: body,
    });

    return NextResponse.json({ ok: true, data: { payment } }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_SUBSCRIPTION_POST");
  }
}
