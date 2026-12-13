"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CoreStorefrontTheme } from "@/config/storefront-templates";
import { formatInr } from "@/lib/time";
import type { Product, SellerProfile } from "@/types/domain";

interface StorefrontHeroProps {
  themeId: CoreStorefrontTheme;
  seller: SellerProfile;
  products: Product[];
}

export function StorefrontHero({
  themeId,
  seller,
  products,
}: StorefrontHeroProps) {
  const firstProduct = products[0] ?? null;
  const secondProduct = products[1] ?? null;
  const subtitle =
    seller.bio?.trim() ||
    seller.goals?.trim() ||
    `Direct UPI checkout · Zero platform fees${seller.shopLocation ? ` · ${seller.shopLocation}` : ""}`;

  if (themeId === "STREET_DROP") {
    return (
      <section className="mb-6 overflow-hidden rounded-xl border-2 border-[#111111] bg-[#0F45FF] p-5 text-white shadow-[4px_4px_0_#111111] sm:p-7">
        <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div className="min-w-0 max-w-xl">
            <span className="inline-flex items-center gap-1.5 border border-[#111111] bg-[#A3E635] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#111111] uppercase">
              {products.length > 0 ? `${products.length} Live Drops` : "Studio Drop"}
            </span>
            <h2 className="font-display-brief mt-3 text-2xl font-extrabold tracking-tight uppercase sm:text-4xl">
              {seller.businessName}
            </h2>
            <p className="mt-1.5 line-clamp-2 text-xs text-white/90 sm:text-sm">
              {subtitle}
            </p>
            <a
              href="#catalog"
              className="mt-4 inline-flex h-9 items-center gap-2 border-2 border-[#111111] bg-[#FACC15] px-4 text-xs font-bold tracking-wide text-[#111111] uppercase shadow-[2px_2px_0_#111111] transition hover:-translate-y-0.5"
            >
              Explore Drops
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {firstProduct && (
            <Link
              href={`/gloombook/${seller.slug}/${firstProduct.id}`}
              className="group flex w-full shrink-0 items-center gap-3 border-2 border-[#111111] bg-white p-2.5 text-[#111111] shadow-[3px_3px_0_#111111] transition hover:-translate-y-0.5 sm:w-64"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden border border-[#111111] bg-[#F2ECE1]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={firstProduct.imageUrl}
                  alt={firstProduct.title}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-block bg-[#A3E635] px-1.5 py-0.5 text-[9px] font-bold uppercase">
                  Featured
                </span>
                <p className="mt-1 truncate text-xs font-bold">
                  {firstProduct.title}
                </p>
                <p className="font-mono-tabular text-xs font-extrabold">
                  {formatInr(firstProduct.priceInr)}
                </p>
              </div>
            </Link>
          )}
        </div>
      </section>
    );
  }

  if (themeId === "PASTEL_CURIO") {
    return (
      <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl bg-[#F48C78] p-5 text-white sm:col-span-6 sm:p-6">
          <div>
            <p className="text-[11px] font-medium tracking-wide text-white/85 uppercase">
              Curated Collection
            </p>
            <h2 className="font-display-brief mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
              {seller.businessName}
            </h2>
            <p className="mt-1.5 line-clamp-2 text-xs text-white/90 sm:text-sm">
              {subtitle}
            </p>
          </div>
          <div className="mt-4">
            <a
              href="#catalog"
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-medium text-[#18221D] shadow-xs transition hover:bg-slate-50"
            >
              Shop Collection
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:col-span-6">
          <div className="overflow-hidden rounded-2xl bg-[#CFE2D5] p-3">
            {firstProduct ? (
              <Link
                href={`/gloombook/${seller.slug}/${firstProduct.id}`}
                className="flex h-full flex-col justify-between gap-2"
              >
                <div className="flex h-28 items-center justify-center overflow-hidden rounded-xl bg-white/75 p-2 sm:h-36">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={firstProduct.imageUrl}
                    alt={firstProduct.title}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#18221D]">
                  <span className="truncate">{firstProduct.title}</span>
                  <span className="font-mono-tabular shrink-0 font-semibold">
                    {formatInr(firstProduct.priceInr)}
                  </span>
                </div>
              </Link>
            ) : (
              <div className="flex h-32 items-center justify-center text-xs font-medium text-[#1F3A2A]">
                Direct UPI Storefront
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl bg-[#F6EBA8] p-3">
            {secondProduct || firstProduct ? (
              <Link
                href={`/gloombook/${seller.slug}/${(secondProduct || firstProduct)!.id}`}
                className="flex h-full flex-col justify-between gap-2"
              >
                <div className="flex h-28 items-center justify-center overflow-hidden rounded-xl bg-white/75 p-2 sm:h-36">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={(secondProduct || firstProduct)!.imageUrl}
                    alt={(secondProduct || firstProduct)!.title}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#2A2616]">
                  <span className="truncate">
                    {(secondProduct || firstProduct)!.title}
                  </span>
                  <span className="font-mono-tabular shrink-0 font-semibold">
                    {formatInr((secondProduct || firstProduct)!.priceInr)}
                  </span>
                </div>
              </Link>
            ) : (
              <div className="flex h-32 items-center justify-center text-xs font-medium text-[#3A3418]">
                {seller.shopLocation || "Fast Dispatch"}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (themeId === "WARM_EDITORIAL") {
    return (
      <section className="relative mb-6 overflow-hidden rounded-2xl border border-[#E7DFD3] bg-[#EAE2D6]">
        {firstProduct ? (
          <div className="grid h-52 grid-cols-1 sm:h-64 sm:grid-cols-2">
            <div className="relative overflow-hidden bg-[#E5DCCF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={firstProduct.imageUrl}
                alt={firstProduct.title}
                className="h-full w-full object-cover opacity-85"
              />
            </div>
            <div className="relative hidden overflow-hidden bg-[#DDD2C2] sm:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={(secondProduct || firstProduct).imageUrl}
                alt={(secondProduct || firstProduct).title}
                className="h-full w-full object-cover opacity-85"
              />
            </div>
          </div>
        ) : (
          <div className="h-44 bg-gradient-to-br from-[#EDE5D9] via-[#E4D9C9] to-[#D6C7B3] sm:h-56" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#241E18]/75 via-[#241E18]/45 to-[#241E18]/30" />
        <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center text-white">
          <h2 className="font-serif text-2xl font-semibold tracking-tight drop-shadow sm:text-4xl">
            {seller.businessName}
          </h2>
          <p className="mt-1.5 line-clamp-2 max-w-md text-xs text-white/90 sm:text-sm">
            {subtitle}
          </p>
          <a
            href="#catalog"
            className="mt-4 inline-flex h-8 items-center rounded-full bg-white px-4 text-xs font-medium text-[#241E18] shadow-sm transition hover:bg-[#FBF8F3]"
          >
            Explore Collection
          </a>
        </div>
      </section>
    );
  }

  // Default: MINIMAL_STUDIO (inspired by KINTO STUDIO split minimal hero)
  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white">
      <div className="grid grid-cols-1 sm:grid-cols-12">
        {firstProduct && (
          <Link
            href={`/gloombook/${seller.slug}/${firstProduct.id}`}
            className="flex h-44 items-center justify-center overflow-hidden bg-[#F5F5F4] p-4 sm:col-span-6 sm:h-60 sm:p-6"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={firstProduct.imageUrl}
              alt={firstProduct.title}
              className="h-full w-full object-contain transition-transform duration-300 hover:scale-[1.03]"
            />
          </Link>
        )}
        <div
          className={`flex flex-col justify-center bg-[#FAF9F6] p-5 sm:p-8 ${
            firstProduct ? "sm:col-span-6" : "sm:col-span-12"
          }`}
        >
          <p className="text-[10px] font-semibold tracking-[0.14em] text-[#52525B] uppercase">
            {seller.shopLocation || "Studio Collection"}
          </p>
          <h2 className="font-display-brief mt-1.5 text-xl font-bold tracking-tight text-[#111111] sm:text-3xl">
            {seller.businessName}
          </h2>
          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#52525B] sm:text-sm">
            {subtitle}
          </p>
          <div className="mt-4">
            <a
              href="#catalog"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-4 text-xs font-medium text-white transition hover:bg-black"
            >
              Shop Collection
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
