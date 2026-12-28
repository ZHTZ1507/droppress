import {
  CheckCircle2,
  Code2,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  MousePointer2,
  Play,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export type TourStep = 0 | 1 | 2;

interface HowItWorksModalProps {
  isOpen: boolean;
  initialStep?: TourStep;
  isMac: boolean;
  onClose: () => void;
  onTrySamplePhoto: () => void;
  onTrySamplePdf: () => void;
  onTryBrokenJson: () => void;
}

function StageDragDrop({ compact, modKey }: { compact?: boolean; modKey: string }) {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-xl border ${
        compact ? 'h-24' : 'h-48'
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Expanding ripple burst */}
      <div
        aria-hidden="true"
        className="anim-ripple pointer-events-none absolute h-20 w-20 rounded-full border-2"
        style={{ borderColor: 'var(--accent)' }}
      />

      {/* Glowing mini dropzone */}
      <div
        className={`relative flex items-center justify-center rounded-xl border border-dashed ${
          compact ? 'h-14 w-32' : 'h-24 w-56'
        }`}
        style={{
          borderColor: 'var(--accent-border)',
          backgroundColor: 'var(--accent-soft)',
          boxShadow: '0 0 28px -10px var(--accent-glow)',
        }}
      >
        <div className="flex flex-col items-center gap-1 text-center">
          <UploadCloud
            className={compact ? 'h-4 w-4' : 'h-6 w-6'}
            style={{ color: 'var(--accent-text)' }}
            aria-hidden="true"
          />
          {!compact && (
            <span className="font-mono-num text-[10.5px] opacity-80">
              Drop or {modKey}+V
            </span>
          )}
        </div>
      </div>

      {/* Floating dragged video chip */}
      <div
        aria-hidden="true"
        className="anim-drag-clip pointer-events-none absolute flex items-center gap-1.5 rounded-lg border px-2 py-1 shadow-lg"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--accent-border)',
        }}
      >
        <Film className="h-3 w-3" style={{ color: 'var(--accent-text)' }} />
        <span className="font-mono-num text-[10px] font-medium">48MB_clip.mp4</span>
      </div>

      {/* Floating dragged PDF chip */}
      <div
        aria-hidden="true"
        className="anim-drag-pdf pointer-events-none absolute flex items-center gap-1.5 rounded-lg border px-2 py-1 shadow-lg"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <FileText className="h-3 w-3 text-[#4ADE80]" />
        <span className="font-mono-num text-[10px] font-medium">contract.pdf</span>
      </div>

      {/* Animated cursor */}
      <MousePointer2
        aria-hidden="true"
        className="anim-cursor pointer-events-none absolute h-4 w-4 drop-shadow-md"
        style={{ color: 'var(--text-primary)' }}
      />
    </div>
  );
}

