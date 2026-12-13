import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  getPlatformBillingConfig,
  listAdminSubscriptionPayments,
  reviewSubscriptionPayment,
  updatePlatformBillingConfig,
} from "@/modules/billing/subscription.service";

export const dynamic = "force-dynamic";

async function requireAdminEmail(): Promise<string> {
  const session = await requireSellerSession();
  const cleanEmail = (session.email || "").trim().toLowerCase();
  if (
    !session.emailVerified ||
    env.admin.emails.length === 0 ||
    !cleanEmail ||
    !env.admin.emails.includes(cleanEmail)
  ) {
    throw new AppError("FORBIDDEN", "Admin access required.", 403);
  }
  return cleanEmail;
}

export async function GET() {
  try {
    await requireAdminEmail();
    const [billingConfig, payments] = await Promise.all([
      getPlatformBillingConfig(),
      listAdminSubscriptionPayments(),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        billingConfig,
        payments,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_ADMIN_SUBSCRIPTIONS_GET");
  }
}

export async function POST(request: Request) {
  try {
    const adminEmail = await requireAdminEmail();
    const body = await request.json();
    const billingConfig = await updatePlatformBillingConfig(body, adminEmail);
    return NextResponse.json({ ok: true, data: { billingConfig } });
  } catch (err) {
    return toErrorResponse(err, "API_ADMIN_SUBSCRIPTIONS_CONFIG");
  }
}

const patchSchema = z.object({
  paymentId: z.string().uuid(),
  action: z.enum(["APPROVE", "REJECT"]),
  rejectionReason: z.string().trim().max(240).optional().nullable(),
});

export async function PATCH(request: Request) {
  try {
    const adminEmail = await requireAdminEmail();
    const body = patchSchema.parse(await request.json());
    const result = await reviewSubscriptionPayment({
      paymentId: body.paymentId,
      action: body.action,
      rejectionReason: body.rejectionReason,
      adminEmail,
    });

    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return toErrorResponse(err, "API_ADMIN_SUBSCRIPTIONS_REVIEW");
  }
}
