import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";

function extractClientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (
      first &&
      first !== "127.0.0.1" &&
      first !== "::1" &&
      !first.startsWith("192.168.") &&
      !first.startsWith("10.")
    ) {
      return first;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp !== "127.0.0.1" && realIp !== "::1") {
    return realIp;
  }
  return null;
}

/**
 * Fallback geolocation helper for Seller Studio when desktop/Linux browser
 * `navigator.geolocation` times out or lacks an OS GPS/Geoclue provider.
 */
export async function GET(request: Request) {
  try {
    await requireSellerSession();

    // 1. Zero-latency Vercel Edge / Hosting Geo Headers when deployed
    const vLat = Number.parseFloat(request.headers.get("x-vercel-ip-latitude") || "");
    const vLng = Number.parseFloat(request.headers.get("x-vercel-ip-longitude") || "");
    if (Number.isFinite(vLat) && Number.isFinite(vLng)) {
      const city = decodeURIComponent(request.headers.get("x-vercel-ip-city") || "").trim();
      const region = decodeURIComponent(
        request.headers.get("x-vercel-ip-country-region") || ""
      ).trim();
      const country = (request.headers.get("x-vercel-ip-country") || "").trim();
      const label =
        [city, region, country].filter(Boolean).join(", ") ||
        `${vLat.toFixed(5)}, ${vLng.toFixed(5)}`;
      const lat = Number(vLat.toFixed(6));
      const lng = Number(vLng.toFixed(6));
      return NextResponse.json({
        ok: true,
        data: {
          lat,
          lng,
          label,
          mapUrl: `https://www.google.com/maps?q=${lat},${lng}`,
          approximate: true,
        },
      });
    }

    // 2. Fast server-side IP geolocation lookup (works on localhost / dev & non-Vercel hosts)
    const clientIp = extractClientIp(request);
    const endpoint = clientIp
      ? `https://ipwho.is/${encodeURIComponent(clientIp)}`
      : "https://ipwho.is/";

    const res = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });

    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country?: string;
      } | null;

      if (
        data &&
        data.success !== false &&
        typeof data.latitude === "number" &&
        typeof data.longitude === "number" &&
        Number.isFinite(data.latitude) &&
        Number.isFinite(data.longitude)
      ) {
        const lat = Number(data.latitude.toFixed(6));
        const lng = Number(data.longitude.toFixed(6));
        const label =
          [data.city, data.region, data.country].filter(Boolean).join(", ") ||
          `${lat}, ${lng}`;
        return NextResponse.json({
          ok: true,
          data: {
            lat,
            lng,
            label: label.slice(0, 220),
            mapUrl: `https://www.google.com/maps?q=${lat},${lng}`,
            approximate: true,
          },
        });
      }
    }

    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "LOCATION_UNAVAILABLE",
          message: "Could not detect location automatically. Type your city or shop address directly.",
        },
      },
      { status: 503 }
    );
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_LOCATE_GET");
  }
}