function StageShrinkSplit({ compact }: { compact?: boolean }) {
  return (
    <div
      className={`relative flex flex-col justify-center gap-2.5 overflow-hidden rounded-xl border p-3 ${
        compact ? 'h-24' : 'h-48 px-6'
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Split-screen AI background cutout preview */}
      <div
        className={`dp-checkerboard relative w-full overflow-hidden rounded-lg border ${
          compact ? 'h-12' : 'h-24'
        }`}
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        {/* Solid background "Before" layer clipped smoothly */}
        <div
          aria-hidden="true"
          className="anim-split-layer absolute inset-0"
          style={{
            background: 'linear-gradient(120deg, #1e293b 0%, #334155 55%, #0f172a 100%)',
          }}
        />
        {/* Crisp centered subject silhouette */}
        <svg
          viewBox="0 0 120 60"
          className="pointer-events-none relative z-10 h-full w-full"
          aria-hidden="true"
        >
          <circle cx="60" cy="22" r="10" fill="var(--accent)" opacity="0.92" />
          <path
            d="M36 56 C36 39, 84 39, 84 56 Z"
            fill="var(--accent)"
            opacity="0.88"
          />
        </svg>
        {/* Animated divider handle */}
        <div
          aria-hidden="true"
          className="anim-split-handle pointer-events-none absolute inset-y-0 left-1/2 z-20 w-[2px] -translate-x-1/2"
          style={{
            backgroundColor: 'var(--accent-text)',
            boxShadow: '0 0 12px var(--accent)',
          }}
        />
      </div>

      {/* Live compression progress bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
          <span className="truncate opacity-80">48.2 MB → 9.4 MB</span>
          <span
            className="shrink-0 font-semibold"
            style={{ color: 'var(--success)' }}
          >
            {compact ? '0.3s' : 'Discord Ready · 0.3s'}
          </span>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--border-hairline)' }}
        >
          <div
            className="anim-shrink-bar h-full w-full rounded-full"
            style={{
              background: 'linear-gradient(90deg, var(--accent), #22c55e)',
              boxShadow: '0 0 10px var(--accent-glow)',
            }}
          />
        </div>
      </div>
    </div>
  );
}

function StagePrivacyShield({ compact }: { compact?: boolean }) {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-xl border ${
        compact ? 'h-24' : 'h-48'
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Pulsing sandbox ring */}
      <div
        aria-hidden="true"
        className={`anim-pulse-ring pointer-events-none absolute rounded-full border ${
          compact ? 'h-20 w-20' : 'h-36 w-36'
        }`}
        style={{
          borderColor: 'var(--success)',
          backgroundColor: 'rgba(34, 197, 94, 0.08)',
        }}
      />

      {/* Orbiting local-only file nodes */}
      {!compact && (
        <>
          <div
            aria-hidden="true"
            className="anim-orbit pointer-events-none absolute flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <ImageIcon className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} />
          </div>
          <div
            aria-hidden="true"
            className="anim-orbit-delay pointer-events-none absolute flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[#4ADE80]" />
          </div>
        </>
      )}

      {/* Center lock shield */}
      <div
        className="relative z-10 flex flex-col items-center gap-1 rounded-2xl border px-3.5 py-2"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'rgba(34, 197, 94, 0.35)',
          boxShadow: '0 0 24px -8px rgba(34, 197, 94, 0.4)',
        }}
      >
        <ShieldCheck
          className={compact ? 'h-5 w-5 text-[#4ADE80]' : 'h-7 w-7 text-[#4ADE80]'}
          aria-hidden="true"
        />
        <span className="font-mono-num text-[10px] font-semibold text-[#4ADE80]">
          0 KB uploaded
        </span>
      </div>
    </div>
  );
}

interface HowItWorksStripProps {
  isMac: boolean;
  onOpenTour: (step: TourStep) => void;
  onTrySamplePhoto: () => void;
  onTrySamplePdf: () => void;
  onTryBrokenJson: () => void;
}

export function HowItWorksStrip({
  isMac,
  onOpenTour,
  onTrySamplePhoto,
  onTrySamplePdf,
  onTryBrokenJson,
}: HowItWorksStripProps) {
  const modKey = isMac ? '⌘' : 'Ctrl';

  const cards: { step: TourStep; title: string; sub: string; node: ReactNode }[] = [
    {
      step: 0,
      title: `Drop or ${modKey}+V Paste`,
      sub: 'Instant file detection',
      node: <StageDragDrop compact modKey={modKey} />,
    },
    {
      step: 1,
      title: 'Discord 10MB & BG Cut',
      sub: '48.2 MB → 9.4 MB in 0.3s',
      node: <StageShrinkSplit compact />,
    },
    {
      step: 2,
      title: 'Offline Privacy Shield',
      sub: 'Zero server uploads',
      node: <StagePrivacyShield compact />,
    },
  ];

  return (
    <section
      aria-label="How DropPress works"
      className="mt-5 w-full max-w-4xl space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={() => onOpenTour(0)}
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold transition-opacity hover:opacity-85"
          style={{ color: 'var(--accent-text)' }}
        >
          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          <span>How It Works · Quick Tour</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTrySamplePhoto}
            className="dp-surface-btn inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-all"
          >
            <ImageIcon className="h-3 w-3" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            Test Sample Photo
          </button>
          <button
            type="button"
            onClick={onTrySamplePdf}
            className="dp-surface-btn inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-all"
          >
            <FileText className="h-3 w-3 text-[#4ADE80]" aria-hidden="true" />
            Test Sample PDF
          </button>
          <button
            type="button"
            onClick={onTryBrokenJson}
            className="dp-surface-btn inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11.5px] font-medium transition-all"
          >
            <Code2 className="h-3 w-3 text-[#FBBF24]" aria-hidden="true" />
            Test Broken JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <button
            key={card.step}
            type="button"
            onClick={() => onOpenTour(card.step)}
            className="dp-dropzone-card group flex flex-col gap-2 rounded-2xl border p-2.5 text-left transition-all hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {card.node}
            <div className="px-1 pb-0.5">
              <p className="text-[12.5px] font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
                {card.title}
              </p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {card.sub}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

export function HowItWorksModal({
  isOpen,
  initialStep = 0,
  isMac,
  onClose,
  onTrySamplePhoto,
  onTrySamplePdf,
  onTryBrokenJson,
}: HowItWorksModalProps) {
  const [step, setStep] = useState<TourStep>(initialStep);
  const modKey = isMac ? '⌘' : 'Ctrl';

  useEffect(() => {
    if (isOpen) {
      setStep(initialStep);
    }
  }, [isOpen, initialStep]);

  if (!isOpen) return null;

  const activeStep = step;

  const steps: {
    id: TourStep;
    badge: string;
    title: string;
    desc: string;
    bullets: string[];
    visual: ReactNode;
  }[] = [
    {
      id: 0,
      badge: '01 · Input',
      title: `Drag, Drop or ${modKey}+V Paste`,
      desc: 'Drop videos, photos, GIFs, or PDFs anywhere on the window—or paste screenshots directly from your clipboard.',
      bullets: [
        'Instant file-type detection switches to the right controls automatically',
        'Multi-file batch queues work across every format',
        'Zero login walls or upload queues',
      ],
      visual: <StageDragDrop modKey={modKey} />,
    },
    {
      id: 1,
      badge: '02 · Compress',
      title: '1-Click Discord 10MB Shrink & AI BG Removal',
      desc: 'Pick a target cap like Discord 10MB or Email 20MB and watch live before/after savings with optional local AI cutout.',
      bullets: [
        '2-pass bitrate math hits 9.4 MB cleanly under Discord’s 10 MB cap',
        'Transparent PNG background eraser & on-demand ONNX cutout',
        'Interactive split-screen loupe to verify visual quality',
      ],
      visual: <StageShrinkSplit />,
    },
    {
      id: 2,
      badge: '03 · Privacy',
      title: 'Offline Privacy Shield',
      desc: 'Every single byte stays inside your browser sandbox using Canvas, MediaRecorder, pdf-lib, and Web Crypto.',
      bullets: [
        '0 KB uploaded — works completely offline after first load',
        'EXIF, GPS, and PDF author metadata scrubbing built in',
        'Open Public Beta: all Pro tools unlocked free right now',
      ],
      visual: <StagePrivacyShield />,
    },
  ];

  const current = steps[activeStep];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-modal-title"
      onClick={onClose}
    >
      <div
        className="dp-popover relative w-full max-w-[680px] overflow-hidden rounded-[24px] border shadow-[0_28px_90px_-16px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-44 w-96 -translate-x-1/2 rounded-full blur-3xl"
          style={{ backgroundColor: 'var(--glow-primary)' }}
        />

        {/* Header */}
        <div className="relative flex items-center justify-between border-b px-6 py-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <h2 id="tour-modal-title" className="font-display text-[17px] font-bold">
              How It Works · Quick Tour
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick tour"
            className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative max-h-[82vh] space-y-5 overflow-y-auto p-6">
          {/* Step switcher tabs */}
          <div
            role="tablist"
            aria-label="Tour steps"
            className="grid grid-cols-3 gap-2"
          >
            {steps.map((s) => {
              const active = s.id === activeStep;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStep(s.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-[11.5px] font-semibold transition-all ${
                    active ? 'dp-accent-soft-row' : 'dp-hover-row'
                  }`}
                >
                  {s.badge}
                </button>
              );
            })}
          </div>

          {/* Animated Stage */}
          {current.visual}

          {/* Copy */}
          <div className="space-y-3">
            <div>
              <h3 className="font-display text-[20px] font-bold leading-tight">
                {current.title}
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {current.desc}
              </p>
            </div>
            <ul className="space-y-1.5">
              {current.bullets.map((line) => (
                <li
                  key={line}
                  className="flex items-start gap-2 text-[12.5px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4ADE80]"
                    aria-hidden="true"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Interactive Try Sample File Buttons */}
          <div
            className="space-y-2.5 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: 'var(--accent-text)' }}>
                Try it live with a generated sample
              </span>
              <span className="inline-flex items-center gap-1 font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                <Lock className="h-3 w-3" aria-hidden="true" />
                100% local
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTrySamplePhoto();
                }}
                className="dp-surface-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[11.5px] font-semibold transition-all"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                Test with Sample Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTrySamplePdf();
                }}
                className="dp-surface-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[11.5px] font-semibold transition-all"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
                Test with Sample PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTryBrokenJson();
                }}
                className="dp-surface-btn inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[11.5px] font-semibold transition-all"
              >
                <Code2 className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                Test with Broken JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
