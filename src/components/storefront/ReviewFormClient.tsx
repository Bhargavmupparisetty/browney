"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Star } from "lucide-react";

export function ReviewFormClient({
  reviewToken,
  businessName,
  sellerSlug,
  productTitle,
  buyerName,
}: {
  reviewToken: string;
  businessName: string;
  sellerSlug: string;
  productTitle: string;
  buyerName: string;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/reviews/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewToken,
          rating,
          comment: comment.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to publish review.");
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h2 className="font-display-brief text-2xl font-bold text-[#0F172A]">
          Verified Review Published
        </h2>
        <p className="text-sm leading-relaxed text-[#475569]">
          Thank you, {buyerName}. Your review is now live on{" "}
          <strong>{businessName}</strong>&apos;s storefront.
        </p>
        <Link
          href={`/gloombook/${sellerSlug}`}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B]"
        >
          View on {businessName} →
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      <div>
        <p className="text-xs font-medium text-[#475569]">
          Rating for {productTitle}
        </p>
        <div className="mt-2 flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="rounded-xl border border-slate-200 bg-[#FAFAFC] p-2.5 transition-colors hover:border-[#0F172A]"
              aria-label={`Rate ${star} stars`}
            >
              <Star
                className={`h-5 w-5 ${
                  star <= rating
                    ? "fill-amber-400 text-amber-400"
                    : "text-slate-300"
                }`}
              />
            </button>
          ))}
          <span className="font-mono-tabular ml-2 text-sm font-semibold text-[#0F172A]">
            {rating} / 5
          </span>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="block text-xs font-medium text-[#475569]">
            Your Review (Published as {buyerName})
          </label>
          <span className="font-mono-tabular text-[11px] text-[#64748B]">
            {comment.length}/800
          </span>
        </div>
        <textarea
          rows={4}
          required
          minLength={4}
          maxLength={800}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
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
            Publishing Review...
          </>
        ) : (
          "Publish Verified Review"
        )}
      </button>
    </form>
  );
}
