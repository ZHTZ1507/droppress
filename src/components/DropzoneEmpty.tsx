import { FileUp, Lock } from 'lucide-react';
import { getPresetDisplay, type Translations } from '../lib/i18n';
import type { Preset } from '../lib/types';

interface DropzoneEmptyProps {
  presets: Preset[];
  activePresetId: string | null;
  isPro: boolean;
  isDragActive: boolean;
  isMac: boolean;
  t: Translations;
  onSelectPreset: (preset: Preset) => void;
  onOpenPicker: () => void;
  onOpenPdfTool: () => void;
  onOpenProModal: () => void;
}

export function DropzoneEmpty({
  presets,
  activePresetId,
  isPro,
  isDragActive,
  isMac,
  t,
  onSelectPreset,
  onOpenPicker,
  onOpenPdfTool,
  onOpenProModal,
}: DropzoneEmptyProps) {
  const modKey = isMac ? '⌘' : 'Ctrl';

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-8 sm:py-10">
      <div
        className={`relative flex w-full max-w-4xl flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-10 text-center transition-all duration-150 ease-out sm:min-h-[480px] sm:px-12 sm:py-14 ${
          isDragActive
            ? 'scale-[1.01] border-[#3B82F6] bg-[#3B82F6]/[0.07]'
            : 'border-white/[0.13] bg-[#12151A]/75 hover:border-white/[0.22]'
        }`}
      >
        <div
          className={`mb-5 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border transition-colors sm:mb-6 ${
            isDragActive
              ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#60A5FA]'
              : 'border-white/[0.1] bg-[#171B22] text-[#CBD2DC]'
          }`}
        >
          <FileUp className="h-6 w-6 shrink-0" aria-hidden="true" />
        </div>

        <h1 className="font-display max-w-xl text-balance text-[28px] font-semibold leading-[1.15] tracking-tight text-[#EEF0F4] sm:text-[38px] sm:leading-[1.12]">
          {isDragActive ? t.heroTitleActive : t.heroTitle}
        </h1>

        <p className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-[#98A2B3] sm:text-[15px]">
          {t.heroSubtitle}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3 sm:mt-8">
          <button
            type="button"
            onClick={onOpenPicker}
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg bg-[#3B82F6] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[#60A5FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            {t.chooseFiles}
          </button>
          <button
            type="button"
            onClick={onOpenPdfTool}
            className="inline-flex h-11 items-center whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#171B22] px-5 text-[14px] font-medium text-[#CBD2DC] transition-colors hover:border-white/[0.22] hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            {t.mergePdfs}
          </button>
        </div>

        <p className="mt-6 flex flex-col items-center justify-center gap-1 text-[12px] text-[#7D8798] sm:flex-row sm:flex-wrap sm:gap-x-2.5 sm:gap-y-1">
          <span>
            <kbd className="font-mono-num text-[#CBD2DC]">{modKey}+V</kbd> {t.pasteHint}
          </span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span>PNG, JPG, WebP, AVIF, ICO, PDF, MP4, WebM</span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span>{t.privacyLine}</span>
        </p>

        {/* Preset bar integrated directly into the viewport frame */}
        <div className="mt-10 w-full max-w-2xl border-t border-white/[0.07] pt-6">
          <div className="mb-3 text-[12px] font-medium text-[#7D8798]">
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
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] ${
                    active
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                      : 'border-white/[0.09] bg-[#171B22] text-[#CBD2DC] hover:border-white/[0.18] hover:text-[#EEF0F4]'
                  }`}
                >
                  {locked && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                  {display.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
