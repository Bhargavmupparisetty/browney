import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit, extractClientIp } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { recordUniqueStudioVisit } from "@/modules/analytics/studio-visits.service";

const trackBodySchema = z.object({
  sellerId: z.string().trim().min(4).max(128),
});

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.VISIT_TRACK);
    const body = trackBodySchema.parse(await request.json());
    const visitorIp = extractClientIp(request);

    const res = await recordUniqueStudioVisit({
      sellerId: body.sellerId,
      visitorIp,
    });

    return NextResponse.json({ ok: true, data: res });
  } catch (err) {
    return toErrorResponse(err, "API_VISITS_TRACK");
  }
}
