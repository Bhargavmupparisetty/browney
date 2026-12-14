"use client";

import type React from "react";
import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,
  faCircleCheck,
  faClock,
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
  const [qnaFilter, setQnaFilter] = useState<"ALL" | "PENDING" | "ANSWERED">("ALL");

  function toggleRow(id: string) {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const pendingCount = qnaList.filter((q) => !q.answeredAt).length;
  const publicCount = qnaList.filter((q) => q.answeredAt && q.isPublic).length;
  const filteredQna = qnaList.filter((q) => {
    if (qnaFilter === "PENDING") return !q.answeredAt;
    if (qnaFilter === "ANSWERED") return Boolean(q.answeredAt);
    return true;
  });

  return (
    <div className="space-y-5 py-8">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-3.5">
        <div className="rounded-2xl bg-[#FEF7E0] p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8F4D00]">
              Needs Reply
            </span>
            <FontAwesomeIcon
              icon={faClock}
              className="h-3.5 w-3.5 text-[#B06000]"
            />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#5C3100]">
            {pendingCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#8F4D00]/80">
            {pendingCount > 0 ? "Waiting for your answer" : "Inbox clear"}
          </p>
        </div>

        <div className="rounded-2xl bg-[#E6F4EA] p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0D652D]">
              Public FAQ
            </span>
            <FontAwesomeIcon
              icon={faCircleCheck}
              className="h-3.5 w-3.5 text-[#1E8E3E]"
            />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#063B1A]">
            {publicCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#0D652D]/80">
            Visible on product pages
          </p>
        </div>

        <div className="rounded-2xl bg-[#E8F0FE] p-4 transition-shadow hover:shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#174EA6]">
              Total Questions
            </span>
            <FontAwesomeIcon
              icon={faComments}
              className="h-3.5 w-3.5 text-[#1A73E8]"
            />
          </div>
          <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0D2B5C]">
            {qnaList.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#174EA6]/80">
            Buyer threads &amp; Telegram alerts
          </p>
        </div>
      </div>

      {qnaList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "ALL" as const, label: `All (${qnaList.length})` },
                { key: "PENDING" as const, label: `Needs Reply (${pendingCount})` },
                {
                  key: "ANSWERED" as const,
                  label: `Answered (${qnaList.length - pendingCount})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setQnaFilter(opt.key)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  qnaFilter === opt.key
                    ? opt.key === "PENDING"
                      ? "bg-[#B06000] text-white"
                      : opt.key === "ANSWERED"
                        ? "bg-[#1E8E3E] text-white"
                        : "bg-[#1A73E8] text-white"
                    : "bg-slate-100 text-[#475569] hover:bg-slate-200/80 hover:text-[#0F172A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {qnaList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200/90 bg-[#F8FAFC] px-6 py-14 text-center">
          <FontAwesomeIcon
            icon={faComments}
            className="h-7 w-7 text-[#1A73E8]/50"
          />
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            No buyer questions yet
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#64748B]">
            Questions asked on your product pages appear here as expandable
            threads and are also forwarded to your Telegram Bot.
          </p>
        </div>
      ) : filteredQna.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#64748B]">
          No questions in this filter.
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80 border-y border-slate-200/80">
          {filteredQna.map((item) => {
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
                      <span className="rounded-full bg-[#E8F0FE] px-2 py-0.5 font-semibold text-[#174EA6]">
                        {item.productTitle}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                          item.answeredAt
                            ? item.isPublic
                              ? "bg-[#E6F4EA] text-[#0D652D]"
                              : "bg-slate-100 text-[#475569]"
                            : "bg-[#FEF7E0] text-[#8F4D00]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.answeredAt
                              ? item.isPublic
                                ? "bg-[#1E8E3E]"
                                : "bg-slate-400"
                              : "bg-[#F9AB00]"
                          }`}
                        />
                        {item.answeredAt
                          ? item.isPublic
                            ? "Public on Storefront"
                            : "Answered"
                          : "Needs Reply"}
                      </span>
                    </div>
                    <p className="mt-1.5 break-words text-sm font-semibold text-[#0F172A] sm:text-[15px]">
                      {item.question}
                    </p>
                  </div>

                  <FontAwesomeIcon
                    icon={faChevronDown}
                    className={`h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#1A73E8]" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 bg-[#F8FAFC]/80 px-5 py-4">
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
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#E8F0FE] px-3 text-xs font-semibold text-[#174EA6] transition hover:bg-[#D2E3FC]"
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
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#1A73E8] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingQnaId === item.id}
                          onClick={async () => {
                            await handleSaveQnaAnswer(item.id, true);
                            setEditingQnaId(null);
                          }}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1A73E8] px-4 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1557B0] disabled:opacity-50"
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
