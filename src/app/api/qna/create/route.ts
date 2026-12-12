import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { createProductQuestion } from "@/modules/qna/qna.service";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.QNA_CREATE);
    const body = await request.json();
    const qna = await createProductQuestion(body);

    return NextResponse.json(
      {
        ok: true,
        data: {
          qnaId: qna.id,
          createdAt: qna.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err, "API_QNA_CREATE");
  }
}
