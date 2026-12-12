"use client";

import { UPLOAD_LIMITS } from "@/config/constants";

/**
 * Fault-Tolerant Client-Side WebP Compressor (< 500 KB target).
 * - Scales down oversized 12MP phone camera screenshots/photos to max 1600px.
 * - Iteratively steps WebP quality (`0.84 -> 0.68 -> 0.52 -> 0.38`) until < 500 KB.
 * - Gracefully returns the original `File` if an older WebView does not support WebP canvas encoding.
 */
export async function compressImageToWebp(
  file: File,
  maxDimension = 1600
): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }

  try {
    const bitmap = await loadHtmlImage(file);
    let { width, height } = bitmap;

    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(bitmap, 0, 0, width, height);

    const qualities = [0.84, 0.68, 0.52, 0.38];
    let bestBlob: Blob | null = null;

    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, "image/webp", q);
      if (!blob || blob.type !== "image/webp") {
        // Older browser fell back or failed WebP encode -> try JPEG or return original
        break;
      }
      bestBlob = blob;
      if (blob.size <= UPLOAD_LIMITS.TARGET_WEBP_BYTES) {
        break;
      }
    }

    if (!bestBlob) {
      return file;
    }

    const cleanBase = file.name.replace(/\.[^.]+$/, "") || "upload";
    return new File([bestBlob], `${cleanBase}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    // Graceful fallback: never block a paying buyer if client compression fails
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
 * 1. Compresses image to WebP (< 500 KB) on user device.
 * 2. Requests short-lived presigned Cloudflare R2 PUT URL from `/api/storage/presign`.
 * 3. Uploads bytes directly from browser -> Cloudflare R2 edge.
 */
export async function uploadImageToR2(params: {
  file: File;
  scope: "seller_product" | "seller_upi" | "buyer_screenshot";
  sellerId?: string;
}): Promise<{ objectKey: string; publicUrl?: string }> {
  const compressed = await compressImageToWebp(params.file);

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

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": compressed.type,
    },
    body: compressed,
  });

  if (!putRes.ok) {
    throw new Error("Upload to Cloudflare R2 failed. Please check your connection and try again.");
  }

  return { objectKey, publicUrl };
}
