import {
  Camera,
  Captions,
  Copy,
  Cpu,
  Download,
  Film,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Scissors,
  Share2,
  Sliders,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copyTextSafely } from '../lib/appLinks';
import { calculateTwoPassBitrate } from '../lib/bitrateMath';
import { formatBytes, formatDuration } from '../lib/format';
import { fmt, type SupportedLocale, type Translations } from '../lib/i18n';
import { createSampleVideoFile } from '../lib/sampleFiles';
import {
  copyBlobToClipboard,
  formatSavingsHeadline,
  generateSavingsCardBlob,
} from '../lib/shareCard';
import { formatSavedBanner, type ToolModule } from '../lib/smartRouter';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { STUDIO_PRO_LOCALES } from '../lib/studioProLocales';
import type { ProcessedOutput, VideoSettings } from '../lib/types';
import { UX_LOCALES } from '../lib/uxLocales';
import { triggerDownload } from '../lib/zipExporter';
import {
  convertVideoToAnimatedGif,
  extractVideoPosterFrame,
  probeHardwareVideoAccel,
  probeVideoMetadata,
  shrinkVideoFile,
} from '../lib/videoProcessor';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { AdvancedAccordion } from './AdvancedAccordion';
import { ConfettiBurst } from './ConfettiBurst';
import { ProgressRing } from './ProgressRing';
import { SendToMenu } from './SendToMenu';
import { ToolStepHeader } from './ToolStepHeader';

interface VideoShrinkerViewProps {
  isPro: boolean;
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'info' | 'success' | 'error', message: string) => void;
  onOpenPhotoBundle?: () => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onRecordSavings?: (originalBytes: number, outputBytes: number, celebrate?: boolean) => void;
}

const TARGET_PRESETS = [
  { mb: 10, label: '10 MB' },
  { mb: 16, label: '16 MB' },
  { mb: 20, label: '20 MB' },
  { mb: 25, label: '25 MB' },
];
const RES_OPTIONS: { id: 0 | 1080 | 720 | 480; label: string }[] = [
  { id: 0, label: 'Orig' },
  { id: 1080, label: '1080p' },
  { id: 720, label: '720p' },
  { id: 480, label: '480p' },
];
const FPS_OPTIONS: (0 | 30 | 24)[] = [0, 30, 24];

const DEFAULT_VIDEO_STATE: VideoSettings = {
  targetSizeMb: 10,
  audioKbps: 96,
  maxHeight: 720,
  fps: 0,
  muteAudio: false,
  preferHardwareAccel: true,
  trimStart: 0,
  trimEnd: 0,
  captionText: '',
  captionPosition: 'bottom',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  grayscale: 0,
};

