import { BookmarkPlus, Lock, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { fmt, getPresetDisplay, type Translations } from '../lib/i18n';
import type { ImageSettings, Preset, VideoSettings } from '../lib/types';

interface PresetsModalProps {
  isOpen: boolean;
  isPro: boolean;
  presets: Preset[];
  customPresets: Preset[];
  currentImageSettings: ImageSettings;
  currentVideoSettings: VideoSettings;
  t: Translations;
  onClose: () => void;
  onApplyPreset: (preset: Preset) => void;
  onSaveCustomPreset: (name: string, category: 'all' | 'image' | 'video') => void;
  onDeleteCustomPreset: (id: string) => void;
  onOpenProModal: () => void;
}

export function PresetsModal({
  isOpen,
  isPro,
  presets,
  customPresets,
  currentImageSettings,
  currentVideoSettings,
  t,
  onClose,
  onApplyPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onOpenProModal,
}: PresetsModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'all' | 'image' | 'video'>('image');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!isPro) {
      onOpenProModal();
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.presetsNameRequired);
      return;
    }
    try {
      onSaveCustomPreset(trimmed, category);
      setName('');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.presetsSaveError);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="presets-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.12] bg-[#12151A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <h2 id="presets-modal-title" className="font-display text-[17px] font-semibold text-[#EEF0F4]">
            {t.navPresets}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.dismissMessage}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] hover:bg-white/[0.06] hover:text-[#EEF0F4]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Save current settings form */}
          <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0B0D10]/70 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#EEF0F4]">
                <BookmarkPlus className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                {t.presetsSaveCurrent}
              </span>
              {!isPro && (
                <button
                  type="button"
                  onClick={onOpenProModal}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#98A2B3] hover:text-[#60A5FA]"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {t.proBadge}
                </button>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                placeholder={t.presetsNamePlaceholder}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                maxLength={28}
                className="h-9 flex-1 rounded-md border border-white/[0.1] bg-[#12151A] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'all' | 'image' | 'video')}
                aria-label={t.targetPreset}
                className="h-9 rounded-md border border-white/[0.1] bg-[#12151A] px-2.5 text-[12.5px] text-[#CBD2DC] focus:border-[#3B82F6] focus:outline-none"
              >
                <option value="image">{t.presetsCatImage}</option>
                <option value="video">{t.presetsCatVideo}</option>
                <option value="all">{t.presetsCatBoth}</option>
              </select>
              <button
                type="submit"
                className="h-9 shrink-0 rounded-md bg-[#3B82F6] px-4 text-[12.5px] font-semibold text-white hover:bg-[#60A5FA]"
              >
                {t.save}
              </button>
            </div>
            <p className="font-mono-num text-[11px] text-[#7D8798]">
              {fmt(t.presetsSummaryLine, {
                fmt: currentImageSettings.format.split('/')[1].toUpperCase(),
                q: currentImageSettings.quality,
                exif: currentImageSettings.stripMetadata ? t.presetsStripExifTag : '',
                mb: currentVideoSettings.targetSizeMb,
              })}
            </p>
            {error && <p className="text-[12px] text-[#F87171]">{error}</p>}
          </form>

          {/* Saved custom presets */}
          {customPresets.length > 0 && (
            <div>
              <h3 className="mb-2 text-[12px] font-medium text-[#98A2B3]">{t.presetsSavedHeading}</h3>
              <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08]">
                {customPresets.map((preset) => (
                  <li key={preset.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyPreset(preset);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-[13px] font-medium text-[#EEF0F4] hover:text-[#60A5FA]">
                        {preset.name}
                      </div>
                      <div className="truncate text-[11.5px] text-[#7D8798]">{preset.description}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(preset.id)}
                      aria-label={`${t.clear} ${preset.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7D8798] hover:bg-white/[0.06] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Built-in presets */}
          <div>
            <h3 className="mb-2 text-[12px] font-medium text-[#98A2B3]">{t.presetsBuiltInHeading}</h3>
            <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08]">
              {presets
                .filter((p) => !p.isCustom)
                .map((preset) => {
                  const locked = Boolean(preset.isProOnly && !isPro);
                  const display = getPresetDisplay(preset, t);
                  return (
                    <li key={preset.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#EEF0F4]">
                          {locked && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                          {display.name}
                        </div>
                        <div className="text-[11.5px] text-[#7D8798]">{display.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (locked) {
                            onOpenProModal();
                          } else {
                            onApplyPreset(preset);
                            onClose();
                          }
                        }}
                        className="shrink-0 rounded-md border border-white/[0.1] bg-[#171B22] px-3 py-1.5 text-[12px] font-medium text-[#CBD2DC] hover:border-white/[0.2] hover:text-[#EEF0F4]"
                      >
                        {locked ? t.unlock : t.apply}
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
