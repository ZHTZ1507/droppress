import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Check,
  Copy,
  Download,
  Grid,
  ImagePlus,
  Layout,
  Pipette,
  Plus,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import {
  extractDominantColorsFromCanvas,
  pickColorWithEyeDropper,
  sampleCanvasPixelHex,
  supportsNativeEyeDropper,
} from '../lib/colorPalette';
import { formatBytes } from '../lib/format';
import { TRANSLATIONS, fmt, type SupportedLocale } from '../lib/i18n';
import { getPowerCopy } from '../lib/powerLocales';
import { isCelebrationSavings } from '../lib/retentionStats';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { UX_LOCALES } from '../lib/uxLocales';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { triggerDownload } from '../lib/zipExporter';
import { AdvancedAccordion } from './AdvancedAccordion';
import { SendToMenu } from './SendToMenu';

interface DesignStudioViewProps {
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onRecordSavings?: (originalBytes: number, outputBytes: number, celebrate?: boolean) => void;
}

type DesignTab = 'graphic' | 'wireframe';

interface GraphicPreset {
  id: string;
  label: string;
  w: number;
  h: number;
}

const GRAPHIC_PRESETS: GraphicPreset[] = [
  { id: 'yt', label: 'YouTube Thumbnail (1280×720)', w: 1280, h: 720 },
  { id: 'ig', label: 'IG / TikTok Cover (1080×1920)', w: 1080, h: 1920 },
  { id: 'flyer', label: 'Flyer (1080×1350)', w: 1080, h: 1350 },
  { id: 'slide', label: 'Slide Deck (1920×1080)', w: 1920, h: 1080 },
];

