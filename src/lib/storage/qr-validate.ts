"use client";

import jsQR from "jsqr";
import { parseUpiQrPayload } from "@/lib/validation";

export interface QrDetectionResult {
  detected: boolean;
  isUpi: boolean;
  rawText: string | null;
  upiId: string | null;
  payeeName: string | null;
  errorMessage?: string;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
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

function scanCanvasAtWidth(
  img: HTMLImageElement,
  targetMaxDim: number
): string | null {
  const scale =
    img.width > targetMaxDim || img.height > targetMaxDim
      ? Math.min(targetMaxDim / img.width, targetMaxDim / img.height)
      : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  // White background ensures transparent PNG QRs decode cleanly
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "attemptBoth",
  });
  return decoded?.data ?? null;
}

/**
 * Decodes an uploaded QR image on-device before R2 upload:
 * - Rejects non-QR images (photos, blank screenshots).
 * - Rejects non-UPI QRs (random URLs) and extracts the `pa` UPI ID when valid.
 */
export async function detectUpiQrFromFile(
  file: File
): Promise<QrDetectionResult> {
  if (typeof window === "undefined") {
    return {
      detected: false,
      isUpi: false,
      rawText: null,
      upiId: null,
      payeeName: null,
      errorMessage: "QR verification requires a browser environment.",
    };
  }

  try {
    const img = await loadImageElement(file);
    // Try multiple resolutions because dense phone screenshots decode faster/cleaner at 1000px or 1600px
    const rawText =
      scanCanvasAtWidth(img, 1200) ||
      scanCanvasAtWidth(img, 800) ||
      scanCanvasAtWidth(img, 1800);

    if (!rawText) {
      return {
        detected: false,
        isUpi: false,
        rawText: null,
        upiId: null,
        payeeName: null,
        errorMessage:
          "No valid QR code found in this image. Please upload a clear, uncropped UPI QR screenshot.",
      };
    }

    const parsed = parseUpiQrPayload(rawText);
    if (!parsed.isUpi || !parsed.upiId) {
      const preview = rawText.length > 48 ? `${rawText.slice(0, 48)}...` : rawText;
      return {
        detected: true,
        isUpi: false,
        rawText,
        upiId: null,
        payeeName: null,
        errorMessage: `This QR code is not a valid UPI payment QR (decoded "${preview}"). Please upload your GPay, PhonePe, or Paytm UPI QR.`,
      };
    }

    return {
      detected: true,
      isUpi: true,
      rawText,
      upiId: parsed.upiId,
      payeeName: parsed.payeeName,
    };
  } catch {
    return {
      detected: false,
      isUpi: false,
      rawText: null,
      upiId: null,
      payeeName: null,
      errorMessage:
        "Could not read this image file. Please upload a PNG, JPEG, or WebP UPI QR.",
    };
  }
}
