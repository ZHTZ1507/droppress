import {
  Brush,
  Check,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileArchive,
  FileCode2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pipette,
  Plus,
  RotateCcw,
  ScanText,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  extractDominantColorsFromCanvas,
  pickColorWithEyeDropper,
  sampleCanvasPixelHex,
  supportsNativeEyeDropper,
} from '../lib/colorPalette';
import { formatBytes } from '../lib/format';
import { TRANSLATIONS, fmt, type SupportedLocale } from '../lib/i18n';
import { buildSelfContainedHtmlBundle, type EmbeddedBundleItem } from '../lib/linkCodec';
import { extractTextFromImageFile } from '../lib/ocrEngine';
import { getPowerCopy } from '../lib/powerLocales';
import { isCelebrationSavings } from '../lib/retentionStats';
import { createSamplePhotoFile } from '../lib/sampleFiles';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { UX_LOCALES } from '../lib/uxLocales';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { triggerDownload } from '../lib/zipExporter';
import { AdvancedAccordion } from './AdvancedAccordion';
import { SendToMenu } from './SendToMenu';
import { ToolStepHeader } from './ToolStepHeader';

interface PhotoStudioViewProps {
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onOpenTextWithOcr?: (text: string) => void;
  onRecordSavings?: (originalBytes: number, outputBytes: number, celebrate?: boolean) => void;
}

type StudioTab = 'editor' | 'bundle';

interface ImageLayer {
  id: string;
  kind: 'image';
  name: string;
  visible: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  img: HTMLImageElement;
}

interface TextLayer {
  id: string;
  kind: 'text';
  name: string;
  visible: boolean;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
  opacity: number;
}

type EditorLayer = ImageLayer | TextLayer;

interface BrushStroke {
  points: { x: number; y: number }[];
  color: string;
  size: number;
}

interface FilterState {
  brightness: number;
  contrast: number;
  saturate: number;
  blur: number;
  grayscale: number;
}

const DEFAULT_FILTERS: FilterState = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  blur: 0,
  grayscale: 0,
};

