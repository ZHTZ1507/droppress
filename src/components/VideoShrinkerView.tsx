import {
  Camera,
  Captions,
  Download,
  Film,
  Lock,
  Play,
  RotateCcw,
  Scissors,
  Sliders,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { calculateTwoPassBitrate } from '../lib/bitrateMath';
import { computeSavings, formatBytes, formatDuration } from '../lib/format';
import { fmt, type SupportedLocale, type Translations } from '../lib/i18n';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import type { ProcessedOutput, VideoSettings } from '../lib/types';
import {
  extractVideoPosterFrame,
  probeVideoMetadata,
  shrinkVideoFile,
} from '../lib/videoProcessor';

interface VideoShrinkerViewProps {
  isPro: boolean;
  locale?: SupportedLocale;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'info' | 'success' | 'error', message: string) => void;
  onOpenPhotoBundle?: () => void;
}

const TARGET_PRESETS = [10, 20, 25];
const RES_OPTIONS: { id: 0 | 1080 | 720 | 480; label: string }[] = [
  { id: 0, label: 'Orig' },
  { id: 1080, label: '1080p' },
  { id: 720, label: '720p' },
  { id: 480, label: '480p' },
];
const FPS_OPTIONS: (0 | 30 | 24)[] = [0, 30, 24];

