"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6 text-[#0F172A]">
      <div className="max-w-md rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-8 text-center">
        <p className="text-xs font-medium text-[#64748B]">Unexpected Error</p>
        <h1 className="font-display-brief mt-2 text-2xl font-bold text-[#0F172A] sm:text-3xl">
          Something Went Wrong
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#475569]">
          We couldn&apos;t load this page cleanly right now. Try refreshing below
          or return to Gloombook Home.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white transition-all hover:bg-[#1E293B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
