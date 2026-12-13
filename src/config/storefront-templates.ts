import { z } from "zod";

export const CORE_STOREFRONT_THEMES = [
  "PASTEL_CURIO",
  "WARM_EDITORIAL",
  "MINIMAL_STUDIO",
  "STREET_DROP",
  "TECH_MODULAR",
  "PERFORMANCE_PRO",
  "ATELIER_GALLERY",
  "PHYGITAL_LAB",
  "INDIE_ZINE",
] as const;

export const LEGACY_STOREFRONT_THEMES = [
  "APPLE_MINIMAL",
  "AMAZON_MARKET",
  "NIKE_EDITORIAL",
  "GLOOMBOOK_GALLERY",
  "NEON_MARKET",
] as const;

export const storefrontTemplateSchema = z.enum([
  ...CORE_STOREFRONT_THEMES,
  ...LEGACY_STOREFRONT_THEMES,
]);

export type CoreStorefrontTheme = (typeof CORE_STOREFRONT_THEMES)[number];
export type StorefrontTemplate = z.infer<typeof storefrontTemplateSchema>;

export interface StorefrontThemeStyles {
  page: string;
  header: string;
  brandMark: string;
  title: string;
  filterTrack: string;
  filterActive: string;
  filterIdle: string;
  section: string;
  sectionTitle: string;
  grid: string;
  card: string;
  image: string;
  wellPalette?: string[];
  details: string;
  ink: string;
  muted: string;
  actionButton: string;
  topBar: string;
  topBarText: string;
  surface: string;
  primaryCta: string;
  secondaryBtn: string;
  badge: string;
  footer: string;
}

export interface StorefrontTemplateOption {
  id: CoreStorefrontTheme;
  name: string;
  tagline: string;
  layoutBadge: string;
  description: string;
  previewImage: string;
  styles: StorefrontThemeStyles;
}

const LEGACY_THEME_MAP: Record<StorefrontTemplate, CoreStorefrontTheme> = {
  PASTEL_CURIO: "PASTEL_CURIO",
  WARM_EDITORIAL: "WARM_EDITORIAL",
  MINIMAL_STUDIO: "MINIMAL_STUDIO",
  STREET_DROP: "STREET_DROP",
  TECH_MODULAR: "TECH_MODULAR",
  PERFORMANCE_PRO: "PERFORMANCE_PRO",
  ATELIER_GALLERY: "ATELIER_GALLERY",
  PHYGITAL_LAB: "PHYGITAL_LAB",
  INDIE_ZINE: "INDIE_ZINE",
  APPLE_MINIMAL: "MINIMAL_STUDIO",
  AMAZON_MARKET: "PASTEL_CURIO",
  GLOOMBOOK_GALLERY: "WARM_EDITORIAL",
  NIKE_EDITORIAL: "STREET_DROP",
  NEON_MARKET: "STREET_DROP",
};

export function normalizeStorefrontTemplate(
  template?: StorefrontTemplate | null
): CoreStorefrontTheme {
  if (!template) return "MINIMAL_STUDIO";
  return LEGACY_THEME_MAP[template] ?? "MINIMAL_STUDIO";
}

/**
 * 7 Architecturally Distinct Storefront Themes.
 * Each theme changes layout structure (header, hero geometry, grid columns, card layout, typography, & palette).
 */
