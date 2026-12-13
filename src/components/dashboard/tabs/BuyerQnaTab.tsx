"use client";

import type React from "react";
import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,
  faComments,
  faPaperPlane,
  faPenToSquare,
} from "@fortawesome/free-solid-svg-icons";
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
  // Track which accordion rows are expanded; default first unanswered question open if any
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() => {
    const firstUnanswered = qnaList.find((q) => !q.answeredAt);
    return firstUnanswered ? { [firstUnanswered.id]: true } : {};
  });

  function toggleRow(id: string) {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="py-8">
      {qnaList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/90 bg-[#FAFAFC] px-6 py-14 text-center">
          <FontAwesomeIcon
            icon={faComments}
            className="h-7 w-7 text-slate-300"
          />
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            No buyer questions yet
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#64748B]">
            Questions asked on your product pages appear here as expandable
            threads and are also forwarded to your Telegram Bot.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 border-y border-slate-200/80">
          {qnaList.map((item) => {
            const isOpen = Boolean(openIds[item.id]) || editingQnaId === item.id;
            const isEditing = editingQnaId === item.id;

            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleRow(item.id)}
                  className="flex w-full items-center justify-between gap-4 px-1 py-4 text-left transition-colors hover:bg-slate-50/70 sm:px-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                      <span className="font-medium text-[#334155]">
                        {item.productTitle}
                      </span>
                      <span>·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          item.answeredAt
                            ? item.isPublic
                              ? "text-emerald-700"
                              : "text-[#475569]"
                            : "text-amber-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.answeredAt
                              ? item.isPublic
                                ? "bg-emerald-500"
                                : "bg-slate-400"
                              : "bg-amber-500"
                          }`}
                        />
                        {item.answeredAt
                          ? item.isPublic
                            ? "Public on Storefront"
                            : "Answered"
                          : "Needs Reply"}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-sm font-semibold text-[#0F172A] sm:text-[15px]">
                      {item.question}
                    </p>
                  </div>

                  <FontAwesomeIcon
                    icon={faChevronDown}
                    className={`h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#0F172A]" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 bg-[#FAFAFC]/70 px-5 py-4">
                    <p className="mb-3 text-[11px] text-[#64748B]">
                      Asked by{" "}
                      <span className="font-medium text-[#334155]">
                        {item.buyerEmail}
                      </span>
                      {item.createdAt && (
                        <> · {formatIstDateTime(item.createdAt)} IST</>
                      )}
                    </p>

                    {item.answeredAt && !isEditing ? (
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 space-y-1">
                          <p className="break-words text-sm leading-relaxed text-[#1E293B]">
                            {item.answer}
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
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#334155] transition hover:bg-slate-50 hover:text-[#0F172A]"
                        >
                          <FontAwesomeIcon
                            icon={faPenToSquare}
                            className="h-3 w-3"
                          />
                          Edit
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
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingQnaId === item.id}
                          onClick={async () => {
                            await handleSaveQnaAnswer(item.id, true);
                            setEditingQnaId(null);
                          }}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 text-xs font-medium text-white transition-all hover:bg-[#1E293B] disabled:opacity-50"
                        >
                          <FontAwesomeIcon
                            icon={faPaperPlane}
                            className="h-3 w-3"
                          />
                          {item.answeredAt
                            ? "Save Answer"
                            : "Email & Publish"}
                        </button>
                        {item.answeredAt && (
                          <button
                            type="button"
                            onClick={() => setEditingQnaId(null)}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#475569] hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
