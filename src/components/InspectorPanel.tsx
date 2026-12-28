import {
  BookmarkPlus,
  Camera,
  Eraser,
  FolderArchive,
  Lock,
  Play,
  Shield,
  Sparkles,
  Square,
} from 'lucide-react';
import { calculateTwoPassBitrate } from '../lib/bitrateMath';
import { formatBytes } from '../lib/format';
import { fmt, getPresetDisplay, type Translations } from '../lib/i18n';
import type {
  DropItem,
  ImageOutputFormat,
  ImageSettings,
  MaxDimensionOption,
  PdfMode,
  PdfSettings,
  Preset,
  VideoSettings,
} from '../lib/types';

export type InspectorTab = 'image' | 'pdf' | 'video';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  items: DropItem[];
  selectedItem: DropItem | null;
  presets: Preset[];
  activePresetId: string | null;
  isPro: boolean;
  isProcessing: boolean;
  isMac: boolean;
  t: Translations;
  imageSettings: ImageSettings;
  pdfSettings: PdfSettings;
  videoSettings: VideoSettings;
  onImageSettingsChange: (patch: Partial<ImageSettings>) => void;
  onPdfSettingsChange: (patch: Partial<PdfSettings>) => void;
  onVideoSettingsChange: (patch: Partial<VideoSettings>) => void;
  onSelectPreset: (preset: Preset) => void;
  onProcessAll: () => void;
  onCancelProcessing: () => void;
  onExportZip: () => void;
  onExtractPoster: (item: DropItem) => void;
  onEraseSolidBg: (item: DropItem, hex: string, tolerance: number) => void;
  onRemoveAiBg: (item: DropItem) => void;
  bgAiProgress: { pct: number; label: string } | null;
  onOpenSavePreset: () => void;
  onOpenProModal: () => void;
}

const IMAGE_FORMATS: { id: ImageOutputFormat; label: string }[] = [
  { id: 'image/webp', label: 'WebP' },
  { id: 'image/jpeg', label: 'JPEG' },
  { id: 'image/png', label: 'PNG' },
  { id: 'image/avif', label: 'AVIF' },
  { id: 'image/x-icon', label: 'ICO' },
];

const MAX_DIMS: { id: MaxDimensionOption; label: string }[] = [
  { id: 0, label: 'Orig' },
  { id: 2560, label: '2560' },
  { id: 1920, label: '1920' },
  { id: 1280, label: '1280' },
  { id: 800, label: '800' },
];

