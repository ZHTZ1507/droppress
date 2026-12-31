import {
  Brush,
  Cpu,
  Download,
  Eraser,
  Eye,
  ImagePlus,
  Loader2,
  Palette,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type TouchEvent } from 'react';
import { applyBrushStroke } from '../lib/alphaMatte';
import {
  checkAiModelCached,
  detectAiAccelDevice,
  disposeSegmentationPipelines,
  extractSolidChromaSession,
  renderSessionToBlob,
  renderSessionToCanvas,
  runNeuralSegmentationSession,
  type AiComputeDevice,
  type AiMattingModel,
  type SegmentationSession,
  type StudioBackdropOptions,
} from '../lib/bgRemoval';
import { swapExtension } from '../lib/format';
import type { SupportedLocale } from '../lib/i18n';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO_PRO_LOCALES } from '../lib/studioProLocales';
import type { ProcessedOutput } from '../lib/types';
import { triggerDownload } from '../lib/zipExporter';
import { ConfettiBurst } from './ConfettiBurst';
import { SendToMenu } from './SendToMenu';

interface BgRemovalStudioModalProps {
  file: File | null;
  locale: SupportedLocale;
  onClose: () => void;
  onApplyOutput: (output: ProcessedOutput) => void;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onRecordSavings?: (originalBytes: number, outputBytes: number, alwaysCelebrate?: boolean) => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

const SOLID_SWATCHES = ['#FFFFFF', '#0F172A', '#2563EB', '#10B981', '#F59E0B', '#EC4899'];

const STUDIO_GRADIENTS: { id: string; label: string; css: [string, string, number]; light?: boolean }[] = [
  { id: 'slate-cyan', label: 'Cyan', css: ['#0F172A', '#06B6D4', 135] },
  { id: 'indigo-violet', label: 'Violet', css: ['#1E1B4B', '#9333EA', 135] },
  { id: 'sunset', label: 'Sunset', css: ['#F97316', '#DB2777', 120] },
  { id: 'emerald', label: 'Mint', css: ['#064E3B', '#10B981', 145] },
  { id: 'studio-gray', label: 'Pearl', css: ['#F8FAFC', '#CBD5E1', 180], light: true },
  { id: 'gold', label: 'Amber', css: ['#1C1917', '#D97706', 135] },
];

type BrushTool = 'view' | 'restore' | 'erase';

export function BgRemovalStudioModal({
  file,
  locale,
  onClose,
  onApplyOutput,
  onSendTo,
  onRecordSavings,
  onNotify,
}: BgRemovalStudioModalProps) {
  const sp = STUDIO_PRO_LOCALES[locale];

  const [model, setModel] = useState<AiMattingModel>('briaai/RMBG-1.4');
  const [cached, setCached] = useState<boolean>(false);
  const [device, setDevice] = useState<AiComputeDevice>('cpu');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [session, setSession] = useState<SegmentationSession | null>(null);
  const [alphaVersion, setAlphaVersion] = useState(0);

  // Edge refinement sliders (default 1px inward choke + 1.2px feather removes halos)
  const [featherPx, setFeatherPx] = useState(1.2);
  const [chokePx, setChokePx] = useState(-1);
  const [decontaminate, setDecontaminate] = useState(0.6);

  // Brush controls
  const [brushTool, setBrushTool] = useState<BrushTool>('view');
  const [brushSize, setBrushSize] = useState(28);
  const [brushHardness, setBrushHardness] = useState(0.6);
  const [zoomPct, setZoomPct] = useState(100);
  const [undoDepth, setUndoDepth] = useState(0);

  // Background Studio controls
  const [bgType, setBgType] = useState<StudioBackdropOptions['type']>('transparent');
  const [solidHex, setSolidHex] = useState('#FFFFFF');
  const [gradientId, setGradientId] = useState('slate-cyan');
  const [bokehBlurPx, setBokehBlurPx] = useState(18);
  const [customBgBitmap, setCustomBgBitmap] = useState<ImageBitmap | null>(null);
  const [customBgName, setCustomBgName] = useState<string | null>(null);
  const [dropShadow, setDropShadow] = useState(false);
  const [shadowIntensity, setShadowIntensity] = useState(0.45);
  const [contactShadow, setContactShadow] = useState(false);
  const [contactShadowIntensity, setContactShadowIntensity] = useState(0.62);
  const [rimGlow, setRimGlow] = useState(false);
  const [rimGlowColor, setRimGlowColor] = useState('#22D3EE');
  const [rimGlowIntensity, setRimGlowIntensity] = useState(0.7);
  const [chromaTolerance, setChromaTolerance] = useState(44);
  const [burstKey, setBurstKey] = useState(0);
  const [lastExportBlob, setLastExportBlob] = useState<{
    blob: Blob;
    filename: string;
    mimeType: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgUploadInputRef = useRef<HTMLInputElement | null>(null);
  const workingAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const undoStackRef = useRef<Uint8ClampedArray[]>([]);
  const paintingRef = useRef(false);
  const originalPreviewUrlRef = useRef<string>('');
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    originalPreviewUrlRef.current = url;
    setOriginalPreviewUrl(url);
    setSession(null);
    workingAlphaRef.current = null;
    undoStackRef.current = [];
    setUndoDepth(0);
    setBrushTool('view');
    setZoomPct(100);
    void detectAiAccelDevice().then(setDevice);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    return () => {
      customBgBitmap?.close();
    };
  }, [customBgBitmap]);

