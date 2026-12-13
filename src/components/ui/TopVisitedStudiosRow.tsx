"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight, faStar } from "@fortawesome/free-solid-svg-icons";
import type { TopVisitedStudioItem } from "@/modules/analytics/studio-visits.service";

const fallbackPhotos = [
  "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=700&q=80",
  "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=700&q=80",
  "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=700&q=80",
];

function StudioCard({ studio, index }: { studio: TopVisitedStudioItem; index: number }) {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [studio.logoUrl]);

  const imageSrc = studio.logoUrl && !logoFailed
    ? studio.logoUrl
    : fallbackPhotos[index % fallbackPhotos.length];

  return (
    <Link
      href={`/gloombook/${studio.slug}`}
      className="group flex h-[170px] w-[330px] shrink-0 snap-start overflow-hidden rounded-[15px] border border-[#e8e2d9] bg-[#fffdf9] p-[5px] text-left shadow-[0_8px_24px_-18px_rgba(46,38,28,0.45)] transition-shadow duration-300 hover:shadow-[0_14px_30px_-18px_rgba(46,38,28,0.38)] sm:h-[178px] sm:w-[360px]"
    >
      <div className="relative h-full w-[45%] shrink-0 overflow-hidden rounded-[11px] bg-[#eee8df]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt={studio.logoUrl && !logoFailed ? `${studio.businessName} logo` : ""}
          loading="lazy"
          onError={() => setLogoFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <span className="font-mono-tabular absolute left-2 top-2 rounded-md bg-white/90 px-2 py-1 text-[10px] font-bold text-[#30362f] shadow-sm">
          #{String(studio.rank).padStart(2, "0")}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-start justify-center px-3 py-2 sm:px-4">
        <h3 className="font-display-brief w-full truncate text-[15px] font-bold leading-tight text-[#171a18] sm:text-base">
          {studio.businessName}
        </h3>
        <p className="mt-1 line-clamp-3 text-[10.5px] leading-[1.35] text-[#5f635f] sm:text-[11px]">
          {studio.bio || "Explore this independent seller’s latest collection and featured finds."}
        </p>
        <div className="mt-1.5 flex w-full items-center gap-2 text-[9px] text-[#777a75]">
          <span className="font-mono-tabular">{studio.visits.toLocaleString("en-IN")} visits</span>
          {studio.reviewCount > 0 && <span className="inline-flex items-center gap-1"><FontAwesomeIcon icon={faStar} className="h-2.5 w-2.5 text-amber-500" />{studio.ratingAvg.toFixed(1)}</span>}
        </div>
        <span className="mt-2 inline-flex min-h-7 items-center rounded-full bg-[#171a18] px-3.5 text-[10px] font-semibold text-white transition-colors group-hover:bg-[#343b35]">
          Visit studio
        </span>
      </div>
    </Link>
  );
}

/** Horizontally scrollable studio cards in the compact photo-and-copy style. */
export function TopVisitedStudiosRow({
  periodLabel,
  isLastMonthData,
  studios,
}: {
  periodLabel: string;
  isLastMonthData: boolean;
  studios: TopVisitedStudioItem[];
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  if (!studios.length) return null;

  return (
    <section aria-labelledby="top-studios-shelf-heading" className="mt-10 border-t border-slate-200/80 pt-10 sm:mt-12 sm:pt-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
            {isLastMonthData ? `Monthly Studio Leaderboard · ${periodLabel}` : `Trending Studios · ${periodLabel}`}
          </p>
          <h2 id="top-studios-shelf-heading" className="font-display-brief mt-2 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
            The studios people are visiting.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500 sm:text-base">
            A live look at the storefronts building attention, trust, and repeat visits across India.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3 sm:pb-1">
          <span className="font-mono-tabular text-xs font-medium text-slate-400">TOP 10 · {periodLabel.toUpperCase()}</span>
          <div className="flex gap-1.5">
            <button type="button" aria-label="Scroll studios left" onClick={() => scrollerRef.current?.scrollBy({ left: -380, behavior: "smooth" })} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e8e2d9] bg-white text-[#30362f] shadow-sm transition hover:bg-[#f7f3ed] active:scale-95">
              <FontAwesomeIcon icon={faChevronLeft} className="h-3 w-3" />
            </button>
            <button type="button" aria-label="Scroll studios right" onClick={() => scrollerRef.current?.scrollBy({ left: 380, behavior: "smooth" })} className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e8e2d9] bg-white text-[#30362f] shadow-sm transition hover:bg-[#f7f3ed] active:scale-95">
              <FontAwesomeIcon icon={faChevronRight} className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative -mx-6 mt-7 sm:-mx-8">
        <div ref={scrollerRef} className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-8">
          {studios.map((studio, index) => <StudioCard key={studio.sellerId} studio={studio} index={index} />)}
        </div>
      </div>
    </section>
  );
}
