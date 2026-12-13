"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, QrCode } from "lucide-react";

interface StorefrontQrCardProps {
  slug: string;
  businessName: string;
  logoUrl?: string;
  compact?: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function StorefrontQrCard({
  slug,
  businessName,
  logoUrl,
  compact = false,
}: StorefrontQrCardProps) {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [overlayLogo, setOverlayLogo] = useState(false);
  const [origin, setOrigin] = useState(
    (process.env.NEXT_PUBLIC_APP_URL || "https://gloombook.com").replace(/\/$/, "")
  );

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const cleanSlug = slug.trim().toLowerCase();
  const storefrontUrl = cleanSlug ? `${origin}/gloombook/${cleanSlug}` : "";

  useEffect(() => {
    if (!storefrontUrl) {
      setQrDataUrl("");
      setOverlayLogo(false);
      return;
    }

    let cancelled = false;

    async function renderQr() {
      const offscreen = document.createElement("canvas");
      await QRCode.toCanvas(offscreen, storefrontUrl, {
        width: 512,
        margin: 2,
        errorCorrectionLevel: "H",
        color: {
          dark: "#0F172A",
          light: "#FFFFFF",
        },
      });

      if (cancelled) return;
      const baseDataUrl = offscreen.toDataURL("image/png");

      if (!logoUrl) {
        setOverlayLogo(false);
        setQrDataUrl(baseDataUrl);
        return;
      }

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (cancelled) return;
        const ctx = offscreen.getContext("2d");
        if (!ctx) {
          setOverlayLogo(true);
          setQrDataUrl(baseDataUrl);
          return;
        }
        const badgeSize = Math.round(offscreen.width * 0.24);
        const pad = Math.round(badgeSize * 0.12);
        const bx = Math.round((offscreen.width - badgeSize) / 2);
        const by = Math.round((offscreen.height - badgeSize) / 2);

        ctx.save();
        drawRoundedRect(ctx, bx, by, badgeSize, badgeSize, 18);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#E2E8F0";
        ctx.stroke();

        const inner = badgeSize - pad * 2;
        drawRoundedRect(ctx, bx + pad, by + pad, inner, inner, 12);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.clip();

        // Aspect-fit logo inside the padded white badge so non-square logos stay clean
        const ratio = Math.min(
          inner / Math.max(1, img.width),
          inner / Math.max(1, img.height)
        );
        const drawW = Math.round(img.width * ratio);
        const drawH = Math.round(img.height * ratio);
        const drawX = Math.round(bx + pad + (inner - drawW) / 2);
        const drawY = Math.round(by + pad + (inner - drawH) / 2);
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();

        try {
          const brandedUrl = offscreen.toDataURL("image/png");
          setOverlayLogo(false);
          setQrDataUrl(brandedUrl);
        } catch {
          // If cross-origin logo taints canvas, keep crisp base QR + HTML badge overlay
          setOverlayLogo(true);
          setQrDataUrl(baseDataUrl);
        }
      };
      img.onerror = () => {
        if (!cancelled) {
          setOverlayLogo(false);
          setQrDataUrl(baseDataUrl);
        }
      };
      img.src = logoUrl;
    }

    renderQr().catch(() => {
      if (!cancelled) setQrDataUrl("");
    });

    return () => {
      cancelled = true;
    };
  }, [storefrontUrl, logoUrl]);

  async function handleCopyLink() {
    if (!storefrontUrl) return;
    try {
      await navigator.clipboard.writeText(storefrontUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  }

  function handleDownloadQr() {
    if (!qrDataUrl || !cleanSlug) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `${cleanSlug}-storefront-qr.png`;
    link.click();
  }

  if (!cleanSlug) {
    return null;
  }

  const qrPreview = (sizeClass: string) => (
    <div className={`relative ${sizeClass} overflow-hidden rounded-lg bg-white`}>
      {qrDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qrDataUrl}
          alt={`QR code for ${storefrontUrl}`}
          className="block h-full w-full object-contain"
        />
      ) : (
        <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
      )}
      {overlayLogo && logoUrl && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex h-[24%] w-[24%] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-2xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl}
              alt=""
              className="h-full w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <div className="min-w-0 space-y-3.5 text-center">
        <div className="mx-auto flex w-fit max-w-full items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-2xs">
          {qrPreview("h-36 w-36 max-w-full")}
        </div>

        <p className="font-mono-tabular truncate rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-3 py-1.5 text-center text-[11px] text-[#475569]">
          {storefrontUrl}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
                <span className="truncate">Copy Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Download QR</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div className="shrink-0 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs">
          {qrPreview("h-24 w-24")}
        </div>

        <div className="min-w-0 w-full flex-1 space-y-2.5 text-center sm:text-left">
          <div className="flex items-center justify-center gap-2 sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Storefront Link &amp; QR
              </p>
              <h3 className="font-display-brief truncate text-base font-bold text-[#0F172A]">
                {businessName || "Your Store"}
              </h3>
            </div>
            <QrCode className="hidden h-4 w-4 shrink-0 text-[#334155] sm:block" />
          </div>

          <p className="font-mono-tabular truncate rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-medium text-[#334155]">
            {storefrontUrl}
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-9 min-w-[92px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!qrDataUrl}
              className="inline-flex h-9 min-w-[92px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>Save QR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
