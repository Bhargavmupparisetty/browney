export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
export const INSTAGRAM_HANDLE_REGEX = /^@?[a-zA-Z0-9._]{1,30}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID_REGEX.test(value.trim());
}

/**
 * Validates that a non-empty URL uses http(s) and points to an authentic Google Maps host.
 */
export function isValidGoogleMapsUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return true;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (host === "maps.app.goo.gl" || host === "g.page") {
    return parsed.pathname.length > 1;
  }
  if (host === "goo.gl") {
    return parsed.pathname.toLowerCase().startsWith("/maps");
  }
  if (host.startsWith("maps.google.")) {
    return true;
  }
  if (
    (host === "google.com" ||
      host === "www.google.com" ||
      host === "google.co.in" ||
      host === "www.google.co.in" ||
      /^([a-z0-9-]+\.)?google\.[a-z.]{2,}$/.test(host)) &&
    parsed.pathname.toLowerCase().startsWith("/maps")
  ) {
    return true;
  }

  return false;
}

/**
 * Normalizes flexible seller location / map input:
 * - Already valid Google Maps http(s) URL -> returned trimmed.
 * - Bare Google Maps domain (`maps.app.goo.gl/...`, `maps.google.com/...`, `g.page/...`, `google.com/maps...`) -> prepends `https://`.
 * - Non-Google URL or unsafe URI scheme (`https://evil.com`, `javascript:...`) -> left intact so `isValidGoogleMapsUrl` rejects it.
 * - Plain text location or `lat, lng` coordinates (e.g. `"Indiranagar, Bengaluru"` or `"12.9716, 77.5946"`) ->
 *   converted automatically into an official Google Maps search link (`https://www.google.com/maps/search/?api=1&query=...`).
 */
export function normalizeGoogleMapsInput(raw: string): string {
  const value = raw.trim();
  if (!value) return "";

  if (isValidGoogleMapsUrl(value)) {
    return value;
  }

  // Bare Google Maps link missing protocol
  if (
    /^(?:maps\.app\.goo\.gl|g\.page|goo\.gl\/maps|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps)\b/i.test(
      value
    )
  ) {
    const withProtocol = `https://${value}`;
    if (isValidGoogleMapsUrl(withProtocol)) {
      return withProtocol;
    }
  }

  // Reject explicit URI schemes (http://other-site.com, javascript:, data:, etc.) or bare non-Google domain paths
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    return value;
  }
  if (/^(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/|\?)/i.test(value)) {
    return value;
  }

  // Coordinate pair like "12.9716, 77.5946"
  const coordMatch = value.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coordMatch?.[1] && coordMatch?.[2]) {
    return `https://www.google.com/maps?q=${coordMatch[1]},${coordMatch[2]}`;
  }

  // Plain location / address / city text -> auto-generate official Google Maps search URL
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    value.slice(0, 160)
  )}`;
}

/**
 * Checks whether `raw` is plain location text (not a URL) so UI fields can mirror it into `shopLocation` when empty.
 */
export function isPlainLocationText(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;
  if (
    /^(?:maps\.app\.goo\.gl|g\.page|goo\.gl\/maps|maps\.google\.[a-z.]+|(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/|\?))/i.test(
      value
    )
  ) {
    return false;
  }
  return true;
}

export function isValidHttpUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidInstagramInput(raw: string): boolean {
  const value = raw.trim();
  if (!value) return true;
  if (INSTAGRAM_HANDLE_REGEX.test(value)) return true;

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      (host === "instagram.com" || host === "www.instagram.com")
    );
  } catch {
    return false;
  }
}

/**
 * Parses a scanned QR string and extracts the UPI payee address (`pa`) if it is a valid UPI QR.
 */
export function parseUpiQrPayload(payload: string): {
  isUpi: boolean;
  upiId: string | null;
  payeeName: string | null;
} {
  const text = payload.trim();
  if (!text) {
    return { isUpi: false, upiId: null, payeeName: null };
  }

  const lower = text.toLowerCase();
  if (!lower.startsWith("upi://pay") && !lower.startsWith("upi://")) {
    return { isUpi: false, upiId: null, payeeName: null };
  }

  const queryIndex = text.indexOf("?");
  if (queryIndex === -1) {
    return { isUpi: false, upiId: null, payeeName: null };
  }

  const params = new URLSearchParams(text.slice(queryIndex + 1));
  const pa = (params.get("pa") || "").trim();
  const pn = (params.get("pn") || "").trim() || null;

  if (!isValidUpiId(pa)) {
    return { isUpi: false, upiId: null, payeeName: pn };
  }

  return { isUpi: true, upiId: pa, payeeName: pn };
}