function makeLayerId(): string {
  return `lyr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function PhotoStudioView({
  locale = 'en',
  initialFile,
  onNotify,
  onSaveToVault,
  onSendTo,
  onOpenTextWithOcr,
  onRecordSavings,
}: PhotoStudioViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const t = TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const pw = getPowerCopy(locale);
  const [tab, setTab] = useState<StudioTab>('editor');
  const [hasExported, setHasExported] = useState(false);

  // Canvas & layers state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceOrigBytesRef = useRef<number>(0);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 1200, h: 760 });
  const [layers, setLayers] = useState<EditorLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);

  // Brush, Eyedropper, Dominant Palette & OCR state
  const [brushMode, setBrushMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#38BDF8');
  const [brushSize, setBrushSize] = useState(8);
  const [dominantPalette, setDominantPalette] = useState<string[]>([]);
  const [eyedropperPickMode, setEyedropperPickMode] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<{
    blob: Blob;
    filename: string;
    mimeType: string;
  } | null>(null);

  // Pointer interaction state
  const dragStateRef = useRef<{
    mode: 'move' | 'draw';
    layerId?: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Bundle packager state
  const bundleInputRef = useRef<HTMLInputElement | null>(null);
  const [bundleTitle, setBundleTitle] = useState('DropPress Offline Package');
  const [bundleNote, setBundleNote] = useState('100% self-contained offline archive. No cloud links.');
  const [bundleItems, setBundleItems] = useState<EmbeddedBundleItem[]>([]);

  // Seed starter layer with procedural landscape photo on first load
  useEffect(() => {
    if (layers.length > 0) return;
    const seedCanvas = document.createElement('canvas');
    seedCanvas.width = 1200;
    seedCanvas.height = 760;
    const sctx = seedCanvas.getContext('2d');
    if (!sctx) return;
    const sky = sctx.createLinearGradient(0, 0, 1200, 760);
    sky.addColorStop(0, '#0F172A');
    sky.addColorStop(0.55, '#1D4ED8');
    sky.addColorStop(1, '#06B6D4');
    sctx.fillStyle = sky;
    sctx.fillRect(0, 0, 1200, 760);
    sctx.fillStyle = 'rgba(255,255,255,0.12)';
    sctx.beginPath();
    sctx.arc(920, 210, 110, 0, Math.PI * 2);
    sctx.fill();
    sctx.fillStyle = '#09111E';
    sctx.beginPath();
    sctx.moveTo(0, 760);
    sctx.lineTo(0, 520);
    sctx.lineTo(310, 380);
    sctx.lineTo(620, 530);
    sctx.lineTo(950, 340);
    sctx.lineTo(1200, 490);
    sctx.lineTo(1200, 760);
    sctx.closePath();
    sctx.fill();

    const img = new Image();
    img.onload = () => {
      const id = makeLayerId();
      const textId = makeLayerId();
      setLayers([
        {
          id,
          kind: 'image',
          name: 'Backdrop Landscape',
          visible: true,
          x: 0,
          y: 0,
          w: 1200,
          h: 760,
          opacity: 1,
          img,
        },
        {
          id: textId,
          kind: 'text',
          name: 'Headline Overlay',
          visible: true,
          x: 72,
          y: 120,
          text: 'DROPPRESS STUDIO',
          fontSize: 58,
          color: '#F8FAFC',
          opacity: 1,
        },
      ]);
      setSelectedLayerId(textId);
    };
    img.src = seedCanvas.toDataURL('image/png');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddImageLayerRef = useRef<(file: File) => void>(() => {});
  useEffect(() => {
    if (!initialFile) return;
    setTab('editor');
    handleAddImageLayerRef.current(initialFile.file);
  }, [initialFile]);

  // Re-render composite HTML5 Canvas
  const renderComposite = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasSize.w, canvasSize.h);

    // Checkerboard transparent indicator
    ctx.fillStyle = '#0F141C';
    ctx.fillRect(0, 0, canvasSize.w, canvasSize.h);

    ctx.save();
    ctx.filter = `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturate}%) blur(${filters.blur}px) grayscale(${filters.grayscale}%)`;

    for (const layer of layers) {
      if (!layer.visible) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      if (layer.kind === 'image') {
        ctx.drawImage(layer.img, layer.x, layer.y, layer.w, layer.h);
      } else {
        ctx.font = `700 ${layer.fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = layer.color;
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 12;
        ctx.fillText(layer.text, layer.x, layer.y);
      }
      ctx.restore();
    }
    ctx.restore();

    // Freehand brush strokes
    for (const stroke of strokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    try {
      const palette = extractDominantColorsFromCanvas(canvas, 6);
      setDominantPalette((prev) =>
        prev.join(',') === palette.join(',') ? prev : palette
      );
    } catch {
      // ignore readback errors on tainted/empty canvas
    }
  }, [canvasSize.h, canvasSize.w, filters, layers, strokes]);

  useEffect(() => {
    renderComposite();
  }, [renderComposite]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvasSize.w,
      y: ((clientY - rect.top) / rect.height) * canvasSize.h,
    };
  };

  const applyPickedColor = useCallback(
    (hex: string) => {
      const normalized = hex.toUpperCase();
      setBrushColor(normalized);
      if (selectedLayerId) {
        setLayers((prev) =>
          prev.map((l) =>
            l.id === selectedLayerId && l.kind === 'text' ? { ...l, color: normalized } : l
          )
        );
      }
      setEyedropperPickMode(false);
      setCopiedHex(normalized);
      window.setTimeout(() => setCopiedHex((curr) => (curr === normalized ? null : curr)), 1800);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(normalized).catch(() => {});
      }
      onNotify('success', `${pw.copiedHex}: ${normalized}`);
    },
    [onNotify, pw.copiedHex, selectedLayerId]
  );

  const handleEyedropperClick = async () => {
    if (supportsNativeEyeDropper()) {
      const picked = await pickColorWithEyeDropper();
      if (picked) {
        applyPickedColor(picked);
        return;
      }
    }
    setBrushMode(false);
    setEyedropperPickMode((prev) => {
      const next = !prev;
      if (next) onNotify('info', pw.eyedropperFallbackHint);
      return next;
    });
  };

  const handleRunOcr = async () => {
    const canvas = canvasRef.current;
    if (!canvas || ocrBusy) return;
    setOcrBusy(true);
    setOcrProgress(5);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Unable to read canvas pixels.');
      const extracted = await extractTextFromImageFile(blob, (p) => {
        setOcrProgress(Math.round(p * 100));
      });
      setOcrText(extracted);
      if (!extracted) {
        onNotify('info', pw.ocrEmpty);
      } else {
        onNotify('success', `${pw.ocrResultLabel} (${extracted.length} chars)`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : pw.ocrEmpty);
    } finally {
      setOcrBusy(false);
    }
  };

  const startAtCoords = (clientX: number, clientY: number) => {
    if (eyedropperPickMode && canvasRef.current) {
      const sampled = sampleCanvasPixelHex(canvasRef.current, clientX, clientY);
      if (sampled) {
        applyPickedColor(sampled);
      }
      return true;
    }

    const pt = toCanvasCoords(clientX, clientY);
    if (brushMode) {
      setStrokes((prev) => [...prev, { points: [pt], color: brushColor, size: brushSize }]);
      dragStateRef.current = { mode: 'draw', startX: pt.x, startY: pt.y, origX: 0, origY: 0 };
      return true;
    }

    const hit = [...layers].reverse().find((lyr) => {
      if (!lyr.visible) return false;
      if (lyr.kind === 'image') {
        return pt.x >= lyr.x && pt.x <= lyr.x + lyr.w && pt.y >= lyr.y && pt.y <= lyr.y + lyr.h;
      }
      const approxW = lyr.text.length * lyr.fontSize * 0.62;
      const approxH = lyr.fontSize * 1.2;
      return pt.x >= lyr.x && pt.x <= lyr.x + approxW && pt.y >= lyr.y && pt.y <= lyr.y + approxH;
    });

    if (hit) {
      setSelectedLayerId(hit.id);
      dragStateRef.current = {
        mode: 'move',
        layerId: hit.id,
        startX: pt.x,
        startY: pt.y,
        origX: hit.x,
        origY: hit.y,
      };
      return true;
    }
    return false;
  };

  const moveAtCoords = (clientX: number, clientY: number) => {
    const st = dragStateRef.current;
    if (!st) return;
    const pt = toCanvasCoords(clientX, clientY);
    if (st.mode === 'draw') {
      setStrokes((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { ...last, points: [...last.points, pt] };
        return copy;
      });
      return;
    }
    if (st.mode === 'move' && st.layerId) {
      const dx = pt.x - st.startX;
      const dy = pt.y - st.startY;
      setLayers((prev) =>
        prev.map((l) =>
          l.id === st.layerId
            ? { ...l, x: Math.round(st.origX + dx), y: Math.round(st.origY + dy) }
            : l
        )
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (startAtCoords(e.clientX, e.clientY)) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported on older touch webviews
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    moveAtCoords(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 0) return;
    startAtCoords(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 0) return;
    moveAtCoords(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleAddImageLayer = (file: File) => {
    sourceOrigBytesRef.current = file.size;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, (canvasSize.w * 0.7) / img.width, (canvasSize.h * 0.7) / img.height);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const id = makeLayerId();
        setLayers((prev) => [
          ...prev,
          {
            id,
            kind: 'image',
            name: file.name.slice(0, 22),
            visible: true,
            x: Math.round((canvasSize.w - w) / 2),
            y: Math.round((canvasSize.h - h) / 2),
            w,
            h,
            opacity: 1,
            img,
          },
        ]);
        setSelectedLayerId(id);
        setOcrText(null);
        onNotify('success', fmt(s.photoToastAddImg, { name: file.name }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };
  handleAddImageLayerRef.current = handleAddImageLayer;

  const handleTrySamplePhoto = async () => {
    try {
      const sample = await createSamplePhotoFile();
      handleAddImageLayer(sample);
    } catch {
      onNotify('error', s.toastSamplePhotoErr);
    }
  };

  const handleResetWorkspace = () => {
    setFilters(DEFAULT_FILTERS);
    setStrokes([]);
    setBrushMode(false);
    setBundleItems([]);
    setHasExported(false);
  };

  const handleAddTextLayer = () => {
    const id = makeLayerId();
    setLayers((prev) => [
      ...prev,
      {
        id,
        kind: 'text',
        name: s.photoAddText,
        visible: true,
        x: Math.round(canvasSize.w * 0.12),
        y: Math.round(canvasSize.h * 0.35),
        text: s.photoAddText,
        fontSize: 48,
        color: '#F8FAFC',
        opacity: 1,
      },
    ]);
    setSelectedLayerId(id);
    setBrushMode(false);
    onNotify('info', s.photoToastAddTxt);
  };

  const handleExportPhoto = (mime: 'image/png' | 'image/webp') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const filename = mime === 'image/png' ? 'droppress-photo.png' : 'droppress-photo.webp';
        const url = URL.createObjectURL(blob);
        triggerDownload(url, filename);
        window.setTimeout(() => URL.revokeObjectURL(url), 8000);
        onNotify(
          'success',
          fmt(s.photoToastExportImg, {
            ext: mime === 'image/png' ? 'PNG' : 'WebP',
            size: formatBytes(blob.size),
          })
        );
        setHasExported(true);
        setLastExport({ blob, filename, mimeType: mime });
        const origBytes = Math.max(blob.size, sourceOrigBytesRef.current);
        onRecordSavings?.(origBytes, blob.size, isCelebrationSavings(origBytes, blob.size));
        if (onSaveToVault) {
          void onSaveToVault({
            file: blob,
            name: filename,
            role: 'enhanced',
            toolUsed: t.navPhoto,
            originalSize: origBytes,
          });
        }
      },
      mime,
      0.92
    );
  };

  const handleAddBundleFiles = async (list: FileList) => {
    const next: EmbeddedBundleItem[] = [];
    for (const file of Array.from(list)) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      next.push({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
      });
    }
    setBundleItems((prev) => [...prev, ...next]);
    onNotify('success', fmt(s.photoToastAddedFiles, { n: next.length }));
  };

  const handleExportHtmlBundle = () => {
    if (bundleItems.length === 0) {
      onNotify('error', s.photoToastNeedFileHtml);
      return;
    }
    const html = buildSelfContainedHtmlBundle(bundleTitle, bundleItems, bundleNote);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'droppress-offline-bundle.html');
    window.setTimeout(() => URL.revokeObjectURL(url), 8000);
    onNotify('success', fmt(s.photoToastExportHtmlOk, { size: formatBytes(blob.size) }));
    if (onSaveToVault) {
      void onSaveToVault({
        file: blob,
        name: 'droppress-offline-bundle.html',
        role: 'enhanced',
        toolUsed: t.navPhoto,
      });
    }
  };

  const handleExportZipBundle = async () => {
    if (bundleItems.length === 0) {
      onNotify('error', s.photoToastNeedFileZip);
      return;
    }
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const item of bundleItems) {
      const base64 = item.dataUrl.split(',')[1] || '';
      zip.file(item.name, base64, { base64: true });
    }
    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'droppress-bundle.zip');
    window.setTimeout(() => URL.revokeObjectURL(url), 8000);
    onNotify('success', fmt(s.photoToastExportZipOk, { size: formatBytes(blob.size) }));
    if (onSaveToVault) {
      void onSaveToVault({
        file: blob,
        name: 'droppress-bundle.zip',
        role: 'enhanced',
        toolUsed: t.navPhoto,
      });
    }
  };

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null;

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleAddImageLayer(f);
          e.target.value = '';
        }}
      />
      <input
        ref={bundleInputRef}
        type="file"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files?.length) void handleAddBundleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5">
        <ToolStepHeader
          title={s.photoTitle}
          subtitle={u.photoSimpleHint}
          locale={locale}
          activeStep={hasExported ? 3 : 2}
          onTrySample={() => void handleTrySamplePhoto()}
          onReset={handleResetWorkspace}
        />

        <div className="flex items-center justify-end">
          <div className="flex items-center gap-1 rounded-lg bg-[#12151A] p-1">
            <button
              type="button"
              onClick={() => setTab('editor')}
              className={`min-h-[44px] rounded-md px-3 text-[12px] font-medium transition-colors sm:min-h-[32px] ${
                tab === 'editor' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              {s.photoTabEditor}
            </button>
            <button
              type="button"
              onClick={() => setTab('bundle')}
              className={`min-h-[44px] rounded-md px-3 text-[12px] font-medium transition-colors sm:min-h-[32px] ${
                tab === 'bundle' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              {s.photoTabBundle}
            </button>
          </div>
        </div>

        {tab === 'editor' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
            {/* Canvas Stage & Quick Action Strip */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#12151A] px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> {s.photoAddImage}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddTextLayer}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium"
                  >
                    <Type className="h-3.5 w-3.5" /> {s.photoAddText}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEyedropperPickMode(false);
                      setBrushMode((v) => !v);
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
                      brushMode
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'dp-surface-btn'
                    }`}
                  >
                    <Brush className="h-3.5 w-3.5" /> {brushMode ? s.photoBrushActive : s.photoBrushFree}
                  </button>
                  <button
                    type="button"
                    data-testid="photo-eyedropper-btn"
                    onClick={() => void handleEyedropperClick()}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
                      eyedropperPickMode
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'dp-surface-btn'
                    }`}
                  >
                    <Pipette className="h-3.5 w-3.5" /> {pw.eyedropperBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="photo-ocr-btn"
                    disabled={ocrBusy}
                    onClick={() => void handleRunOcr()}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium disabled:opacity-50"
                  >
                    {ocrBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ScanText className="h-3.5 w-3.5 text-[#60A5FA]" />
                    )}
                    <span>{ocrBusy ? `${pw.ocrRunning} ${ocrProgress}%` : pw.ocrButton}</span>
                  </button>
                  {strokes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStrokes([])}
                      className="dp-surface-btn inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[12px]"
                    >
                      <Eraser className="h-3.5 w-3.5" /> {s.photoBrushClear}
                    </button>
                  )}
                </div>

                {brushMode && (
                  <div className="flex items-center gap-2 text-[11.5px] text-[#98A2B3]">
                    <input
                      type="color"
                      value={brushColor}
                      aria-label={s.photoBrushFree}
                      onChange={(e) => setBrushColor(e.target.value)}
                      className="h-6 w-8 rounded bg-transparent"
                    />
                    <input
                      type="range"
                      min={2}
                      max={32}
                      value={brushSize}
                      aria-label={s.photoBrushFree}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-20 accent-[#3B82F6]"
                    />
                  </div>
                )}
              </div>

              {eyedropperPickMode && (
                <div
                  className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium"
                  style={{
                    borderColor: 'var(--accent-border)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {pw.eyedropperFallbackHint}
                </div>
              )}

              <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/[0.09] bg-[#07090C] p-3">
                <canvas
                  ref={canvasRef}
                  width={canvasSize.w}
                  height={canvasSize.h}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handlePointerUp}
                  onTouchCancel={handlePointerUp}
                  style={{ maxHeight: '380px', width: '100%', objectFit: 'contain' }}
                  className={`touch-none select-none rounded-lg ${
                    brushMode || eyedropperPickMode
                      ? 'cursor-crosshair'
                      : 'cursor-grab active:cursor-grabbing'
                  }`}
                />
              </div>

              {dominantPalette.length > 0 && (
                <div
                  data-testid="photo-palette-swatches"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#12151A] px-3 py-2 text-[11.5px]"
                >
                  <span className="font-medium text-[#98A2B3]">{pw.dominantPalette}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {dominantPalette.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => applyPickedColor(hex)}
                        title={hex}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0B0D10] px-2 py-1 font-mono-num text-[11px] text-[#CBD2DC] hover:border-[var(--accent-border)] hover:text-white"
                      >
                        <span
                          className="h-3 w-3 rounded-sm border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{copiedHex === hex ? pw.copiedHex : hex}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {ocrText !== null && (
                <div
                  data-testid="photo-ocr-result"
                  className="space-y-2 rounded-xl border border-white/[0.1] bg-[#12151A] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#EEF0F4]">
                      {pw.ocrResultLabel}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(ocrText).catch(() => {});
                          onNotify('success', pw.ocrCopyText);
                        }}
                        className="dp-surface-btn inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium"
                      >
                        <Copy className="h-3 w-3" /> {pw.ocrCopyText}
                      </button>
                      {onOpenTextWithOcr && ocrText.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenTextWithOcr(ocrText)}
                          className="dp-accent-btn inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold"
                        >
                          <Check className="h-3 w-3" /> {pw.ocrSendToText}
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={ocrText}
                    onChange={(e) => setOcrText(e.target.value)}
                    placeholder={pw.ocrEmpty}
                    className="font-mono-num w-full rounded-lg border border-white/[0.1] bg-[#0B0D10] p-2.5 text-[12px] text-[#EEF0F4]"
                  />
                </div>
              )}

              {/* Crop / Canvas Dimensions Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] px-3.5 py-2.5 text-[12px]">
                <span className="flex items-center gap-1.5 font-medium text-[#98A2B3]">
                  <Crop className="h-3.5 w-3.5 text-[#60A5FA]" /> {s.photoCropSize}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['1200×760', 1200, 760],
                      [s.photoSquare1080, 1080, 1080],
                      [s.photoStory1080, 1080, 1920],
                      [s.photoHd1280, 1280, 720],
                    ] as const
                  ).map(([label, w, h]) => (
                    <button
                      key={`${w}x${h}`}
                      type="button"
                      onClick={() => setCanvasSize({ w, h })}
                      className={`h-7 rounded-md px-2.5 font-mono-num text-[11px] transition-colors ${
                        canvasSize.w === w && canvasSize.h === h
                          ? 'bg-[#1D2430] text-[#EEF0F4]'
                          : 'bg-[#0B0D10] text-[#8B95A7] hover:text-[#CBD2DC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Inspector: Progressive Disclosure (Sizes + Text + Filters + Layers + Export) */}
            <aside className="flex flex-col gap-4 rounded-2xl border border-white/[0.09] bg-[#12151A] p-4">
              {selectedLayer && selectedLayer.kind === 'text' && (
                <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#0B0D10] p-3">
                  <div className="text-[11.5px] font-semibold text-[#CBD2DC]">
                    {fmt(s.photoSelected, { name: selectedLayer.name })}
                  </div>
                  <input
                    type="text"
                    value={selectedLayer.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLayers((prev) =>
                        prev.map((x) => (x.id === selectedLayer.id ? { ...x, text: val } : x))
                      );
                    }}
                    className="h-9 w-full rounded-md border border-white/[0.1] bg-[#12151A] px-2.5 text-[12.5px] text-[#EEF0F4]"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) => {
                        const c = e.target.value;
                        setLayers((prev) =>
                          prev.map((x) => (x.id === selectedLayer.id ? { ...x, color: c } : x))
                        );
                      }}
                      className="h-7 w-9 rounded bg-transparent"
                    />
                    <input
                      type="range"
                      min={16}
                      max={120}
                      value={selectedLayer.fontSize}
                      onChange={(e) => {
                        const fs = Number(e.target.value);
                        setLayers((prev) =>
                          prev.map((x) => (x.id === selectedLayer.id ? { ...x, fontSize: fs } : x))
                        );
                      }}
                      className="dp-slider flex-1"
                    />
                    <span className="font-mono-num text-[11px] text-[#98A2B3]">
                      {selectedLayer.fontSize}px
                    </span>
                  </div>
                </div>
              )}

              <AdvancedAccordion locale={locale}>
                {/* Layer Stack */}
                <div className="space-y-2">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#EEF0F4]">
                    <Layers className="h-3.5 w-3.5 text-[#60A5FA]" /> {fmt(s.photoLayersCount, { n: layers.length })}
                  </span>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {[...layers].reverse().map((lyr) => {
                      const active = lyr.id === selectedLayerId;
                      return (
                        <div
                          key={lyr.id}
                          onClick={() => setSelectedLayerId(lyr.id)}
                          className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-[12px] ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[#EEF0F4]'
                              : 'border-white/[0.07] bg-[#0B0D10] text-[#98A2B3]'
                          }`}
                        >
                          <span className="truncate font-medium">{lyr.name}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Toggle layer visibility"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLayers((prev) =>
                                  prev.map((x) => (x.id === lyr.id ? { ...x, visible: !x.visible } : x))
                                );
                              }}
                              className="p-1 hover:text-[#EEF0F4]"
                            >
                              {lyr.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              aria-label="Delete layer"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLayers((prev) => prev.filter((x) => x.id !== lyr.id));
                              }}
                              className="p-1 hover:text-[#F87171]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedLayer && (
                  <label className="block space-y-1 text-[11px] text-[#98A2B3]">
                    <div className="flex justify-between">
                      <span>{s.photoLayerOpacity}</span>
                      <span className="font-mono-num">{Math.round(selectedLayer.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(selectedLayer.opacity * 100)}
                      onChange={(e) => {
                        const op = Number(e.target.value) / 100;
                        setLayers((prev) =>
                          prev.map((x) => (x.id === selectedLayer.id ? { ...x, opacity: op } : x))
                        );
                      }}
                      className="dp-slider"
                    />
                  </label>
                )}

                {/* Global Filter Sliders */}
                <div className="space-y-2.5 border-t border-white/[0.08] pt-3">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#EEF0F4]">{s.photoCanvasFilters}</span>
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#8B95A7] hover:text-[#EEF0F4]"
                    >
                      <RotateCcw className="h-3 w-3" /> {t.reset}
                    </button>
                  </div>

                  {(
                    [
                      ['brightness', s.photoBrightness, 40, 180, '%'],
                      ['contrast', s.photoContrast, 50, 180, '%'],
                      ['saturate', s.photoSaturation, 0, 200, '%'],
                      ['blur', s.photoBlur, 0, 12, 'px'],
                      ['grayscale', s.photoGrayscale, 0, 100, '%'],
                    ] as const
                  ).map(([key, label, min, max, unit]) => (
                    <label key={key} className="block space-y-1 text-[11.5px] text-[#98A2B3]">
                      <div className="flex justify-between">
                        <span>{label}</span>
                        <span className="font-mono-num text-[#EEF0F4]">
                          {filters[key]}
                          {unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={filters[key]}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                        }
                        className="dp-slider"
                      />
                    </label>
                  ))}
                </div>
              </AdvancedAccordion>

              <div className="mt-auto space-y-2 pt-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportPhoto('image/png')}
                    className="dp-accent-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold sm:min-h-[38px]"
                  >
                    <Download className="h-3.5 w-3.5" /> {s.photoExportPng}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPhoto('image/webp')}
                    className="dp-surface-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border text-[12.5px] font-medium sm:min-h-[38px]"
                  >
                    <Download className="h-3.5 w-3.5" /> {s.photoExportWebp}
                  </button>
                </div>
                {lastExport && onSendTo && (
                  <div className="flex justify-end">
                    <SendToMenu
                      file={lastExport.blob}
                      filename={lastExport.filename}
                      mimeType={lastExport.mimeType}
                      excludeTool="photo"
                      locale={locale}
                      onSendTo={onSendTo}
                    />
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          /* TAB 2: OFFLINE HTML & ZIP PACKAGER */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#EEF0F4]">
                    {fmt(s.photoBundleHeading, { n: bundleItems.length })}
                  </h2>
                  <p className="text-[12px] text-[#8B95A7]">
                    {s.photoBundleSub}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => bundleInputRef.current?.click()}
                  className="dp-accent-btn inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" /> {s.photoBundleAddFiles}
                </button>
              </div>

              {bundleItems.length === 0 ? (
                <button
                  type="button"
                  onClick={() => bundleInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.14] bg-[#0B0D10] py-14 text-center hover:border-[var(--accent)]"
                >
                  <Upload className="mb-2 h-6 w-6 text-[#60A5FA]" />
                  <span className="text-[13.5px] font-medium text-[#EEF0F4]">
                    {s.photoBundleEmptyTitle}
                  </span>
                  <span className="mt-1 text-[12px] text-[#8B95A7]">
                    {s.photoBundleEmptySub}
                  </span>
                </button>
              ) : (
                <div className="space-y-2">
                  {bundleItems.map((it, idx) => (
                    <div
                      key={`${it.name}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0B0D10] px-3.5 py-2.5 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#EEF0F4]">{it.name}</p>
                        <p className="font-mono-num text-[11px] text-[#8B95A7]">
                          {it.mimeType} · {formatBytes(it.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setBundleItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={it.name}
                        className="p-1.5 text-[#8B95A7] hover:text-[#F87171]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <aside className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div>
                <label htmlFor="bundle-title" className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">
                  {s.photoBundleTitleLabel}
                </label>
                <input
                  id="bundle-title"
                  type="text"
                  value={bundleTitle}
                  onChange={(e) => setBundleTitle(e.target.value)}
                  className="h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4]"
                />
              </div>
              <div>
                <label htmlFor="bundle-note" className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">
                  {s.photoBundleNoteLabel}
                </label>
                <textarea
                  id="bundle-note"
                  rows={3}
                  value={bundleNote}
                  onChange={(e) => setBundleNote(e.target.value)}
                  className="w-full rounded-md border border-white/[0.1] bg-[#0B0D10] p-3 text-[12.5px] text-[#EEF0F4]"
                />
              </div>
              <div className="mt-auto space-y-2 pt-2">
                <button
                  type="button"
                  onClick={handleExportHtmlBundle}
                  className="dp-accent-btn inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg text-[13px] font-semibold"
                >
                  <FileCode2 className="h-4 w-4" /> {s.photoBundleExportHtml}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportZipBundle()}
                  className="dp-surface-btn inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border text-[12.5px] font-medium"
                >
                  <FileArchive className="h-4 w-4" /> {s.photoBundleExportZip}
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