  useEffect(() => {
    if (!file) return;
    void checkAiModelCached(model).then(setCached);
  }, [file, model]);

  // Free WebGPU/WASM segmentation model memory when the Studio closes
  useEffect(() => {
    if (!file) return;
    return () => {
      void disposeSegmentationPipelines();
    };
  }, [file]);

  const currentBackdrop: StudioBackdropOptions = {
    type: bgType,
    solidHex,
    gradientCss: STUDIO_GRADIENTS.find((g) => g.id === gradientId)?.css,
    bokehBlurPx,
    customImage: customBgBitmap,
    dropShadow,
    shadowIntensity,
    contactShadow,
    contactShadowIntensity,
    rimGlow,
    rimGlowColor,
    rimGlowIntensity,
  };

  // Re-composite live preview whenever mask, refinement sliders, or backdrop change
  useEffect(() => {
    if (!session || !workingAlphaRef.current || !canvasRef.current) return;
    const raf = requestAnimationFrame(() => {
      if (!canvasRef.current || !workingAlphaRef.current) return;
      renderSessionToCanvas(
        canvasRef.current,
        session,
        workingAlphaRef.current,
        { chokePx, featherPx, decontaminate },
        currentBackdrop
      );
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, alphaVersion, chokePx, featherPx, decontaminate, bgType, solidHex, gradientId, bokehBlurPx, customBgBitmap, dropShadow, shadowIntensity, contactShadow, contactShadowIntensity, rimGlow, rimGlowColor, rimGlowIntensity]);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    workingAlphaRef.current = prev;
    setUndoDepth(undoStackRef.current.length);
    setAlphaVersion((v) => v + 1);
  }, []);

