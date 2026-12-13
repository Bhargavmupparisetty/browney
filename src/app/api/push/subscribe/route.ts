import { NextResponse } from "next/server";
import { z } from "zod";
import { INDIAN_PHONE_REGEX, SAFEGUARD_LIMITS } from "@/config/constants";
import { capabilities } from "@/config/env";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  removePushSubscription,
  removeStudioSubscriber,
  savePushSubscription,
  saveStudioSubscriber,
} from "@/lib/notifications/push";
import { getSellerById } from "@/modules/sellers/seller.service";

const pushKeysSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url("Invalid push endpoint URL")
    .refine((u) => u.startsWith("https://"), "Push endpoint must be HTTPS"),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(512),
    auth: z.string().trim().min(10).max(512),
  }),
});

const subscribeBodySchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name (at least 2 characters)")
    .max(80, "Name must be 80 characters or fewer")
    .optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address")
    .max(160)
    .optional(),
  phone: z
    .string()
    .trim()
    .refine((v) => !v || INDIAN_PHONE_REGEX.test(v), {
      message: "Enter a valid 10-digit Indian mobile number or leave blank",
    })
    .optional()
    .default(""),
  subscription: pushKeysSchema.optional(),
});

const unsubscribeBodySchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
  email: z.string().trim().email().optional(),
  endpoint: z.string().trim().url().optional(),
});

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.PUSH_SUBSCRIBE);

    const body = subscribeBodySchema.parse(await request.json());
    if (!body.email && !body.subscription) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Provide your name and email to subscribe to this studio.",
        422
      );
    }

    const seller = await getSellerById(body.sellerId);
    if (!seller) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }

    let pushSaved = false;
    if (body.subscription && capabilities.hasWebPush()) {
      await savePushSubscription({
        sellerId: seller.id,
        endpoint: body.subscription.endpoint,
        keys: body.subscription.keys,
      });
      pushSaved = true;
    }

    let subscriberId: string | null = null;
    if (body.email) {
      const savedSub = await saveStudioSubscriber({
        sellerId: seller.id,
        name: body.name || body.email.split("@")[0] || "Subscriber",
        email: body.email,
        phone: body.phone || null,
        pushEnabled: pushSaved,
      });
      subscriberId = savedSub.id;
    }

    return NextResponse.json(
      {
        ok: true,
        data: {
          id: subscriberId,
          pushEnabled: pushSaved,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err, "API_PUSH_SUBSCRIBE");
  }
}

export async function DELETE(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.PUSH_SUBSCRIBE);
    const body = unsubscribeBodySchema.parse(await request.json());

    await Promise.all([
      body.email
        ? removeStudioSubscriber({
            sellerId: body.sellerId,
            email: body.email,
          })
        : Promise.resolve(),
      body.endpoint
        ? removePushSubscription({
            sellerId: body.sellerId,
            endpoint: body.endpoint,
          })
        : Promise.resolve(),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err, "API_PUSH_UNSUBSCRIBE");
  }
}
