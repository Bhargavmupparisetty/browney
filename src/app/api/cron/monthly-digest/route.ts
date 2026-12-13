import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { toErrorResponse } from "@/lib/errors";
import { dispatchEndOfMonthTelegramDigests } from "@/modules/analytics/digest.service";
import { dispatchSubscriptionRenewalReminders } from "@/modules/billing/subscription.service";

export const dynamic = "force-dynamic";

function verifyCronBearer(request: Request): boolean {
  const secret = env.cron.secret;
  if (!secret) return false;

  const authHeader = request.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;

  const a = Buffer.from(authHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function handleCron(request: Request) {
  try {
    if (!verifyCronBearer(request)) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized cron invocation" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const force = searchParams.get("force") === "true";

    const [report, subscriptionReminders] = await Promise.all([
      dispatchEndOfMonthTelegramDigests({ force }),
      dispatchSubscriptionRenewalReminders().catch(() => null),
    ]);
    return NextResponse.json({
      ok: true,
      data: { ...report, subscriptionReminders },
    });
  } catch (err) {
    return toErrorResponse(err, "API_CRON_MONTHLY_DIGEST");
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
