"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
import type { Product, SellerProfile } from "@/types/domain";

interface AskQuestionModalProps {
  seller: SellerProfile;
  product: Product;
  onClose: () => void;
}

export function AskQuestionModal({
  seller,
  product,
  onClose,
}: AskQuestionModalProps) {
  const [buyerEmail, setBuyerEmail] = useState("");
  const [question, setQuestion] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/qna/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId: seller.id,
          productId: product.id,
          buyerEmail: buyerEmail.trim(),
          question: question.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not submit question.");
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit question.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-slate-200/80 bg-white text-[#0F172A] shadow-2xl shadow-slate-900/15 sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-5">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Ask Seller</p>
            <h3 className="font-display-brief mt-0.5 text-lg font-bold text-[#0F172A]">
              {product.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close question dialog"
            className="shrink-0 p-1 text-[#64748B] transition-colors hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {submitted ? (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
              <h4 className="font-display-brief text-xl font-bold">
                Question Sent
              </h4>
              <p className="text-sm leading-relaxed text-[#475569]">
                {seller.businessName} has received your question on Telegram. Their
                answer will be emailed straight to <strong>{buyerEmail}</strong>.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 h-9 w-full rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B]"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Your Email (For Reply) <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#334155]">
                    Your Question <span className="text-red-500">*</span>
                  </label>
                  <span className="font-mono-tabular text-[11px] text-[#64748B]">
                    {question.length}/500
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  minLength={6}
                  maxLength={500}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send Question"
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
