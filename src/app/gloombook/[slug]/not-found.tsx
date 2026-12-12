import Link from "next/link";

export default function StorefrontNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6 text-[#0F172A]">
      <div className="max-w-md rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-8 text-center">
        <p className="text-xs font-medium text-[#64748B]">404 · Not Found</p>
        <h1 className="font-display-brief mt-2 text-3xl font-bold text-[#0F172A]">
          Storefront Not Found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#475569]">
          No Gloombook seller is registered at this URL slug. Double-check the link
          from the seller&apos;s bio.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-9 items-center justify-center rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B]"
        >
          Back to Gloombook
        </Link>
      </div>
    </main>
  );
}