export function VideoShrinkerView({
  isPro,
  locale = 'en',
  t,
  onOpenProModal,
  onNotify,
  onOpenPhotoBundle,
}: VideoShrinkerViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const filterPresets = [
    { id: 'none', label: s.vidFilterNatural, brightness: 100, contrast: 100, saturation: 100, grayscale: 0 },
    { id: 'vivid', label: s.vidFilterVivid, brightness: 106, contrast: 114, saturation: 132, grayscale: 0 },
    { id: 'bw', label: s.vidFilterBw, brightness: 102, contrast: 116, saturation: 100, grayscale: 100 },
    { id: 'cinema', label: s.vidFilterCinema, brightness: 96, contrast: 122, saturation: 86, grayscale: 0 },
  ] as const;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ width?: number; height?: number; duration?: number }>({});
  const [settings, setSettings] = useState<VideoSettings>({
    targetSizeMb: 10,
    audioKbps: 96,
    maxHeight: 720,
    fps: 0,
    muteAudio: false,
    trimStart: 0,
    trimEnd: 0,
    captionText: '',
    captionPosition: 'bottom',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    grayscale: 0,
  });
  const [isEncoding, setIsEncoding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (output?.url) URL.revokeObjectURL(output.url);
    };
  }, [output?.url, previewUrl]);

  const loadFile = async (selected: File) => {
    if (!selected.type.startsWith('video/') && selected.type !== 'image/gif') {
      onNotify('error', t.toastUnsupported);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (output?.url) URL.revokeObjectURL(output.url);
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
      onNotify('success', fmt(t.videoReadyToast, { size: formatBytes(result.size) }));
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

  const handleDownloadOutput = () => {
    if (!output) return;
    const a = document.createElement('a');
    a.href = output.url;
    a.download = output.filename;
    a.click();
  };

  const isGif = file?.type === 'image/gif';

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/gif"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void loadFile(picked);
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#F5F7FA]">
              {t.videoTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{t.videoSub}</p>
          </div>
          {file && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-[12px] font-medium text-[#CBD2DC] transition-colors hover:bg-white/[0.08] hover:text-[#F5F7FA]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {t.videoReplaceFile}
            </button>
          )}
        </div>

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
            className={`flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-20 text-center transition-all ${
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
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="dp-accent-btn mt-6 inline-flex h-10 items-center gap-2 rounded-xl px-5 text-[13px] font-semibold"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t.chooseFiles}
            </button>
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

              {/* Trim + Captions + Visual Filters */}
              {!isGif && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Trim & Burnt-in Caption Editor */}
                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#10141B] p-4">
                    <div className="flex items-center justify-between text-[12.5px] font-semibold text-[#EEF0F4]">
                      <span className="flex items-center gap-2">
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
                        className="h-8 flex-1 rounded-md border border-white/[0.1] bg-[#090B0F] px-2.5 text-[12px] text-[#EEF0F4]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((p) => ({
                            ...p,
                            captionPosition: p.captionPosition === 'top' ? 'bottom' : 'top',
                          }))
                        }
                        className="h-8 rounded-md border border-white/[0.1] bg-[#090B0F] px-2.5 text-[11px] font-medium text-[#CBD2DC]"
                      >
                        {settings.captionPosition === 'top' ? s.vidPosTop : s.vidPosBottom}
                      </button>
                    </div>

                    {meta.duration && meta.duration > 1 && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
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

                  {/* Color & Filter Effects */}
                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#10141B] p-4">
                    <div className="flex items-center justify-between text-[12.5px] font-semibold text-[#EEF0F4]">
                      <span className="flex items-center gap-2">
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
                          className="h-7 rounded-md border border-white/[0.08] bg-[#090B0F] px-2.5 text-[11px] text-[#CBD2DC] hover:border-[var(--accent)]"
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
                </div>
              )}

              {/* Encoded Output Card (100% Native Actions Only) */}
              {output && (
                <div className="space-y-3 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/[0.07] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <p className="text-[13px] font-semibold text-[#4ADE80]">
                        {computeSavings(file.size, output.size).label}
                      </p>
                      <p className="font-mono-num text-[11.5px] text-[#CBD2DC]">{output.note}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onOpenPhotoBundle && (
                        <button
                          type="button"
                          onClick={onOpenPhotoBundle}
                          className="dp-surface-btn inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium"
                        >
                          {s.vidPackageBundle}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDownloadOutput}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22C55E] px-4 text-[12.5px] font-semibold text-[#052E16] transition-colors hover:bg-[#4ADE80]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.saveOutput}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Controls Panel */}
            <aside className="flex flex-col gap-5 rounded-2xl border border-white/[0.09] bg-[#10141B]/90 p-5 backdrop-blur-xl">
              <div>
                <div className="mb-2 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#98A2B3]">{t.targetSizeMb}</span>
                  <span className="font-mono-num font-semibold text-[#EEF0F4]">
                    {settings.targetSizeMb} MB
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#090B0F] p-1">
                  {TARGET_PRESETS.map((mb) => (
                    <button
                      key={mb}
                      type="button"
                      onClick={() => setSettings((p) => ({ ...p, targetSizeMb: mb }))}
                      className={`h-8 rounded-md font-mono-num text-[12px] font-medium transition-colors ${
                        settings.targetSizeMb === mb
                          ? 'bg-[#1D2430] text-[#F5F7FA]'
                          : 'text-[#7D8798] hover:text-[#CBD2DC]'
                      }`}
                    >
                      {mb} MB
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-[12px]">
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
                      className={`h-7 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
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
                      className={`h-7 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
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
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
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

              {plan && !isGif && (
                <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#090B0F] p-3 text-[11.5px]">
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

              <div className="mt-auto space-y-2 pt-1">
                {isEncoding ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#1A202B] text-[13px] font-semibold text-[#EEF0F4] transition-colors hover:bg-[#232B39]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    {t.videoShrinking} {progress}%
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isGif}
                    onClick={() => void handleShrink()}
                    className="dp-accent-btn flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold disabled:opacity-45"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    {fmt(t.videoShrinkBtn, { mb: settings.targetSizeMb })}
                  </button>
                )}

                {!isGif && (
                  <button
                    type="button"
                    onClick={() => void handleSaveFrame()}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-[12px] font-medium text-[#CBD2DC] transition-colors hover:bg-white/[0.07] hover:text-[#F5F7FA]"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.videoSaveFrame}
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

