"use client";

import type React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { formatIstDateTime } from "@/lib/time";
import type { ProductQnA } from "@/types/domain";

export interface BuyerQnaTabProps {
  qnaList: ProductQnA[];
  editingQnaId: string | null;
  setEditingQnaId: (id: string | null) => void;
  replyDrafts: Record<string, string>;
  setReplyDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  savingQnaId: string | null;
  handleSaveQnaAnswer: (qnaId: string, publishNow: boolean) => Promise<void>;
}

export function BuyerQnaTab({
  qnaList,
  editingQnaId,
  setEditingQnaId,
  replyDrafts,
  setReplyDrafts,
  savingQnaId,
  handleSaveQnaAnswer,
}: BuyerQnaTabProps) {
  return (
    <div className="space-y-4 py-8">
      {qnaList.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
          No buyer questions yet. Questions appear here and inside your Telegram Bot.
        </div>
      ) : (
        qnaList.map((item) => (
          <div
            key={item.id}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
              <span className="min-w-0 break-words">
                Product:{" "}
                <strong className="text-[#0F172A]">{item.productTitle}</strong>{" "}
                · Buyer: {item.buyerEmail}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  item.isPublic
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                    : "bg-[#F5F5F7] text-[#475569]"
                }`}
              >
                {item.isPublic ? "Public on Storefront" : "Private"}
              </span>
            </div>

            <p className="font-display-brief break-words text-lg font-bold text-[#0F172A]">
              Q: {item.question}
            </p>

            {item.answeredAt && editingQnaId !== item.id ? (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-4 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <p className="break-words text-sm text-[#0F172A]">
                    <strong className="font-semibold">A:</strong> {item.answer}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Answered {formatIstDateTime(item.answeredAt)} IST
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingQnaId(item.id);
                    setReplyDrafts((prev) => ({
                      ...prev,
                      [item.id]: item.answer ?? "",
                    }));
                  }}
                  className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#334155] hover:bg-slate-50 hover:text-[#0F172A]"
                >
                  Edit Answer
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={replyDrafts[item.id] ?? item.answer ?? ""}
                  onChange={(e) =>
                    setReplyDrafts({
                      ...replyDrafts,
                      [item.id]: e.target.value,
                    })
                  }
                  placeholder="Type your answer..."
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingQnaId === item.id}
                  onClick={async () => {
                    await handleSaveQnaAnswer(item.id, true);
                    setEditingQnaId(null);
                  }}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-all hover:bg-[#1E293B]"
                >
                  <FontAwesomeIcon icon={faPaperPlane} className="h-3.5 w-3.5" />
                  {item.answeredAt ? "Update Answer" : "Email & Publish to FAQ"}
                </button>
                {item.answeredAt && (
                  <button
                    type="button"
                    onClick={() => setEditingQnaId(null)}
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#475569] hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
