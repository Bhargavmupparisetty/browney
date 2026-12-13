import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { env } from "@/config/env";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  createPrivateScreenshotUploadUrl,
  createPublicAssetUploadUrl,
  createPublicVideoUploadUrl,
} from "@/lib/storage/r2";
import { getSellerById } from "@/modules/sellers/seller.service";

const presignSchema = z.object({
  scope: z.enum([
    "seller_product",
    "seller_product_video",
    "seller_upi",
    "seller_logo",
    "buyer_screenshot",
    "seller_subscription_proof",
    "admin_billing_qr",
  ]),
  sellerId: z.string().trim().optional(),
  contentType: z.string().trim(),
  sizeBytes: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.STORAGE_PRESIGN);
    const body = presignSchema.parse(await request.json());

    if (body.scope === "seller_product_video") {
      const session = await requireSellerSession();
      const presigned = await createPublicVideoUploadUrl({
        sellerId: session.uid,
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
      });

      return NextResponse.json({ ok: true, data: presigned });
    }

    if (body.scope === "admin_billing_qr") {
      const session = await requireSellerSession();
      const cleanEmail = (session.email || "").trim().toLowerCase();
      if (!session.emailVerified || !env.admin.emails.includes(cleanEmail)) {
        throw new AppError("FORBIDDEN", "Admin access required.", 403);
      }
      const presigned = await createPublicAssetUploadUrl({
        sellerId: "platform",
        category: "upi",
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
      });
      return NextResponse.json({ ok: true, data: presigned });
    }

    if (body.scope === "seller_subscription_proof") {
      const session = await requireSellerSession();
      const presigned = await createPrivateScreenshotUploadUrl({
        sellerId: session.uid,
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
      });
      return NextResponse.json({ ok: true, data: presigned });
    }

    if (
      body.scope === "seller_product" ||
      body.scope === "seller_upi" ||
      body.scope === "seller_logo"
    ) {
      // Seller uploads derive sellerId STRICTLY from authenticated Google session cookie
      const session = await requireSellerSession();
      const category =
        body.scope === "seller_product"
          ? "products"
          : body.scope === "seller_logo"
            ? "logo"
            : "upi";
      const presigned = await createPublicAssetUploadUrl({
        sellerId: session.uid,
        category,
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
      });

      return NextResponse.json({ ok: true, data: presigned });
    }

    // Buyer screenshot upload -> verify target seller exists & write strictly to private/{sellerId}/orders/*
    if (!body.sellerId) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Target sellerId is required for payment screenshot upload.",
        422
      );
    }

    const seller = await getSellerById(body.sellerId);
    if (!seller) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }

    const presigned = await createPrivateScreenshotUploadUrl({
      sellerId: seller.id,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });

    return NextResponse.json({ ok: true, data: presigned });
  } catch (err) {
    return toErrorResponse(err, "API_STORAGE_PRESIGN");
  }
}