const PALETTE_SWATCHES = ['#06B6D4', '#3B82F6', '#D946EF', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'];

interface DesignElement {
  id: string;
  kind: 'rect' | 'circle' | 'text' | 'image';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  fontSize?: number;
  radius?: number;
  img?: HTMLImageElement;
}

interface WireframeNode {
  id: string;
  kind: 'navbar' | 'hero' | 'card' | 'button' | 'input' | 'sidebar';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function DesignStudioView({
  locale = 'en',
  initialFile,
  onNotify,
  onSaveToVault,
  onSendTo,
  onRecordSavings,
}: DesignStudioViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const t = TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const pw = getPowerCopy(locale);
  const [tab, setTab] = useState<DesignTab>('graphic');
  const localizedPresets: GraphicPreset[] = useMemo(
    () => [
      { id: 'yt', label: s.designPresetYt, w: 1280, h: 720 },
      { id: 'ig', label: s.designPresetIg, w: 1080, h: 1920 },
      { id: 'flyer', label: s.designPresetFlyer, w: 1080, h: 1350 },
      { id: 'slide', label: s.designPresetSlide, w: 1920, h: 1080 },
    ],
    [s.designPresetFlyer, s.designPresetIg, s.designPresetSlide, s.designPresetYt]
  );

  // Graphic Designer state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const sourceBytesRef = useRef<number>(0);
  const [preset, setPreset] = useState<GraphicPreset>(GRAPHIC_PRESETS[0]);
  const [bgColor, setBgColor] = useState('#090D16');
  const [elements, setElements] = useState<DesignElement[]>([
    { id: 'el-1', kind: 'rect', label: 'Accent Card', x: 80, y: 120, w: 620, h: 480, fill: '#111827', radius: 28 },
    { id: 'el-2', kind: 'circle', label: 'Glow Orb', x: 820, y: 150, w: 320, h: 320, fill: '#06B6D4' },
    { id: 'el-3', kind: 'text', label: 'ZERO UPLOAD\nSTUDIO', x: 130, y: 210, w: 520, h: 180, fill: '#F8FAFC', fontSize: 68 },
  ]);
  const [selectedElId, setSelectedElId] = useState<string | null>('el-3');
  const [dominantPalette, setDominantPalette] = useState<string[]>([]);
  const [eyedropperPickMode, setEyedropperPickMode] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<{ blob: Blob; filename: string; mimeType: string } | null>(null);
  const [guideState, setGuideState] = useState<{ cx: boolean; cy: boolean }>({ cx: false, cy: false });
  const dragGraphicRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);

  // Wireframe Sketchpad state
  const [artboard, setArtboard] = useState<'desktop' | 'mobile'>('desktop');
  const [snapGrid, setSnapGrid] = useState(true);
  const [wfNodes, setWfNodes] = useState<WireframeNode[]>([
    { id: 'wf-1', kind: 'navbar', label: 'Top Navigation', x: 32, y: 24, w: 1216, h: 56 },
    { id: 'wf-2', kind: 'sidebar', label: 'Left Rail', x: 32, y: 96, w: 220, h: 660 },
    { id: 'wf-3', kind: 'hero', label: 'Main Workspace Card', x: 272, y: 96, w: 976, h: 240 },
    { id: 'wf-4', kind: 'card', label: 'Analytics Panel', x: 272, y: 360, w: 472, h: 220 },
    { id: 'wf-5', kind: 'button', label: 'Primary CTA', x: 776, y: 360, w: 192, h: 48 },
  ]);
  const [selectedWfId, setSelectedWfId] = useState<string | null>('wf-3');
  const [copiedCss, setCopiedCss] = useState(false);
  const dragWfRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);

  const artW = artboard === 'desktop' ? 1280 : 390;
  const artH = artboard === 'desktop' ? 800 : 844;

  // Render Graphic Designer canvas
  const drawGraphicCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, preset.w, preset.h);

    for (const el of elements) {
      ctx.save();
      ctx.fillStyle = el.fill;
      if (el.kind === 'image' && el.img) {
        ctx.drawImage(el.img, el.x, el.y, el.w, el.h);
      } else if (el.kind === 'rect') {
        ctx.beginPath();
        ctx.roundRect(el.x, el.y, el.w, el.h, el.radius ?? 16);
        ctx.fill();
      } else if (el.kind === 'circle') {
        ctx.beginPath();
        ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const fs = el.fontSize ?? 52;
        ctx.font = `700 ${fs}px system-ui, -apple-system, sans-serif`;
        ctx.textBaseline = 'top';
        const lines = el.label.split('\n');
        lines.forEach((line, idx) => ctx.fillText(line, el.x, el.y + idx * fs * 1.15));
      }
      if (el.id === selectedElId) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(el.x - 4, el.y - 4, el.w + 8, el.h + 8);
      }
      ctx.restore();
    }

    // Snap alignment guides
    ctx.save();
    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = 2;
    if (guideState.cx) {
      ctx.beginPath();
      ctx.moveTo(preset.w / 2, 0);
      ctx.lineTo(preset.w / 2, preset.h);
      ctx.stroke();
    }
    if (guideState.cy) {
      ctx.beginPath();
      ctx.moveTo(0, preset.h / 2);
      ctx.lineTo(preset.w, preset.h / 2);
      ctx.stroke();
    }
    ctx.restore();

    if (!dragGraphicRef.current) {
      try {
        const palette = extractDominantColorsFromCanvas(canvas, 6);
        setDominantPalette((prev) =>
          prev.join(',') === palette.join(',') ? prev : palette
        );
      } catch {
        // ignore canvas readback errors
      }
    }
  }, [bgColor, elements, guideState.cx, guideState.cy, preset.h, preset.w, selectedElId]);

  useEffect(() => {
    if (tab === 'graphic') drawGraphicCanvas();
  }, [drawGraphicCanvas, tab]);

  const handleAddImageFile = useCallback(
    (file: File) => {
      sourceBytesRef.current = file.size;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, (preset.w * 0.6) / img.width, (preset.h * 0.6) / img.height);
          const w = Math.max(40, Math.round(img.width * scale));
          const h = Math.max(40, Math.round(img.height * scale));
          const id = uid('img');
          setElements((p) => [
            ...p,
            {
              id,
              kind: 'image',
              label: file.name.slice(0, 24),
              x: Math.round((preset.w - w) / 2),
              y: Math.round((preset.h - h) / 2),
              w,
              h,
              fill: '#FFFFFF',
              img,
            },
          ]);
          setSelectedElId(id);
          setTab('graphic');
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    },
    [preset.h, preset.w]
  );

  const lastInitialTokenRef = useRef<number | null>(null);
  useEffect(() => {
    if (!initialFile || initialFile.token === lastInitialTokenRef.current) return;
    lastInitialTokenRef.current = initialFile.token;
    handleAddImageFile(initialFile.file);
  }, [handleAddImageFile, initialFile]);

  const applyPickedColor = useCallback(
    (hex: string) => {
      const normalized = hex.toUpperCase();
      const target = elements.find((el) => el.id === selectedElId);
      if (target && target.kind !== 'image') {
        setElements((p) => p.map((el) => (el.id === target.id ? { ...el, fill: normalized } : el)));
      } else {
        setBgColor(normalized);
      }
      setEyedropperPickMode(false);
      setCopiedHex(normalized);
      window.setTimeout(() => setCopiedHex((curr) => (curr === normalized ? null : curr)), 1800);
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(normalized).catch(() => {});
      }
      onNotify('success', `${pw.copiedHex}: ${normalized}`);
    },
    [elements, onNotify, pw.copiedHex, selectedElId]
  );

  const handleEyedropperClick = async () => {
    if (supportsNativeEyeDropper()) {
      const picked = await pickColorWithEyeDropper();
      if (picked) {
        applyPickedColor(picked);
        return;
      }
    }
    setEyedropperPickMode((prev) => {
      const next = !prev;
      if (next) onNotify('info', pw.eyedropperFallbackHint);
      return next;
    });
  };

  const toGraphicCoords = (cx: number, cy: number) => {
    const c = canvasRef.current;
    if (!c) return { x: 0, y: 0 };
    const r = c.getBoundingClientRect();
    return {
      x: ((cx - r.left) / r.width) * preset.w,
      y: ((cy - r.top) / r.height) * preset.h,
    };
  };

  const handleGraphicDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (eyedropperPickMode && canvasRef.current) {
      const sampled = sampleCanvasPixelHex(canvasRef.current, e.clientX, e.clientY);
      if (sampled) applyPickedColor(sampled);
      return;
    }
    const pt = toGraphicCoords(e.clientX, e.clientY);
    const hit = [...elements].reverse().find(
      (el) => pt.x >= el.x && pt.x <= el.x + el.w && pt.y >= el.y && pt.y <= el.y + el.h
    );
    if (!hit) {
      setSelectedElId(null);
      return;
    }
    setSelectedElId(hit.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragGraphicRef.current = { id: hit.id, sx: pt.x, sy: pt.y, ox: hit.x, oy: hit.y };
  };

  const handleGraphicMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragGraphicRef.current;
    if (!d) return;
    const pt = toGraphicCoords(e.clientX, e.clientY);
    const target = elements.find((el) => el.id === d.id);
    if (!target) return;

    let nx = Math.round(d.ox + (pt.x - d.sx));
    let ny = Math.round(d.oy + (pt.y - d.sy));
    const centerDeltaX = Math.abs(nx + target.w / 2 - preset.w / 2);
    const centerDeltaY = Math.abs(ny + target.h / 2 - preset.h / 2);
    const snapX = centerDeltaX < 18;
    const snapY = centerDeltaY < 18;
    if (snapX) nx = Math.round(preset.w / 2 - target.w / 2);
    if (snapY) ny = Math.round(preset.h / 2 - target.h / 2);
    setGuideState({ cx: snapX, cy: snapY });
    setElements((prev) => prev.map((el) => (el.id === d.id ? { ...el, x: nx, y: ny } : el)));
  };

  const handleGraphicUp = () => {
    dragGraphicRef.current = null;
    setGuideState({ cx: false, cy: false });
  };

  const handleExportGraphicPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const filename = `droppress-${preset.id}.png`;
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 8000);
      setLastExport({ blob, filename, mimeType: 'image/png' });
      const origBytes = Math.max(blob.size, sourceBytesRef.current);
      onRecordSavings?.(origBytes, blob.size, isCelebrationSavings(origBytes, blob.size));
      onNotify('success', fmt(s.designToastPng, { size: formatBytes(blob.size) }));
      if (onSaveToVault) {
        void onSaveToVault({
          file: blob,
          name: filename,
          role: 'enhanced',
          toolUsed: t.navDesign,
          originalSize: origBytes,
        });
      }
    }, 'image/png');
  };

  const handleExportGraphicPdf = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([preset.w, preset.h]);
    const pngImg = await pdf.embedPng(dataUrl);
    page.drawImage(pngImg, { x: 0, y: 0, width: preset.w, height: preset.h });
    const bytes = await pdf.save();
    const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
    const filename = `droppress-${preset.id}.pdf`;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 8000);
    setLastExport({ blob, filename, mimeType: 'application/pdf' });
    const origBytes = Math.max(blob.size, sourceBytesRef.current);
    onRecordSavings?.(origBytes, blob.size, isCelebrationSavings(origBytes, blob.size));
    onNotify('success', fmt(s.designToastPdf, { size: formatBytes(blob.size) }));
    if (onSaveToVault) {
      void onSaveToVault({
        file: blob,
        name: filename,
        role: 'enhanced',
        toolUsed: t.navDesign,
        originalSize: origBytes,
      });
    }
  };

  const selectedEl = elements.find((e) => e.id === selectedElId) || null;
  const selectedWf = wfNodes.find((n) => n.id === selectedWfId) || null;

  const tailwindSnippet = useMemo(() => {
    if (!selectedWf) {
      return `<div className="relative mx-auto w-[${artW}px] h-[${artH}px] bg-slate-950">\n  {/* ${wfNodes.length} wireframe blocks */}\n</div>`;
    }
    return `<div\n  className="absolute rounded-xl border border-white/15 bg-slate-900/90 p-4"\n  style={{ left: ${selectedWf.x}, top: ${selectedWf.y}, width: ${selectedWf.w}, height: ${selectedWf.h} }}\n>\n  ${selectedWf.label}\n</div>`;
  }, [artH, artW, selectedWf, wfNodes.length]);

  const handleExportWireframeSvg = () => {
    const rects = wfNodes
      .map(
        (n) =>
          `<g><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" fill="#131922" stroke="#38BDF8" stroke-width="2"/><text x="${
            n.x + 16
          }" y="${n.y + 30}" fill="#E2E8F0" font-family="system-ui,sans-serif" font-size="16" font-weight="600">${n.label.replace(/</g, '&lt;')}</text></g>`
      )
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${artW}" height="${artH}" viewBox="0 0 ${artW} ${artH}"><rect width="100%" height="100%" fill="#090D16"/>${rects}</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const filename = `droppress-wireframe-${artboard}.svg`;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, filename);
    window.setTimeout(() => URL.revokeObjectURL(url), 8000);
    onNotify('success', fmt(s.designToastSvg, { mode: artboard }));
    if (onSaveToVault) {
      void onSaveToVault({ file: blob, name: filename, role: 'enhanced', toolUsed: t.navDesign });
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) handleAddImageFile(picked);
          e.target.value = '';
        }}
      />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {s.designTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#98A2B3]">
              {u.photoSimpleHint}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyToolLinkButton tool="design" compact onNotify={onNotify} />
            <div className="flex items-center gap-1 rounded-lg bg-[#12151A] p-1">
            <button
              type="button"
              onClick={() => setTab('graphic')}
              className={`min-h-[44px] rounded-md px-3 text-[12px] font-medium transition-colors sm:min-h-[32px] ${
                tab === 'graphic' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              {s.designTabGraphic}
            </button>
            <button
              type="button"
              onClick={() => setTab('wireframe')}
              className={`min-h-[44px] rounded-md px-3 text-[12px] font-medium transition-colors sm:min-h-[32px] ${
                tab === 'wireframe' ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              {s.designTabWireframe}
            </button>
            </div>
          </div>
        </div>

        {tab === 'graphic' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#12151A] px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const id = uid('rect');
                      setElements((p) => [
                        ...p,
                        { id, kind: 'rect', label: s.designAddBox, x: 160, y: 160, w: 340, h: 200, fill: '#3B82F6', radius: 20 },
                      ]);
                      setSelectedElId(id);
                    }}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px]"
                  >
                    <Square className="h-3.5 w-3.5" /> {s.designAddBox}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = uid('circle');
                      setElements((p) => [
                        ...p,
                        { id, kind: 'circle', label: s.designAddCircle, x: 260, y: 200, w: 220, h: 220, fill: '#D946EF' },
                      ]);
                      setSelectedElId(id);
                    }}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px]"
                  >
                    <Plus className="h-3.5 w-3.5" /> {s.designAddCircle}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = uid('txt');
                      setElements((p) => [
                        ...p,
                        { id, kind: 'text', label: s.designAddText, x: 220, y: 220, w: 420, h: 90, fill: '#F8FAFC', fontSize: 64 },
                      ]);
                      setSelectedElId(id);
                    }}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px]"
                  >
                    <Type className="h-3.5 w-3.5" /> {s.designAddText}
                  </button>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" /> {s.photoAddImage}
                  </button>
                  <button
                    type="button"
                    data-testid="design-eyedropper-btn"
                    onClick={() => void handleEyedropperClick()}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
                      eyedropperPickMode
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'dp-surface-btn'
                    }`}
                  >
                    <Pipette className="h-3.5 w-3.5" /> {pw.eyedropperBtn}
                  </button>
                </div>

                {selectedEl && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title={s.designCenterH}
                      onClick={() =>
                        setElements((p) =>
                          p.map((el) =>
                            el.id === selectedEl.id ? { ...el, x: Math.round((preset.w - el.w) / 2) } : el
                          )
                        )
                      }
                      className="dp-surface-btn inline-flex h-8 w-8 items-center justify-center rounded-lg border"
                    >
                      <AlignCenterHorizontal className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={s.designCenterV}
                      onClick={() =>
                        setElements((p) =>
                          p.map((el) =>
                            el.id === selectedEl.id ? { ...el, y: Math.round((preset.h - el.h) / 2) } : el
                          )
                        )
                      }
                      className="dp-surface-btn inline-flex h-8 w-8 items-center justify-center rounded-lg border"
                    >
                      <AlignCenterVertical className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={s.designRemoveEl}
                      onClick={() => {
                        setElements((p) => p.filter((el) => el.id !== selectedEl.id));
                        setSelectedElId(null);
                      }}
                      className="dp-surface-btn inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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

              <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/[0.09] bg-[#07090C] p-4">
                <canvas
                  ref={canvasRef}
                  width={preset.w}
                  height={preset.h}
                  onPointerDown={handleGraphicDown}
                  onPointerMove={handleGraphicMove}
                  onPointerUp={handleGraphicUp}
                  style={{ maxHeight: '460px', maxWidth: '100%', objectFit: 'contain' }}
                  className={`${eyedropperPickMode ? 'cursor-crosshair' : 'cursor-move'} rounded-lg shadow-xl`}
                />
              </div>

              {dominantPalette.length > 0 && (
                <div
                  data-testid="design-palette-swatches"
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
            </div>

            <aside className="flex flex-col gap-4 rounded-2xl border border-white/[0.09] bg-[#12151A] p-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">{s.designSizePreset}</label>
                <div className="space-y-1">
                  {localizedPresets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPreset(p)}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-[12px] ${
                        preset.id === p.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[#EEF0F4]'
                          : 'border-white/[0.07] bg-[#0B0D10] text-[#98A2B3]'
                      }`}
                    >
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">{s.designCanvasBg}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PALETTE_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBgColor(hex)}
                      style={{ backgroundColor: hex }}
                      aria-label={`${s.designCanvasBg} ${hex}`}
                      className={`h-6 w-6 rounded-md border ${
                        bgColor === hex ? 'border-white ring-2 ring-[var(--accent)]' : 'border-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {selectedEl && (
                <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#0B0D10] p-3">
                  <span className="text-[11.5px] font-semibold text-[#CBD2DC]">{s.designSelectedEl}</span>
                  <input
                    type="text"
                    value={selectedEl.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setElements((p) => p.map((x) => (x.id === selectedEl.id ? { ...x, label: val } : x)));
                    }}
                    className="h-8 w-full rounded-md border border-white/[0.1] bg-[#12151A] px-2.5 text-[12px] text-[#EEF0F4]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PALETTE_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          setElements((p) => p.map((x) => (x.id === selectedEl.id ? { ...x, fill: hex } : x)))
                        }
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                        className="h-5 w-5 rounded border border-white/25"
                      />
                    ))}
                  </div>
                  {selectedEl.kind === 'text' ? (
                    <label className="block space-y-1 text-[11px] text-[#98A2B3]">
                      <div className="flex justify-between">
                        <span>{s.designFontSize}</span>
                        <span className="font-mono-num">{selectedEl.fontSize ?? 52}px</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={160}
                        value={selectedEl.fontSize ?? 52}
                        onChange={(e) => {
                          const fs = Number(e.target.value);
                          setElements((p) =>
                            p.map((x) => (x.id === selectedEl.id ? { ...x, fontSize: fs } : x))
                          );
                        }}
                        className="dp-slider"
                      />
                    </label>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <label className="space-y-1 text-[#98A2B3]">
                        <span>{s.designWidth}</span>
                        <input
                          type="number"
                          value={selectedEl.w}
                          onChange={(e) => {
                            const w = Math.max(20, Number(e.target.value));
                            setElements((p) => p.map((x) => (x.id === selectedEl.id ? { ...x, w } : x)));
                          }}
                          className="font-mono-num h-7 w-full rounded border border-white/[0.1] bg-[#12151A] px-2 text-[#EEF0F4]"
                        />
                      </label>
                      <label className="space-y-1 text-[#98A2B3]">
                        <span>{s.designHeight}</span>
                        <input
                          type="number"
                          value={selectedEl.h}
                          onChange={(e) => {
                            const h = Math.max(20, Number(e.target.value));
                            setElements((p) => p.map((x) => (x.id === selectedEl.id ? { ...x, h } : x)));
                          }}
                          className="font-mono-num h-7 w-full rounded border border-white/[0.1] bg-[#12151A] px-2 text-[#EEF0F4]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-auto space-y-2 pt-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportGraphicPng}
                    className="dp-accent-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold sm:min-h-[38px]"
                  >
                    <Download className="h-3.5 w-3.5" /> {s.designExportPng}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportGraphicPdf()}
                    className="dp-surface-btn inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border text-[12.5px] font-medium sm:min-h-[38px]"
                  >
                    <Download className="h-3.5 w-3.5" /> {s.designExportPdf}
                  </button>
                </div>
                {lastExport && onSendTo && (
                  <div className="flex justify-end">
                    <SendToMenu
                      file={lastExport.blob}
                      filename={lastExport.filename}
                      mimeType={lastExport.mimeType}
                      excludeTool="design"
                      locale={locale}
                      onSendTo={onSendTo}
                    />
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : (
          /* TAB 2: UI/UX WIREFRAME SKETCHPAD */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#12151A] px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['navbar', s.designWfNavbar, 360, 52],
                      ['hero', s.designWfHero, 360, 160],
                      ['card', s.designWfCard, 240, 140],
                      ['input', s.designWfInput, 240, 44],
                      ['button', s.designWfButton, 160, 44],
                    ] as const
                  ).map(([kind, label, w, h]) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => {
                        const id = uid('wf');
                        setWfNodes((p) => [...p, { id, kind, label, x: 48, y: 64, w, h }]);
                        setSelectedWfId(id);
                      }}
                      className="dp-surface-btn inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11.5px]"
                    >
                      <Plus className="h-3 w-3" /> {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSnapGrid((sg) => !sg)}
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11.5px] ${
                      snapGrid
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'dp-surface-btn'
                    }`}
                  >
                    <Grid className="h-3 w-3" /> {s.designSnap16}
                  </button>
                  <button
                    type="button"
                    onClick={() => setArtboard((a) => (a === 'desktop' ? 'mobile' : 'desktop'))}
                    className="dp-surface-btn inline-flex h-7 items-center gap-1 rounded-md border px-2.5 font-mono-num text-[11.5px]"
                  >
                    <Layout className="h-3 w-3" /> {artboard === 'desktop' ? '1280×800' : '390×844'}
                  </button>
                </div>
              </div>

              {/* Artboard Surface */}
              <div className="flex justify-center overflow-auto rounded-2xl border border-white/[0.09] bg-[#07090C] p-4">
                <div
                  className="relative overflow-hidden rounded-xl border border-white/[0.15] bg-[#0E131B]"
                  style={{
                    width: artboard === 'desktop' ? '100%' : '390px',
                    maxWidth: `${artW}px`,
                    aspectRatio: `${artW} / ${artH}`,
                    backgroundImage: snapGrid
                      ? 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)'
                      : undefined,
                    backgroundSize: '16px 16px',
                  }}
                >
                  {wfNodes.map((n) => {
                    const active = n.id === selectedWfId;
                    return (
                      <div
                        key={n.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedWfId(n.id);
                          e.currentTarget.setPointerCapture(e.pointerId);
                          dragWfRef.current = {
                            id: n.id,
                            sx: e.clientX,
                            sy: e.clientY,
                            ox: n.x,
                            oy: n.y,
                          };
                        }}
                        onPointerMove={(e) => {
                          const d = dragWfRef.current;
                          if (!d || d.id !== n.id) return;
                          const dx = e.clientX - d.sx;
                          const dy = e.clientY - d.sy;
                          let nx = Math.max(0, d.ox + dx);
                          let ny = Math.max(0, d.oy + dy);
                          if (snapGrid) {
                            nx = Math.round(nx / 16) * 16;
                            ny = Math.round(ny / 16) * 16;
                          }
                          setWfNodes((p) =>
                            p.map((x) => (x.id === n.id ? { ...x, x: nx, y: ny } : x))
                          );
                        }}
                        onPointerUp={() => {
                          dragWfRef.current = null;
                        }}
                        style={{
                          left: `${(n.x / artW) * 100}%`,
                          top: `${(n.y / artH) * 100}%`,
                          width: `${(n.w / artW) * 100}%`,
                          height: `${(n.h / artH) * 100}%`,
                        }}
                        className={`absolute flex cursor-move select-none items-center justify-between rounded-lg border px-3 text-[11.5px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[#EEF0F4]'
                            : 'border-white/[0.15] bg-[#161C26]/90 text-[#CBD2DC]'
                        }`}
                      >
                        <span className="truncate">{n.label}</span>
                        <span className="font-mono-num text-[10px] text-[#8B95A7]">
                          {n.w}×{n.h}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <aside className="flex flex-col gap-4 rounded-2xl border border-white/[0.09] bg-[#12151A] p-4">
              {selectedWf && (
                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0B0D10] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#EEF0F4]">
                      {s.designSelectedEl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setWfNodes((p) => p.filter((x) => x.id !== selectedWf.id));
                        setSelectedWfId(null);
                      }}
                      aria-label={s.designRemoveEl}
                      className="text-[#8B95A7] hover:text-[#F87171]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={selectedWf.label}
                    onChange={(e) => {
                      const lbl = e.target.value;
                      setWfNodes((p) => p.map((x) => (x.id === selectedWf.id ? { ...x, label: lbl } : x)));
                    }}
                    className="h-9 w-full rounded border border-white/[0.1] bg-[#12151A] px-2.5 text-[12.5px] text-[#EEF0F4]"
                  />
                </div>
              )}

              <AdvancedAccordion locale={locale}>
                {selectedWf && (
                  <div className="grid grid-cols-2 gap-2 font-mono-num text-[11px] text-[#98A2B3]">
                    <div>{s.designGapLeft}: {selectedWf.x}px</div>
                    <div>{s.designGapTop}: {selectedWf.y}px</div>
                    <div>{s.designGapRight}: {Math.max(0, artW - (selectedWf.x + selectedWf.w))}px</div>
                    <div>{s.designGapBottom}: {Math.max(0, artH - (selectedWf.y + selectedWf.h))}px</div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#EEF0F4]">{s.designTailwindTitle}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(tailwindSnippet);
                        setCopiedCss(true);
                        window.setTimeout(() => setCopiedCss(false), 1400);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[#60A5FA]"
                    >
                      {copiedCss ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedCss ? t.copied : s.designCopyJsx}
                    </button>
                  </div>
                  <pre className="max-h-56 overflow-auto rounded-xl border border-white/[0.08] bg-[#0B0D10] p-3 font-mono-num text-[11px] leading-relaxed text-[#CBD2DC]">
                    {tailwindSnippet}
                  </pre>
                </div>
              </AdvancedAccordion>

              <div className="mt-auto pt-2">
                <button
                  type="button"
                  onClick={handleExportWireframeSvg}
                  className="dp-accent-btn inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold sm:min-h-[40px]"
                >
                  <Download className="h-4 w-4" /> {s.designExportSvg}
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
