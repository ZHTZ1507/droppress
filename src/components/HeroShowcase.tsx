import {
  Eraser,
  FileText,
  Film,
  Gauge,
  Image as ImageIcon,
  Loader2,
  MoveHorizontal,
  Play,
} from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type TouchEvent } from 'react';
import type { SupportedLocale } from '../lib/i18nTypes';
import { getLocalizedRecipes } from '../lib/recipeLocales';
import {
  getStudioHeadphonesAssets,
  type StudioHeadphonesAssets,
} from '../lib/studioCanvasRenderer';
import { VAULT_LOCALES } from '../lib/vaultLocales';

interface HeroShowcaseProps {
  locale: SupportedLocale;
  loadingSample?: 'photo' | 'video' | 'pdf' | null;
  onOpenBgTool: () => void;
  onOpenVideoTool: () => void;
  onTrySamplePhoto: () => void;
  onTrySampleVideo: () => void;
  onTrySamplePdf: () => void;
}

export function HeroShowcase({
  locale,
  loadingSample = null,
  onOpenBgTool,
  onOpenVideoTool,
  onTrySamplePhoto,
  onTrySampleVideo,
  onTrySamplePdf,
}: HeroShowcaseProps) {
  const v = VAULT_LOCALES[locale];
  const [assets, setAssets] = useState<StudioHeadphonesAssets | null>(null);
  const [splitPct, setSplitPct] = useState<number>(52);
  const [isDragging, setIsDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAssets(getStudioHeadphonesAssets());
  }, []);

  const updateSplitFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const pct = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
    setSplitPct(Math.round(pct * 10) / 10);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 0) return;
    setIsDragging(true);
    updateSplitFromClientX(e.touches[0].clientX);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 0) return;
    updateSplitFromClientX(e.touches[0].clientX);
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  return (
    <aside
      aria-label={v.showcaseHeading}
      className="flex min-h-0 flex-col gap-3.5"
    >
      {/* 1. High-Craft 2x Retina Split-Screen Background Eraser Showcase */}
      <div className="dp-glass-card flex flex-col gap-2.5 rounded-2xl border p-3.5 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
              style={{
                borderColor: 'var(--accent-border)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-text)',
              }}
            >
              <Eraser className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                className="text-[13.5px] font-semibold leading-tight sm:truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {v.showcaseBgTitle}
              </h2>
              <p className="text-[11.5px] leading-snug sm:truncate" style={{ color: 'var(--text-secondary)' }}>
                {v.showcaseBgSub}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBgTool}
            className="dp-surface-btn touch-manipulation inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-lg border px-2.5 text-[11.5px] font-medium transition-all sm:h-8"
          >
            {v.showcaseBgAction}
          </button>
        </div>

        {/* Interactive Draggable Comparison Stage (max-h-[190px]) */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          role="slider"
          tabIndex={0}
          aria-label={v.showcaseBgTitle}
          aria-valuemin={6}
          aria-valuemax={94}
          aria-valuenow={Math.round(splitPct)}
          data-testid="bg-split-slider"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setSplitPct((p) => Math.max(6, Math.round(p - 5)));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setSplitPct((p) => Math.min(94, Math.round(p + 5)));
            }
          }}
          className="dp-checkerboard-dark relative h-[180px] max-h-[190px] w-full touch-none select-none cursor-ew-resize overflow-hidden rounded-xl border focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {/* Right Side ("After"): Crisp cutout floating over refined dark-slate checkerboard */}
          {assets ? (
            <img
              src={assets.afterUrl}
              alt="Studio headphones with background removed"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin opacity-50" aria-hidden="true" />
            </div>
          )}

          {/* Left Side ("Before"): Multi-layered studio bokeh backdrop & warm floor reflection */}
          {assets && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img
                src={assets.beforeUrl}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          {/* Glowing Edge-Detection Contour Line + Interactive Handle */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-20 w-[2px] -translate-x-1/2"
            style={{
              left: `${splitPct}%`,
              backgroundColor: 'var(--accent-text)',
              boxShadow: '0 0 12px var(--accent), 0 0 24px var(--accent-glow)',
            }}
          >
            <span
              className={`absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border shadow-lg transition-transform duration-150 ${
                isDragging ? 'scale-110' : 'scale-100'
              }`}
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-text)',
                boxShadow: '0 0 16px -2px var(--accent-glow)',
              }}
            >
              <MoveHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>

          {/* Crisp high-contrast corner labels */}
          <span
            className="pointer-events-none absolute bottom-2 left-2.5 z-10 rounded bg-slate-950/75 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-100 backdrop-blur-sm"
          >
            {v.lightboxOriginal}
          </span>
          <span
            className="pointer-events-none absolute bottom-2 right-2.5 z-10 rounded bg-slate-950/75 px-1.5 py-0.5 text-[10.5px] font-semibold text-cyan-300 backdrop-blur-sm"
          >
            {v.lightboxEnhanced}
          </span>
        </div>
      </div>

      {/* 2. Video Target Size Gauge Card */}
      <button
        type="button"
        onClick={onOpenVideoTool}
        className="dp-glass-card group flex items-center gap-3.5 rounded-2xl border p-4 text-left backdrop-blur-xl transition-all hover:scale-[1.005] focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
          <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
            <circle
              cx="32"
              cy="32"
              r="25"
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="5"
            />
            <circle
              cx="32"
              cy="32"
              r="25"
              fill="none"
              stroke="url(#dp-gauge-grad)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="157"
              strokeDashoffset="30"
              className="anim-gauge-arc"
            />
            <defs>
              <linearGradient id="dp-gauge-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--accent)" />
                <stop offset="100%" stopColor="#22C55E" />
              </linearGradient>
            </defs>
          </svg>
          <Gauge
            className="absolute h-5 w-5 transition-transform duration-150 group-hover:scale-110"
            style={{ color: 'var(--accent-text)' }}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
            <h2
              className="text-[13.5px] font-semibold leading-tight sm:truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {v.showcaseVideoTitle}
            </h2>
            <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#4ADE80]">
              {v.showcaseVideoBadge}
            </span>
          </div>
          <p className="font-mono-num text-[11.5px] leading-snug sm:truncate" style={{ color: 'var(--text-secondary)' }}>
            {v.showcaseVideoSub}
          </p>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--border-hairline)' }}
          >
            <div
              className="anim-shrink-bar h-full w-full rounded-full"
              style={{
                background: 'linear-gradient(90deg, var(--accent), #22C55E)',
                boxShadow: '0 0 10px var(--accent-glow)',
              }}
            />
          </div>
        </div>
      </button>

      {/* 3. Instant 1-Click Sample Launchers (Real In-Memory Generators + Auto-Save to Vault) */}
      <div className="dp-glass-card space-y-3 rounded-2xl border p-4 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[13px] font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            {v.showcaseSamplesTitle}
          </span>
          <Play className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={loadingSample !== null}
            onClick={onTrySamplePhoto}
            className="dp-surface-btn touch-manipulation inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-[12px] font-medium transition-all disabled:opacity-60"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              {loadingSample === 'photo' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
              )}
              <span className="truncate">{v.showcaseSamplePhoto}</span>
            </span>
            <span className="font-mono-num hidden shrink-0 text-[10.5px] sm:inline" style={{ color: 'var(--text-muted)' }}>
              1600×1200 · EXIF
            </span>
          </button>
          <button
            type="button"
            disabled={loadingSample !== null}
            onClick={onTrySampleVideo}
            className="dp-surface-btn touch-manipulation inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-[12px] font-medium transition-all disabled:opacity-60"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              {loadingSample === 'video' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Film className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" aria-hidden="true" />
              )}
              <span className="truncate">{v.showcaseSampleVideo}</span>
            </span>
            <span className="font-mono-num hidden shrink-0 text-[10.5px] sm:inline" style={{ color: 'var(--text-muted)' }}>
              720p WebM
            </span>
          </button>
          <button
            type="button"
            disabled={loadingSample !== null}
            onClick={onTrySamplePdf}
            className="dp-surface-btn touch-manipulation inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-[12px] font-medium transition-all disabled:opacity-60"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              {loadingSample === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
              )}
              <span className="truncate">{v.showcaseSamplePdf}</span>
            </span>
            <span className="font-mono-num hidden shrink-0 text-[10.5px] sm:inline" style={{ color: 'var(--text-muted)' }}>
              {getLocalizedRecipes(locale).samplePdfMeta}
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
