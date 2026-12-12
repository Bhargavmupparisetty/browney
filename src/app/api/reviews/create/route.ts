import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { submitVerifiedReview } from "@/modules/reviews/review.service";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.REVIEW_CREATE);
    const body = await request.json();
    const result = await submitVerifiedReview(body);

    return NextResponse.json(
      {
        ok: true,
        data: result,
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err, "API_REVIEWS_CREATE");
  }
}
