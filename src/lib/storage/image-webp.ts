"use client";

import { UPLOAD_LIMITS } from "@/config/constants";

export type UploadScope =
  | "seller_product"
  | "seller_upi"
  | "seller_logo"
  | "buyer_screenshot"
  | "seller_subscription_proof"
  | "admin_billing_qr";

export interface CompressionPreset {
  maxDimension: number;
  targetBytes: number;
}

export function getCompressionPreset(scope: UploadScope): CompressionPreset {
  switch (scope) {
    case "seller_logo":
      return { maxDimension: 512, targetBytes: 150 * 1024 };
    case "seller_upi":
    case "admin_billing_qr":
      return { maxDimension: 1024, targetBytes: 250 * 1024 };
    case "buyer_screenshot":
    case "seller_subscription_proof":
      return { maxDimension: 1280, targetBytes: 350 * 1024 };
    case "seller_product":
    default:
      return { maxDimension: 1400, targetBytes: 400 * 1024 };
  }
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

/**
 * Fault-Tolerant Client-Side WebP Compressor.
 * - Scales oversized images to scope-specific max dimensions (512px logos, 1024px UPI QR, etc.).
 * - Iteratively steps WebP quality (`0.84 -> 0.68 -> 0.52 -> 0.38`) and scales down further if needed.
 * - Falls back to JPEG if WebP encoding isn't supported, and never inflates an already smaller valid image.
 */
export async function compressImageToWebp(
  file: File,
  maxDimension = 1400,
  targetBytes: number = UPLOAD_LIMITS.TARGET_WEBP_BYTES
): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }

  const allowedMimes = UPLOAD_LIMITS.ALLOWED_IMAGE_MIMES as readonly string[];

  try {
    const bitmap = await loadHtmlImage(file);
    const initialScale =
      bitmap.width > maxDimension || bitmap.height > maxDimension
        ? Math.min(maxDimension / bitmap.width, maxDimension / bitmap.height)
        : 1;

    const dimensionScales = [1, 0.78, 0.6];
    const qualities = [0.84, 0.68, 0.52, 0.38];

    let bestBlob: Blob | null = null;
    let bestMime: "image/webp" | "image/jpeg" = "image/webp";

    for (const dimFactor of dimensionScales) {
      const scale = initialScale * dimFactor;
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, width, height);

      let webpSupported = true;
      for (const q of qualities) {
        const blob = await canvasToBlob(canvas, "image/webp", q);
        if (!blob || blob.type !== "image/webp") {
          webpSupported = false;
          break;
        }
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
          bestMime = "image/webp";
        }
        if (blob.size <= targetBytes) {
          break;
        }
      }

      if (!webpSupported) {
        // Older WebView fallback: paint white background so PNG alpha doesn't turn black in JPEG
        const jpgCanvas = document.createElement("canvas");
        jpgCanvas.width = width;
        jpgCanvas.height = height;
        const jCtx = jpgCanvas.getContext("2d");
        if (jCtx) {
          jCtx.fillStyle = "#FFFFFF";
          jCtx.fillRect(0, 0, width, height);
          jCtx.drawImage(canvas, 0, 0);
          for (const q of qualities) {
            const jpgBlob = await canvasToBlob(jpgCanvas, "image/jpeg", q);
            if (!jpgBlob) break;
            if (!bestBlob || jpgBlob.size < bestBlob.size) {
              bestBlob = jpgBlob;
              bestMime = "image/jpeg";
            }
            if (jpgBlob.size <= targetBytes) break;
          }
        }
      }

      if (bestBlob && bestBlob.size <= targetBytes) {
        break;
      }
    }

    if (!bestBlob) {
      return file;
    }

    // Never inflate an already-small valid image (e.g. crisp small PNG QR or WebP logo)
    if (
      allowedMimes.includes(file.type) &&
      file.size <= targetBytes &&
      file.size <= bestBlob.size &&
      bitmap.width <= maxDimension &&
      bitmap.height <= maxDimension
    ) {
      return file;
    }

    const cleanBase = file.name.replace(/\.[^.]+$/, "") || "upload";
    const ext = bestMime === "image/jpeg" ? "jpg" : "webp";
    return new File([bestBlob], `${cleanBase}.${ext}`, {
      type: bestMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

/**
 * End-to-End Client Upload Helper:
 * 1. Compresses image to WebP using scope-optimized dimensions & target size.
 * 2. Requests short-lived presigned Cloudflare R2 PUT URL from `/api/storage/presign`.
 * 3. Uploads bytes directly from browser -> Cloudflare R2 edge (with automatic server fallback if CORS blocks).
 */
export async function uploadImageToR2(params: {
  file: File;
  scope: UploadScope;
  sellerId?: string;
}): Promise<{
  objectKey: string;
  publicUrl?: string;
  originalBytes: number;
  compressedBytes: number;
}> {
  const originalBytes = params.file.size;
  const preset = getCompressionPreset(params.scope);
  const compressed = await compressImageToWebp(
    params.file,
    preset.maxDimension,
    preset.targetBytes
  );

  if (compressed.size > UPLOAD_LIMITS.MAX_UPLOAD_BYTES) {
    throw new Error(
      `Image is still ${formatByteSize(compressed.size)} after compression (max 5 MB). Please choose a smaller image.`
    );
  }

  const presignRes = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scope: params.scope,
      sellerId: params.sellerId,
      contentType: compressed.type,
      sizeBytes: compressed.size,
    }),
  });

  const presignJson = await presignRes.json();
  if (!presignRes.ok || !presignJson.ok) {
    throw new Error(
      presignJson?.error?.message || "Could not prepare image upload."
    );
  }

  const { uploadUrl, objectKey, publicUrl } = presignJson.data as {
    uploadUrl: string;
    objectKey: string;
    publicUrl?: string;
  };

  let directPutOk = false;
  try {
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": compressed.type,
      },
      body: compressed,
    });
    directPutOk = putRes.ok;
  } catch {
    directPutOk = false;
  }

  if (directPutOk) {
    return {
      objectKey,
      publicUrl,
      originalBytes,
      compressedBytes: compressed.size,
    };
  }

  // Automatic fallback via same-origin server upload when browser -> R2 CORS isn't configured yet
  const formData = new FormData();
  formData.append("file", compressed);
  formData.append("scope", params.scope);
  if (params.sellerId) {
    formData.append("sellerId", params.sellerId);
  }

  const fallbackRes = await fetch("/api/storage/upload", {
    method: "POST",
    body: formData,
  });
  const fallbackJson = await fallbackRes.json();
  if (!fallbackRes.ok || !fallbackJson.ok) {
    throw new Error(
      fallbackJson?.error?.message ||
        "Upload to Cloudflare R2 failed. Please check your connection and try again."
    );
  }

  const uploaded = fallbackJson.data as { objectKey: string; publicUrl?: string };
  return {
    ...uploaded,
    originalBytes,
    compressedBytes: compressed.size,
  };
}

