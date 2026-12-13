"use client";

export interface ScreenshotOcrResult {
  utr: string | null;
  rawText: string;
}

/**
 * Extracts a 12-digit UPI UTR / Reference number from OCR text of Indian UPI apps
 * (GPay: "UPI transaction ID", PhonePe: "UTR", Paytm: "UPI Ref. No", BHIM: "Ref No").
 */
export function extractUtrFromText(rawText: string): string | null {
  if (!rawText) return null;

  // Collapse horizontal spaces/hyphens inside digit runs on the same line (e.g. "4321 5678 9012" -> "432156789012")
  // without merging numbers across line breaks.
  const normalized = rawText.replace(/(\d)[ \t-]+(?=\d)/g, "$1");

  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const keywordRegex =
    /(utr|upi\s*(ref|txn|transaction)?|ref\.?\s*no|reference|transaction\s*id|txn\s*id)/i;

  // Pass 1: 12 consecutive digits on a line (or next line) mentioning UTR / UPI Ref / Transaction ID
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!keywordRegex.test(line)) continue;
    const windowText = `${line} ${lines[i + 1] ?? ""}`;
    const match = windowText.match(/(?<!\d)(\d{12})(?!\d)/);
    if (match?.[1]) {
      return match[1];
    }
  }

  // Pass 2: Any standalone 12-digit number in the text, skipping obvious timestamps (YYYYMMDD...)
  const allMatches = Array.from(normalized.matchAll(/(?<!\d)(\d{12})(?!\d)/g)).map(
    (m) => m[1]
  );
  const nonTimestamp = allMatches.find(
    (code) => !/^20[2-3]\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.test(code)
  );
  return nonTimestamp ?? allMatches[0] ?? null;
}

async function prepareImageForOcr(file: File): Promise<string | File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const maxDim = 1600;
    const scale =
      img.width > maxDim || img.height > maxDim
        ? Math.min(maxDim / img.width, maxDim / img.height)
        : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.filter = "grayscale(1) contrast(1.25)";
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractUtrFromScreenshot(
  file: File
): Promise<ScreenshotOcrResult> {
  if (typeof window === "undefined") {
    return { utr: null, rawText: "" };
  }

  const preparedDataUrl = await prepareImageForOcr(file);

  // Lazy-load Tesseract only when a buyer attaches a payment screenshot
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    const result = await worker.recognize(preparedDataUrl);
    const rawText = result?.data?.text || "";
    const utr = extractUtrFromText(rawText);
    return { utr, rawText };
  } finally {
    await worker.terminate().catch(() => undefined);
  }
}
