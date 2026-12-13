"use client";

import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faCircleNotch,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faRotateLeft,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

interface LogoCropModalProps {
  file: File | null;
  uploading: boolean;
  onCancel: () => void;
  onApply: (croppedFile: File) => Promise<void>;
}

const STAGE_SIZE = 240;
const OUTPUT_SIZE = 512;

export function LogoCropModal({
  file,
  uploading,
  onCancel,
  onApply,
}: LogoCropModalProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null
  );
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [bgTone, setBgTone] = useState<"transparent" | "white" | "dark">(
    "transparent"
  );
  const [dragging, setDragging] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    if (!file) {
      setImageUrl(null);
      setNaturalSize(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setBgTone("transparent");
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file || !imageUrl) return null;

  const baseScale = naturalSize
    ? Math.min(STAGE_SIZE / naturalSize.w, STAGE_SIZE / naturalSize.h)
    : 1;
  const displayWidth = naturalSize ? naturalSize.w * baseScale * zoom : STAGE_SIZE;
  const displayHeight = naturalSize ? naturalSize.h * baseScale * zoom : STAGE_SIZE;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset({
      x: dragStartRef.current.startX + dx,
      y: dragStartRef.current.startY + dy,
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
    setDragging(false);
  }

  async function handleConfirm() {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize) return;

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ratio = OUTPUT_SIZE / STAGE_SIZE;
    const drawW = displayWidth * ratio;
    const drawH = displayHeight * ratio;
    const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * ratio;
    const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * ratio;

    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    if (bgTone === "white") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    } else if (bgTone === "dark") {
      ctx.fillStyle = "#111111";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    }
    ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!blob) return;

    const baseName = file?.name.replace(/\.[^.]+$/, "") || "store-logo";
    const croppedFile = new File([blob], `${baseName}.png`, {
      type: "image/png",
    });
    await onApply(croppedFile);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Arrange store logo"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between gap-2 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#111111]">
              Arrange Store Logo
            </h3>
            <p className="text-[11px] text-[#52525B]">
              Drag to position and zoom to fit inside the circle.
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onCancel}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#52525B] transition hover:bg-slate-100 hover:text-[#111111] disabled:opacity-50"
            aria-label="Close"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>

        <div className="flex justify-center py-2">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
            className={`relative touch-none select-none overflow-hidden rounded-xl border border-slate-200 ${
              bgTone === "dark"
                ? "bg-[#111111]"
                : bgTone === "white"
                  ? "bg-white"
                  : "bg-[#FAFAFA]"
            } ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Logo preview"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setNaturalSize({
                  w: target.naturalWidth || STAGE_SIZE,
                  h: target.naturalHeight || STAGE_SIZE,
                });
              }}
              style={{
                width: displayWidth,
                height: displayHeight,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none select-none"
            />
            {/* Circular crop guide */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90"
              style={{ boxShadow: "0 0 0 9999px rgba(17, 17, 17, 0.48)" }}
            />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-[#52525B]">Background</span>
          <div className="inline-flex rounded-lg bg-[#F4F4F5] p-0.5">
            {(
              [
                { id: "transparent", label: "Auto" },
                { id: "white", label: "White" },
                { id: "dark", label: "Dark" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBgTone(opt.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  bgTone === opt.id
                    ? "bg-white text-[#111111] shadow-2xs"
                    : "text-[#52525B] hover:text-[#111111]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2.5">
          <FontAwesomeIcon
            icon={faMagnifyingGlassMinus}
            className="h-3.5 w-3.5 shrink-0 text-[#52525B]"
          />
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.02}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom logo"
            className="h-1.5 flex-1 cursor-pointer accent-[#111111]"
          />
          <FontAwesomeIcon
            icon={faMagnifyingGlassPlus}
            className="h-3.5 w-3.5 shrink-0 text-[#52525B]"
          />
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            title="Reset position"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-medium text-[#52525B] hover:bg-slate-50 hover:text-[#111111]"
          >
            <FontAwesomeIcon icon={faRotateLeft} className="h-2.5 w-2.5" />
            Reset
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            disabled={uploading}
            onClick={onCancel}
            className="h-10 flex-1 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#111111] transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploading || !naturalSize}
            onClick={handleConfirm}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111111] text-xs font-medium text-white transition hover:bg-black disabled:opacity-50"
          >
            {uploading ? (
              <FontAwesomeIcon icon={faCircleNotch} className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FontAwesomeIcon icon={faCheck} className="h-3.5 w-3.5" />
            )}
            <span>{uploading ? "Uploading..." : "Apply & Upload"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
