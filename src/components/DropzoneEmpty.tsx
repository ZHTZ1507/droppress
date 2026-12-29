import { FileUp, Lock } from 'lucide-react';
import { useRef, type PointerEvent } from 'react';
import { getPresetDisplay, type SupportedLocale, type Translations } from '../lib/i18n';
import type { Preset } from '../lib/types';
import { HowItWorksStrip, type TourStep } from './HowItWorksModal';

interface DropzoneEmptyProps {
  presets: Preset[];
  activePresetId: string | null;
  isPro: boolean;
  isDragActive: boolean;
  isMac: boolean;
  locale: SupportedLocale;
  t: Translations;
  onSelectPreset: (preset: Preset) => void;
  onOpenPicker: () => void;
  onOpenPdfTool: () => void;
  onOpenProModal: () => void;
  onOpenTour: (step: TourStep) => void;
  onTrySamplePhoto: () => void;
  onTrySamplePdf: () => void;
  onTryBrokenJson: () => void;
}

export function DropzoneEmpty({
  presets,
  activePresetId,
  isPro,
  isDragActive,
  isMac,
  locale,
  t,
  onSelectPreset,
  onOpenPicker,
  onOpenPdfTool,
  onOpenProModal,
  onOpenTour,
  onTrySamplePhoto,
  onTrySamplePdf,
  onTryBrokenJson,
}: DropzoneEmptyProps) {
  const modKey = isMac ? '⌘' : 'Ctrl';
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
    el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
  };

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-8 sm:py-8">
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        className={`dp-dropzone-card relative flex w-full max-w-4xl flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed px-5 py-9 text-center backdrop-blur-xl sm:min-h-[390px] sm:px-12 sm:py-12 ${
          isDragActive ? 'dp-dropzone-card-active scale-[1.01]' : ''
        }`}
      >
        {/* Cursor-tracking ambient spotlight layer */}
        <div aria-hidden="true" className="dp-spotlight-glow" />

        <div
          className="relative mb-5 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border transition-all sm:mb-6"
          style={
            isDragActive
              ? {
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                  boxShadow: '0 0 28px -6px var(--accent-glow)',
                }
              : {
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }
          }
        >
          <FileUp className="h-6 w-6 shrink-0" aria-hidden="true" />
        </div>

        <h1
          className="font-display relative max-w-xl text-balance text-[28px] font-semibold leading-[1.15] tracking-tight sm:text-[38px] sm:leading-[1.12]"
          style={{ color: 'var(--text-primary)' }}
        >
          {isDragActive ? t.heroTitleActive : t.heroTitle}
        </h1>

        <p
          className="relative mt-3 max-w-lg text-[14.5px] leading-relaxed sm:text-[15px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          {t.heroSubtitle}
        </p>

        <div className="relative mt-7 flex flex-wrap items-center justify-center gap-3 sm:mt-8">
          <button
            type="button"
            onClick={onOpenPicker}
            className="dp-accent-btn inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg px-6 text-[14px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {t.chooseFiles}
          </button>
          <button
            type="button"
            onClick={onOpenPdfTool}
            className="dp-surface-btn inline-flex h-11 items-center whitespace-nowrap rounded-lg border px-5 text-[14px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {t.mergePdfs}
          </button>
        </div>

        <p
          className="relative mt-6 flex flex-col items-center justify-center gap-1 text-[12px] sm:flex-row sm:flex-wrap sm:gap-x-2.5 sm:gap-y-1"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>
            <kbd className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
              {modKey}+V
            </kbd>{' '}
            {t.pasteHint}
          </span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span>PNG, JPG, WebP, AVIF, ICO, PDF, MP4, WebM</span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span>{t.privacyLine}</span>
        </p>

        {/* Preset bar integrated directly into the viewport frame */}
        <div
          className="relative mt-8 w-full max-w-2xl border-t pt-5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-3 text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {t.targetPreset}
          </div>
          <div
            role="group"
            aria-label={t.targetPreset}
            className="flex flex-wrap items-center justify-center gap-1.5"
          >
            {presets.slice(0, 6).map((preset) => {
              const active = activePresetId === preset.id;
              const locked = Boolean(preset.isProOnly && !isPro);
              const display = getPresetDisplay(preset, t);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => (locked ? onOpenProModal() : onSelectPreset(preset))}
                  title={display.description}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[12px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    active ? 'dp-accent-soft-row' : 'dp-surface-btn'
                  }`}
                >
                  {locked && <Lock className="h-3 w-3 opacity-70" aria-hidden="true" />}
                  {display.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Animated "How It Works" Strip + 1-click Sample Launchers */}
      <HowItWorksStrip
        isMac={isMac}
        locale={locale}
        onOpenTour={onOpenTour}
        onTrySamplePhoto={onTrySamplePhoto}
        onTrySamplePdf={onTrySamplePdf}
        onTryBrokenJson={onTryBrokenJson}
      />
    </main>
  );
}
