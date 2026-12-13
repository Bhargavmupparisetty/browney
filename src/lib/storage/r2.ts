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

export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array
): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: "RIFF" ???? "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function videoExtensionForMime(contentType: string): string {
  switch (contentType) {
    case "video/mp4":
      return "mp4";
    case "video/webm":
      return "webm";
    case "video/quicktime":
      return "mov";
    default:
      throw new AppError(
        "VALIDATION_ERROR",
        "Unsupported video format. Please upload MP4, WebM, or MOV.",
        422
      );
  }
}

export function detectVideoMimeFromMagicBytes(
  bytes: Uint8Array
): "video/mp4" | "video/webm" | "video/quicktime" | null {
  if (bytes.length < 12) return null;

  // WebM: 1A 45 DF A3
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return "video/webm";
  }

  // ISO BMFF (MP4 / MOV): "ftyp" at offset 4..7
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    // "qt  " brand indicates QuickTime MOV
    if (
      bytes[8] === 0x71 &&
      bytes[9] === 0x74 &&
      bytes[10] === 0x20 &&
      bytes[11] === 0x20
    ) {
      return "video/quicktime";
    }
    return "video/mp4";
  }

  return null;
}

export function validateVideoMimeAndSize(contentType: string, sizeBytes: number) {
  if (
    !UPLOAD_LIMITS.ALLOWED_VIDEO_MIMES.includes(
      contentType as (typeof UPLOAD_LIMITS.ALLOWED_VIDEO_MIMES)[number]
    )
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Unsupported video format. Please upload MP4, WebM, or MOV.",
      422
    );
  }

  if (sizeBytes <= 0 || sizeBytes > UPLOAD_LIMITS.MAX_VIDEO_UPLOAD_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Video exceeds the 25 MB maximum upload size limit.",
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

export function resolvePublicAssetUrl(objectKey: string): string {
  if (env.r2.publicUrl) {
    return `${env.r2.publicUrl}/${objectKey}`;
  }
  return `/api/storage/public/${objectKey}`;
}

/**
 * Generates a presigned PUT URL for Seller Public Assets (Product Photos & UPI QR Codes).
 * Uses content-unique UUID filenames + 1-year immutable Cache-Control so Cloudflare CDN
 * caches aggressively while QR replacements are immediately visible under a new URL.
 */
export async function createPublicAssetUploadUrl(params: {
  sellerId: string;
  category: "products" | "upi" | "logo";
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

  return {
    uploadUrl,
    objectKey,
    publicUrl: resolvePublicAssetUrl(objectKey),
  };
}

export async function createPublicVideoUploadUrl(params: {
  sellerId: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{
  uploadUrl: string;
  objectKey: string;
  publicUrl: string;
}> {
  validateVideoMimeAndSize(params.contentType, params.sizeBytes);
  const ext = videoExtensionForMime(params.contentType);
  const objectKey = `public/${params.sellerId}/products/${Date.now()}-${randomUUID()}.${ext}`;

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

  return {
    uploadUrl,
    objectKey,
    publicUrl: resolvePublicAssetUrl(objectKey),
  };
}

export async function uploadPublicVideoBuffer(params: {
  sellerId: string;
  contentType: string;
  bytes: Uint8Array;
}): Promise<{ objectKey: string; publicUrl: string }> {
  validateVideoMimeAndSize(params.contentType, params.bytes.byteLength);
  const ext = videoExtensionForMime(params.contentType);
  const objectKey = `public/${params.sellerId}/products/${Date.now()}-${randomUUID()}.${ext}`;

  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: env.r2.publicBucket,
      Key: objectKey,
      Body: params.bytes,
      ContentType: params.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return {
    objectKey,
    publicUrl: resolvePublicAssetUrl(objectKey),
  };
}

export async function uploadPublicAssetBuffer(params: {
  sellerId: string;
  category: "products" | "upi" | "logo";
  contentType: string;
  bytes: Uint8Array;
}): Promise<{ objectKey: string; publicUrl: string }> {
  validateImageMimeAndSize(params.contentType, params.bytes.byteLength);
  const ext = extensionForMime(params.contentType);
  const objectKey = `public/${params.sellerId}/${params.category}/${Date.now()}-${randomUUID()}.${ext}`;

  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: env.r2.publicBucket,
      Key: objectKey,
      Body: params.bytes,
      ContentType: params.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return {
    objectKey,
    publicUrl: resolvePublicAssetUrl(objectKey),
  };
}

export async function uploadPrivateScreenshotBuffer(params: {
  sellerId: string;
  contentType: string;
  bytes: Uint8Array;
}): Promise<{ objectKey: string }> {
  validateImageMimeAndSize(params.contentType, params.bytes.byteLength);
  const ext = extensionForMime(params.contentType);
  const objectKey = `private/${params.sellerId}/orders/${Date.now()}-${randomUUID()}.${ext}`;

  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: env.r2.privateBucket,
      Key: objectKey,
      Body: params.bytes,
      ContentType: params.contentType,
      CacheControl: "private, no-store",
    })
  );

  return { objectKey };
}

export async function readPublicAssetObject(objectKey: string): Promise<{
  body: Uint8Array;
  contentType: string;
  cacheControl: string;
} | null> {
  if (!objectKey.startsWith("public/") || objectKey.includes("..")) {
    return null;
  }
  if (!capabilities.hasR2()) {
    return null;
  }

  const client = getR2Client();
  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: env.r2.publicBucket,
        Key: objectKey,
      })
    );
    if (!res.Body) return null;
    const body = await res.Body.transformToByteArray();
    return {
      body,
      contentType: res.ContentType || "application/octet-stream",
      cacheControl: res.CacheControl || "public, max-age=31536000, immutable",
    };
  } catch {
    return null;
  }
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
