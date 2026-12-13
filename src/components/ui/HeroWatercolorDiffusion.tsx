"use client";

import { useEffect, useRef } from "react";

interface PigmentColor {
  r: number;
  g: number;
  b: number;
}

const PALETTE: PigmentColor[] = [
  { r: 14, g: 165, b: 233 },  // cerulean water blue
  { r: 99, g: 102, b: 241 },  // ultramarine indigo
  { r: 45, g: 212, b: 191 },  // viridian teal
  { r: 244, g: 114, b: 182 }, // soft rose pigment
  { r: 251, g: 191, b: 36 },  // warm ochre gold
  { r: 56, g: 189, b: 248 },  // sky cyan
];

interface Wisp {
  angle: number;
  distanceRatio: number;
  radiusRatio: number;
  driftSpeed: number;
  phase: number;
  lobeFreq: number;
}

interface InkDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  startRadius: number;
  maxRadius: number;
  color: PigmentColor;
  secondaryColor: PigmentColor;
  maxAlpha: number;
  seed: number;
  rotation: number;
  rotationSpeed: number;
  wisps: Wisp[];
}

function createDrop(
  width: number,
  height: number,
  initialAge = 0,
  variant: "hero" | "card" = "hero"
): InkDrop {
  // Bias drops organically across the surface
  const zone = Math.random();
  let x: number;
  let y: number;
  if (variant === "card") {
    // Spread lush watercolor plumes evenly across the entire card (top, middle, bottom, corners)
    x = width * (0.05 + Math.random() * 0.9);
    y = height * (0.05 + Math.random() * 0.9);
  } else if (zone < 0.35) {
    // Left plume zone
    x = width * (0.06 + Math.random() * 0.28);
    y = height * (0.1 + Math.random() * 0.52);
  } else if (zone < 0.7) {
    // Right plume zone
    x = width * (0.66 + Math.random() * 0.28);
    y = height * (0.08 + Math.random() * 0.54);
  } else {
    // Upper center wash
    x = width * (0.3 + Math.random() * 0.4);
    y = height * (0.04 + Math.random() * 0.34);
  }

  const colorIdx = Math.floor(Math.random() * PALETTE.length);
  const secondaryIdx = (colorIdx + 1 + Math.floor(Math.random() * 2)) % PALETTE.length;
  const maxAge = 11 + Math.random() * 7; // 11s to 18s graceful bloom
  const baseScale =
    variant === "card"
      ? Math.max(width, height) / 640
      : Math.min(Math.max(width, 640), 1440) / 1200;

  const wispCount = 4 + Math.floor(Math.random() * 3);
  const wisps: Wisp[] = Array.from({ length: wispCount }, (_, i) => ({
    angle: (Math.PI * 2 * i) / wispCount + (Math.random() - 0.5) * 0.7,
    distanceRatio: 0.32 + Math.random() * 0.44,
    radiusRatio: 0.42 + Math.random() * 0.34,
    driftSpeed: 0.35 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2,
    lobeFreq: 3 + Math.floor(Math.random() * 3),
  }));

  return {
    x,
    y,
    vx: (Math.random() - 0.5) * (variant === "card" ? 8 : 14),
    vy: (variant === "card" ? 2.5 : 4) + Math.random() * (variant === "card" ? 6 : 10),
    age: initialAge,
    maxAge,
    startRadius: (variant === "card" ? 10 + Math.random() * 10 : 18 + Math.random() * 16) * baseScale,
    maxRadius: (variant === "card" ? 105 + Math.random() * 85 : 165 + Math.random() * 135) * baseScale,
    color: PALETTE[colorIdx]!,
    secondaryColor: PALETTE[secondaryIdx]!,
    maxAlpha: 0.22 + Math.random() * 0.12,
    seed: Math.random() * 100,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: (Math.random() - 0.5) * 0.14,
    wisps,
  };
}

function drawOrganicBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  seed: number,
  time: number,
  lobeFreq: number,
  color: PigmentColor,
  alpha: number,
  wetEdge: boolean
) {
  if (radius <= 2 || alpha <= 0.002) return;

  const points = 28;
  ctx.save();
  ctx.beginPath();

  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < points; i++) {
    const theta = (i / points) * Math.PI * 2;
    const wave1 = Math.sin(theta * lobeFreq + seed + time * 0.42) * 0.16;
    const wave2 = Math.cos(theta * (lobeFreq + 2) - seed * 1.4 + time * 0.28) * 0.1;
    const wave3 = Math.sin(theta * 2 + seed * 0.7 - time * 0.2) * 0.07;
    const r = radius * (1 + wave1 + wave2 + wave3);
    coords.push({
      x: cx + Math.cos(theta) * r,
      y: cy + Math.sin(theta) * r,
    });
  }

  for (let i = 0; i < points; i++) {
    const curr = coords[i]!;
    const next = coords[(i + 1) % points]!;
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    if (i === 0) {
      const prev = coords[points - 1]!;
      ctx.moveTo((prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(cx, cy, radius * 0.04, cx, cy, radius * 1.24);
  if (wetEdge) {
    // Classic watercolor bloom: translucent watery core with slightly richer pigment ring before feathery edge
    grad.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, ${(alpha * 0.52).toFixed(4)})`);
    grad.addColorStop(0.55, `rgba(${color.r}, ${color.g}, ${color.b}, ${(alpha * 0.78).toFixed(4)})`);
    grad.addColorStop(0.8, `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha.toFixed(4)})`);
    grad.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);
  } else {
    grad.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, ${(alpha * 0.9).toFixed(4)})`);
    grad.addColorStop(0.65, `rgba(${color.r}, ${color.g}, ${color.b}, ${(alpha * 0.48).toFixed(4)})`);
    grad.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);
  }

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

