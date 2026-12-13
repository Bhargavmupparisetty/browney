import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { env } from "@/config/env";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  detectImageMimeFromMagicBytes,
  detectVideoMimeFromMagicBytes,
  uploadPrivateScreenshotBuffer,
  uploadPublicAssetBuffer,
  uploadPublicVideoBuffer,
  validateImageMimeAndSize,
  validateVideoMimeAndSize,
} from "@/lib/storage/r2";
import { getSellerById } from "@/modules/sellers/seller.service";

const scopeSchema = z.enum([
  "seller_product",
  "seller_product_video",
  "seller_upi",
  "seller_logo",
  "buyer_screenshot",
  "seller_subscription_proof",
  "admin_billing_qr",
]);

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.STORAGE_PRESIGN);

    const formData = await request.formData();
    const rawScope = formData.get("scope");
    const rawSellerId = formData.get("sellerId");
    const file = formData.get("file");

    const scope = scopeSchema.parse(rawScope);
    if (!(file instanceof File)) {
      throw new AppError("VALIDATION_ERROR", "Image file is required.", 422);
    }

    if (scope === "seller_product_video") {
      const session = await requireSellerSession();
      const declaredVideoType = file.type || "video/mp4";
      validateVideoMimeAndSize(declaredVideoType, file.size);

      const videoBytes = new Uint8Array(await file.arrayBuffer());
      const verifiedVideoMime = detectVideoMimeFromMagicBytes(videoBytes);
      if (!verifiedVideoMime) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Invalid video file content. Upload a real MP4, WebM, or MOV video.",
          422
        );
      }

      const uploaded = await uploadPublicVideoBuffer({
        sellerId: session.uid,
        contentType: verifiedVideoMime,
        bytes: videoBytes,
      });

      return NextResponse.json({ ok: true, data: uploaded });
    }

    // Check declared size & MIME before buffering bytes into memory
    const declaredType = file.type || "image/webp";
    validateImageMimeAndSize(declaredType, file.size);

    const bytes = new Uint8Array(await file.arrayBuffer());
    const verifiedMime = detectImageMimeFromMagicBytes(bytes);
    if (!verifiedMime) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid image file content. Upload a real PNG, JPEG, or WebP image.",
        422
      );
    }
    const contentType = verifiedMime;

    if (scope === "admin_billing_qr") {
      const session = await requireSellerSession();
      const cleanEmail = (session.email || "").trim().toLowerCase();
      if (!session.emailVerified || !env.admin.emails.includes(cleanEmail)) {
        throw new AppError("FORBIDDEN", "Admin access required.", 403);
      }
      const uploaded = await uploadPublicAssetBuffer({
        sellerId: "platform",
        category: "upi",
        contentType,
        bytes,
      });
      return NextResponse.json({ ok: true, data: uploaded });
    }

    if (scope === "seller_subscription_proof") {
      const session = await requireSellerSession();
      const uploaded = await uploadPrivateScreenshotBuffer({
        sellerId: session.uid,
        contentType,
        bytes,
      });
      return NextResponse.json({ ok: true, data: uploaded });
    }

    if (
      scope === "seller_product" ||
      scope === "seller_upi" ||
      scope === "seller_logo"
    ) {
      const session = await requireSellerSession();
      const category =
        scope === "seller_product"
          ? "products"
          : scope === "seller_logo"
            ? "logo"
            : "upi";

      const uploaded = await uploadPublicAssetBuffer({
        sellerId: session.uid,
        category,
        contentType,
        bytes,
      });

      return NextResponse.json({ ok: true, data: uploaded });
    }

    const sellerId = typeof rawSellerId === "string" ? rawSellerId.trim() : "";
    if (!sellerId) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Target sellerId is required for payment screenshot upload.",
        422
      );
    }

    const seller = await getSellerById(sellerId);
    if (!seller) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }

    const uploaded = await uploadPrivateScreenshotBuffer({
      sellerId: seller.id,
      contentType,
      bytes,
    });

    return NextResponse.json({ ok: true, data: uploaded });
  } catch (err) {
    return toErrorResponse(err, "API_STORAGE_UPLOAD");
  }
}
