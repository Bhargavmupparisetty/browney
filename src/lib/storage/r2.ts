import { randomUUID } from "crypto";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { CACHE_TTLS, UPLOAD_LIMITS } from "@/config/constants";
import { capabilities, env } from "@/config/env";
import { AppError } from "@/lib/errors";

let r2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (r2Client) return r2Client;

  if (!capabilities.hasR2()) {
    throw new AppError(
      "STORAGE_NOT_CONFIGURED",
      "Cloudflare R2 storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.",
      503
    );
  }

  r2Client = new S3Client({
    region: "auto",
    endpoint: `https://${env.r2.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.r2.accessKeyId,
      secretAccessKey: env.r2.secretAccessKey,
    },
  });

  return r2Client;
}

function extensionForMime(contentType: string): string {
  switch (contentType) {
    case "image/webp":
      return "webp";
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    default:
      throw new AppError(
        "VALIDATION_ERROR",
        "Unsupported image format. Please upload WebP, PNG, or JPEG.",
        422
      );
  }
}

export function validateImageMimeAndSize(contentType: string, sizeBytes: number) {
  const allowed = UPLOAD_LIMITS.ALLOWED_IMAGE_MIMES as readonly string[];
  if (!allowed.includes(contentType)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Only WebP, JPEG, or PNG images are allowed.",
      422
    );
  }
  if (sizeBytes <= 0 || sizeBytes > UPLOAD_LIMITS.MAX_UPLOAD_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Image exceeds the 5 MB maximum upload size limit.",
      422
    );
  }
}

/**
 * Generates a presigned PUT URL for Seller Public Assets (Product Photos & UPI QR Codes).
 * Uses content-unique UUID filenames + 1-year immutable Cache-Control so Cloudflare CDN
 * caches aggressively while QR replacements are immediately visible under a new URL.
 */
export async function createPublicAssetUploadUrl(params: {
  sellerId: string;
  category: "products" | "upi";
  contentType: string;
  sizeBytes: number;
}): Promise<{
  uploadUrl: string;
  objectKey: string;
  publicUrl: string;
}> {
  validateImageMimeAndSize(params.contentType, params.sizeBytes);
  const ext = extensionForMime(params.contentType);
  const objectKey = `public/${params.sellerId}/${params.category}/${Date.now()}-${randomUUID()}.${ext}`;

  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: env.r2.publicBucket,
    Key: objectKey,
    ContentType: params.contentType,
    CacheControl: "public, max-age=31536000, immutable",
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: CACHE_TTLS.R2_UPLOAD_URL_TTL_SECONDS,
  });

  const basePublicUrl =
    env.r2.publicUrl ||
    `https://${env.r2.publicBucket}.${env.r2.accountId}.r2.cloudflarestorage.com`;

  return {
    uploadUrl,
    objectKey,
    publicUrl: `${basePublicUrl}/${objectKey}`,
  };
}

/**
 * Generates a short-lived (120s) presigned PUT URL for Buyer Payment Screenshots
 * inside the strictly PRIVATE R2 bucket (`private/{sellerId}/orders/{uuid}.webp`).
 */
export async function createPrivateScreenshotUploadUrl(params: {
  sellerId: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{
  uploadUrl: string;
  objectKey: string;
}> {
  validateImageMimeAndSize(params.contentType, params.sizeBytes);
  const ext = extensionForMime(params.contentType);
  const objectKey = `private/${params.sellerId}/orders/${Date.now()}-${randomUUID()}.${ext}`;

  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: env.r2.privateBucket,
    Key: objectKey,
    ContentType: params.contentType,
    CacheControl: "private, no-store",
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: CACHE_TTLS.R2_UPLOAD_URL_TTL_SECONDS,
  });

  return { uploadUrl, objectKey };
}

/**
 * Verifies strict tenant ownership of `objectKey` (`private/{expectedSellerId}/orders/...`)
 * before minting a 15-minute presigned GET URL for Seller Dashboard or Telegram `sendPhoto`.
 */
export function assertTenantScreenshotKey(objectKey: string, expectedSellerId: string): void {
  const expectedPrefix = `private/${expectedSellerId}/orders/`;
  if (!objectKey.startsWith(expectedPrefix) || objectKey.includes("..")) {
    throw new AppError(
      "FORBIDDEN",
      "Cross-tenant storage key access denied.",
      403
    );
  }
}

export async function createPrivateScreenshotReadUrl(
  objectKey: string,
  expectedSellerId: string
): Promise<string | null> {
  assertTenantScreenshotKey(objectKey, expectedSellerId);

  if (!capabilities.hasR2()) {
    return null;
  }

  const client = getR2Client();
  const command = new GetObjectCommand({
    Bucket: env.r2.privateBucket,
    Key: objectKey,
  });

  return getSignedUrl(client, command, {
    expiresIn: CACHE_TTLS.R2_PRIVATE_READ_TTL_SECONDS,
  });
}