/**
 * Organic watercolor-in-water diffusion animation for the homepage hero background.
 * Drops of translucent pigment bloom, curl into tendrils, blend via multiply, and dilute naturally.
 */
export function HeroWatercolorDiffusion({
  variant = "hero",
}: {
  variant?: "hero" | "card";
} = {}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const filterId =
    variant === "card" ? "card-watercolor-diffuse" : "hero-watercolor-diffuse";

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = container.clientWidth || (variant === "card" ? 400 : window.innerWidth);
    let height = container.clientHeight || (variant === "card" ? 560 : 720);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = container.clientWidth || (variant === "card" ? 400 : window.innerWidth);
      height = container.clientHeight || (variant === "card" ? 560 : 720);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    // Seed initial watercolor drops at staggered diffusion stages across multiple spots
    const drops: InkDrop[] =
      variant === "card"
        ? [
            createDrop(width, height, 0.3, "card"),
            createDrop(width, height, 2.4, "card"),
            createDrop(width, height, 4.8, "card"),
            createDrop(width, height, 7.2, "card"),
            createDrop(width, height, 9.6, "card"),
            createDrop(width, height, 1.2, "card"),
          ]
        : [
            createDrop(width, height, 1.5, "hero"),
            createDrop(width, height, 3.8, "hero"),
            createDrop(width, height, 6.2, "hero"),
            createDrop(width, height, 8.4, "hero"),
            createDrop(width, height, 10.1, "hero"),
            createDrop(width, height, 0.4, "hero"),
          ];

    let spawnTimer = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let isVisible = true;

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.06);
      lastTime = now;
      const elapsedSec = now / 1000;

      if (!prefersReducedMotion) {
        spawnTimer += dt;
        const maxDrops = variant === "card" ? 9 : 10;
        const spawnInterval = variant === "card" ? 1.8 : 2.1;
        if (spawnTimer >= spawnInterval && drops.length < maxDrops) {
          spawnTimer = 0;
          drops.push(createDrop(width, height, 0, variant));
        }
      }

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "multiply";

      for (let i = drops.length - 1; i >= 0; i--) {
        const drop = drops[i]!;
        if (!prefersReducedMotion) {
          drop.age += dt;
          drop.x += drop.vx * dt + Math.sin(elapsedSec * 0.45 + drop.seed) * 4.5 * dt;
          drop.y += drop.vy * dt;
          drop.rotation += drop.rotationSpeed * dt;
        }

        if (drop.age >= drop.maxAge) {
          drops.splice(i, 1);
          continue;
        }

        const t = drop.age / drop.maxAge;
        // Fluid-drag expansion: quick initial bloom in water, then slow lingering drift
        const bloom = 1 - Math.pow(1 - t, 2.35);
        const radius = drop.startRadius + (drop.maxRadius - drop.startRadius) * bloom;

        // Smooth fade-in when drop hits water, long translucent bloom, graceful dilution
        const fadeIn = Math.min(1, t / 0.14);
        const fadeOut = t > 0.58 ? 1 - (t - 0.58) / 0.42 : 1;
        const alpha = drop.maxAlpha * fadeIn * Math.pow(Math.max(0, fadeOut), 1.45);

        // Main watercolor bloom plume with wet-edge pooling
        drawOrganicBlob(
          ctx,
          drop.x,
          drop.y,
          radius,
          drop.seed,
          elapsedSec,
          3,
          drop.color,
          alpha,
          true
        );

        // Secondary curling ink tendrils budding outward into the water
        for (let w = 0; w < drop.wisps.length; w++) {
          const wisp = drop.wisps[w]!;
          const angle =
            wisp.angle +
            drop.rotation +
            Math.sin(elapsedSec * wisp.driftSpeed + wisp.phase) * 0.28;
          const dist = radius * wisp.distanceRatio * (0.45 + 0.72 * bloom);
          const wx = drop.x + Math.cos(angle) * dist;
          const wy = drop.y + Math.sin(angle) * dist;
          const wr = radius * wisp.radiusRatio * (0.65 + 0.45 * bloom);
          const wispColor = w % 2 === 0 ? drop.color : drop.secondaryColor;

          drawOrganicBlob(
            ctx,
            wx,
            wy,
            wr,
            drop.seed + w * 11.7,
            elapsedSec * 1.15,
            wisp.lobeFreq,
            wispColor,
            alpha * 0.68,
            w % 2 === 0
          );
        }
      }

      ctx.globalCompositeOperation = "source-over";

      if (!prefersReducedMotion && isVisible) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible && !prefersReducedMotion) {
          lastTime = performance.now();
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(renderFrame);
        }
      },
      { threshold: 0.02 }
    );
    observer.observe(container);

    window.addEventListener("resize", resize);
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      observer.disconnect();
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      className={
        variant === "card"
          ? "pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          : "hero-ambient"
      }
      aria-hidden="true"
    >
      {/* Subtle organic watercolor turbulence displacement filter for feathery ink-in-water edges */}
      <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011 0.014"
              numOctaves="3"
              seed={variant === "card" ? "13" : "7"}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale={variant === "card" ? "24" : "32"}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <canvas
        ref={canvasRef}
        className={variant === "card" ? "h-full w-full" : "hero-watercolor-canvas"}
        style={
          variant === "card"
            ? { filter: `url(#${filterId}) blur(4px) saturate(1.18)` }
            : undefined
        }
      />
    </div>
  );
}
