import { Eraser, FileText, Film, Gauge, Image as ImageIcon, Play } from 'lucide-react';
import { useState, type PointerEvent } from 'react';
import type { SupportedLocale } from '../lib/i18nTypes';
import { VAULT_LOCALES } from '../lib/vaultLocales';

interface HeroShowcaseProps {
  locale: SupportedLocale;
  onOpenBgTool: () => void;
  onOpenVideoTool: () => void;
  onTrySamplePhoto: () => void;
  onTrySampleVideo: () => void;
  onTrySamplePdf: () => void;
}

export function HeroShowcase({
  locale,
  onOpenBgTool,
  onOpenVideoTool,
  onTrySamplePhoto,
  onTrySampleVideo,
  onTrySamplePdf,
}: HeroShowcaseProps) {
  const v = VAULT_LOCALES[locale];
  const [manualSplit, setManualSplit] = useState<number | null>(null);

  const handleSplitPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const pct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    setManualSplit(Math.round(pct));
  };

  return (
    <aside
      aria-label={v.showcaseHeading}
      className="flex min-h-0 flex-col justify-between gap-3"
    >
      {/* 1. Live Split-Screen AI Background Eraser Interactive Showcase */}
      <div
        className="dp-dropzone-card flex flex-col gap-2.5 rounded-2xl border p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-text)',
              }}
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                className="truncate text-[13px] font-semibold leading-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {v.showcaseBgTitle}
              </h2>
              <p className="truncate text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                {v.showcaseBgSub}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBgTool}
            className="dp-surface-btn inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-lg border px-2.5 text-[11.5px] font-medium transition-all"
          >
            {v.showcaseBgAction}
          </button>
        </div>

        {/* Interactive Split-Screen Cutout Stage */}
        <div
          onPointerMove={handleSplitPointerMove}
          onPointerLeave={() => setManualSplit(null)}
          onClick={onOpenBgTool}
          role="button"
          tabIndex={0}
          aria-label={v.showcaseBgTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenBgTool();
            }
          }}
          className="dp-checkerboard relative h-32 w-full cursor-ew-resize overflow-hidden rounded-xl border sm:h-36"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {/* Original studio scene clipped dynamically or animated smoothly */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 ${manualSplit === null ? 'anim-split-layer' : ''}`}
            style={{
              background:
                'radial-gradient(circle at 75% 24%, rgba(56,189,248,0.34), transparent 55%), linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #0c4a6e 100%)',
              ...(manualSplit !== null ? { clipPath: `inset(0 ${100 - manualSplit}% 0 0)` } : {}),
            }}
          >
            <div className="absolute right-4 top-3 h-8 w-8 rounded-full bg-amber-300/25 blur-sm" />
            <div className="absolute bottom-0 inset-x-0 h-8 bg-slate-900/50" />
          </div>

          {/* Crisp Subject Vector (Portrait + Camera/Product Cutout) */}
          <svg
            viewBox="0 0 260 120"
            className="pointer-events-none relative z-10 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="dp-subj-coat" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--accent)" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
            </defs>
            {/* Studio silhouette portrait */}
            <circle cx="130" cy="40" r="18" fill="#fde68a" />
            <path
              d="M112 37 C112 22, 148 22, 148 37 C142 29, 118 29, 112 37 Z"
              fill="#1e293b"
            />
            <path
              d="M84 118 C84 78, 176 78, 176 118 Z"
              fill="url(#dp-subj-coat)"
            />
            <circle cx="123" cy="40" r="1.8" fill="#0f172a" />
            <circle cx="137" cy="40" r="1.8" fill="#0f172a" />
            <path
              d="M124 47 Q130 52 136 47"
              fill="none"
              stroke="#0f172a"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>

          {/* Animated or Pointer-Driven Split Handle */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 z-20 w-[2px] ${
              manualSplit === null ? 'anim-split-handle left-1/2 -translate-x-1/2' : ''
            }`}
            style={{
              left: manualSplit !== null ? `${manualSplit}%` : undefined,
              backgroundColor: 'var(--accent-text)',
              boxShadow: '0 0 14px var(--accent)',
            }}
          >
            <span
              className="absolute left-1/2 top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] font-bold shadow-lg"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-text)',
              }}
            >
              ↔
            </span>
          </div>

          <span
            className="pointer-events-none absolute bottom-2 left-2.5 z-20 text-[10.5px] font-medium opacity-85"
            style={{ color: '#F8FAFC', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
          >
            {v.lightboxOriginal}
          </span>
          <span
            className="pointer-events-none absolute bottom-2 right-2.5 z-20 text-[10.5px] font-semibold"
            style={{ color: 'var(--accent-text)', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}
          >
            {v.lightboxEnhanced}
          </span>
        </div>
      </div>

      {/* 2. Video Shrinker Gauge (Animated Compression Meter) */}
      <button
        type="button"
        onClick={onOpenVideoTool}
        className="dp-dropzone-card group flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-all hover:scale-[1.005] focus-visible:outline-2 focus-visible:outline-offset-2"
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
            className="absolute h-5 w-5"
            style={{ color: 'var(--accent-text)' }}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              className="truncate text-[13px] font-semibold leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {v.showcaseVideoTitle}
            </h2>
            <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[#4ADE80]">
              {v.showcaseVideoBadge}
            </span>
          </div>
          <p className="truncate font-mono-num text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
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

      {/* 3. Instant 1-Click Sample Launchers (Auto-Save to Local Vault) */}
      <div
        className="dp-dropzone-card space-y-2.5 rounded-2xl border p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[12.5px] font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            {v.showcaseSamplesTitle}
          </span>
          <Play className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onTrySamplePhoto}
            className="dp-surface-btn inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-[11.5px] font-medium transition-all"
          >
            <ImageIcon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <span className="truncate">{v.showcaseSamplePhoto}</span>
          </button>
          <button
            type="button"
            onClick={onTrySampleVideo}
            className="dp-surface-btn inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-[11.5px] font-medium transition-all"
          >
            <Film className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" aria-hidden="true" />
            <span className="truncate">{v.showcaseSampleVideo}</span>
          </button>
          <button
            type="button"
            onClick={onTrySamplePdf}
            className="dp-surface-btn inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-[11.5px] font-medium transition-all"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
            <span className="truncate">{v.showcaseSamplePdf}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