export const STOREFRONT_TEMPLATE_OPTIONS: StorefrontTemplateOption[] = [
  {
    id: "PASTEL_CURIO",
    name: "Pastel Curio",
    tagline: "Floating Pill · Pastel Bento",
    layoutBadge: "3-Tile Bento + Pastel Grid",
    description:
      "Floating pill navbar, 3-tile coral/mint/butter bento hero, soft sage pills, and rotating pastel card wells.",
    previewImage: "/images/themes/pastel-curio.webp",
    styles: {
      page: "bg-[#F4F7F4] text-[#18221D]",
      header:
        "rounded-full border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_10px_28px_-18px_rgba(15,23,42,0.2)] sm:px-5",
      brandMark: "rounded-full bg-[#6E8F7B] text-white",
      title: "font-display-brief font-extrabold tracking-tight text-[#18221D]",
      filterTrack: "flex-wrap gap-2 bg-transparent p-0",
      filterActive:
        "rounded-full border border-[#6E8F7B] bg-[#6E8F7B] text-white shadow-2xs",
      filterIdle:
        "rounded-full border border-slate-200/90 bg-white text-[#4C5C54] hover:border-[#6E8F7B]/50 hover:text-[#18221D]",
      section: "border-slate-200/80",
      sectionTitle: "font-display-brief text-[#18221D]",
      grid: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5",
      card: "rounded-[24px] border-white bg-white p-2.5 shadow-[0_14px_34px_-22px_rgba(24,34,29,0.22)] hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-20px_rgba(91,123,101,0.28)]",
      image: "rounded-[18px] bg-[#FAD4C8]",
      wellPalette: ["bg-[#FAD4C8]", "bg-[#D2E7DC]", "bg-[#FCECA8]"],
      details: "border-t-0 bg-transparent px-2 pt-3 pb-1",
      ink: "text-[#18221D]",
      muted: "text-[#5C6B63]",
      actionButton:
        "rounded-full bg-[#F8D8CE] px-3.5 text-[#3A221C] font-semibold hover:bg-[#F3C5B6]",
      topBar: "border-b border-slate-200/80 bg-white/95 backdrop-blur-md",
      topBarText: "text-[#18221D]",
      surface:
        "rounded-[24px] border border-white bg-white shadow-[0_14px_34px_-22px_rgba(24,34,29,0.2)]",
      primaryCta:
        "rounded-full bg-[#6E8F7B] font-semibold text-white shadow-sm hover:bg-[#5B7B67]",
      secondaryBtn:
        "rounded-full border border-[#D2E7DC] bg-white font-medium text-[#18221D] hover:bg-[#EDF5F0]",
      badge:
        "rounded-full border border-[#D2E7DC] bg-[#EDF5F0] font-medium text-[#183124]",
      footer: "border-slate-200/80 text-[#5C6B63]",
    },
  },
  {
    id: "WARM_EDITORIAL",
    name: "Maison Editorial",
    tagline: "Centered Serif · Luxury Lookbook",
    layoutBadge: "Centered Masthead + Full Banner",
    description:
      "Warm linen canvas, centered serif masthead, full-bleed split editorial hero, and underlined gallery links.",
    previewImage: "/images/themes/warm-editorial.webp",
    styles: {
      page: "bg-[#FAF6F0] text-[#241E18]",
      header: "border-b border-[#E6DDD0] pb-4",
      brandMark: "rounded-full bg-[#241E18] text-[#FAF6F0]",
      title: "font-serif font-semibold tracking-[0.04em] uppercase text-[#241E18]",
      filterTrack: "justify-center gap-5 border-b border-[#E6DDD0] bg-transparent pb-2",
      filterActive:
        "rounded-none border-b-2 border-[#241E18] bg-transparent font-semibold text-[#241E18]",
      filterIdle:
        "rounded-none border-b-2 border-transparent bg-transparent text-[#786D61] hover:text-[#241E18]",
      section: "border-[#E6DDD0]",
      sectionTitle: "font-serif tracking-tight text-[#241E18]",
      grid: "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6",
      card: "rounded-2xl border-[#E8DFD3] bg-white shadow-[0_14px_34px_-26px_rgba(74,58,42,0.32)] hover:border-[#B8A690]",
      image: "bg-[#EAE2D6]",
      details: "border-[#EFE8DD] bg-white px-4 py-3.5",
      ink: "text-[#241E18]",
      muted: "text-[#786D61]",
      actionButton:
        "rounded-none border-b border-[#241E18] bg-transparent px-0 text-[#241E18] font-medium hover:opacity-70",
      topBar: "border-b border-[#E6DDD0] bg-[#FAF6F0]/95 backdrop-blur-md",
      topBarText: "text-[#241E18]",
      surface:
        "rounded-2xl border border-[#E8DFD3] bg-white shadow-[0_14px_34px_-26px_rgba(74,58,42,0.3)]",
      primaryCta:
        "rounded-md bg-[#241E18] font-medium tracking-wide text-[#FAF6F0] hover:bg-[#3A3026]",
      secondaryBtn:
        "rounded-md border border-[#D8CEBE] bg-white font-medium text-[#241E18] hover:bg-[#F5EFE6]",
      badge:
        "rounded-full border border-[#E6DDD0] bg-[#F5EFE6] font-medium text-[#241E18]",
      footer: "border-[#E6DDD0] text-[#786D61]",
    },
  },
  {
    id: "MINIMAL_STUDIO",
    name: "Kinto Minimal",
    tagline: "Japanese Minimal · 4-Col Grid",
    layoutBadge: "60/40 Split Hero + 4-Col Grid",
    description:
      "Pure white canvas, 60/40 split stone hero, 4-column hairline catalog cards, and square + quick actions.",
    previewImage: "/images/themes/minimal-studio.webp",
    styles: {
      page: "bg-[#FFFFFF] text-[#111111]",
      header: "border-b border-[#E4E4E7] pb-3.5",
      brandMark: "rounded-md bg-[#111111] text-white",
      title: "font-display-brief font-semibold tracking-[0.08em] uppercase text-[#111111]",
      filterTrack: "gap-1.5 bg-transparent p-0",
      filterActive: "rounded-full bg-[#334155] text-white shadow-2xs",
      filterIdle: "rounded-full text-[#64748B] hover:bg-[#F4F4F5] hover:text-[#111111]",
      section: "border-[#E4E4E7]",
      sectionTitle: "text-xs font-semibold tracking-[0.14em] uppercase text-[#111111]",
      grid: "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5",
      card: "rounded-xl border-[#E5E5E5] bg-white p-2.5 hover:border-[#111111]/40",
      image: "rounded-lg bg-[#EFEEEB]",
      details: "border-t-0 bg-white px-1 pt-2.5 pb-1",
      ink: "text-[#111111]",
      muted: "text-[#71717A]",
      actionButton:
        "rounded-md border border-[#D4D4D8] bg-white text-[#111111] hover:border-[#111111] hover:bg-[#111111] hover:text-white",
      topBar: "border-b border-[#E5E5E5] bg-white/95 backdrop-blur-md",
      topBarText: "text-[#111111]",
      surface: "rounded-xl border border-[#E5E5E5] bg-white",
      primaryCta:
        "rounded-lg bg-[#111111] font-medium text-white hover:bg-[#27272A]",
      secondaryBtn:
        "rounded-lg border border-[#E4E4E7] bg-white font-medium text-[#111111] hover:bg-[#F4F4F5]",
      badge:
        "rounded-full border border-[#E4E4E7] bg-[#F6F5F1] font-medium text-[#111111]",
      footer: "border-[#E4E4E7] text-[#52525B]",
    },
  },
  {
    id: "STREET_DROP",
    name: "Street Drop",
    tagline: "Neo-Brutalist · Cobalt & Lime",
    layoutBadge: "Hard-Shadow Boxes + Full-Width CTA",
    description:
      "Thick 2px ink borders, hard offset shadows, electric cobalt drop banner, acid-lime tabs, and bold black CTA bars.",
    previewImage: "/images/themes/street-drop.webp",
    styles: {
      page: "bg-[#F8F7F2] text-[#111111]",
      header:
        "rounded-none border-2 border-[#111111] bg-white px-4 py-2.5 shadow-[4px_4px_0_#111111]",
      brandMark:
        "rounded-none border-2 border-[#111111] bg-[#B6F500] text-[#111111]",
      title: "font-display-brief font-black uppercase tracking-tight text-[#111111]",
      filterTrack:
        "rounded-none border-2 border-[#111111] bg-white p-0 shadow-[3px_3px_0_#111111] divide-x-2 divide-[#111111]",
      filterActive:
        "rounded-none bg-[#B6F500] font-extrabold uppercase tracking-wide text-[#111111]",
      filterIdle:
        "rounded-none bg-white font-bold uppercase tracking-wide text-[#111111] hover:bg-[#F3F4F6]",
      section: "border-[#111111]",
      sectionTitle:
        "font-display-brief font-black uppercase tracking-tight text-[#111111]",
      grid: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5",
      card: "rounded-none border-2 border-[#111111] bg-white shadow-[5px_5px_0_#111111] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_#111111]",
      image: "bg-[#F5D6B0]",
      wellPalette: ["bg-[#F5D6B0]", "bg-[#D6E8FF]", "bg-[#E8F7C0]"],
      details: "border-t-2 border-[#111111] bg-white p-3.5",
      ink: "text-[#111111]",
      muted: "text-[#3F3F46]",
      actionButton:
        "rounded-none bg-[#111111] font-extrabold uppercase tracking-wider text-white hover:bg-[#0B4FFF]",
      topBar: "border-b-2 border-[#111111] bg-white",
      topBarText: "text-[#111111]",
      surface:
        "rounded-none border-2 border-[#111111] bg-white shadow-[5px_5px_0_#111111]",
      primaryCta:
        "rounded-none border-2 border-[#111111] bg-[#0B4FFF] font-black uppercase tracking-wider text-white shadow-[4px_4px_0_#111111] hover:bg-[#111111]",
      secondaryBtn:
        "rounded-none border-2 border-[#111111] bg-[#B6F500] font-extrabold uppercase tracking-wide text-[#111111] shadow-[2px_2px_0_#111111] hover:bg-[#FFD400]",
      badge:
        "rounded-none border-2 border-[#111111] bg-[#B6F500] font-extrabold uppercase text-[#111111]",
      footer: "border-[#111111]/25 text-[#3F3F46]",
    },
  },
  {
    id: "TECH_MODULAR",
    name: "Aura Modular",
    tagline: "Swiss Hardware · Orange Accent",
    layoutBadge: "Blueprint Grid + Spec-Chip Cards",
    description:
      "Architectural blueprint grid canvas, 50/50 split flagship card, inline spec chips, and vivid orange Buy CTAs.",
    previewImage: "/images/themes/tech-modular.webp",
    styles: {
      page: "bg-[#F4F6F9] text-[#0F172A] [background-image:linear-gradient(to_right,rgba(15,23,42,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.045)_1px,transparent_1px)] [background-size:72px_72px]",
      header:
        "rounded-none border-b border-slate-200/90 bg-white/95 px-4 py-3 backdrop-blur-md",
      brandMark: "rounded-lg bg-[#0F172A] text-white",
      title: "font-display-brief font-bold tracking-[0.06em] uppercase text-[#0F172A]",
      filterTrack: "flex-wrap gap-1.5 bg-transparent p-0",
      filterActive:
        "rounded-full border border-slate-300 bg-slate-200/90 font-semibold text-[#0F172A]",
      filterIdle:
        "rounded-full border border-slate-200 bg-white text-[#475569] hover:border-slate-300 hover:text-[#0F172A]",
      section: "border-slate-200/90",
      sectionTitle: "font-display-brief font-bold tracking-tight text-[#0F172A]",
      grid: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5",
      card: "rounded-2xl border-slate-200/90 bg-white p-3 shadow-[0_10px_28px_-22px_rgba(15,23,42,0.2)] hover:border-slate-300 hover:shadow-md",
      image: "rounded-xl bg-[#EEF1F5]",
      details: "border-t-0 bg-white px-1 pt-3 pb-1",
      ink: "text-[#0F172A]",
      muted: "text-[#64748B]",
      actionButton:
        "rounded-lg bg-[#FF4D00] px-4 font-semibold text-white hover:bg-[#E04300]",
      topBar: "border-b border-slate-200/90 bg-white/95 backdrop-blur-md",
      topBarText: "text-[#0F172A]",
      surface:
        "rounded-2xl border border-slate-200/90 bg-white shadow-[0_10px_28px_-22px_rgba(15,23,42,0.2)]",
      primaryCta:
        "rounded-xl bg-[#FF4D00] font-semibold text-white shadow-sm hover:bg-[#E04300]",
      secondaryBtn:
        "rounded-xl border border-slate-200 bg-white font-medium text-[#0F172A] hover:bg-slate-50",
      badge:
        "rounded-full border border-slate-200 bg-[#EEF1F5] font-medium text-[#0F172A]",
      footer: "border-slate-200/90 text-[#475569]",
    },
  },
  {
    id: "PERFORMANCE_PRO",
    name: "Apex Pro",
    tagline: "Dark Sidebar · Horizontal Cards",
    layoutBadge: "Dark Left Rail + 2-Col Split Cards",
    description:
      "Persistent dark navy sidebar navigation, high-contrast split performance hero, and 2-column horizontal product cards.",
    previewImage: "/images/themes/performance-pro.webp",
    styles: {
      page: "bg-[#F8FAFC] text-[#0F172A]",
      header:
        "rounded-2xl bg-[#0F172A] px-4 py-3 text-white shadow-sm",
      brandMark: "rounded-lg bg-[#E11D48] text-white",
      title: "font-display-brief font-extrabold tracking-wide uppercase text-white",
      filterTrack: "rounded-xl bg-[#E2E8F0]/80 p-1",
      filterActive: "rounded-lg bg-white font-semibold text-[#0F172A] shadow-2xs",
      filterIdle: "rounded-lg text-[#475569] hover:text-[#0F172A]",
      section: "border-slate-200",
      sectionTitle: "font-display-brief font-bold tracking-tight text-[#0F172A]",
      grid: "grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-5",
      card: "rounded-2xl border-slate-200/90 bg-white shadow-[0_10px_28px_-22px_rgba(15,23,42,0.2)] hover:border-[#E11D48]/50",
      image: "bg-[#F1F5F9]",
      details: "border-t-0 bg-white p-4",
      ink: "text-[#0F172A]",
      muted: "text-[#475569]",
      actionButton:
        "rounded-xl bg-[#E11D48] font-semibold text-white hover:bg-[#BE123C]",
      topBar: "border-b border-slate-800 bg-[#0F172A] text-white",
      topBarText: "text-white",
      surface:
        "rounded-2xl border border-slate-200/90 bg-white shadow-[0_12px_30px_-22px_rgba(15,23,42,0.25)]",
      primaryCta:
        "rounded-xl bg-[#E11D48] font-bold text-white shadow-sm hover:bg-[#BE123C]",
      secondaryBtn:
        "rounded-xl border border-slate-300 bg-white font-semibold text-[#0F172A] hover:bg-slate-50",
      badge:
        "rounded-full border border-slate-200 bg-[#F1F5F9] font-semibold text-[#0F172A]",
      footer: "border-slate-200 text-[#475569]",
    },
  },
  {
    id: "ATELIER_GALLERY",
    name: "Atelier Luma",
    tagline: "Architectural · Glass Over Hero",
    layoutBadge: "Glass Nav on Hero + Curated Editions",
    description:
      "Warm travertine stone canvas, translucent glass bar over a dramatic architectural hero, and curated serif gallery cards.",
    previewImage: "/images/themes/atelier-gallery.webp",
    styles: {
      page: "bg-[#F3EFE8] text-[#26211B]",
      header:
        "rounded-full border border-white/50 bg-white/75 px-4 py-2.5 shadow-sm backdrop-blur-md",
      brandMark: "rounded-full bg-[#B58E4C] text-white",
      title: "font-serif font-normal tracking-[0.12em] uppercase text-[#26211B]",
      filterTrack: "flex-wrap gap-2 bg-transparent p-0",
      filterActive:
        "rounded-full border border-[#26211B]/25 bg-[#E8E2D7] font-medium text-[#26211B]",
      filterIdle:
        "rounded-full border border-[#DDD5C7] bg-white/70 text-[#6B6257] hover:border-[#26211B]/30 hover:text-[#26211B]",
      section: "border-[#E3DBD0]",
      sectionTitle: "font-serif text-[#26211B]",
      grid: "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6",
      card: "rounded-2xl border-[#E3DBD0] bg-[#FAF8F4] p-2.5 hover:border-[#B58E4C]/70",
      image: "rounded-xl bg-[#E7E0D4]",
      details: "border-t-0 bg-transparent px-1.5 pt-3 pb-1",
      ink: "text-[#26211B]",
      muted: "text-[#7A7064]",
      actionButton:
        "rounded-full border border-[#D4CBB9] bg-white px-3 text-[#26211B] hover:border-[#26211B]",
      topBar: "border-b border-[#E3DBD0] bg-[#F3EFE8]/95 backdrop-blur-md",
      topBarText: "text-[#26211B]",
      surface: "rounded-2xl border border-[#E3DBD0] bg-[#FAF8F4]",
      primaryCta:
        "rounded-full bg-[#B58E4C] font-medium tracking-wide text-white shadow-sm hover:bg-[#9E7A3E]",
      secondaryBtn:
        "rounded-full border border-[#D4CBB9] bg-white font-medium text-[#26211B] hover:border-[#26211B]",
      badge:
        "rounded-full border border-[#DDD5C7] bg-white/80 font-medium text-[#26211B]",
      footer: "border-[#E3DBD0] text-[#7A7064]",
    },
  },
  {
    id: "PHYGITAL_LAB",
    name: "Phygital Lab",
    tagline: "Iridescent Drop · Chrome & Amber",
    layoutBadge: "Showcase Hero + 4-Col Drop Cards",
    description:
      "Warm-peach to ice-blue iridescent studio canvas, floating drop radar hero, amber CTA, and sleek collectible cards.",
    previewImage: "/images/themes/phygital-lab.webp",
    styles: {
      page: "bg-gradient-to-br from-[#FBF4EA] via-[#F7F8FA] to-[#EBF3FB] text-[#111827]",
      header:
        "rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-2.5 shadow-2xs backdrop-blur-md",
      brandMark:
        "rounded-md border border-slate-300 bg-[#F1F5F9] font-mono text-[#0F172A]",
      title: "font-display-brief font-extrabold tracking-wide uppercase text-[#111827]",
      filterTrack: "flex-wrap gap-1.5 bg-transparent p-0",
      filterActive:
        "rounded-full border border-[#F59E0B]/50 bg-[#FEF3C7] font-semibold text-[#92400E]",
      filterIdle:
        "rounded-full border border-slate-200/90 bg-white/85 text-[#475569] hover:border-slate-300 hover:text-[#111827]",
      section: "border-slate-200/80",
      sectionTitle:
        "font-display-brief font-extrabold tracking-tight uppercase text-[#111827]",
      grid: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4",
      card: "rounded-2xl border-slate-200/80 bg-white/95 p-2.5 shadow-[0_12px_30px_-22px_rgba(15,23,42,0.18)] hover:-translate-y-0.5 hover:border-amber-300/80",
      image: "rounded-xl bg-[#F5F2EC]",
      wellPalette: ["bg-[#F6EFE6]", "bg-[#F3F6FA]", "bg-[#F8F5EE]", "bg-[#F4F5F7]"],
      details: "border-t-0 bg-transparent px-1.5 pt-3 pb-1",
      ink: "text-[#111827]",
      muted: "text-[#64748B]",
      actionButton:
        "rounded-full border border-slate-200 bg-[#F8FAFC] px-3 text-[10px] font-bold uppercase tracking-wide text-[#111827] hover:border-[#F59E0B] hover:bg-[#FEF3C7]",
      topBar: "border-b border-slate-200/80 bg-white/85 backdrop-blur-md",
      topBarText: "text-[#111827]",
      surface:
        "rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_14px_34px_-24px_rgba(15,23,42,0.2)] backdrop-blur-xs",
      primaryCta:
        "rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] font-bold uppercase tracking-wide text-[#111827] shadow-sm hover:from-[#F59E0B] hover:to-[#D97706]",
      secondaryBtn:
        "rounded-xl border border-slate-200 bg-white font-semibold text-[#111827] hover:bg-slate-50",
      badge:
        "rounded-full border border-sky-200/90 bg-sky-50 font-semibold uppercase text-sky-900",
      footer: "border-slate-200/80 text-[#475569]",
    },
  },
  {
    id: "INDIE_ZINE",
    name: "Indie Zine",
    tagline: "Comic Ticker · Color-Pop Drops",
    layoutBadge: "Ticker Tape + Multi-Color Zine Cards",
    description:
      "Halftone zine paper, live black ticker strip, lime & sky outlined hero, and vivid multi-color comic drop cards.",
    previewImage: "/images/themes/indie-zine.webp",
    styles: {
      page: "bg-[#FBF8F1] text-[#111111] [background-image:radial-gradient(rgba(17,17,17,0.06)_1px,transparent_1px)] [background-size:18px_18px]",
      header:
        "rounded-xl border-2 border-[#111111] bg-white px-4 py-2.5 shadow-[3px_3px_0_#111111]",
      brandMark:
        "rounded-lg border-2 border-[#111111] bg-[#D4FF2A] text-[#111111]",
      title: "font-display-brief font-black uppercase tracking-tight text-[#111111]",
      filterTrack: "flex-wrap gap-2 bg-transparent p-0",
      filterActive:
        "rounded-lg border-2 border-[#111111] bg-[#FFE135] font-black uppercase tracking-wide text-[#111111] shadow-[2px_2px_0_#111111]",
      filterIdle:
        "rounded-lg border-2 border-[#111111] bg-white font-bold uppercase tracking-wide text-[#111111] hover:bg-[#F5F2EB]",
      section: "border-[#111111]",
      sectionTitle:
        "font-display-brief font-black uppercase tracking-tight text-[#111111]",
      grid: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4",
      card: "rounded-2xl border-2 border-[#111111] bg-white shadow-[4px_4px_0_#111111] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#111111]",
      image: "bg-white",
      details: "border-t-2 border-[#111111] p-3",
      ink: "text-[#111111]",
      muted: "text-[#3F3F46]",
      actionButton:
        "rounded-lg border-2 border-[#111111] bg-white px-2.5 font-black uppercase tracking-wide text-[#111111] hover:bg-[#FFE135]",
      topBar: "border-b-2 border-[#111111] bg-white",
      topBarText: "text-[#111111]",
      surface:
        "rounded-2xl border-2 border-[#111111] bg-white shadow-[4px_4px_0_#111111]",
      primaryCta:
        "rounded-xl border-2 border-[#111111] bg-[#FFE135] font-black uppercase tracking-wide text-[#111111] shadow-[3px_3px_0_#111111] hover:bg-[#D4FF2A]",
      secondaryBtn:
        "rounded-xl border-2 border-[#111111] bg-white font-bold text-[#111111] shadow-[2px_2px_0_#111111] hover:bg-[#F5F2EB]",
      badge:
        "rounded-full border-2 border-[#111111] bg-[#F9A8D4] font-black uppercase text-[#111111]",
      footer: "border-[#111111]/25 text-[#3F3F46]",
    },
  },
];

