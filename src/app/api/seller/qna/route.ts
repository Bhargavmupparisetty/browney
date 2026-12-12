import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  answerProductQuestion,
  listAllSellerQna,
  setQnaPublicStatus,
} from "@/modules/qna/qna.service";

const patchQnaSchema = z.object({
  qnaId: z.string().uuid(),
  answer: z.string().trim().min(2).max(1500).optional(),
  isPublic: z.boolean().optional(),
});

export async function GET() {
  try {
    const session = await requireSellerSession();
    const items = await listAllSellerQna(session.uid);
    return NextResponse.json({ ok: true, data: { qna: items } });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_QNA_GET");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const body = patchQnaSchema.parse(await request.json());

    if (body.answer !== undefined) {
      const updated = await answerProductQuestion({
        sellerId: session.uid,
        qnaId: body.qnaId,
        answer: body.answer,
        publishToFaq: body.isPublic,
      });
      return NextResponse.json({ ok: true, data: { qna: updated } });
    }

    if (body.isPublic !== undefined) {
      const updated = await setQnaPublicStatus({
        sellerId: session.uid,
        qnaId: body.qnaId,
        isPublic: body.isPublic,
      });
      return NextResponse.json({ ok: true, data: { qna: updated } });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_QNA_PATCH");
  }
}