export function InspectorPanel({
  activeTab,
  onChangeTab,
  items,
  selectedItem,
  presets,
  activePresetId,
  isPro,
  isProcessing,
  isMac,
  t,
  imageSettings,
  pdfSettings,
  videoSettings,
  onImageSettingsChange,
  onPdfSettingsChange,
  onVideoSettingsChange,
  onSelectPreset,
  onProcessAll,
  onCancelProcessing,
  onExportZip,
  onExtractPoster,
  onEraseSolidBg,
  onRemoveAiBg,
  bgAiProgress,
  onOpenSavePreset,
  onOpenProModal,
}: InspectorPanelProps) {
  const imageCount = items.filter((i) => i.kind === 'image' || i.kind === 'gif').length;
  const pdfCount = items.filter((i) => i.kind === 'pdf').length;
  const videoCount = items.filter((i) => i.kind === 'video').length;
  const completedCount = items.filter((i) => i.status === 'done' && i.output).length;
  const detectedMetadataFiles = items.filter((i) => i.mediaInfo.metadata?.hasMetadata).length;

  const activeVideoItem =
    selectedItem?.kind === 'video'
      ? selectedItem
      : items.find((i) => i.kind === 'video') || null;

  const bitratePlan = activeVideoItem
    ? calculateTwoPassBitrate({
        targetSizeMb: videoSettings.targetSizeMb,
        durationSeconds: activeVideoItem.mediaInfo.duration || 30,
        sourceWidth: activeVideoItem.mediaInfo.width || 1280,
        sourceHeight: activeVideoItem.mediaInfo.height || 720,
        sourceSizeBytes: activeVideoItem.file.size,
        audioKbps: videoSettings.audioKbps,
        muteAudio: videoSettings.muteAudio,
        maxHeight: videoSettings.maxHeight,
        fps: videoSettings.fps,
      })
    : null;

  const pdfModes: { id: PdfMode; label: string; pro?: boolean }[] = [
    { id: 'optimize', label: t.pdfModeOptimize },
    { id: 'merge', label: t.pdfModeMerge },
    { id: 'split-range', label: t.pdfModeSplit },
    { id: 'burst-zip', label: t.pdfModeBurst, pro: true },
  ];

  const modKey = isMac ? '⌘' : 'Ctrl';
  const primaryActionLabel =
    activeTab === 'pdf' && pdfSettings.mode === 'merge' && pdfCount >= 2
      ? fmt(t.mergeNPdfs, { n: pdfCount })
      : items.length > 1
        ? fmt(t.processFiles, { n: items.length })
        : t.processFile;

  const freePdfBlocked = !isPro && activeTab === 'pdf' && pdfSettings.mode === 'merge' && pdfCount > 3;

  return (
    <aside
      aria-label="Compression controls"
      className="flex w-full shrink-0 flex-col border-t border-white/[0.08] bg-[#12151A] lg:w-[348px] lg:border-t-0 lg:border-l"
    >
      {/* Mode selector */}
      <div className="border-b border-white/[0.08] px-4 py-3">
        <div
          role="tablist"
          aria-label="Tool category"
          className="grid grid-cols-3 gap-1 rounded-lg bg-[#0B0D10] p-1"
        >
          {(
            [
              { id: 'image', label: t.inspectorImage, count: imageCount },
              { id: 'pdf', label: t.inspectorPdf, count: pdfCount },
              { id: 'video', label: t.inspectorVideo, count: videoCount },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeTab(tab.id)}
                className={`flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-[12.5px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1D222B] text-[#EEF0F4]'
                    : 'text-[#7D8798] hover:text-[#CBD2DC]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className="font-mono-num text-[11px] text-[#7D8798]">{tab.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls body */}
      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {/* Quick presets */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#98A2B3]">{t.navPresets}</span>
            <button
              type="button"
              onClick={() => (isPro ? onOpenSavePreset() : onOpenProModal())}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#60A5FA] transition-colors hover:text-[#93C5FD]"
            >
              {isPro ? (
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3 w-3" aria-hidden="true" />
              )}
              {t.save}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => {
              const active = activePresetId === preset.id;
              const locked = Boolean(preset.isProOnly && !isPro);
              const display = getPresetDisplay(preset, t);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => (locked ? onOpenProModal() : onSelectPreset(preset))}
                  className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                      : 'border-white/[0.08] bg-[#171B22] text-[#CBD2DC] hover:border-white/[0.18]'
                  }`}
                >
                  {locked && <Lock className="h-2.5 w-2.5 text-[#7D8798]" aria-hidden="true" />}
                  {display.name}
                </button>
              );
            })}
          </div>
        </div>

        <hr className="border-white/[0.07]" />

        {/* IMAGE CONTROLS */}
        {activeTab === 'image' && (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-[12px] font-medium text-[#98A2B3]">
                {t.outputFormat}
              </label>
              <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#0B0D10] p-1">
                {IMAGE_FORMATS.map((fmtItem) => {
                  const active = imageSettings.format === fmtItem.id;
                  return (
                    <button
                      key={fmtItem.id}
                      type="button"
                      onClick={() => onImageSettingsChange({ format: fmtItem.id })}
                      className={`h-8 rounded-md text-[12px] font-medium transition-colors ${
                        active
                          ? 'bg-[#1D222B] text-[#EEF0F4]'
                          : 'text-[#7D8798] hover:text-[#CBD2DC]'
                      }`}
                    >
                      {fmtItem.label}
                    </button>
                  );
                })}
              </div>
              {imageSettings.format === 'image/avif' && (
                <p className="mt-1.5 text-[11.5px] text-[#7D8798]">
                  {t.avifFallbackHint}
                </p>
              )}
            </div>

            {imageSettings.format !== 'image/png' && (
              <div>
                <div className="mb-2 flex items-center justify-between text-[12px]">
                  <label htmlFor="img-quality" className="font-medium text-[#98A2B3]">
                    {t.quality}
                  </label>
                  <span className="font-mono-num text-[#EEF0F4]">{imageSettings.quality}%</span>
                </div>
                <input
                  id="img-quality"
                  type="range"
                  min={15}
                  max={100}
                  step={1}
                  value={imageSettings.quality}
                  onChange={(e) =>
                    onImageSettingsChange({
                      quality: Number(e.target.value),
                      targetSizeMb: null,
                    })
                  }
                  className="dp-slider"
                />
              </div>
            )}

            <div>
              <label className="mb-2 block text-[12px] font-medium text-[#98A2B3]">
                {t.maxDimension}
              </label>
              <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#0B0D10] p-1">
                {MAX_DIMS.map((dim) => {
                  const active = imageSettings.maxDimension === dim.id;
                  return (
                    <button
                      key={dim.id}
                      type="button"
                      onClick={() => onImageSettingsChange({ maxDimension: dim.id })}
                      className={`h-7 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-[#1D222B] text-[#EEF0F4]'
                          : 'text-[#7D8798] hover:text-[#CBD2DC]'
                      }`}
                    >
                      {dim.id === 0 ? t.origDim : dim.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target size cap (Pro custom input) */}
            <div>
              <div className="mb-2 flex items-center justify-between text-[12px]">
                <label htmlFor="img-target-mb" className="font-medium text-[#98A2B3]">
                  {t.maxFileSizeMb}
                </label>
                {!isPro && (
                  <button
                    type="button"
                    onClick={onOpenProModal}
                    className="inline-flex items-center gap-1 text-[11px] text-[#98A2B3] hover:text-[#EEF0F4]"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {t.customPro}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="img-target-mb"
                  type="number"
                  min={0.1}
                  max={100}
                  step={0.5}
                  disabled={!isPro}
                  placeholder={t.optionalPlaceholder}
                  value={imageSettings.targetSizeMb ?? ''}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    onImageSettingsChange({
                      targetSizeMb: val ? Math.max(0.1, Number(val)) : null,
                    });
                  }}
                  className="font-mono-num h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                />
                {imageSettings.targetSizeMb !== null && (
                  <button
                    type="button"
                    onClick={() => onImageSettingsChange({ targetSizeMb: null })}
                    className="h-9 shrink-0 rounded-md border border-white/[0.1] px-2.5 text-[12px] text-[#98A2B3] hover:text-[#EEF0F4]"
                  >
                    {t.clear}
                  </button>
                )}
              </div>
            </div>

            {/* EXIF privacy scrubber */}
            <div className="rounded-lg border border-white/[0.08] bg-[#0B0D10]/70 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#EEF0F4]">
                    <Shield className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                    {t.stripExifTitle}
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[#7D8798]">
                    {detectedMetadataFiles > 0
                      ? fmt(
                          detectedMetadataFiles === 1 ? t.stripExifDetectedOne : t.stripExifDetectedMany,
                          { n: detectedMetadataFiles }
                        )
                      : t.stripExifDesc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={imageSettings.stripMetadata}
                  aria-label={t.stripExifTitle}
                  onClick={() => {
                    if (!isPro) {
                      onOpenProModal();
                      return;
                    }
                    onImageSettingsChange({ stripMetadata: !imageSettings.stripMetadata });
                  }}
                  className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                    imageSettings.stripMetadata && isPro
                      ? 'border-[#3B82F6] bg-[#3B82F6]'
                      : 'border-white/[0.15] bg-[#1D222B]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      imageSettings.stripMetadata && isPro ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
              {!isPro && (
                <button
                  type="button"
                  onClick={onOpenProModal}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#98A2B3] hover:text-[#60A5FA]"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {t.unlockWithPro}
                </button>
              )}
            </div>

            {/* Background Removal (Free Solid-Color + Pro Lazy-Loaded AI) */}
            {(() => {
              const targetImg =
                selectedItem?.kind === 'image'
                  ? selectedItem
                  : items.find((i) => i.kind === 'image') || null;
              if (!targetImg) return null;
              return (
                <div className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#0B0D10]/70 p-3.5">
                  <div className="text-[12.5px] font-medium text-[#EEF0F4]">
                    {t.bgRemovalTitle}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEraseSolidBg(targetImg, '#ffffff', 42)}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-white/[0.1] bg-[#171B22] px-2 text-[11.5px] font-medium text-[#CBD2DC] hover:border-white/[0.2] hover:text-[#EEF0F4]"
                    >
                      <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.solidColor}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(bgAiProgress)}
                      onClick={() => (isPro ? onRemoveAiBg(targetImg) : onOpenProModal())}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[#3B82F6]/35 bg-[#3B82F6]/12 px-2 text-[11.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20 disabled:opacity-50"
                    >
                      {isPro ? (
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      )}
                      {t.aiCutout}
                    </button>
                  </div>
                  {bgAiProgress && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#93C5FD]">
                        <span>{bgAiProgress.label}</span>
                        <span className="font-mono-num">{bgAiProgress.pct}%</span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full bg-[#3B82F6] transition-all duration-150"
                          style={{ width: `${bgAiProgress.pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* PDF CONTROLS */}
        {activeTab === 'pdf' && (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-[12px] font-medium text-[#98A2B3]">
                {t.pdfOperation}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {pdfModes.map((m) => {
                  const active = pdfSettings.mode === m.id;
                  const locked = Boolean(m.pro && !isPro);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        locked ? onOpenProModal() : onPdfSettingsChange({ mode: m.id })
                      }
                      className={`flex h-9 items-center justify-center gap-1.5 rounded-md border text-[12px] font-medium transition-colors ${
                        active
                          ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                          : 'border-white/[0.08] bg-[#171B22] text-[#CBD2DC] hover:border-white/[0.18]'
                      }`}
                    >
                      {locked && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {pdfSettings.mode === 'split-range' && (
              <div>
                <label
                  htmlFor="pdf-split-range"
                  className="mb-2 block text-[12px] font-medium text-[#98A2B3]"
                >
                  {t.pageRange}
                </label>
                <input
                  id="pdf-split-range"
                  type="text"
                  placeholder={t.pageRangePlaceholder}
                  value={pdfSettings.splitRange}
                  onChange={(e) => onPdfSettingsChange({ splitRange: e.target.value })}
                  className="font-mono-num h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                />
                <p className="mt-1.5 text-[11.5px] text-[#7D8798]">
                  {t.pageRangeHelp}
                </p>
              </div>
            )}

            {pdfSettings.mode === 'merge' && (
              <div className="rounded-lg border border-white/[0.08] bg-[#0B0D10]/70 p-3.5 text-[12px] leading-relaxed text-[#98A2B3]">
                {pdfCount < 2
                  ? t.pdfMergeNeedTwo
                  : freePdfBlocked
                    ? fmt(t.pdfMergeFreeLimit, { n: pdfCount })
                    : fmt(t.pdfMergeReady, { n: pdfCount })}
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0B0D10]/70 p-3.5">
              <div>
                <div className="text-[12.5px] font-medium text-[#EEF0F4]">{t.stripPdfMeta}</div>
                <div className="text-[11.5px] text-[#7D8798]">{t.stripPdfMetaDesc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={pdfSettings.stripMetadata}
                aria-label={t.stripPdfMeta}
                onClick={() => {
                  if (!isPro) {
                    onOpenProModal();
                    return;
                  }
                  onPdfSettingsChange({ stripMetadata: !pdfSettings.stripMetadata });
                }}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                  pdfSettings.stripMetadata && isPro
                    ? 'border-[#3B82F6] bg-[#3B82F6]'
                    : 'border-white/[0.15] bg-[#1D222B]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    pdfSettings.stripMetadata && isPro ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* VIDEO CONTROLS */}
        {activeTab === 'video' && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between text-[12px]">
                <label htmlFor="vid-target-mb" className="font-medium text-[#98A2B3]">
                  {t.targetSizeMb}
                </label>
                {!isPro && (
                  <button
                    type="button"
                    onClick={onOpenProModal}
                    className="inline-flex items-center gap-1 text-[11px] text-[#98A2B3] hover:text-[#EEF0F4]"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {t.customPro}
                  </button>
                )}
              </div>
              <div className="mb-2 grid grid-cols-3 gap-1.5">
                {[
                  { mb: 9.6, label: '10 MB' },
                  { mb: 19, label: '20 MB' },
                  { mb: 24, label: '25 MB' },
                ].map((opt) => (
                  <button
                    key={opt.mb}
                    type="button"
                    onClick={() => onVideoSettingsChange({ targetSizeMb: opt.mb })}
                    className={`h-8 rounded-md border font-mono-num text-[12px] font-medium transition-colors ${
                      Math.abs(videoSettings.targetSizeMb - opt.mb) < 0.2
                        ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                        : 'border-white/[0.08] bg-[#171B22] text-[#CBD2DC] hover:border-white/[0.18]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                id="vid-target-mb"
                type="number"
                min={0.5}
                max={250}
                step={0.5}
                disabled={!isPro}
                value={videoSettings.targetSizeMb}
                onChange={(e) =>
                  onVideoSettingsChange({
                    targetSizeMb: Math.max(0.5, Number(e.target.value) || 9.6),
                  })
                }
                className="font-mono-num h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4] focus:border-[#3B82F6] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
              />
            </div>

            <div>
              <label className="mb-2 block text-[12px] font-medium text-[#98A2B3]">
                {t.resolutionCap}
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0B0D10] p-1">
                {(
                  [
                    { id: 0, label: t.autoOption },
                    { id: 1080, label: '1080p' },
                    { id: 720, label: '720p' },
                    { id: 480, label: '480p' },
                  ] as const
                ).map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => onVideoSettingsChange({ maxHeight: res.id })}
                    className={`h-7 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
                      videoSettings.maxHeight === res.id
                        ? 'bg-[#1D222B] text-[#EEF0F4]'
                        : 'text-[#7D8798] hover:text-[#CBD2DC]'
                    }`}
                  >
                    {res.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-[12.5px] font-medium text-[#EEF0F4]">{t.muteAudio}</div>
                <div className="text-[11.5px] text-[#7D8798]">{t.muteAudioDesc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={videoSettings.muteAudio}
                aria-label={t.muteAudio}
                onClick={() => onVideoSettingsChange({ muteAudio: !videoSettings.muteAudio })}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                  videoSettings.muteAudio
                    ? 'border-[#3B82F6] bg-[#3B82F6]'
                    : 'border-white/[0.15] bg-[#1D222B]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    videoSettings.muteAudio ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {bitratePlan && (
              <div className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#0B0D10]/70 p-3.5 text-[11.5px]">
                <div className="font-medium text-[#EEF0F4]">{t.twoPassPlan}</div>
                <div className="font-mono-num text-[#98A2B3]">
                  {fmt(t.pass1Budget, {
                    total: bitratePlan.totalKbps.toLocaleString(),
                    audio: bitratePlan.audioKbps,
                  })}
                </div>
                <div className="font-mono-num text-[#93C5FD]">
                  {fmt(t.pass2Encode, {
                    video: bitratePlan.videoKbps.toLocaleString(),
                    w: bitratePlan.outputWidth,
                    h: bitratePlan.outputHeight,
                    fps: bitratePlan.recommendedFps,
                  })}
                </div>
                {bitratePlan.alreadyFits && (
                  <p className="pt-1 text-[#4ADE80]">
                    {fmt(t.sourceAlreadyFits, {
                      size: formatBytes(activeVideoItem!.file.size),
                      mb: videoSettings.targetSizeMb,
                    })}
                  </p>
                )}
                {bitratePlan.qualityWarning && (
                  <p className="pt-1 text-[#FBBF24]">
                    {bitratePlan.qualityWarning.includes('Very tight')
                      ? t.warnVeryTight
                      : t.warnHeavyComp}
                  </p>
                )}
              </div>
            )}

            {activeVideoItem && (
              <button
                type="button"
                onClick={() => onExtractPoster(activeVideoItem)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.1] bg-[#171B22] text-[12px] font-medium text-[#CBD2DC] transition-colors hover:border-white/[0.2] hover:text-[#EEF0F4]"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                {t.extractKeyframe}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Action footer */}
      <div className="space-y-2 border-t border-white/[0.08] bg-[#12151A] p-4">
        {isProcessing ? (
          <button
            type="button"
            onClick={onCancelProcessing}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 text-[13.5px] font-semibold text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/25"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {t.stopProcessing}
          </button>
        ) : freePdfBlocked ? (
          <button
            type="button"
            onClick={onOpenProModal}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#60A5FA]"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {t.unlockUnlimitedMerge}
          </button>
        ) : (
          <button
            type="button"
            onClick={onProcessAll}
            disabled={items.length === 0}
            className="inline-flex h-10 w-full items-center justify-between rounded-lg bg-[#3B82F6] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#60A5FA] disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-2">
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {primaryActionLabel}
            </span>
            <kbd className="font-mono-num rounded bg-black/20 px-1.5 py-0.5 text-[11px] font-semibold text-white">
              {modKey}↵
            </kbd>
          </button>
        )}

        {completedCount > 1 && (
          <button
            type="button"
            onClick={() => (isPro ? onExportZip() : onOpenProModal())}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#171B22] text-[12.5px] font-medium text-[#EEF0F4] transition-colors hover:border-white/[0.24] hover:bg-[#1D222B]"
          >
            {!isPro && <Lock className="h-3.5 w-3.5 text-[#7D8798]" aria-hidden="true" />}
            <FolderArchive className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
            {fmt(t.downloadZipCount, { n: completedCount })}
          </button>
        )}
      </div>
    </aside>
  );
}