export async function uploadVideoToR2(params: {
  file: File;
  sellerId?: string;
}): Promise<{
  objectKey: string;
  publicUrl?: string;
  sizeBytes: number;
}> {
  const { file, sellerId } = params;
  const allowedMimes = UPLOAD_LIMITS.ALLOWED_VIDEO_MIMES as readonly string[];
  if (!allowedMimes.includes(file.type)) {
    throw new Error("Unsupported video format. Upload MP4, WebM, or MOV.");
  }
  if (file.size <= 0 || file.size > UPLOAD_LIMITS.MAX_VIDEO_UPLOAD_BYTES) {
    throw new Error(
      `Video is ${formatByteSize(file.size)} (max 25 MB). Please choose a smaller video.`
    );
  }

  const presignRes = await fetch("/api/storage/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scope: "seller_product_video",
      sellerId,
      contentType: file.type,
      sizeBytes: file.size,
    }),
  });

  const presignJson = await presignRes.json();
  if (!presignRes.ok || !presignJson.ok) {
    throw new Error(
      presignJson?.error?.message || "Could not prepare video upload."
    );
  }

  const { uploadUrl, objectKey, publicUrl } = presignJson.data as {
    uploadUrl: string;
    objectKey: string;
    publicUrl?: string;
  };

  let directPutOk = false;
  try {
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    directPutOk = putRes.ok;
  } catch {
    directPutOk = false;
  }

  if (directPutOk) {
    return { objectKey, publicUrl, sizeBytes: file.size };
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("scope", "seller_product_video");
  if (sellerId) formData.append("sellerId", sellerId);

  const fallbackRes = await fetch("/api/storage/upload", {
    method: "POST",
    body: formData,
  });
  const fallbackJson = await fallbackRes.json();
  if (!fallbackRes.ok || !fallbackJson.ok) {
    throw new Error(
      fallbackJson?.error?.message ||
        "Video upload to Cloudflare R2 failed. Please try again."
    );
  }

  const uploaded = fallbackJson.data as { objectKey: string; publicUrl?: string };
  return { ...uploaded, sizeBytes: file.size };
}
