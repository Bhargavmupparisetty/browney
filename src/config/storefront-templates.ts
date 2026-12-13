import { z } from "zod";

export const storefrontTemplateSchema = z.enum([
  "APPLE_MINIMAL",
  "AMAZON_MARKET",
  "NIKE_EDITORIAL",
  "GLOOMBOOK_GALLERY",
  "NEON_MARKET",
]);

export type StorefrontTemplate = z.infer<typeof storefrontTemplateSchema>;

export interface StorefrontTemplateOption {
  id: StorefrontTemplate;
  name: string;
  description: string;
  mood: string;
  previewClass: string;
  previewImage: string;
}

export const STOREFRONT_TEMPLATE_OPTIONS: StorefrontTemplateOption[] = [
  {
    id: "APPLE_MINIMAL",
    name: "Apple Minimal",
    description: "Quiet, spacious, product-first design with refined typography.",
    mood: "Clean and premium",
    previewClass: "bg-white text-slate-900 border-slate-200",
    previewImage: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "AMAZON_MARKET",
    name: "Amazon Market",
    description: "Dense catalog browsing with practical filters and high product visibility.",
    mood: "Fast and familiar",
    previewClass: "bg-[#f3f4f6] text-slate-900 border-slate-300",
    previewImage: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "NIKE_EDITORIAL",
    name: "Nike Editorial",
    description: "Bold dark presentation with strong type and campaign-style product cards.",
    mood: "Bold and directional",
    previewClass: "bg-[#111111] text-white border-[#333333]",
    previewImage: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "GLOOMBOOK_GALLERY",
    name: "Gloombook Gallery",
    description: "A calm editorial gallery built for independent creators and craft brands.",
    mood: "Warm and considered",
    previewClass: "bg-[#fbfaf8] text-[#172033] border-[#e7e1d8]",
    previewImage: "https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "NEON_MARKET",
    name: "Neon Market",
    description: "A high-energy custom layout with dark surfaces and electric accents.",
    mood: "Expressive and modern",
    previewClass: "bg-[#10152b] text-white border-[#29345c]",
    previewImage: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80",
  },
];

export const STOREFRONT_TEMPLATE_STYLES: Record<
  StorefrontTemplate,
  {
    page: string;
    header: string;
    brandMark: string;
    title: string;
    section: string;
    sectionTitle: string;
    card: string;
    image: string;
    details: string;
    ink: string;
    muted: string;
    footer: string;
  }
> = {
  APPLE_MINIMAL: {
    page: "bg-white text-[#111111]",
    header: "border-slate-200/80 bg-white",
    brandMark: "rounded-full bg-[#111111] text-white",
    title: "font-display-brief text-[#111111] tracking-[-0.035em]",
    section: "border-slate-200/80",
    sectionTitle: "font-display-brief text-[#111111]",
    card: "rounded-[22px] border-slate-200/90 bg-white shadow-[0_16px_42px_-34px_rgba(15,23,42,0.6)] hover:border-slate-400 hover:shadow-[0_22px_48px_-30px_rgba(15,23,42,0.3)]",
    image: "bg-[#f7f7f5]",
    details: "border-slate-200/80 bg-white",
    ink: "text-[#111111]",
    muted: "text-[#52525B]",
    footer: "border-slate-200/80 text-[#64748B]",
  },
  AMAZON_MARKET: {
    page: "bg-[#f3f4f6] text-[#111827]",
    header: "border-slate-300 bg-white",
    brandMark: "rounded-lg bg-[#111827] text-white",
    title: "font-display-brief text-[#111827]",
    section: "border-slate-300",
    sectionTitle: "font-display-brief text-[#111827]",
    card: "rounded-[10px] border-slate-300 bg-white shadow-sm hover:border-[#f59e0b] hover:shadow-md",
    image: "bg-white",
    details: "border-slate-200 bg-white",
    ink: "text-[#111827]",
    muted: "text-[#4b5563]",
    footer: "border-slate-300 text-[#4b5563]",
  },
  NIKE_EDITORIAL: {
    page: "bg-[#0b0b0b] text-white",
    header: "border-white/15 bg-[#0b0b0b]",
    brandMark: "rounded-full bg-white text-[#111111]",
    title: "font-display-brief text-white tracking-[-0.04em] uppercase",
    section: "border-white/15",
    sectionTitle: "font-display-brief text-white uppercase tracking-[0.06em]",
    card: "rounded-none border-white/15 bg-[#151515] shadow-none hover:border-white/60 hover:bg-[#1c1c1c]",
    image: "bg-[#202020]",
    details: "border-white/10 bg-[#151515]",
    ink: "text-white",
    muted: "text-white/60",
    footer: "border-white/15 text-white/60",
  },
  GLOOMBOOK_GALLERY: {
    page: "bg-[#fbfaf8] text-[#172033]",
    header: "border-[#e7e1d8] bg-[#fbfaf8]",
    brandMark: "rounded-lg bg-[#172033] text-white",
    title: "font-display-brief text-[#172033]",
    section: "border-[#e7e1d8]",
    sectionTitle: "font-display-brief text-[#172033]",
    card: "rounded-[18px] border-[#e7e1d8] bg-white shadow-[0_16px_36px_-30px_rgba(91,63,43,0.55)] hover:border-[#b7a58e] hover:shadow-[0_20px_42px_-28px_rgba(91,63,43,0.35)]",
    image: "bg-[#f2eee8]",
    details: "border-[#eee8df] bg-white",
    ink: "text-[#172033]",
    muted: "text-[#756d66]",
    footer: "border-[#e7e1d8] text-[#756d66]",
  },
  NEON_MARKET: {
    page: "bg-[#0e1328] text-white",
    header: "border-[#2a3764] bg-[#0e1328]",
    brandMark: "rounded-xl bg-[#a3ff12] text-[#10152b]",
    title: "font-display-brief text-white tracking-[-0.035em]",
    section: "border-[#2a3764]",
    sectionTitle: "font-display-brief text-white",
    card: "rounded-[20px] border-[#29345c] bg-[#151d3a] shadow-[0_18px_46px_-30px_rgba(0,0,0,0.8)] hover:border-[#a3ff12] hover:shadow-[0_18px_46px_-26px_rgba(163,255,18,0.25)]",
    image: "bg-[#1c2750]",
    details: "border-[#29345c] bg-[#151d3a]",
    ink: "text-white",
    muted: "text-[#aab5d6]",
    footer: "border-[#2a3764] text-[#aab5d6]",
  },
};

export function getStorefrontTemplate(
  template?: StorefrontTemplate | null
): StorefrontTemplateOption {
  return (
    STOREFRONT_TEMPLATE_OPTIONS.find((option) => option.id === template) ||
    STOREFRONT_TEMPLATE_OPTIONS[3]!
  );
}