const OPTION_BY_CORE_ID = new Map<CoreStorefrontTheme, StorefrontTemplateOption>(
  STOREFRONT_TEMPLATE_OPTIONS.map((item) => [item.id, item])
);

export const STOREFRONT_TEMPLATE_STYLES: Record<
  StorefrontTemplate,
  StorefrontThemeStyles
> = {
  PASTEL_CURIO: OPTION_BY_CORE_ID.get("PASTEL_CURIO")!.styles,
  WARM_EDITORIAL: OPTION_BY_CORE_ID.get("WARM_EDITORIAL")!.styles,
  MINIMAL_STUDIO: OPTION_BY_CORE_ID.get("MINIMAL_STUDIO")!.styles,
  STREET_DROP: OPTION_BY_CORE_ID.get("STREET_DROP")!.styles,
  TECH_MODULAR: OPTION_BY_CORE_ID.get("TECH_MODULAR")!.styles,
  PERFORMANCE_PRO: OPTION_BY_CORE_ID.get("PERFORMANCE_PRO")!.styles,
  ATELIER_GALLERY: OPTION_BY_CORE_ID.get("ATELIER_GALLERY")!.styles,
  PHYGITAL_LAB: OPTION_BY_CORE_ID.get("PHYGITAL_LAB")!.styles,
  INDIE_ZINE: OPTION_BY_CORE_ID.get("INDIE_ZINE")!.styles,
  APPLE_MINIMAL: OPTION_BY_CORE_ID.get("MINIMAL_STUDIO")!.styles,
  AMAZON_MARKET: OPTION_BY_CORE_ID.get("PASTEL_CURIO")!.styles,
  GLOOMBOOK_GALLERY: OPTION_BY_CORE_ID.get("WARM_EDITORIAL")!.styles,
  NIKE_EDITORIAL: OPTION_BY_CORE_ID.get("STREET_DROP")!.styles,
  NEON_MARKET: OPTION_BY_CORE_ID.get("STREET_DROP")!.styles,
};

export function getStorefrontTemplate(
  template?: StorefrontTemplate | null
): StorefrontTemplateOption {
  const normalized = normalizeStorefrontTemplate(template);
  return (
    OPTION_BY_CORE_ID.get(normalized) ?? STOREFRONT_TEMPLATE_OPTIONS[0]!
  );
}