export function VideoShrinkerView({
  isPro,
  locale = 'en',
  initialFile,
  t,
  onOpenProModal,
  onNotify,
  onOpenPhotoBundle,
  onSaveToVault,
  onSendTo,
  onRecordSavings,
}: VideoShrinkerViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const sp = STUDIO_PRO_LOCALES[locale];
  const u = UX_LOCALES[locale];
  const filterPresets = [
    { id: 'none', label: s.vidFilterNatural, brightness: 100, contrast: 100, saturation: 100, grayscale: 0 },
    { id: 'vivid', label: s.vidFilterVivid, brightness: 106, contrast: 114, saturation: 132, grayscale: 0 },
    { id: 'bw', label: s.vidFilterBw, brightness: 102, contrast: 116, saturation: 100, grayscale: 100 },
    { id: 'cinema', label: s.vidFilterCinema, brightness: 96, contrast: 122, saturation: 86, grayscale: 0 },
  ] as const;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const outputUrlRef = useRef<string | null>(null);
  const originalVaultIdRef = useRef<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ width?: number; height?: number; duration?: number }>({});
  const [settings, setSettings] = useState<VideoSettings>(DEFAULT_VIDEO_STATE);
  const [isEncoding, setIsEncoding] = useState(false);
  const [gifBusy, setGifBusy] = useState(false);
  const [hwSupported, setHwSupported] = useState<boolean | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [progress, setProgress] = useState(0);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [dragActive, setDragActive] = useState(false);

  previewUrlRef.current = previewUrl;
  outputUrlRef.current = output?.url ?? null;

  useEffect(() => {
    void probeHardwareVideoAccel().then(setHwSupported);
    return () => {
      abortRef.current?.abort();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
    };
  }, []);

  const loadFile = useCallback(
    async (selected: File) => {
      if (!selected.type.startsWith('video/') && selected.type !== 'image/gif') {
        onNotify('error', t.toastUnsupported);
        return;
      }
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
      setOutput(null);
      setProgress(0);
      setFile(selected);
      const url = URL.createObjectURL(selected);
      setPreviewUrl(url);

      if (selected.type.startsWith('video/')) {
        const probed = await probeVideoMetadata(selected);
        setMeta(probed);
        setSettings((prev) => ({
          ...prev,
          trimStart: 0,
          trimEnd: probed.duration ? Math.round(probed.duration * 10) / 10 : 0,
        }));
      } else {
        setMeta({});
      }

      if (onSaveToVault) {
        try {
          const rec = await onSaveToVault({
            file: selected,
            name: selected.name,
            role: 'original',
            toolUsed: t.navVideo,
          });
          originalVaultIdRef.current = rec?.id ?? null;
        } catch {
          // ignore vault error
        }
      }
    },
    [onNotify, onSaveToVault, t.navVideo, t.toastUnsupported]
  );

  useEffect(() => {
    if (initialFile?.file) {
      void loadFile(initialFile.file);
    }
  }, [initialFile?.token, initialFile?.file, loadFile]);

  const handleReset = () => {
    abortRef.current?.abort();
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
    setFile(null);
    setPreviewUrl(null);
    setMeta({});
    setOutput(null);
    setProgress(0);
    setIsEncoding(false);
    setSettings(DEFAULT_VIDEO_STATE);
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    try {
      const sample = await createSampleVideoFile();
      await loadFile(sample);
      onNotify('success', `${sample.name} (${formatBytes(sample.size)})`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.toastProcessingFailed);
    } finally {
      setLoadingSample(false);
    }
  };

  const fullDuration = meta.duration && meta.duration > 0 ? meta.duration : 10;
  const effectiveStart = Math.max(0, Math.min(settings.trimStart ?? 0, Math.max(0, fullDuration - 0.5)));
  const effectiveEnd =
    settings.trimEnd && settings.trimEnd > effectiveStart
      ? Math.min(settings.trimEnd, fullDuration)
      : fullDuration;
  const clipDuration = Math.max(0.5, effectiveEnd - effectiveStart);

  const plan = useMemo(() => {
    if (!file) return null;
    return calculateTwoPassBitrate({
      targetSizeMb: settings.targetSizeMb,
      durationSeconds: clipDuration,
      sourceWidth: meta.width || 1280,
      sourceHeight: meta.height || 720,
      sourceSizeBytes: file.size,
      audioKbps: settings.audioKbps,
      muteAudio: settings.muteAudio,
      maxHeight: settings.maxHeight,
      fps: settings.fps,
    });
  }, [clipDuration, file, meta.height, meta.width, settings]);

  const liveCssFilter = `brightness(${settings.brightness ?? 100}%) contrast(${settings.contrast ?? 100}%) saturate(${settings.saturation ?? 100}%) grayscale(${settings.grayscale ?? 0}%)`;

  const handleShrink = async () => {
    if (!file || isEncoding) return;
    const isGif = file.type === 'image/gif';
    if (isGif) {
      onNotify('info', t.videoDropSub);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsEncoding(true);
    setProgress(2);

    try {
      const result = await shrinkVideoFile(
        file,
        {
          ...settings,
          trimStart: isPro ? effectiveStart : 0,
          trimEnd: isPro ? effectiveEnd : undefined,
        },
        (pct) => setProgress(pct),
        controller.signal
      );
      if (output?.url) URL.revokeObjectURL(output.url);
      setOutput(result);
      onRecordSavings?.(file.size, result.size, true);
      onNotify('success', fmt(t.videoReadyToast, { size: formatBytes(result.size) }));
      if (onSaveToVault) {
        void onSaveToVault({
          file: result.blob,
          name: result.filename,
          role: 'enhanced',
          toolUsed: t.navVideo,
          originalSize: file.size,
          pairedId: originalVaultIdRef.current ?? undefined,
        });
      }
    } catch (err) {
      if ((err instanceof Error ? err.message : '').toLowerCase().includes('cancel')) {
        onNotify('info', t.toastCanceled);
      } else {
        onNotify('error', err instanceof Error ? err.message : t.toastProcessingFailed);
      }
    } finally {
      setIsEncoding(false);
    }
  };

  const handleSaveFrame = async () => {
    if (!file || file.type === 'image/gif') return;
    try {
      const frame = await extractVideoPosterFrame(file);
      const a = document.createElement('a');
      a.href = frame.url;
      a.download = frame.filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(frame.url), 8000);
      onNotify('success', fmt(t.toastSavedKeyframe, { name: frame.filename, size: formatBytes(frame.size) }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.toastKeyframeFailed);
    }
  };

  const handleConvertToGif = async () => {
    if (!file || file.type === 'image/gif' || gifBusy) return;
    setGifBusy(true);
    setProgress(4);
    try {
      const gifOut = await convertVideoToAnimatedGif(file, {
        startSec: effectiveStart,
        endSec: effectiveEnd,
        fps: 8,
        maxWidth: 360,
        onProgress: (pct) => setProgress(pct),
      });
      if (output?.url) URL.revokeObjectURL(output.url);
      setOutput(gifOut);
      onRecordSavings?.(file.size, gifOut.size, true);
      onNotify('success', `${gifOut.filename} (${formatBytes(gifOut.size)})`);
      if (onSaveToVault) {
        void onSaveToVault({
          file: gifOut.blob,
          name: gifOut.filename,
          role: 'enhanced',
          toolUsed: t.navVideo,
          originalSize: file.size,
          pairedId: originalVaultIdRef.current ?? undefined,
        });
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'GIF export failed.');
    } finally {
      setGifBusy(false);
    }
  };

  const handleDownloadOutput = () => {
    if (!output) return;
    const a = document.createElement('a');
    a.href = output.url;
    a.download = output.filename;
    a.click();
  };

  const isGif = file?.type === 'image/gif';
  const activeStep: 1 | 2 | 3 = output ? 3 : file ? 2 : 1;
  const savedBanner =
    output && file
      ? formatSavedBanner(file.size, output.size, u.savedBannerTemplate, formatBytes).text
      : null;

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 pb-20 sm:px-8 lg:pb-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/gif,.mp4,.mov,.m4v,.webm,.mkv,.gif"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void loadFile(picked);
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
        <ToolStepHeader
          title={t.videoTitle}
          subtitle={t.videoSub}
          locale={locale}
          activeStep={activeStep}
          onTrySample={() => void handleTrySample()}
          sampleDisabled={loadingSample || isEncoding}
          onReset={file ? handleReset : undefined}
          savedBanner={savedBanner}
        />

        {!file || !previewUrl ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void loadFile(dropped);
            }}
            className={`flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center transition-all ${
              dragActive
                ? 'border-[#3B82F6] bg-[#3B82F6]/[0.08]'
                : 'border-white/[0.14] bg-white/[0.015]'
            }`}
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.1] bg-[#141820] text-[#60A5FA]">
              <Film className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-[19px] font-semibold text-[#EEF0F4]">
              {t.videoDropPrompt}
            </h2>
            <p className="mt-1.5 text-[13px] text-[#8C96A6]">{t.videoDropSub}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="dp-accent-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {t.chooseFiles}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
            {/* Preview Stage */}
            <div className="flex flex-col gap-4">
              <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#07090C]">
                {isGif ? (
                  <img
                    src={previewUrl}
                    alt={file.name}
                    style={{ filter: liveCssFilter }}
                    className="mx-auto block max-h-[380px] w-full object-contain"
                  />
                ) : (
                  <video
                    ref={videoPreviewRef}
                    src={previewUrl}
                    controls
                    playsInline
                    style={{ filter: liveCssFilter }}
                    className="mx-auto block max-h-[380px] w-full bg-black object-contain"
                  />
                )}
                {(settings.captionText || '').trim() && (
                  <div
                    className={`pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-lg bg-[#070A0F]/85 px-4 py-1.5 text-center text-[14px] font-semibold text-white shadow-lg ${
                      settings.captionPosition === 'top' ? 'top-4' : 'bottom-12'
                    }`}
                  >
                    {settings.captionText}
                  </div>
                )}
              </div>

              {/* Metadata strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#10141B] px-4 py-3 text-[12px]">
                <div className="min-w-0 truncate font-medium text-[#EEF0F4]">{file.name}</div>
                <div className="flex flex-wrap items-center gap-2 font-mono-num text-[#98A2B3]">
                  <span>{formatBytes(file.size)}</span>
                  {meta.width && meta.height && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {meta.width}×{meta.height}
                      </span>
                    </>
                  )}
                  {meta.duration && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatDuration(meta.duration)}</span>
                    </>
                  )}
                </div>
              </div>

              {output && (
                <div className="relative flex flex-wrap items-center justify-between gap-3 overflow-visible rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 p-4">
                  <ConfettiBurst triggerKey={output.url} />
                  <div className="space-y-0.5">
                    <p className="font-mono-num text-[13px] font-semibold text-[#4ADE80]">
                      {savedBanner}
                    </p>
                    <p className="font-mono-num text-[11.5px] text-[#CBD2DC]">{output.note}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenPhotoBundle && (
                      <button
                        type="button"
                        onClick={onOpenPhotoBundle}
                        className="dp-surface-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium sm:min-h-[38px]"
                      >
                        {s.vidPackageBundle}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!output || !file) return;
                        const { shareText } = formatSavingsHeadline(file.size, output.size);
                        const mode = await copyBlobToClipboard(
                          output.blob,
                          `${output.filename} · ${shareText}`
                        );
                        onNotify(
                          mode === 'failed' ? 'error' : 'success',
                          mode === 'image'
                            ? 'Copied GIF to clipboard.'
                            : mode === 'text'
                              ? 'Copied summary to clipboard.'
                              : 'Clipboard access blocked.'
                        );
                      }}
                      title="Copy to Clipboard"
                      aria-label="Copy output summary or GIF to clipboard"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.14] bg-[#0B0D10]/70 px-3 text-[12px] font-medium text-[#EEF0F4] hover:border-white/[0.3] sm:min-h-[38px]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!output || !file) return;
                        try {
                          const card = await generateSavingsCardBlob({
                            filename: output.filename,
                            originalBytes: file.size,
                            outputBytes: output.size,
                            toolLabel: 'Video Shrinker · 100% Offline',
                          });
                          const cardUrl = URL.createObjectURL(card);
                          triggerDownload(cardUrl, `droppress-savings-${Date.now()}.png`);
                          window.setTimeout(() => URL.revokeObjectURL(cardUrl), 8000);
                          const { shareText } = formatSavingsHeadline(file.size, output.size);
                          await copyTextSafely(shareText);
                          onNotify('success', 'Saved 1200×630 Share Card & copied stats!');
                        } catch {
                          onNotify('error', 'Could not generate Share Savings Card.');
                        }
                      }}
                      title="Share Savings Card"
                      aria-label="Generate and download Share Savings Card"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#06B6D4]/40 bg-[#06B6D4]/12 px-3 text-[12px] font-medium text-[#67E8F9] hover:bg-[#06B6D4]/22 sm:min-h-[38px]"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Share Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadOutput}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#22C55E] px-4 text-[13px] font-semibold text-[#052E16] transition-colors hover:bg-[#4ADE80] sm:min-h-[38px]"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {u.downloadResult}
                    </button>
                    {onSendTo && (
                      <SendToMenu
                        file={output.blob}
                        filename={output.filename}
                        mimeType={output.mimeType}
                        excludeTool="video"
                        locale={locale}
                        onSendTo={onSendTo}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Controls Panel — Simple Default (~3 essential controls) + Collapsed Advanced Options */}
            <aside className="flex flex-col gap-5 rounded-2xl border border-white/[0.09] bg-[#10141B]/90 p-5 backdrop-blur-xl">
              {/* Control 1: Target Size Presets */}
              <div>
                <div className="mb-2 flex items-center justify-between text-[12.5px]">
                  <span className="font-medium text-[#98A2B3]">{t.targetSizeMb}</span>
                  <span className="font-mono-num font-semibold text-[#EEF0F4]">
                    {settings.targetSizeMb} MB
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#090B0F] p-1">
                  {TARGET_PRESETS.map((preset) => (
                    <button
                      key={preset.mb}
                      type="button"
                      onClick={() => setSettings((p) => ({ ...p, targetSizeMb: preset.mb }))}
                      className={`min-h-[44px] rounded-md font-mono-num text-[11.5px] font-medium transition-colors sm:min-h-[36px] ${
                        settings.targetSizeMb === preset.mb
                          ? 'bg-[#1D2430] text-[#F5F7FA]'
                          : 'text-[#7D8798] hover:text-[#CBD2DC]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {settings.targetSizeMb === 16 && (
                  <p className="mt-1.5 text-[11px] text-[#4ADE80]">{sp.videoWhatsapp}</p>
                )}
              </div>

              {/* Control 2: Primary Shrink Action */}
              <div className="space-y-2">
                {isEncoding ? (
                  <div className="flex items-center gap-2.5">
                    <ProgressRing progress={progress} size={42} />
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1A202B] text-[13.5px] font-semibold text-[#EEF0F4] transition-colors hover:bg-[#232B39]"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      {t.videoShrinking} {progress}%
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isGif}
                    onClick={() => void handleShrink()}
                    className="dp-accent-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-[14px] font-semibold disabled:opacity-45"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    {fmt(t.videoShrinkBtn, { mb: settings.targetSizeMb })}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-[12.5px] font-medium text-[#CBD2DC] hover:bg-white/[0.07] sm:min-h-[38px]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.videoReplaceFile}
                </button>
              </div>

              {/* Control 3: Collapsible Advanced Options (Trim, Captions, Filters, FPS, Mute, Planner) */}
              <AdvancedAccordion locale={locale}>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <label htmlFor="vid-exact-mb" className="font-medium text-[#98A2B3]">
                      {t.videoTargetCustom}
                    </label>
                    {!isPro && (
                      <button
                        type="button"
                        onClick={onOpenProModal}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#93C5FD]"
                      >
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        {t.customPro}
                      </button>
                    )}
                  </div>
                  <input
                    id="vid-exact-mb"
                    type="number"
                    min={1}
                    max={500}
                    step={0.5}
                    disabled={!isPro}
                    value={settings.targetSizeMb}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n) && n >= 1) setSettings((p) => ({ ...p, targetSizeMb: n }));
                    }}
                    className="font-mono-num h-9 w-full rounded-lg border border-white/[0.1] bg-[#090B0F] px-3 text-[13px] text-[#EEF0F4] disabled:opacity-45 focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-2 block text-[12px] font-medium text-[#98A2B3]">
                    {t.resolutionCap}
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#090B0F] p-1">
                    {RES_OPTIONS.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          if (!isPro && res.id !== 720 && res.id !== 0) {
                            onOpenProModal();
                            return;
                          }
                          setSettings((p) => ({ ...p, maxHeight: res.id }));
                        }}
                        className={`h-8 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
                          settings.maxHeight === res.id
                            ? 'bg-[#1D2430] text-[#F5F7FA]'
                            : 'text-[#7D8798] hover:text-[#CBD2DC]'
                        }`}
                      >
                        {res.id === 0 ? t.origDim : res.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[#98A2B3]">{t.videoFpsCap}</span>
                    {!isPro && <Lock className="h-3 w-3 text-[#60A5FA]" aria-hidden="true" />}
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#090B0F] p-1">
                    {FPS_OPTIONS.map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => {
                          if (!isPro && fps !== 0) {
                            onOpenProModal();
                            return;
                          }
                          setSettings((p) => ({ ...p, fps }));
                        }}
                        className={`h-8 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
                          settings.fps === fps
                            ? 'bg-[#1D2430] text-[#F5F7FA]'
                            : 'text-[#7D8798] hover:text-[#CBD2DC]'
                        }`}
                      >
                        {fps === 0 ? t.autoOption : `${fps} fps`}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSettings((p) => ({ ...p, muteAudio: !p.muteAudio }))}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-left transition-colors ${
                    settings.muteAudio
                      ? 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#EEF0F4]'
                      : 'border-white/[0.08] bg-[#090B0F] text-[#CBD2DC]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {settings.muteAudio ? (
                      <VolumeX className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[#7D8798]" aria-hidden="true" />
                    )}
                    <span className="text-[12.5px] font-medium">{t.muteAudio}</span>
                  </div>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      settings.muteAudio ? 'bg-[#60A5FA]' : 'bg-white/20'
                    }`}
                  />
                </button>

                {!isGif && (
                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090B0F] p-3">
                    <div className="flex items-center justify-between text-[12px] font-semibold text-[#EEF0F4]">
                      <span className="flex items-center gap-1.5">
                        <Captions className="h-3.5 w-3.5 text-[#60A5FA]" />
                        {s.vidCaptionTrim}
                      </span>
                      {meta.duration && (
                        <span className="font-mono-num text-[11px] text-[#93C5FD]">
                          {formatDuration(clipDuration)}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder={s.vidCaptionPh}
                        value={settings.captionText || ''}
                        onChange={(e) => setSettings((p) => ({ ...p, captionText: e.target.value }))}
                        className="h-8 flex-1 rounded-md border border-white/[0.1] bg-[#10141B] px-2.5 text-[12px] text-[#EEF0F4]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((p) => ({
                            ...p,
                            captionPosition: p.captionPosition === 'top' ? 'bottom' : 'top',
                          }))
                        }
                        className="h-8 rounded-md border border-white/[0.1] bg-[#10141B] px-2.5 text-[11px] font-medium text-[#CBD2DC]"
                      >
                        {settings.captionPosition === 'top' ? s.vidPosTop : s.vidPosBottom}
                      </button>
                    </div>
                    {meta.duration && meta.duration > 1 && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1 text-[11px] text-[#98A2B3]">
                          <div className="flex justify-between">
                            <span>
                              <Scissors className="mr-1 inline h-3 w-3" />
                              {t.videoTrimStart}
                            </span>
                            <span className="font-mono-num text-[#EEF0F4]">{formatDuration(effectiveStart)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, fullDuration - 0.5)}
                            step={0.1}
                            value={effectiveStart}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setSettings((prev) => ({
                                ...prev,
                                trimStart: val,
                                trimEnd: Math.max(val + 0.5, prev.trimEnd ?? fullDuration),
                              }));
                              if (videoPreviewRef.current) videoPreviewRef.current.currentTime = val;
                            }}
                            className="dp-slider"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[#98A2B3]">
                          <div className="flex justify-between">
                            <span>{t.videoTrimEnd}</span>
                            <span className="font-mono-num text-[#EEF0F4]">{formatDuration(effectiveEnd)}</span>
                          </div>
                          <input
                            type="range"
                            min={Math.min(fullDuration, effectiveStart + 0.5)}
                            max={fullDuration}
                            step={0.1}
                            value={effectiveEnd}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setSettings((prev) => ({ ...prev, trimEnd: val }));
                              if (videoPreviewRef.current) videoPreviewRef.current.currentTime = val;
                            }}
                            className="dp-slider"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {!isGif && (
                  <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#090B0F] p-3">
                    <div className="flex items-center justify-between text-[12px] font-semibold text-[#EEF0F4]">
                      <span className="flex items-center gap-1.5">
                        <Sliders className="h-3.5 w-3.5 text-[#60A5FA]" />
                        {s.vidFilters}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((p) => ({
                            ...p,
                            brightness: 100,
                            contrast: 100,
                            saturation: 100,
                            grayscale: 0,
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#8B95A7] hover:text-[#EEF0F4]"
                      >
                        <RotateCcw className="h-3 w-3" /> {t.reset}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {filterPresets.map((fp) => (
                        <button
                          key={fp.id}
                          type="button"
                          onClick={() =>
                            setSettings((p) => ({
                              ...p,
                              brightness: fp.brightness,
                              contrast: fp.contrast,
                              saturation: fp.saturation,
                              grayscale: fp.grayscale,
                            }))
                          }
                          className="h-7 rounded-md border border-white/[0.08] bg-[#10141B] px-2 text-[11px] text-[#CBD2DC] hover:border-[var(--accent)]"
                        >
                          {fp.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-[11px] text-[#98A2B3]">
                      <label className="space-y-1">
                        <div className="flex justify-between">
                          <span>{s.vidBrightness}</span>
                          <span className="font-mono-num">{settings.brightness ?? 100}%</span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={160}
                          value={settings.brightness ?? 100}
                          onChange={(e) => setSettings((p) => ({ ...p, brightness: Number(e.target.value) }))}
                          className="dp-slider"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between">
                          <span>{s.vidSaturation}</span>
                          <span className="font-mono-num">{settings.saturation ?? 100}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          value={settings.saturation ?? 100}
                          onChange={(e) => setSettings((p) => ({ ...p, saturation: Number(e.target.value) }))}
                          className="dp-slider"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {plan && !isGif && (
                  <div className="space-y-1 rounded-xl border border-white/[0.07] bg-[#090B0F] p-3 text-[11.5px]">
                    <p className="font-semibold text-[#CBD2DC]">{t.twoPassPlan}</p>
                    <p className="font-mono-num text-[#98A2B3]">
                      {plan.videoKbps.toLocaleString()} kbps · {plan.outputWidth}×{plan.outputHeight} @{' '}
                      {plan.recommendedFps} fps
                    </p>
                    {plan.qualityWarning && (
                      <p className="text-[#FBBF24]">
                        {plan.qualityWarning.includes('Very tight')
                          ? t.warnVeryTight
                          : t.warnHeavyComp}
                      </p>
                    )}
                  </div>
                )}

                {!isGif && (
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((p) => ({ ...p, preferHardwareAccel: !(p.preferHardwareAccel ?? true) }))
                    }
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                      (settings.preferHardwareAccel ?? true)
                        ? 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#EEF0F4]'
                        : 'border-white/[0.08] bg-[#090B0F] text-[#CBD2DC]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium">
                        <Cpu className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                        <span>{sp.videoHwAccel}</span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-[#7D8798]">
                        {hwSupported ? 'WebCodecs GPU Ready · ' : ''}
                        {sp.videoHwAccelDesc}
                      </p>
                    </div>
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        (settings.preferHardwareAccel ?? true) ? 'bg-[#4ADE80]' : 'bg-white/20'
                      }`}
                    />
                  </button>
                )}

                {!isGif && (
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={gifBusy || isEncoding}
                      onClick={() => void handleConvertToGif()}
                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#3B82F6]/35 bg-[#3B82F6]/12 text-[12px] font-medium text-[#93C5FD] transition-colors hover:bg-[#3B82F6]/20 disabled:opacity-50"
                    >
                      {gifBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {gifBusy ? sp.videoGifEncoding : sp.videoToGif}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveFrame()}
                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-[12px] font-medium text-[#CBD2DC] transition-colors hover:bg-white/[0.07]"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.videoSaveFrame}
                    </button>
                  </div>
                )}
              </AdvancedAccordion>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