  // Keyboard shortcuts: Escape closes, Ctrl/Cmd+Z undoes brush stroke
  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && undoStackRef.current.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, handleUndo, onClose]);

  if (!file) return null;

  const handleRunNeural = async () => {
    if (busy) return;
    setBusy(true);
    setProgress({
      pct: 5,
      label: cached ? sp.studioCached : 'Caching AI Cutout Model locally...',
    });
    try {
      const next = await runNeuralSegmentationSession(file, {
        model,
        maxInferenceSide: 1280,
        onProgress: (pct, label) => setProgress({ pct, label }),
      });
      workingAlphaRef.current = new Uint8ClampedArray(next.baseAlpha);
      undoStackRef.current = [];
      setUndoDepth(0);
      setSession(next);
      setCached(true);
      setAlphaVersion((v) => v + 1);
      setBurstKey((k) => k + 1);
      setLastExportBlob(null);
      onNotify('success', `${next.width}×${next.height} · ${next.model} (${next.device === 'gpu' ? 'WebGPU' : 'WASM SIMD'})`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? `${err.message} — try Instant Solid Matte for offline cutout.`
          : 'AI cutout failed.'
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const handleLoadBackdropImage = async (bgFile: File) => {
    try {
      const bitmap = await createImageBitmap(bgFile);
      setCustomBgBitmap((prev) => {
        prev?.close();
        return bitmap;
      });
      setCustomBgName(bgFile.name);
      setBgType('custom-image');
    } catch {
      onNotify('error', 'Could not decode backdrop image.');
    }
  };

  const handleRunChroma = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await extractSolidChromaSession(file, {
        targetHex: '#FFFFFF',
        tolerance: chromaTolerance,
        sampleCorners: true,
      });
      workingAlphaRef.current = new Uint8ClampedArray(next.baseAlpha);
      undoStackRef.current = [];
      setUndoDepth(0);
      setSession(next);
      setAlphaVersion((v) => v + 1);
      onNotify('success', `${next.width}×${next.height} matte ready.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Solid matte failed.');
    } finally {
      setBusy(false);
    }
  };

  const paintAtClientCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const alpha = workingAlphaRef.current;
    if (!canvas || !alpha || !session || brushTool === 'view') return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((clientX - rect.left) / rect.width) * session.width;
    const y = ((clientY - rect.top) / rect.height) * session.height;
    const scaledRadius = Math.max(2, (brushSize / rect.width) * session.width);
    applyBrushStroke(alpha, session.width, session.height, x, y, scaledRadius, brushTool, brushHardness);
    setAlphaVersion((v) => v + 1);
  };

  const beginUndoStroke = () => {
    if (!workingAlphaRef.current) return;
    const stack = undoStackRef.current;
    stack.push(new Uint8ClampedArray(workingAlphaRef.current));
    if (stack.length > 12) stack.shift();
    setUndoDepth(stack.length);
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (brushTool === 'view' || !workingAlphaRef.current || !session) return;
    beginUndoStroke();
    paintingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore on older mobile browsers
    }
    paintAtClientCoords(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!paintingRef.current) return;
    paintAtClientCoords(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: TouchEvent<HTMLCanvasElement>) => {
    if (brushTool === 'view' || !workingAlphaRef.current || !session || e.touches.length === 0) return;
    beginUndoStroke();
    paintingRef.current = true;
    paintAtClientCoords(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchMove = (e: TouchEvent<HTMLCanvasElement>) => {
    if (!paintingRef.current || e.touches.length === 0) return;
    paintAtClientCoords(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handlePointerUp = () => {
    paintingRef.current = false;
  };

  const handleExport = async (mime: 'image/png' | 'image/webp', applyToQueue: boolean) => {
    if (!session || !workingAlphaRef.current) return;
    setBusy(true);
    try {
      const blob = await renderSessionToBlob(
        session,
        workingAlphaRef.current,
        { chokePx, featherPx, decontaminate },
        currentBackdrop,
        mime,
        0.94
      );
      const ext = mime === 'image/png' ? 'png' : 'webp';
      const filename = swapExtension(file.name, ext, '-cutout');
      const url = URL.createObjectURL(blob);
      const output: ProcessedOutput = {
        blob,
        url,
        filename,
        mimeType: mime,
        size: blob.size,
        width: session.width,
        height: session.height,
        note: `${session.width}×${session.height} · ${bgType} backdrop${dropShadow ? ' + shadow' : ''} · refined locally.`,
        durationMs: session.durationMs,
      };
      setLastExportBlob({ blob, filename, mimeType: mime });
      setBurstKey((k) => k + 1);
      onRecordSavings?.(file.size, blob.size, true);
      if (applyToQueue) {
        onApplyOutput(output);
        onClose();
      } else {
        triggerDownload(url, filename);
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        onNotify('success', `${filename}`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cutout-studio-title"
      onClick={onClose}
    >
      <div
        className="dp-popover flex h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Bar */}
        <div
          className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <ConfettiBurst triggerKey={burstKey || null} />
          <div className="flex min-w-0 items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <h2 id="cutout-studio-title" className="truncate font-display text-[14.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {sp.studioTitle}
            </h2>
            <span
              className="hidden items-center gap-1 rounded-md border px-2 py-0.5 font-mono-num text-[10.5px] font-semibold sm:inline-flex"
              style={{
                borderColor: cached ? 'rgba(34,197,94,0.35)' : 'var(--accent-border)',
                color: cached ? '#4ADE80' : 'var(--accent-text)',
                backgroundColor: cached ? 'rgba(34,197,94,0.1)' : 'var(--accent-soft)',
              }}
            >
              <Cpu className="h-3 w-3" aria-hidden="true" />
              {device === 'gpu' ? 'WebGPU' : 'WASM SIMD'} · {cached ? 'Cached' : '1st Run'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <select
              aria-label={sp.studioModelLabel}
              value={model}
              onChange={(e) => setModel(e.target.value as AiMattingModel)}
              disabled={busy}
              className="h-8 rounded-lg border px-2 font-mono-num text-[11.5px]"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="briaai/RMBG-1.4">RMBG-1.4 (Studio Hair &amp; Fur)</option>
              <option value="Xenova/modnet">MODNet (Fast Portrait)</option>
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Studio"
              className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Workspace Split */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Interactive Preview Canvas */}
          <div
            className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto p-4"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            {progress && (
              <div className="absolute left-1/2 top-4 z-20 flex w-[min(360px,90%)] -translate-x-1/2 flex-col gap-1.5 rounded-xl border border-cyan-400/35 bg-slate-950/90 px-4 py-2.5 shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between text-[11.5px] font-medium text-cyan-200">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    {progress.label}
                  </span>
                  <span className="font-mono-num">{progress.pct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-150"
                    style={{ width: `${progress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <div
              className="dp-checkerboard-dark relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-xl border shadow-2xl"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {!session ? (
                <div className="relative flex max-h-[64dvh] min-h-[240px] min-w-[280px] flex-col items-center justify-center">
                  {originalPreviewUrl && (
                    <img
                      src={originalPreviewUrl}
                      alt={file.name}
                      className="block max-h-[64dvh] max-w-full object-contain"
                    />
                  )}
                  <div className="absolute inset-x-4 bottom-4 rounded-xl border border-white/15 bg-slate-950/80 px-4 py-2.5 text-center text-[12px] text-slate-200 backdrop-blur-md">
                    {sp.studioInitHint}
                  </div>
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handlePointerUp}
                  onTouchCancel={handlePointerUp}
                  style={{
                    transform: `scale(${zoomPct / 100})`,
                    transformOrigin: 'center center',
                  }}
                  className={`block max-h-[64dvh] max-w-full touch-none object-contain ${
                    brushTool === 'view' ? 'cursor-default' : 'cursor-crosshair'
                  }`}
                />
              )}
            </div>

            {/* Bottom Zoom Strip */}
            {session && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11.5px]" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}>
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.max(50, z - 25))}
                  className="dp-hover-row inline-flex h-6 w-6 items-center justify-center rounded"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="font-mono-num min-w-[44px] text-center">{zoomPct}%</span>
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.min(250, z + 25))}
                  className="dp-hover-row inline-flex h-6 w-6 items-center justify-center rounded"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="mx-1 opacity-30">|</span>
                <span className="font-mono-num opacity-75">
                  {session.width}×{session.height}
                </span>
              </div>
            )}
          </div>

          {/* Right Controls Column */}
          <aside
            className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto border-t p-4 lg:w-[324px] lg:border-l lg:border-t-0"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            {/* Primary Segmentation Triggers */}
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunNeural()}
                className="dp-accent-btn inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50"
              >
                {busy && progress ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                {sp.studioRunAi}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunChroma()}
                  className="dp-surface-btn inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium disabled:opacity-50"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  {sp.studioRunChroma}
                </button>
                <input
                  type="number"
                  min={8}
                  max={140}
                  value={chromaTolerance}
                  onChange={(e) => setChromaTolerance(Math.max(8, Math.min(140, Number(e.target.value) || 44)))}
                  aria-label="Color tolerance"
                  title="Solid-color tolerance"
                  className="font-mono-num h-9 w-14 rounded-lg border px-2 text-center text-[12px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            {/* Edge Refinement Sliders */}
            <div className={`space-y-3 rounded-xl border p-3 ${!session ? 'opacity-45 pointer-events-none' : ''}`} style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}>
              <label className="block space-y-1 text-[11.5px]">
                <div className="flex justify-between">
                  <span>{sp.studioFeather}</span>
                  <span className="font-mono-num">{featherPx.toFixed(2)} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  value={featherPx}
                  onChange={(e) => setFeatherPx(Number(e.target.value))}
                  className="dp-slider"
                />
              </label>

              <label className="block space-y-1 text-[11.5px]">
                <div className="flex justify-between">
                  <span>{sp.studioChoke}</span>
                  <span className="font-mono-num">{chokePx > 0 ? `+${chokePx}` : chokePx} px</span>
                </div>
                <input
                  type="range"
                  min={-5}
                  max={5}
                  step={1}
                  value={chokePx}
                  onChange={(e) => setChokePx(Number(e.target.value))}
                  className="dp-slider"
                />
              </label>

              <label className="block space-y-1 text-[11.5px]">
                <div className="flex justify-between">
                  <span>{sp.studioDecontam}</span>
                  <span className="font-mono-num">{Math.round(decontaminate * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={decontaminate}
                  onChange={(e) => setDecontaminate(Number(e.target.value))}
                  className="dp-slider"
                />
              </label>
            </div>

            {/* Manual Touch-Up Brush */}
            <div className={`space-y-2.5 rounded-xl border p-3 ${!session ? 'opacity-45 pointer-events-none' : ''}`} style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}>
              <div className="flex items-center justify-between text-[12px] font-semibold">
                <span className="flex items-center gap-1.5">
                  <Brush className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                  {sp.studioBrushTitle}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={undoDepth === 0}
                    onClick={handleUndo}
                    className="dp-hover-row inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] disabled:opacity-35"
                  >
                    <Undo2 className="h-3 w-3" aria-hidden="true" />
                    {sp.studioUndo}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!session) return;
                      workingAlphaRef.current = new Uint8ClampedArray(session.baseAlpha);
                      undoStackRef.current = [];
                      setUndoDepth(0);
                      setAlphaVersion((v) => v + 1);
                    }}
                    className="dp-hover-row inline-flex h-6 w-6 items-center justify-center rounded"
                    aria-label="Reset mask"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-lg p-0.5" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                {(
                  [
                    { id: 'view', label: sp.studioBrushView, icon: Eye },
                    { id: 'restore', label: sp.studioBrushRestore, icon: Brush },
                    { id: 'erase', label: sp.studioBrushErase, icon: Eraser },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = brushTool === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setBrushTool(item.id)}
                      className={`inline-flex h-7 items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors ${
                        active ? 'dp-accent-soft-row' : 'dp-hover-row'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {brushTool !== 'view' && (
                <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span>{sp.studioBrushSize}</span>
                      <span className="font-mono-num">{brushSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={90}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="dp-slider"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span>{sp.studioBrushHardness}</span>
                      <span className="font-mono-num">{Math.round(brushHardness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={brushHardness}
                      onChange={(e) => setBrushHardness(Number(e.target.value))}
                      className="dp-slider"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Instant Background Studio */}
            <div className={`space-y-2.5 rounded-xl border p-3 ${!session ? 'opacity-45 pointer-events-none' : ''}`} style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}>
              <input
                ref={bgUploadInputRef}
                type="file"
                accept="image/*,.png,.jpg,.jpeg,.webp"
                className="sr-only"
                onChange={(e) => {
                  const bgFile = e.target.files?.[0];
                  if (bgFile) void handleLoadBackdropImage(bgFile);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                {sp.studioBackdropTitle}
              </div>

              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['transparent', sp.studioBgTransparent],
                    ['bokeh', sp.studioBgBokeh],
                    ['solid', sp.studioBgSolid],
                    ['gradient', sp.studioBgGradient],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBgType(id)}
                    className={`h-8 rounded-md border text-[11px] font-medium transition-colors ${
                      bgType === id ? 'dp-accent-soft-row' : 'dp-surface-btn'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (bgType === 'custom-image' && customBgBitmap) {
                    bgUploadInputRef.current?.click();
                  } else if (customBgBitmap) {
                    setBgType('custom-image');
                  } else {
                    bgUploadInputRef.current?.click();
                  }
                }}
                className={`inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                  bgType === 'custom-image' ? 'dp-accent-soft-row' : 'dp-surface-btn'
                }`}
              >
                <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {customBgName
                    ? `${sp.studioBgUploadChange}: ${customBgName}`
                    : sp.studioBgUpload}
                </span>
              </button>

              {bgType === 'solid' && (
                <div className="flex items-center gap-1.5 pt-1">
                  {SOLID_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSolidHex(hex)}
                      aria-label={hex}
                      className={`h-6 w-6 rounded-full border ${solidHex === hex ? 'ring-2 ring-cyan-400' : 'border-white/25'}`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={solidHex}
                    onChange={(e) => setSolidHex(e.target.value)}
                    aria-label="Custom background color"
                    className="h-6 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                  />
                </div>
              )}

              {bgType === 'gradient' && (
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {STUDIO_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGradientId(g.id)}
                      className={`h-7 rounded-md border text-[10.5px] font-semibold shadow-inner ${
                        g.light ? 'text-slate-900' : 'text-white'
                      } ${
                        gradientId === g.id
                          ? 'ring-2 ring-cyan-400 border-transparent'
                          : g.light
                          ? 'border-slate-300/70'
                          : 'border-white/20'
                      }`}
                      style={{
                        background: `linear-gradient(${g.css[2]}deg, ${g.css[0]}, ${g.css[1]})`,
                      }}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              )}

              {bgType === 'bokeh' && (
                <label className="block space-y-1 pt-1 text-[11px]">
                  <div className="flex justify-between">
                    <span>{sp.studioBokehBlur}</span>
                    <span className="font-mono-num">{bokehBlurPx}px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={40}
                    value={bokehBlurPx}
                    onChange={(e) => setBokehBlurPx(Number(e.target.value))}
                    className="dp-slider"
                  />
                </label>
              )}

              {/* VFX Studio Shadows & Rim Glow */}
              <div className="space-y-2 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <label className="flex cursor-pointer items-center justify-between text-[11.5px]">
                  <span>{sp.studioContactShadow}</span>
                  <input
                    type="checkbox"
                    checked={contactShadow}
                    onChange={(e) => setContactShadow(e.target.checked)}
                    className="accent-cyan-400"
                  />
                </label>
                {contactShadow && (
                  <input
                    type="range"
                    min={0.2}
                    max={0.95}
                    step={0.05}
                    value={contactShadowIntensity}
                    onChange={(e) => setContactShadowIntensity(Number(e.target.value))}
                    aria-label="Contact shadow intensity"
                    className="dp-slider"
                  />
                )}

                <div className="flex items-center justify-between text-[11.5px]">
                  <label className={`flex flex-1 cursor-pointer items-center justify-between ${rimGlow ? 'pr-2' : ''}`}>
                    <span>{sp.studioRimGlow}</span>
                    <input
                      type="checkbox"
                      checked={rimGlow}
                      onChange={(e) => setRimGlow(e.target.checked)}
                      className="accent-cyan-400"
                    />
                  </label>
                  {rimGlow && (
                    <input
                      type="color"
                      value={rimGlowColor}
                      onChange={(e) => setRimGlowColor(e.target.value)}
                      aria-label="Rim glow color"
                      className="h-5 w-7 cursor-pointer rounded border border-white/20 bg-transparent"
                    />
                  )}
                </div>
                {rimGlow && (
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={rimGlowIntensity}
                    onChange={(e) => setRimGlowIntensity(Number(e.target.value))}
                    aria-label="Rim glow intensity"
                    className="dp-slider"
                  />
                )}

                <label className="flex cursor-pointer items-center justify-between text-[11.5px]">
                  <span>{sp.studioBgShadow}</span>
                  <input
                    type="checkbox"
                    checked={dropShadow}
                    onChange={(e) => setDropShadow(e.target.checked)}
                    className="accent-cyan-400"
                  />
                </label>
                {dropShadow && (
                  <input
                    type="range"
                    min={0.15}
                    max={0.9}
                    step={0.05}
                    value={shadowIntensity}
                    onChange={(e) => setShadowIntensity(Number(e.target.value))}
                    aria-label="Shadow intensity"
                    className="dp-slider"
                  />
                )}
              </div>
            </div>

            {/* Export Footer */}
            <div className="mt-auto space-y-2 pt-2">
              <button
                type="button"
                disabled={!session || busy}
                onClick={() => void handleExport('image/png', true)}
                className="dp-accent-btn inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl text-[13px] font-semibold disabled:opacity-40"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {sp.studioSaveVault} (PNG)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!session || busy}
                  onClick={() => void handleExport('image/png', false)}
                  className="dp-surface-btn h-8 rounded-lg border text-[11.5px] font-medium disabled:opacity-40"
                >
                  {sp.studioExportPng}
                </button>
                <button
                  type="button"
                  disabled={!session || busy}
                  onClick={() => void handleExport('image/webp', false)}
                  className="dp-surface-btn h-8 rounded-lg border text-[11.5px] font-medium disabled:opacity-40"
                >
                  {sp.studioExportWebp}
                </button>
              </div>
              {onSendTo && lastExportBlob && (
                <div className="flex justify-end pt-1">
                  <SendToMenu
                    file={lastExportBlob.blob}
                    filename={lastExportBlob.filename}
                    mimeType={lastExportBlob.mimeType}
                    locale={locale}
                    onSendTo={(targetTool, payloadFile, action) => {
                      onClose();
                      onSendTo(targetTool, payloadFile, action);
                    }}
                  />
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
