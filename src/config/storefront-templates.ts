import { z } from "zod";

export const CORE_STOREFRONT_THEMES = [
  "MINIMAL_STUDIO",
  "PASTEL_CURIO",
  "WARM_EDITORIAL",
  "STREET_DROP",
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
  card: string;
  image: string;
  details: string;
  ink: string;
  muted: string;
  actionButton: string;
  footer: string;
}

export interface StorefrontThemePreviewTokens {
  canvasBg: string;
  headerBg: string;
  headerBorder: string;
  brandBg: string;
  brandText: string;
  pillBg: string;
  pillText: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  cardRadius: string;
  imageWellBg: string;
  ctaBg: string;
  ctaText: string;
  serifTitle?: boolean;
  uppercaseTitle?: boolean;
}

export interface StorefrontTemplateOption {
  id: CoreStorefrontTheme;
  name: string;
  tagline: string;
  description: string;
  styles: StorefrontThemeStyles;
  preview: StorefrontThemePreviewTokens;
}

const LEGACY_THEME_MAP: Record<StorefrontTemplate, CoreStorefrontTheme> = {
  MINIMAL_STUDIO: "MINIMAL_STUDIO",
  PASTEL_CURIO: "PASTEL_CURIO",
  WARM_EDITORIAL: "WARM_EDITORIAL",
  STREET_DROP: "STREET_DROP",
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
 * Extensible Storefront Theme Registry.
 * Add new themes here (`CORE_STOREFRONT_THEMES` + one entry below) to extend anytime.
 */
export const STOREFRONT_TEMPLATE_OPTIONS: StorefrontTemplateOption[] = [
  {
    id: "MINIMAL_STUDIO",
    name: "Minimal Studio",
    tagline: "Crisp & Balanced",
    description:
      "Pure white canvas, fine 1px hairline borders, and matte neutral product wells.",
    styles: {
      page: "bg-[#FFFFFF] text-[#111111]",
      header: "border-b border-[#E4E4E7] pb-3.5",
      brandMark: "rounded-full bg-[#111111] text-white",
      title: "font-display-brief text-[#111111] tracking-[-0.02em]",
      filterTrack: "rounded-xl bg-[#F4F4F5] p-1",
      filterActive: "bg-white text-[#111111] shadow-2xs",
      filterIdle: "text-[#52525B] hover:text-[#111111]",
      section: "border-[#E4E4E7]",
      sectionTitle: "font-display-brief text-[#111111]",
      card: "rounded-2xl border-[#E4E4E7] bg-white hover:border-[#111111]/40 hover:shadow-sm",
      image: "bg-[#F5F5F4]",
      details: "border-[#E4E4E7] bg-white",
      ink: "text-[#111111]",
      muted: "text-[#52525B]",
      actionButton:
        "rounded-full border border-[#E4E4E7] bg-white text-[#111111] hover:bg-[#F4F4F5]",
      footer: "border-[#E4E4E7] text-[#52525B]",
    },
    preview: {
      canvasBg: "#FFFFFF",
      headerBg: "#FFFFFF",
      headerBorder: "#E4E4E7",
      brandBg: "#111111",
      brandText: "#FFFFFF",
      pillBg: "#111111",
      pillText: "#FFFFFF",
      cardBg: "#FFFFFF",
      cardBorder: "#E4E4E7",
      cardShadow: "none",
      cardRadius: "10px",
      imageWellBg: "#F5F5F4",
      ctaBg: "#FFFFFF",
      ctaText: "#111111",
    },
  },
  {
    id: "PASTEL_CURIO",
    name: "Pastel Curio",
    tagline: "Airy & Approachable",
    description:
      "Floating rounded header bar, soft sage pill filters, and gentle bento product cards.",
    styles: {
      page: "bg-[#F8FAFB] text-[#18221D]",
      header:
        "rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.18)]",
      brandMark: "rounded-xl bg-[#5B7B65] text-white",
      title: "font-display-brief text-[#18221D] tracking-[-0.02em]",
      filterTrack: "rounded-full bg-[#EEF2EF] p-1",
      filterActive: "rounded-full bg-[#5B7B65] text-white shadow-2xs",
      filterIdle: "rounded-full text-[#4C5C54] hover:text-[#18221D]",
      section: "border-slate-200/80",
      sectionTitle: "font-display-brief text-[#18221D]",
      card: "rounded-[20px] border-slate-200/80 bg-white shadow-[0_12px_30px_-24px_rgba(24,34,29,0.28)] hover:border-[#8AA793] hover:shadow-[0_18px_36px_-22px_rgba(91,123,101,0.28)]",
      image: "bg-[#F1F5F2]",
      details: "border-slate-100 bg-white",
      ink: "text-[#18221D]",
      muted: "text-[#5C6B63]",
      actionButton:
        "rounded-full border border-[#D4E2D8] bg-[#E8F1EB] text-[#1F3A2A] hover:bg-[#DAE9DF]",
      footer: "border-slate-200/80 text-[#5C6B63]",
    },
    preview: {
      canvasBg: "#F8FAFB",
      headerBg: "#FFFFFF",
      headerBorder: "#E2E8F0",
      brandBg: "#5B7B65",
      brandText: "#FFFFFF",
      pillBg: "#5B7B65",
      pillText: "#FFFFFF",
      cardBg: "#FFFFFF",
      cardBorder: "#E2E8F0",
      cardShadow: "0 4px 10px -6px rgba(15,23,42,0.12)",
      cardRadius: "12px",
      imageWellBg: "#EDF3EF",
      ctaBg: "#E6EFE9",
      ctaText: "#1F3A2A",
    },
  },
  {
    id: "WARM_EDITORIAL",
    name: "Warm Atelier",
    tagline: "Editorial & Craft",
    description:
      "Warm parchment canvas, refined serif typography, and calm gallery-grade cards.",
    styles: {
      page: "bg-[#FBF8F3] text-[#241E18]",
      header: "border-b border-[#E7DFD3] pb-3.5",
      brandMark: "rounded-full bg-[#241E18] text-[#FBF8F3]",
      title: "font-serif font-semibold tracking-tight text-[#241E18]",
      filterTrack: "rounded-full border border-[#E7DFD3] bg-[#F5EFE6] p-1",
      filterActive: "rounded-full bg-white text-[#241E18] shadow-2xs",
      filterIdle: "rounded-full text-[#70655A] hover:text-[#241E18]",
      section: "border-[#E7DFD3]",
      sectionTitle: "font-serif text-[#241E18]",
      card: "rounded-2xl border-[#E7DFD3] bg-white shadow-[0_14px_34px_-26px_rgba(74,58,42,0.38)] hover:border-[#B8A690]",
      image: "bg-[#F2ECE2]",
      details: "border-[#EFE8DD] bg-white",
      ink: "text-[#241E18]",
      muted: "text-[#70655A]",
      actionButton:
        "rounded-full border border-[#D8CEBE] bg-white text-[#241E18] hover:bg-[#F5EFE6]",
      footer: "border-[#E7DFD3] text-[#70655A]",
    },
    preview: {
      canvasBg: "#FBF8F3",
      headerBg: "#FBF8F3",
      headerBorder: "#E7DFD3",
      brandBg: "#241E18",
      brandText: "#FBF8F3",
      pillBg: "#241E18",
      pillText: "#FBF8F3",
      cardBg: "#FFFFFF",
      cardBorder: "#E7DFD3",
      cardShadow: "0 4px 12px -8px rgba(74,58,42,0.25)",
      cardRadius: "10px",
      imageWellBg: "#F2ECE2",
      ctaBg: "#F5EFE6",
      ctaText: "#241E18",
      serifTitle: true,
    },
  },
  {
    id: "STREET_DROP",
    name: "Street Drop",
    tagline: "Bold & High-Contrast",
    description:
      "Crushed off-white surface, crisp 2px ink borders, offset card shadows, and drop energy.",
    styles: {
      page: "bg-[#F7F6F0] text-[#111111]",
      header:
        "rounded-xl border-2 border-[#111111] bg-white px-4 py-2.5 shadow-[3px_3px_0_#111111]",
      brandMark:
        "rounded-lg border-2 border-[#111111] bg-[#A3E635] text-[#111111]",
      title: "font-display-brief font-extrabold uppercase tracking-tight text-[#111111]",
      filterTrack:
        "rounded-lg border-2 border-[#111111] bg-white p-1 shadow-[2px_2px_0_#111111]",
      filterActive: "rounded-md bg-[#A3E635] font-bold text-[#111111] border border-[#111111]",
      filterIdle: "rounded-md font-semibold text-[#111111] hover:bg-slate-100",
      section: "border-[#111111]",
      sectionTitle:
        "font-display-brief font-extrabold uppercase tracking-tight text-[#111111]",
      card: "rounded-none border-2 border-[#111111] bg-white shadow-[4px_4px_0_#111111] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#111111]",
      image: "bg-[#F2ECE1]",
      details: "border-t-2 border-[#111111] bg-white",
      ink: "text-[#111111]",
      muted: "text-[#3F3F46]",
      actionButton:
        "rounded-lg border-2 border-[#111111] bg-[#A3E635] font-bold text-[#111111] hover:bg-[#BEF264]",
      footer: "border-[#111111]/20 text-[#3F3F46]",
    },
    preview: {
      canvasBg: "#F7F6F0",
      headerBg: "#FFFFFF",
      headerBorder: "#111111",
      brandBg: "#A3E635",
      brandText: "#111111",
      pillBg: "#A3E635",
      pillText: "#111111",
      cardBg: "#FFFFFF",
      cardBorder: "#111111",
      cardShadow: "3px 3px 0 #111111",
      cardRadius: "0px",
      imageWellBg: "#F2ECE1",
      ctaBg: "#111111",
      ctaText: "#FFFFFF",
      uppercaseTitle: true,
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
  MINIMAL_STUDIO: OPTION_BY_CORE_ID.get("MINIMAL_STUDIO")!.styles,
  PASTEL_CURIO: OPTION_BY_CORE_ID.get("PASTEL_CURIO")!.styles,
  WARM_EDITORIAL: OPTION_BY_CORE_ID.get("WARM_EDITORIAL")!.styles,
  STREET_DROP: OPTION_BY_CORE_ID.get("STREET_DROP")!.styles,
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
