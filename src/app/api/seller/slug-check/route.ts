import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireSellerSession } from "@/lib/firebase/session";
import { slugSchema, type SlugRegistryRecord } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SLUG_CHECK, session.uid);
    const { searchParams } = new URL(request.url);
    const rawSlug = searchParams.get("slug") || "";

    const parsed = slugSchema.safeParse(rawSlug);
    if (!parsed.success) {
      return NextResponse.json({
        ok: true,
        data: {
          available: false,
          reason: parsed.error.issues[0]?.message || "Invalid URL slug.",
        },
      });
    }

    const db = getAdminDb();
    const snap = await db.collection("slug_registry").doc(parsed.data).get();
    if (snap.exists) {
      const record = snap.data() as SlugRegistryRecord;
      if (record.sellerId !== session.uid) {
        return NextResponse.json({
          ok: true,
          data: {
            available: false,
            reason: `/gloombook/${parsed.data} is already taken by another business.`,
          },
        });
      }
    }

    return NextResponse.json({
      ok: true,
      data: {
        available: true,
        slug: parsed.data,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_SLUG_CHECK");
  }
}
