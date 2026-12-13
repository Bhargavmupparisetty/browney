"use client";

import type React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CoreStorefrontTheme } from "@/config/storefront-templates";
import { formatInr } from "@/lib/time";
import type { Product, SellerProfile } from "@/types/domain";

interface StorefrontHeroProps {
  themeId: CoreStorefrontTheme;
  seller: SellerProfile;
  products: Product[];
  floatingHeader?: React.ReactNode;
}

export function StorefrontHero({
  themeId,
  seller,
  products,
  floatingHeader,
}: StorefrontHeroProps) {
  const photoProducts = products.filter((p) => Boolean(p.imageUrl));
  const firstProduct = photoProducts[0] ?? null;
  const secondProduct = photoProducts[1] ?? null;
  const studioLogo = seller.logoUrl?.trim() || null;
  const subtitle =
    seller.bio?.trim() ||
    seller.goals?.trim() ||
    `Direct UPI checkout · Zero platform fees${seller.shopLocation ? ` · ${seller.shopLocation}` : ""}`;

  // 1. STREET_DROP (Image 5 — Kicklab: Electric Cobalt + Acid Lime Neo-Brutalist Drop Banner)
  if (themeId === "STREET_DROP") {
    return (
      <section className="mb-7 overflow-hidden border-2 border-[#111111] bg-[#0B4FFF] p-5 text-white shadow-[6px_6px_0_#111111] sm:p-8">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="min-w-0 max-w-xl">
            <span className="inline-flex items-center gap-1.5 border-2 border-[#111111] bg-[#B6F500] px-2.5 py-0.5 text-[10px] font-black tracking-wider text-[#111111] uppercase">
              {products.length > 0 ? `LIMITED DROP · ${products.length} ITEMS` : "STUDIO DROP"}
            </span>
            <h2 className="font-display-brief mt-3 text-3xl font-black leading-[1.02] tracking-tight uppercase sm:text-5xl">
              <span className="block text-white drop-shadow-[2px_2px_0_#111111]">
                {seller.businessName}
              </span>
              <span className="block text-[#B6F500] drop-shadow-[2px_2px_0_#111111]">
                DIRECT DROPS
              </span>
            </h2>
            <p className="mt-2.5 line-clamp-2 text-xs font-medium tracking-wide text-white/95 uppercase sm:text-sm">
              {subtitle}
            </p>
            <a
              href="#catalog"
              className="mt-5 inline-flex h-10 items-center gap-2 border-2 border-[#111111] bg-[#FFD400] px-5 text-xs font-black tracking-wider text-[#111111] uppercase shadow-[3px_3px_0_#111111] transition hover:-translate-y-0.5"
            >
              Explore Drop
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {studioLogo ? (
            <div className="flex w-full shrink-0 items-center gap-3.5 border-2 border-[#111111] bg-white p-3 text-[#111111] shadow-[4px_4px_0_#111111] sm:w-72">
              <div className="h-20 w-20 shrink-0 overflow-hidden border-2 border-[#111111] bg-[#E8F7C0]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={studioLogo}
                  alt={`${seller.businessName} logo`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-block border border-[#111111] bg-[#B6F500] px-1.5 py-0.5 text-[9px] font-black uppercase">
                  Official Studio
                </span>
                <p className="mt-1.5 truncate text-xs font-black uppercase">
                  {seller.businessName}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-bold text-[#475569]">
                  {seller.shopLocation || "Direct UPI Store"}
                </p>
              </div>
            </div>
          ) : firstProduct ? (
            <Link
              href={`/gloombook/${seller.slug}/${firstProduct.id}`}
              className="group flex w-full shrink-0 items-center gap-3.5 border-2 border-[#111111] bg-white p-3 text-[#111111] shadow-[4px_4px_0_#111111] transition hover:-translate-y-0.5 sm:w-72"
            >
              <div className="h-20 w-20 shrink-0 overflow-hidden border-2 border-[#111111] bg-[#E8F7C0] p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={firstProduct.imageUrl}
                  alt={firstProduct.title}
                  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-block border border-[#111111] bg-[#B6F500] px-1.5 py-0.5 text-[9px] font-black uppercase">
                  New Drop
                </span>
                <p className="mt-1.5 truncate text-xs font-black uppercase">
                  {firstProduct.title}
                </p>
                <p className="font-mono-tabular mt-0.5 text-sm font-black">
                  {formatInr(firstProduct.priceInr)}
                </p>
              </div>
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  // 2. PASTEL_CURIO (Image 2 — Curio: 3-Tile Coral / Sage Mint / Butter Yellow Bento Hero)
  // 2 image slots: Slot 1 = Studio Logo (fallback: firstProduct), Slot 2 = Featured Product
  if (themeId === "PASTEL_CURIO") {
    const slot2Product = studioLogo ? firstProduct : (secondProduct || firstProduct);
    return (
      <section className="mb-7 grid grid-cols-1 gap-3.5 sm:grid-cols-12">
        <div className="flex flex-col justify-between rounded-[24px] bg-[#FA8E78] p-6 text-white shadow-[0_14px_30px_-20px_rgba(250,142,120,0.65)] sm:col-span-6 sm:p-7">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-white/90 uppercase">
              Curated Essentials
            </p>
            <h2 className="font-display-brief mt-2 text-2xl font-extrabold leading-tight tracking-tight uppercase sm:text-4xl">
              {seller.businessName}
            </h2>
            <p className="mt-2 line-clamp-2 text-xs text-white/95 sm:text-sm">
              {subtitle}
            </p>
          </div>
          <div className="mt-5">
            <a
              href="#catalog"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FFE2DA] px-5 text-xs font-semibold text-[#2A1C19] shadow-xs transition hover:bg-white"
            >
              Shop Collection
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:col-span-6">
          <div className="overflow-hidden rounded-[24px] bg-[#BEDEC9] p-3.5">
            {studioLogo ? (
              <div className="flex h-full flex-col justify-between gap-2.5">
                <div className="flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-white/75 p-2 sm:h-40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={studioLogo}
                    alt={`${seller.businessName} logo`}
                    className="h-full w-full rounded-xl object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[#18221D]">
                  <span className="truncate">{seller.businessName}</span>
                  <span className="shrink-0 text-[10px] font-medium text-[#2E4D3B]">
                    Studio
                  </span>
                </div>
              </div>
            ) : firstProduct ? (
              <Link
                href={`/gloombook/${seller.slug}/${firstProduct.id}`}
                className="group flex h-full flex-col justify-between gap-2.5"
              >
                <div className="flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-white/55 p-2.5 sm:h-40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={firstProduct.imageUrl}
                    alt={firstProduct.title}
                    className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[#18221D]">
                  <span className="truncate">{firstProduct.title}</span>
                  <span className="font-mono-tabular shrink-0">
                    {formatInr(firstProduct.priceInr)}
                  </span>
                </div>
              </Link>
            ) : (
              <div className="flex h-36 items-center justify-center text-xs font-semibold text-[#1F3A2A]">
                Direct UPI Storefront
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-[24px] bg-[#FCE68A] p-3.5">
            {slot2Product ? (
              <Link
                href={`/gloombook/${seller.slug}/${slot2Product.id}`}
                className="group flex h-full flex-col justify-between gap-2.5"
              >
                <div className="flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-white/55 p-2.5 sm:h-40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={slot2Product.imageUrl}
                    alt={slot2Product.title}
                    className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 text-xs font-semibold text-[#2A2616]">
                  <span className="truncate">{slot2Product.title}</span>
                  <span className="font-mono-tabular shrink-0">
                    {formatInr(slot2Product.priceInr)}
                  </span>
                </div>
              </Link>
            ) : (
              <div className="flex h-36 items-center justify-center text-xs font-semibold text-[#3A3418]">
                {seller.shopLocation || "Fast Dispatch"}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // 3. WARM_EDITORIAL (Image 3 — Maison & Co.: Full-Bleed Dual-Photo Editorial Banner)
  // 2 image slots: Slot 1 = Studio Logo (fallback: firstProduct), Slot 2 = Featured Product
  if (themeId === "WARM_EDITORIAL") {
    const leftSrc = studioLogo || firstProduct?.imageUrl || null;
    const leftAlt = studioLogo ? `${seller.businessName} logo` : firstProduct?.title || seller.businessName;
    const rightProduct = studioLogo ? firstProduct : (secondProduct || firstProduct);
    return (
      <section className="relative mb-8 overflow-hidden rounded-2xl border border-[#E6DDD0] bg-[#EAE2D6]">
        {leftSrc ? (
          <div className="grid h-60 grid-cols-1 sm:h-72 sm:grid-cols-2">
            <div className="relative overflow-hidden bg-[#E5DCCF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={leftSrc}
                alt={leftAlt}
                className="h-full w-full object-cover opacity-90"
              />
            </div>
            <div className="relative hidden overflow-hidden bg-[#DDD2C2] sm:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={rightProduct?.imageUrl || leftSrc}
                alt={rightProduct?.title || leftAlt}
                className="h-full w-full object-cover opacity-90"
              />
            </div>
          </div>
        ) : (
          <div className="h-52 bg-gradient-to-br from-[#EDE5D9] via-[#E4D9C9] to-[#D6C7B3] sm:h-64" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#241E18]/70 via-[#241E18]/38 to-[#241E18]/20" />
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white">
          <h2 className="font-serif text-3xl font-normal tracking-tight drop-shadow sm:text-5xl">
            {seller.businessName}
          </h2>
          <p className="mt-2 line-clamp-2 max-w-lg text-xs text-white/90 sm:text-sm">
            {subtitle}
          </p>
          <a
            href="#catalog"
            className="mt-5 inline-flex h-9 items-center rounded-md bg-[#FAF6F0] px-5 text-xs font-medium text-[#241E18] shadow-sm transition hover:bg-white"
          >
            Explore Collection
          </a>
        </div>
      </section>
    );
  }

  // 4. TECH_MODULAR (Image 6 — Aura Audio: 50/50 Rounded White Flagship Card + Orange CTA)
  if (themeId === "TECH_MODULAR") {
    const hasHeroVisual = Boolean(studioLogo || firstProduct);
    return (
      <section className="mb-8 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_14px_38px_-26px_rgba(15,23,42,0.22)]">
        <div className="grid grid-cols-1 sm:grid-cols-12">
          <div
            className={`flex flex-col justify-center p-6 sm:p-10 ${
              hasHeroVisual ? "sm:col-span-6" : "sm:col-span-12"
            }`}
          >
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#64748B] uppercase">
              {seller.shopLocation || "Flagship Series"}
            </p>
            <h2 className="font-display-brief mt-2 text-2xl font-extrabold leading-tight tracking-tight text-[#0F172A] sm:text-4xl">
              {seller.businessName}
            </h2>
            <p className="mt-2.5 line-clamp-2 max-w-md text-xs leading-relaxed text-[#475569] sm:text-sm">
              {subtitle}
            </p>
            <div className="mt-6">
              <a
                href="#catalog"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FF4D00] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#E04300]"
              >
                Shop Flagship
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {studioLogo ? (
            <div className="flex h-56 items-center justify-center overflow-hidden bg-gradient-to-br from-[#CFD4DC] via-[#DFE3E9] to-[#EAECEF] p-6 sm:col-span-6 sm:h-72 sm:p-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={studioLogo}
                alt={`${seller.businessName} logo`}
                className="h-44 w-44 rounded-2xl object-cover shadow-md sm:h-52 sm:w-52"
              />
            </div>
          ) : firstProduct ? (
            <Link
              href={`/gloombook/${seller.slug}/${firstProduct.id}`}
              className="group flex h-56 items-center justify-center overflow-hidden bg-gradient-to-br from-[#CFD4DC] via-[#DFE3E9] to-[#EAECEF] p-6 sm:col-span-6 sm:h-72 sm:p-8"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={firstProduct.imageUrl}
                alt={firstProduct.title}
                className="h-full w-full object-contain drop-shadow-md transition-transform duration-500 group-hover:scale-105"
              />
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  // 5. PERFORMANCE_PRO (Image 7 — Apex Gear: Deep Navy Split Performance Hero + Crimson CTA)
  if (themeId === "PERFORMANCE_PRO") {
    const heroImg = studioLogo || firstProduct?.imageUrl || null;
    const heroAlt = studioLogo ? `${seller.businessName} logo` : firstProduct?.title || seller.businessName;
    return (
      <section className="mb-7 overflow-hidden rounded-2xl bg-[#162032] text-white shadow-[0_18px_40px_-24px_rgba(15,23,42,0.5)]">
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="relative flex h-52 items-center justify-center overflow-hidden bg-gradient-to-br from-[#334155] via-[#1E293B] to-[#0F172A] md:col-span-7 md:h-72">
            {heroImg ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroImg}
                  alt={heroAlt}
                  className="h-full w-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/25 via-transparent to-[#162032]/85" />
              </>
            ) : (
              <div className="text-xs font-semibold tracking-widest text-white/40 uppercase">
                Performance Series
              </div>
            )}
            <span className="absolute top-4 left-4 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold tracking-wider text-[#0F172A] uppercase backdrop-blur-xs">
              NEW DROP · {products.length} {products.length === 1 ? "ITEM" : "ITEMS"}
            </span>
          </div>

          <div className="flex flex-col justify-center p-6 md:col-span-5 md:p-8">
            <p className="text-[10px] font-bold tracking-[0.18em] text-slate-300 uppercase">
              {seller.shopLocation || "All-Terrain Collection"}
            </p>
            <h2 className="font-display-brief mt-2 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
              {seller.businessName}
            </h2>
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              {subtitle}
            </p>
            <div className="mt-5">
              <a
                href="#catalog"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E11D48] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-[#BE123C]"
              >
                Shop Performance
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // 6. ATELIER_GALLERY (Image 8 — Atelier Luma: Floating Glass Nav Over Full-Bleed Architectural Hero)
  if (themeId === "ATELIER_GALLERY") {
    const heroImg = studioLogo || firstProduct?.imageUrl || null;
    const heroAlt = studioLogo ? `${seller.businessName} logo` : firstProduct?.title || seller.businessName;
    return (
      <section className="relative mb-8 overflow-hidden rounded-3xl border border-[#DFD7CA] bg-[#C9BEB0] shadow-[0_24px_54px_-34px_rgba(38,33,27,0.45)]">
        <div className="relative h-[320px] sm:h-[400px]">
          {heroImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={heroImg}
              alt={heroAlt}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#D8CEC0] via-[#BFB3A2] to-[#8C7F6E]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1A15]/80 via-[#1E1A15]/25 to-[#1E1A15]/25" />

          {floatingHeader && (
            <div className="absolute inset-x-3 top-3 z-20 sm:inset-x-5 sm:top-5">
              {floatingHeader}
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 flex flex-col items-start justify-between gap-3 p-6 text-white sm:flex-row sm:items-end sm:p-8">
            <div className="max-w-xl">
              <h2 className="font-serif text-3xl font-normal tracking-tight drop-shadow sm:text-5xl">
                {seller.businessName}
              </h2>
              <p className="mt-1.5 line-clamp-2 text-xs text-white/85 sm:text-sm">
                {subtitle}
              </p>
            </div>
            <a
              href="#catalog"
              className="inline-flex shrink-0 items-center gap-1.5 border-b border-white/80 pb-1 text-xs font-medium tracking-wide text-white transition hover:border-white"
            >
              View Catalogue
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    );
  }

  // 7. PHYGITAL_LAB (Image 9 — Iridescent Live Phygital Showcase Hero)
  if (themeId === "PHYGITAL_LAB") {
    return (
      <section className="relative mb-8 overflow-hidden rounded-3xl border border-white/90 bg-gradient-to-r from-[#F9EDE0] via-[#F8FAFC] to-[#E6F1FC] p-5 shadow-[0_20px_50px_-34px_rgba(15,23,42,0.22)] sm:p-8">
        <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.18em] text-[#475569] uppercase">
          <span>THE LIVE STUDIO COLLECTION</span>
          <span className="hidden sm:inline">DIRECT UPI · ZERO FEES</span>
        </div>

        <h2 className="font-display-brief mt-2 text-center text-3xl font-black tracking-[0.06em] text-transparent uppercase [-webkit-text-stroke:1.5px_#94A3B8] sm:text-5xl">
          {seller.businessName} // DROP
        </h2>

        <div className="mt-5 grid grid-cols-1 items-center gap-5 md:grid-cols-12">
          {/* Left Floating Drop Card */}
          <div className="rounded-2xl border border-white bg-white/90 p-4 shadow-sm backdrop-blur-md md:col-span-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-sky-900 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
              Active Now · {products.length} Live
            </span>
            <p className="mt-2 line-clamp-2 text-xs text-[#475569]">{subtitle}</p>
            <a
              href="#catalog"
              className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FCD34D] to-[#F59E0B] text-xs font-extrabold tracking-wide text-[#111827] uppercase shadow-xs transition hover:brightness-95"
            >
              Enter The Drop
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Center Floating Featured Studio Logo (fallback: Featured Product) */}
          <div className="flex justify-center md:col-span-4">
            {studioLogo ? (
              <div className="relative flex h-44 w-44 items-center justify-center overflow-hidden rounded-3xl border border-white bg-white/85 p-2.5 shadow-md backdrop-blur-sm sm:h-52 sm:w-52">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={studioLogo}
                  alt={`${seller.businessName} logo`}
                  className="h-full w-full rounded-2xl object-cover"
                />
              </div>
            ) : firstProduct ? (
              <Link
                href={`/gloombook/${seller.slug}/${firstProduct.id}`}
                className="group relative flex h-44 w-44 items-center justify-center rounded-3xl border border-white bg-white/80 p-3 shadow-md backdrop-blur-sm transition hover:-translate-y-1 sm:h-52 sm:w-52"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={firstProduct.imageUrl}
                  alt={firstProduct.title}
                  className="h-full w-full object-contain drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
                />
                <span className="font-mono-tabular absolute -top-2 -right-3 rounded-lg border border-amber-200 bg-[#FBF6EC] px-2.5 py-1 text-xs font-extrabold text-[#111827] shadow-xs">
                  {formatInr(firstProduct.priceInr)}
                </span>
              </Link>
            ) : (
              <div className="flex h-40 w-40 items-center justify-center rounded-3xl border border-white bg-white/75 text-xs font-semibold text-[#64748B]">
                Live Studio
              </div>
            )}
          </div>

          {/* Right Status Pills */}
          <div className="flex flex-wrap gap-2 md:col-span-4 md:flex-col md:items-end">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[#111827] shadow-xs">
              Direct Bank UPI
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-[#111827] shadow-xs">
              Fast Dispatch · {seller.shopLocation || "India"}
            </span>
          </div>
        </div>
      </section>
    );
  }

  // 8. INDIE_ZINE (Image 10 — Comic Ticker + Outlined Lime/Blue Hero + Yellow CTA)
  if (themeId === "INDIE_ZINE") {
    return (
      <section className="mb-8 overflow-hidden rounded-2xl border-2 border-[#111111] bg-[#FBF8F1] shadow-[5px_5px_0_#111111]">
        {/* Black Ticker Bar */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#111111] bg-[#111111] px-4 py-2 text-[10px] font-black tracking-wider text-[#FFE135] uppercase">
          <span className="truncate">
            ★ DIRECT DROPS LIVE ★ LIMITED PIECES ★ ZERO COMMISSION ★ FAST DISPATCH
          </span>
          <span className="shrink-0 rounded border border-[#111111] bg-[#22C55E] px-2 py-0.5 text-[9px] font-black text-[#111111]">
            SYSTEM: ONLINE
          </span>
        </div>

        <div className="grid grid-cols-1 items-center gap-6 p-5 sm:p-7 md:grid-cols-12">
          <div className="md:col-span-5">
            <h2 className="font-display-brief text-3xl font-black leading-[1.02] tracking-tight uppercase sm:text-4xl">
              <span className="block text-[#D4FF2A] [-webkit-text-stroke:1.5px_#111111] drop-shadow-[2px_2px_0_#111111]">
                {seller.businessName}:
              </span>
              <span className="block text-[#3898FF] [-webkit-text-stroke:1.5px_#111111] drop-shadow-[2px_2px_0_#111111]">
                DIRECT DROPS
              </span>
            </h2>
            <p className="mt-2.5 line-clamp-2 text-xs font-semibold uppercase text-[#27272A]">
              {subtitle}
            </p>
          </div>

          <div className="flex justify-center md:col-span-3">
            {studioLogo ? (
              <div className="relative flex h-40 w-36 -rotate-3 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#111111] bg-white p-2 shadow-[4px_4px_0_#111111]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={studioLogo}
                  alt={`${seller.businessName} logo`}
                  className="h-full w-full rounded-xl object-cover"
                />
              </div>
            ) : firstProduct ? (
              <Link
                href={`/gloombook/${seller.slug}/${firstProduct.id}`}
                className="group relative flex h-40 w-36 -rotate-3 items-center justify-center rounded-2xl border-2 border-[#111111] bg-white p-2.5 shadow-[4px_4px_0_#111111] transition hover:rotate-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={firstProduct.imageUrl}
                  alt={firstProduct.title}
                  className="h-full w-full object-contain"
                />
                <span className="font-mono-tabular absolute -bottom-2.5 -left-3 rounded-lg border-2 border-[#111111] bg-[#E0F2FE] px-2 py-0.5 text-xs font-black text-[#111111]">
                  {formatInr(firstProduct.priceInr)}
                </span>
              </Link>
            ) : null}
          </div>

          <div className="flex flex-col items-start gap-2.5 md:col-span-4 md:items-end">
            <span className="rounded-full border-2 border-[#111111] bg-[#FB7185] px-3 py-0.5 text-[10px] font-black uppercase text-[#111111]">
              Live Transmission
            </span>
            <span className="rounded-full border-2 border-[#111111] bg-[#86EFAC] px-3 py-0.5 text-[10px] font-black uppercase text-[#111111]">
              ✓ Verified Indie Drop
            </span>
            <a
              href="#catalog"
              className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#111111] bg-[#FFE135] px-5 text-xs font-black tracking-wider text-[#111111] uppercase shadow-[3px_3px_0_#111111] transition hover:-translate-y-0.5 sm:w-auto"
            >
              Enter The Drop
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    );
  }

  // 9. MINIMAL_STUDIO (Image 4 — Kinto Studio: Asymmetric 60/40 Split Stone Hero)
  const hasMinimalVisual = Boolean(studioLogo || firstProduct);
  return (
    <section className="mb-8 overflow-hidden rounded-2xl border border-[#E5E5E5] bg-white">
      <div className="grid grid-cols-1 sm:grid-cols-12">
        {studioLogo ? (
          <div className="flex h-52 items-center justify-center overflow-hidden bg-[#EFEEEB] p-5 sm:col-span-7 sm:h-72 sm:p-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={studioLogo}
              alt={`${seller.businessName} logo`}
              className="h-44 w-44 rounded-2xl object-cover shadow-sm sm:h-56 sm:w-56"
            />
          </div>
        ) : firstProduct ? (
          <Link
            href={`/gloombook/${seller.slug}/${firstProduct.id}`}
            className="group flex h-52 items-center justify-center overflow-hidden bg-[#EFEEEB] p-5 sm:col-span-7 sm:h-72 sm:p-8"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={firstProduct.imageUrl}
              alt={firstProduct.title}
              className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </Link>
        ) : null}
        <div
          className={`flex flex-col justify-center bg-[#F6F5F1] p-6 sm:p-9 ${
            hasMinimalVisual ? "sm:col-span-5" : "sm:col-span-12"
          }`}
        >
          <p className="text-[10px] font-semibold tracking-[0.16em] text-[#71717A] uppercase">
            COLLECTION 01 / {seller.shopLocation || "ESSENTIALS"}
          </p>
          <h2 className="font-serif mt-2.5 text-2xl font-normal leading-tight tracking-tight text-[#111111] sm:text-4xl">
            {seller.businessName}
          </h2>
          <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-[#52525B] sm:text-sm">
            {subtitle}
          </p>
          <div className="mt-5">
            <a
              href="#catalog"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1F1F1F] px-4 text-xs font-medium text-white transition hover:bg-black"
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
