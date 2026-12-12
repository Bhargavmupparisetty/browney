import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { capabilities } from "@/config/env";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  removePushSubscription,
  savePushSubscription,
} from "@/lib/notifications/push";
import { getSellerById } from "@/modules/sellers/seller.service";

const subscribeBodySchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  subscription: z.object({
    endpoint: z
      .string()
      .trim()
      .url("Invalid push endpoint URL")
      .refine((u) => u.startsWith("https://"), "Push endpoint must be HTTPS"),
    keys: z.object({
      p256dh: z.string().trim().min(10).max(512),
      auth: z.string().trim().min(10).max(512),
    }),
  }),
});

const unsubscribeBodySchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  endpoint: z.string().trim().url(),
});

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.PUSH_SUBSCRIBE);

    if (!capabilities.hasWebPush()) {
      throw new AppError(
        "INTERNAL_ERROR",
        "Push notifications are not configured on this server yet.",
        503
      );
    }

    const body = subscribeBodySchema.parse(await request.json());
    const seller = await getSellerById(body.sellerId);
    if (!seller) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }

    const saved = await savePushSubscription({
      sellerId: seller.id,
      endpoint: body.subscription.endpoint,
      keys: body.subscription.keys,
    });

    return NextResponse.json({ ok: true, data: { id: saved.id } }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, "API_PUSH_SUBSCRIBE");
  }
}

export async function DELETE(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.PUSH_SUBSCRIBE);
    const body = unsubscribeBodySchema.parse(await request.json());

    await removePushSubscription({
      sellerId: body.sellerId,
      endpoint: body.endpoint,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err, "API_PUSH_UNSUBSCRIBE");
  }
}
