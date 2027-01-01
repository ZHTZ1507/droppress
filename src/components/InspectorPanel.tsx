import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  FolderArchive,
  Lock,
  Play,
  RotateCcw,
  Share2,
  Shield,
  Sparkles,
  Square,
} from 'lucide-react';
import { useState } from 'react';
import { copyTextSafely } from '../lib/appLinks';
import { getEngineCopy, IMAGE_TARGET_PRESETS, parseCustomTargetMb } from '../lib/batchPool';
import { calculateTwoPassBitrate } from '../lib/bitrateMath';
import { formatBytes } from '../lib/format';
import { fmt, getPresetDisplay, type SupportedLocale, type Translations } from '../lib/i18n';
import {
  copyBlobToClipboard,
  formatSavingsHeadline,
  generateSavingsCardBlob,
} from '../lib/shareCard';
import { formatSavedBanner, type ToolModule } from '../lib/smartRouter';
import { STUDIO_PRO_LOCALES } from '../lib/studioProLocales';
import { triggerDownload } from '../lib/zipExporter';
import type {
  DropItem,
  ImageOutputFormat,
  ImageSettings,
  MaxDimensionOption,
  PdfMode,
  PdfSettings,
  Preset,
  VideoSettings,
  WatermarkCornerPos,
} from '../lib/types';
import { UX_LOCALES } from '../lib/uxLocales';
import { AdvancedAccordion } from './AdvancedAccordion';
import { ConfettiBurst } from './ConfettiBurst';
import { SendToMenu } from './SendToMenu';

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
  locale: SupportedLocale;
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
  onClearAll: () => void;
  onDownloadItem: (item: DropItem) => void;
  onExportZip: () => void;
  onExtractPoster: (item: DropItem) => void;
  onEraseSolidBg: (item: DropItem, hex: string, tolerance: number) => void;
  onRemoveAiBg: (item: DropItem) => void;
  onOpenCutoutStudio?: (item: DropItem) => void;
  bgAiProgress: { pct: number; label: string } | null;
  onOpenSavePreset: () => void;
  onOpenProModal: () => void;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onNotify?: (tone: 'info' | 'success' | 'error', message: string) => void;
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
  locale,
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
  onClearAll,
  onDownloadItem,
  onExportZip,
  onExtractPoster,
  onEraseSolidBg,
  onRemoveAiBg,
  onOpenCutoutStudio,
  bgAiProgress,
  onOpenSavePreset,
  onOpenProModal,
  onSendTo,
  onNotify,
}: InspectorPanelProps) {
  const u = UX_LOCALES[locale];
  const sp = STUDIO_PRO_LOCALES[locale];
  const imageCount = items.filter((i) => i.kind === 'image' || i.kind === 'gif').length;
  const pdfCount = items.filter((i) => i.kind === 'pdf').length;
  const videoCount = items.filter((i) => i.kind === 'video').length;
  const completedItems = items.filter((i) => i.status === 'done' && i.output);
  const completedCount = completedItems.length;
  const detectedMetadataFiles = items.filter((i) => i.mediaInfo.metadata?.hasMetadata).length;

  const totalInputBytes = completedItems.reduce((sum, i) => sum + i.file.size, 0);
  const totalOutputBytes = completedItems.reduce((sum, i) => sum + (i.output?.size ?? 0), 0);
  const savedBannerText =
    completedCount > 0
      ? formatSavedBanner(totalInputBytes, totalOutputBytes, u.savedBannerTemplate, formatBytes).text
      : null;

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
        : u.downloadResult;

  const freePdfBlocked = !isPro && activeTab === 'pdf' && pdfSettings.mode === 'merge' && pdfCount > 3;
  const engineCopy = getEngineCopy(locale);
  const [customTargetValue, setCustomTargetValue] = useState('');
  const [customTargetUnit, setCustomTargetUnit] = useState<'kb' | 'mb'>('mb');

  return (
    <aside
      aria-label={t.inspectorImage}
      className="flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-t border-white/[0.08] bg-[#12151A] pb-16 lg:h-full lg:w-[356px] lg:border-t-0 lg:border-l lg:pb-0"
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
                className={`flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-[12.5px] font-medium transition-colors sm:min-h-[34px] ${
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

      {/* Controls body — Progressive Disclosure: ~3 simple defaults + Advanced Options accordion */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Green savings banner */}
        {savedBannerText && (
          <div
            role="status"
            aria-live="polite"
            className="relative flex flex-col gap-2 overflow-visible rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/12 p-3 text-[12.5px] text-[#4ADE80]"
          >
            <ConfettiBurst triggerKey={savedBannerText} />
            <div className="flex items-start gap-2 font-medium">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-mono-num">{savedBannerText}</span>
            </div>
            {completedCount === 1 && completedItems[0]?.output && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDownloadItem(completedItems[0])}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#22C55E] px-3 text-[12.5px] font-semibold text-[#052E16] hover:bg-[#4ADE80] sm:min-h-[36px]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {u.downloadResult}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const item = completedItems[0];
                    if (!item.output) return;
                    const { shareText } = formatSavingsHeadline(item.file.size, item.output.size);
                    const mode = await copyBlobToClipboard(
                      item.output.blob,
                      `${item.output.filename} · ${shareText}`
                    );
                    onNotify?.(
                      mode === 'failed' ? 'error' : 'success',
                      mode === 'image'
                        ? 'Copied image to clipboard.'
                        : mode === 'text'
                          ? 'Copied result summary to clipboard.'
                          : 'Clipboard write unavailable.'
                    );
                  }}
                  title="Copy to Clipboard"
                  aria-label="Copy result to clipboard"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22C55E]/40 bg-[#052E16]/45 text-[#4ADE80] transition-colors hover:bg-[#22C55E]/20 sm:min-h-[36px] sm:min-w-[36px]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const item = completedItems[0];
                    if (!item.output) return;
                    try {
                      const card = await generateSavingsCardBlob({
                        filename: item.output.filename,
                        originalBytes: item.file.size,
                        outputBytes: item.output.size,
                      });
                      const cardUrl = URL.createObjectURL(card);
                      triggerDownload(cardUrl, `droppress-savings-${Date.now()}.png`);
                      window.setTimeout(() => URL.revokeObjectURL(cardUrl), 8000);
                      const { shareText } = formatSavingsHeadline(item.file.size, item.output.size);
                      await copyTextSafely(shareText);
                      onNotify?.('success', 'Saved 1200×630 Share Card & copied stats!');
                    } catch {
                      onNotify?.('error', 'Could not generate Share Savings Card.');
                    }
                  }}
                  title="Share Savings Card"
                  aria-label="Share savings card"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#06B6D4]/40 bg-[#052E16]/45 text-[#67E8F9] transition-colors hover:bg-[#06B6D4]/20 sm:min-h-[36px] sm:min-w-[36px]"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {onSendTo && completedItems[0]?.output && (
                  <SendToMenu
                    file={completedItems[0].output.blob}
                    filename={completedItems[0].output.filename}
                    mimeType={completedItems[0].output.mimeType}
                    excludeTool="media"
                    locale={locale}
                    onSendTo={onSendTo}
                  />
                )}
              </div>
            )}
            {completedCount > 1 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const card = await generateSavingsCardBlob({
                      filename: `${completedCount} files batch`,
                      originalBytes: totalInputBytes,
                      outputBytes: totalOutputBytes,
                    });
                    const cardUrl = URL.createObjectURL(card);
                    triggerDownload(cardUrl, `droppress-savings-${Date.now()}.png`);
                    window.setTimeout(() => URL.revokeObjectURL(cardUrl), 8000);
                    const { shareText } = formatSavingsHeadline(totalInputBytes, totalOutputBytes);
                    await copyTextSafely(shareText);
                    onNotify?.('success', 'Saved 1200×630 Share Card & copied stats!');
                  } catch {
                    onNotify?.('error', 'Could not generate Share Savings Card.');
                  }
                }}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#06B6D4]/40 bg-[#052E16]/40 px-3 text-[12px] font-semibold text-[#67E8F9] hover:bg-[#06B6D4]/18 sm:min-h-[32px]"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Share Savings Card
              </button>
            )}
          </div>
        )}

        {/* IMAGE CONTROLS */}
        {activeTab === 'image' && (
          <div className="space-y-5">
            {/* Control 1: Format */}
            <div>
              <label className="mb-2 block text-[12.5px] font-medium text-[#98A2B3]">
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
                      className={`min-h-[44px] rounded-md text-[12px] font-medium transition-colors sm:min-h-[34px] ${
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
            </div>

            {/* Control 2: Quality Slider */}
            {imageSettings.format !== 'image/png' && (
              <div>
                <div className="mb-2 flex items-center justify-between text-[12.5px]">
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

            {/* Control 2b: Target-Size Auto-Compression Presets */}
            {imageSettings.format !== 'image/png' && imageSettings.format !== 'image/x-icon' && (
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0B0D10]/70 p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#98A2B3]">{engineCopy.targetPresetsTitle}</span>
                  {imageSettings.targetSizeMb !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomTargetValue('');
                        onImageSettingsChange({ targetSizeMb: null });
                      }}
                      className="text-[11px] font-medium text-[#60A5FA] hover:text-[#93C5FD]"
                    >
                      {engineCopy.customTargetClear}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {IMAGE_TARGET_PRESETS.map((preset) => {
                    const active =
                      imageSettings.targetSizeMb !== null &&
                      Math.abs(imageSettings.targetSizeMb - preset.targetMb) < 0.05;
                    const label =
                      preset.id === 'discord'
                        ? engineCopy.presetDiscord
                        : preset.id === 'email'
                          ? engineCopy.presetEmail
                          : engineCopy.presetWebHero;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (!isPro) {
                            onOpenProModal();
                            return;
                          }
                          setCustomTargetValue(
                            preset.targetMb < 1
                              ? String(Math.round(preset.targetMb * 1024))
                              : String(preset.targetMb)
                          );
                          setCustomTargetUnit(preset.targetMb < 1 ? 'kb' : 'mb');
                          onImageSettingsChange({ targetSizeMb: preset.targetMb });
                        }}
                        className={`flex min-h-[42px] min-w-0 flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-[#3B82F6]/65 bg-[#3B82F6]/15 text-[#EEF0F4]'
                            : 'border-white/[0.08] bg-[#14181F] text-[#CBD2DC] hover:border-white/[0.2]'
                        }`}
                      >
                        <span className="w-full truncate text-[11.5px] font-medium leading-tight">{label}</span>
                        <span className="font-mono-num text-[10px] text-[#93C5FD]">{preset.sizeLabel}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="number"
                    min={20}
                    max={200}
                    step={1}
                    aria-label={engineCopy.customTargetLabel}
                    placeholder={engineCopy.customTargetLabel}
                    value={customTargetValue}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCustomTargetValue(next);
                      if (!isPro && next.trim()) {
                        onOpenProModal();
                        return;
                      }
                      onImageSettingsChange({
                        targetSizeMb: parseCustomTargetMb(next, customTargetUnit),
                      });
                    }}
                    className="font-mono-num min-h-[36px] flex-1 rounded-md border border-white/[0.1] bg-[#14181F] px-2.5 text-[16px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none sm:min-h-[32px] sm:text-[12px]"
                  />
                  <div className="flex shrink-0 overflow-hidden rounded-md border border-white/[0.1] bg-[#14181F]">
                    {(['kb', 'mb'] as const).map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => {
                          setCustomTargetUnit(unit);
                          const converted = parseCustomTargetMb(customTargetValue, unit);
                          if (converted !== null) {
                            onImageSettingsChange({ targetSizeMb: converted });
                          }
                        }}
                        className={`h-8 px-2 font-mono-num text-[11px] font-medium ${
                          customTargetUnit === unit
                            ? 'bg-[#3B82F6]/25 text-[#93C5FD]'
                            : 'text-[#7D8798] hover:text-[#CBD2DC]'
                        }`}
                      >
                        {unit === 'kb' ? engineCopy.unitKb : engineCopy.unitMb}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Control 3: Plain-English Privacy Toggle */}
            <div className="rounded-xl border border-white/[0.08] bg-[#0B0D10]/70 p-3.5">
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
                  className={`relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors ${
                    imageSettings.stripMetadata && isPro
                      ? 'border-[#3B82F6] bg-[#3B82F6]'
                      : 'border-white/[0.15] bg-[#1D222B]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      imageSettings.stripMetadata && isPro ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Quick 1-click Background Eraser when an image is present */}
            {(() => {
              const targetImg =
                selectedItem?.kind === 'image'
                  ? selectedItem
                  : items.find((i) => i.kind === 'image') || null;
              if (!targetImg) return null;
              return (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0B0D10]/70 p-3.5">
                  <div className="text-[12.5px] font-medium text-[#EEF0F4]">
                    {t.bgRemovalTitle}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onEraseSolidBg(targetImg, '#ffffff', 42)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#171B22] px-2 text-[12px] font-medium text-[#CBD2DC] hover:border-white/[0.2] hover:text-[#EEF0F4] sm:min-h-[36px]"
                    >
                      <Eraser className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.solidColor}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(bgAiProgress)}
                      onClick={() => (isPro ? onRemoveAiBg(targetImg) : onOpenProModal())}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/12 px-2 text-[12px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20 disabled:opacity-50 sm:min-h-[36px]"
                    >
                      {isPro ? (
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{t.aiCutout}</span>
                    </button>
                  </div>
                  {onOpenCutoutStudio && (
                    <button
                      type="button"
                      onClick={() => onOpenCutoutStudio(targetImg)}
                      className="dp-accent-btn inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {sp.openCutoutStudio}
                    </button>
                  )}
                  {bgAiProgress && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#93C5FD]">
                        <span>{bgAiProgress.label}</span>
                        <span className="font-mono-num">{bgAiProgress.pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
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

            {/* Advanced Options (Hidden by default) */}
            <AdvancedAccordion locale={locale}>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#98A2B3]">{t.navPresets}</span>
                  <button
                    type="button"
                    onClick={() => (isPro ? onOpenSavePreset() : onOpenProModal())}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#60A5FA] hover:text-[#93C5FD]"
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
                        className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-[11.5px] font-medium transition-colors ${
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
                        className={`h-8 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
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

              {/* Sharp Lanczos-3 Upscaler (2x / 4x) */}
              <div>
                <label className="mb-2 block text-[12px] font-medium text-[#98A2B3]">
                  {sp.upscaleLabel}
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0B0D10] p-1">
                  {([1, 2, 4] as const).map((factor) => {
                    const active = (imageSettings.upscaleFactor ?? 1) === factor;
                    return (
                      <button
                        key={factor}
                        type="button"
                        onClick={() => onImageSettingsChange({ upscaleFactor: factor })}
                        className={`h-8 rounded-md font-mono-num text-[11.5px] font-medium transition-colors ${
                          active
                            ? 'bg-[#1D222B] text-[#93C5FD]'
                            : 'text-[#7D8798] hover:text-[#CBD2DC]'
                        }`}
                      >
                        {factor === 1 ? sp.upscaleOff : `${factor}×`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bulk Watermark */}
              <div className="space-y-2">
                <label htmlFor="img-watermark" className="block text-[12px] font-medium text-[#98A2B3]">
                  {sp.watermarkLabel}
                </label>
                <input
                  id="img-watermark"
                  type="text"
                  placeholder={sp.watermarkPlaceholder}
                  value={imageSettings.watermarkText ?? ''}
                  onChange={(e) => onImageSettingsChange({ watermarkText: e.target.value })}
                  className="h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                />
                {(imageSettings.watermarkText ?? '').trim() && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Watermark corner"
                      value={imageSettings.watermarkCorner ?? 'bottom-right'}
                      onChange={(e) =>
                        onImageSettingsChange({
                          watermarkCorner: e.target.value as WatermarkCornerPos,
                        })
                      }
                      className="h-8 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2 text-[11.5px] text-[#EEF0F4]"
                    >
                      <option value="bottom-right">Bottom Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="top-left">Top Left</option>
                      <option value="center">Center Diagonal</option>
                    </select>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={imageSettings.watermarkOpacity ?? 0.65}
                      onChange={(e) =>
                        onImageSettingsChange({ watermarkOpacity: Number(e.target.value) })
                      }
                      aria-label={sp.watermarkOpacity}
                      className="dp-slider w-20"
                    />
                  </div>
                )}
              </div>

              {/* Bulk Auto-Rename Pattern */}
              <div>
                <label htmlFor="img-rename" className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">
                  {sp.autoRenameLabel}
                </label>
                <input
                  id="img-rename"
                  type="text"
                  placeholder={sp.autoRenamePlaceholder}
                  value={imageSettings.autoRenamePattern ?? ''}
                  onChange={(e) => onImageSettingsChange({ autoRenamePattern: e.target.value })}
                  className="font-mono-num h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>

              {imageSettings.format === 'image/avif' && (
                <p className="text-[11.5px] text-[#7D8798]">{t.avifFallbackHint}</p>
              )}
            </AdvancedAccordion>
          </div>
        )}

        {/* PDF CONTROLS */}
        {activeTab === 'pdf' && (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-[12.5px] font-medium text-[#98A2B3]">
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
                      className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border text-[12px] font-medium transition-colors sm:min-h-[36px] ${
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
                  className="font-mono-num h-10 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                />
                <p className="mt-1.5 text-[11.5px] text-[#7D8798]">{t.pageRangeHelp}</p>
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

            <AdvancedAccordion locale={locale}>
              <div className="flex items-center justify-between gap-3">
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
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors ${
                    pdfSettings.stripMetadata && isPro
                      ? 'border-[#3B82F6] bg-[#3B82F6]'
                      : 'border-white/[0.15] bg-[#1D222B]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      pdfSettings.stripMetadata && isPro ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </AdvancedAccordion>
          </div>
        )}

        {/* VIDEO CONTROLS */}
        {activeTab === 'video' && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-[#98A2B3]">{t.targetSizeMb}</span>
                <span className="font-mono-num font-semibold text-[#EEF0F4]">
                  {videoSettings.targetSizeMb} MB
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { mb: 9.6, label: '10 MB' },
                  { mb: 15.6, label: '16 MB' },
                  { mb: 19, label: '20 MB' },
                  { mb: 24, label: '25 MB' },
                ].map((opt) => (
                  <button
                    key={opt.mb}
                    type="button"
                    onClick={() => onVideoSettingsChange({ targetSizeMb: opt.mb })}
                    className={`min-h-[44px] rounded-lg border font-mono-num text-[12px] font-medium transition-colors sm:min-h-[36px] ${
                      Math.abs(videoSettings.targetSizeMb - opt.mb) < 0.25
                        ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                        : 'border-white/[0.08] bg-[#171B22] text-[#CBD2DC] hover:border-white/[0.18]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0B0D10]/70 p-3.5">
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
                className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors ${
                  videoSettings.muteAudio
                    ? 'border-[#3B82F6] bg-[#3B82F6]'
                    : 'border-white/[0.15] bg-[#1D222B]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    videoSettings.muteAudio ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <AdvancedAccordion locale={locale}>
              <div>
                <label htmlFor="vid-target-mb" className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">
                  {t.videoTargetCustom}
                </label>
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
                      className={`h-8 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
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

              {bitratePlan && (
                <div className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#0B0D10]/70 p-3 text-[11.5px]">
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
            </AdvancedAccordion>
          </div>
        )}
      </div>

      {/* Action footer */}
      <div className="space-y-2 border-t border-white/[0.08] bg-[#12151A] p-4">
        {isProcessing ? (
          <button
            type="button"
            onClick={onCancelProcessing}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 text-[13.5px] font-semibold text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/25"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {t.stopProcessing}
          </button>
        ) : freePdfBlocked ? (
          <button
            type="button"
            onClick={onOpenProModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#60A5FA]"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {t.unlockUnlimitedMerge}
          </button>
        ) : (
          <button
            type="button"
            onClick={onProcessAll}
            disabled={items.length === 0}
            className="dp-accent-btn inline-flex min-h-[44px] w-full items-center justify-between rounded-xl px-4 text-[13.5px] font-semibold transition-all disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-2">
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {primaryActionLabel}
            </span>
            <kbd className="font-mono-num rounded bg-black/20 px-1.5 py-0.5 text-[11px] font-semibold">
              {modKey}↵
            </kbd>
          </button>
        )}

        <div className="flex items-center gap-2">
          {completedCount > 1 && (
            <button
              type="button"
              onClick={() => (isPro ? onExportZip() : onOpenProModal())}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#171B22] px-3 text-[12.5px] font-medium text-[#EEF0F4] transition-colors hover:border-white/[0.24] hover:bg-[#1D222B] sm:min-h-[38px]"
            >
              {!isPro && <Lock className="h-3.5 w-3.5 text-[#7D8798]" aria-hidden="true" />}
              <FolderArchive className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              {fmt(t.downloadZipCount, { n: completedCount })}
            </button>
          )}
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 text-[12px] font-medium text-[#98A2B3] transition-colors hover:text-[#EEF0F4] sm:min-h-[38px]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{u.startOver}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
