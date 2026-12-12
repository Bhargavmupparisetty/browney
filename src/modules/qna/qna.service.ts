import { randomUUID } from "crypto";
import { CACHE_TTLS } from "@/config/constants";
import { cacheDel, cacheKeys, withCache } from "@/lib/cache/upstash";
import { AppError } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { sendQnaAnswerEmail } from "@/lib/notifications/email";
import {
  escapeTelegramHtml,
  sendTelegramMessage,
} from "@/lib/notifications/telegram";
import { getSellerSecrets } from "@/modules/sellers/seller.service";
import {
  createQnaInputSchema,
  getLinkedTelegramChats,
  normalizeTelegramPrefs,
  type Product,
  type ProductQnA,
  type SellerProfile,
} from "@/types/domain";

export async function listPublicQna(sellerId: string): Promise<ProductQnA[]> {
  return withCache(
    cacheKeys.sellerPublicQna(sellerId),
    CACHE_TTLS.SELLER_QNA_SECONDS,
    async () => {
      const db = getAdminDb();
      const snap = await db
        .collection("sellers")
        .doc(sellerId)
        .collection("qna")
        .where("isPublic", "==", true)
        .orderBy("createdAt", "desc")
        .limit(60)
        .get();

      return snap.docs.map((d) => d.data() as ProductQnA);
    }
  );
}

export async function listAllSellerQna(sellerId: string): Promise<ProductQnA[]> {
  const db = getAdminDb();
  const snap = await db
    .collection("sellers")
    .doc(sellerId)
    .collection("qna")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();

  return snap.docs.map((d) => d.data() as ProductQnA);
}

export async function createProductQuestion(rawInput: unknown): Promise<ProductQnA> {
  const input = createQnaInputSchema.parse(rawInput);
  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(input.sellerId);
  const productRef = sellerRef.collection("products").doc(input.productId);

  const [sellerSnap, productSnap, secrets] = await Promise.all([
    sellerRef.get(),
    productRef.get(),
    getSellerSecrets(input.sellerId),
  ]);

  if (!sellerSnap.exists || !productSnap.exists) {
    throw new AppError("NOT_FOUND", "Product or storefront not found.", 404);
  }

  const product = productSnap.data() as Product;
  const qnaId = randomUUID();
  const nowIso = new Date().toISOString();

  const qna: ProductQnA = {
    id: qnaId,
    sellerId: input.sellerId,
    productId: product.id,
    productTitle: product.title,
    buyerEmail: input.buyerEmail,
    question: input.question,
    answer: null,
    isPublic: false,
    telegramMessageId: null,
    createdAt: nowIso,
    answeredAt: null,
  };

  await sellerRef.collection("qna").doc(qnaId).set(qna);

  const linkedChats = getLinkedTelegramChats(secrets);
  const tgPrefs = normalizeTelegramPrefs(secrets?.telegramPrefs);
  if (linkedChats.length > 0 && tgPrefs.qnaAlerts) {
    const html = [
      `💬 <b>New Buyer Inquiry</b> · <code>#QNA_${qnaId}</code>`,
      `<b>Product:</b> ${escapeTelegramHtml(product.title)}`,
      `<b>From:</b> ${escapeTelegramHtml(input.buyerEmail)}`,
      `<b>Question:</b> "${escapeTelegramHtml(input.question)}"`,
      ``,
      `<i>Swipe/Reply directly to this message in Telegram to email your answer to the buyer.</i>`,
    ].join("\n");

    const sent = await Promise.all(
      linkedChats.map(async (recipient) => {
        const tgRes = await sendTelegramMessage({
          chatId: recipient.chatId,
          html,
        });
        return tgRes.ok && tgRes.messageId ? tgRes.messageId : null;
      })
    );

    const msgIds = sent.filter((id): id is number => id !== null);
    if (msgIds.length > 0) {
      await Promise.all([
        sellerRef.collection("qna").doc(qnaId).update({
          telegramMessageId: msgIds[0]!,
        }),
        ...msgIds.map((msgId) =>
          sellerRef
            .collection("qna_msg_map")
            .doc(String(msgId))
            .set({ qnaId, createdAt: nowIso })
        ),
      ]);
      qna.telegramMessageId = msgIds[0]!;
    }
  }

  return qna;
}

export async function resolveQnaIdByTelegramReply(params: {
  sellerId: string;
  repliedToMessageId: number;
  repliedToText?: string;
}): Promise<string | null> {
  // 1. Fast regex extraction if caption/text includes `#QNA_<uuid>`
  if (params.repliedToText) {
    const match = params.repliedToText.match(/#QNA_([0-9a-fA-F-]{36})/);
    if (match?.[1]) return match[1];
  }

  // 2. O(1) Firestore lookup map
  const db = getAdminDb();
  const snap = await db
    .collection("sellers")
    .doc(params.sellerId)
    .collection("qna_msg_map")
    .doc(String(params.repliedToMessageId))
    .get();

  if (!snap.exists) return null;
  return (snap.data() as { qnaId: string }).qnaId;
}

export async function answerProductQuestion(params: {
  sellerId: string;
  qnaId: string;
  answer: string;
  publishToFaq?: boolean;
}): Promise<ProductQnA> {
  const cleanAnswer = params.answer.trim();
  if (cleanAnswer.length < 2) {
    throw new AppError("VALIDATION_ERROR", "Answer cannot be empty.", 422);
  }

  const db = getAdminDb();
  const sellerRef = db.collection("sellers").doc(params.sellerId);
  const qnaRef = sellerRef.collection("qna").doc(params.qnaId);

  const [sellerSnap, qnaSnap] = await Promise.all([
    sellerRef.get(),
    qnaRef.get(),
  ]);

  if (!sellerSnap.exists || !qnaSnap.exists) {
    throw new AppError("NOT_FOUND", "Question not found.", 404);
  }

  const seller = sellerSnap.data() as SellerProfile;
  const existing = qnaSnap.data() as ProductQnA;
  const nowIso = new Date().toISOString();

  const updated: ProductQnA = {
    ...existing,
    answer: cleanAnswer,
    isPublic: params.publishToFaq !== undefined ? params.publishToFaq : existing.isPublic,
    answeredAt: nowIso,
  };

  await qnaRef.set(updated);

  if (updated.isPublic || existing.isPublic) {
    await cacheDel(cacheKeys.sellerPublicQna(params.sellerId));
  }

  await sendQnaAnswerEmail({
    to: existing.buyerEmail,
    businessName: seller.businessName,
    slug: seller.slug,
    productTitle: existing.productTitle,
    question: existing.question,
    answer: cleanAnswer,
  });

  return updated;
}

export async function setQnaPublicStatus(params: {
  sellerId: string;
  qnaId: string;
  isPublic: boolean;
}): Promise<ProductQnA> {
  const db = getAdminDb();
  const qnaRef = db
    .collection("sellers")
    .doc(params.sellerId)
    .collection("qna")
    .doc(params.qnaId);

  const snap = await qnaRef.get();
  if (!snap.exists) {
    throw new AppError("NOT_FOUND", "Question not found.", 404);
  }

  const existing = snap.data() as ProductQnA;
  if (!existing.answer && params.isPublic) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Answer the question before publishing it to your storefront FAQ.",
      422
    );
  }

  const updated: ProductQnA = {
    ...existing,
    isPublic: params.isPublic,
  };

  await qnaRef.set(updated);
  await cacheDel(cacheKeys.sellerPublicQna(params.sellerId));
  return updated;
}
