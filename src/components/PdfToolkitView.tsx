import {
  ArrowLeft,
  ArrowRight,
  Download,
  FilePlus2,
  FileText,
  Lock,
  PenTool,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { formatBytes } from '../lib/format';
import { fmt, type Translations } from '../lib/i18n';
import { buildEditedPdf, inspectPdfPages, type PdfPageItem } from '../lib/pdfEditor';
import { mergePdfFiles, optimizeSinglePdf } from '../lib/pdfProcessor';
import { triggerDownload } from '../lib/zipExporter';

interface PdfToolkitViewProps {
  isPro: boolean;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

type PdfSubMode = 'editor' | 'merge' | 'split';

export function PdfToolkitView({ isPro, t, onOpenProModal, onNotify }: PdfToolkitViewProps) {
  const [subMode, setSubMode] = useState<PdfSubMode>('editor');
  const [activeFile, setActiveFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PdfPageItem[]>([]);
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [splitRange, setSplitRange] = useState('1-2');
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.22);
  const [annotationText, setAnnotationText] = useState('');
  const [annotationPage, setAnnotationPage] = useState(1);
  const [annotationX, setAnnotationX] = useState(48);
  const [annotationY, setAnnotationY] = useState(64);
  const [annotationColor, setAnnotationColor] = useState('#1d4ed8');
  const [stampDataUrl, setStampDataUrl] = useState<string | null>(null);
  const [stampPage, setStampPage] = useState(1);
  const [flatten, setFlatten] = useState(true);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const handleLoadPdf = async (file: File) => {
    try {
      const inspected = await inspectPdfPages(file);
      setActiveFile(file);
      setPages(inspected);
      onNotify('info', fmt(t.pdfLoadedToast, { name: file.name, n: inspected.length }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.pdfLoadToExtract);
    }
  };

  const rotatePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const rotateAllPages = () => {
    setPages((prev) => prev.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })));
  };

  const movePage = (from: number, to: number) => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    if (to < 0 || to >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const deletePage = (idx: number) => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    if (pages.length <= 1) {
      onNotify('error', t.pdfKeepOnePage);
      return;
    }
    setPages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleExportEdited = async () => {
    if (!activeFile) return;
    const usesPro = Boolean(
      watermarkText.trim() || annotationText.trim() || stampDataUrl
    );
    if (usesPro && !isPro) {
      onOpenProModal();
      return;
    }
    setBusy(true);
    try {
      const out = await buildEditedPdf(activeFile, pages, {
        watermark: isPro && watermarkText.trim()
          ? { text: watermarkText.trim(), opacity: watermarkOpacity, fontSize: 44, angle: 35 }
          : null,
        annotation: isPro && annotationText.trim()
          ? {
              text: annotationText.trim(),
              pageNumber: annotationPage,
              x: annotationX,
              y: annotationY,
              fontSize: 16,
              colorHex: annotationColor,
            }
          : null,
        stamp: isPro && stampDataUrl
          ? {
              imageDataUrl: stampDataUrl,
              pageNumber: stampPage,
              x: 48,
              y: 120,
              width: 160,
            }
          : null,
        flatten: isPro && flatten,
      });
      triggerDownload(out.url, out.filename);
      window.setTimeout(() => URL.revokeObjectURL(out.url), 10000);
      onNotify('success', `${out.filename} (${formatBytes(out.size)})`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunMerge = async () => {
    if (mergeFiles.length < 2) {
      onNotify('error', t.pdfNeedTwoToMerge);
      return;
    }
    if (!isPro && mergeFiles.length > 3) {
      onOpenProModal();
      return;
    }
    setBusy(true);
    try {
      const out = await mergePdfFiles(mergeFiles, isPro && flatten);
      triggerDownload(out.url, out.filename);
      window.setTimeout(() => URL.revokeObjectURL(out.url), 10000);
      onNotify('success', fmt(t.pdfMergedToast, { n: mergeFiles.length, size: formatBytes(out.size) }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.toastMergeFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleRunSplit = async () => {
    if (!activeFile) return;
    setBusy(true);
    try {
      const out = await optimizeSinglePdf(activeFile, {
        mode: 'split-range',
        splitRange,
        stripMetadata: isPro && flatten,
      });
      triggerDownload(out.url, out.filename);
      window.setTimeout(() => URL.revokeObjectURL(out.url), 10000);
      onNotify('success', fmt(t.pdfSplitSavedToast, { size: formatBytes(out.size) }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.toastProcessingFailed);
    } finally {
      setBusy(false);
    }
  };

  // Signature pad pointer handlers
  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const captureSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    setStampDataUrl(canvas.toDataURL('image/png'));
    onNotify('success', t.pdfSigReadyToast);
  };

  const clearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setStampDataUrl(null);
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#0B0D10] p-5 sm:p-7">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {t.pdfTitle}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#98A2B3]">{t.pdfSub}</p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#12151A] p-1">
            {(
              [
                { id: 'editor', label: t.pdfEditor },
                { id: 'merge', label: t.mergePdfs },
                { id: 'split', label: t.pdfSplitRangeTab },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubMode(tab.id)}
                className={`h-8 whitespace-nowrap rounded-md px-3 text-[12.5px] font-medium transition-colors ${
                  subMode === tab.id
                    ? 'bg-[#1D222B] text-[#EEF0F4]'
                    : 'text-[#8B95A7] hover:text-[#CBD2DC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hidden inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleLoadPdf(f);
            e.target.value = '';
          }}
        />
        <input
          ref={mergeInputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf"
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) {
              setMergeFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
            }
            e.target.value = '';
          }}
        />
        <input
          ref={stampInputRef}
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => setStampDataUrl(String(reader.result));
            reader.readAsDataURL(f);
            e.target.value = '';
          }}
        />

        {/* MERGE MODE */}
        {subMode === 'merge' && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] text-[#98A2B3]">
                {fmt(t.pdfQueuedSummary, { n: mergeFiles.length })} {!isPro && `· ${t.pdfFreeLimitHint}`}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => mergeInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] hover:border-white/[0.24]"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  {t.pdfAddPdfs}
                </button>
                <button
                  type="button"
                  disabled={busy || mergeFiles.length < 2}
                  onClick={handleRunMerge}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-[12.5px] font-semibold text-white hover:bg-[#60A5FA] disabled:opacity-40"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t.mergePdfs}
                </button>
              </div>
            </div>

            {mergeFiles.length === 0 ? (
              <button
                type="button"
                onClick={() => mergeInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] py-14 text-center text-[#8B95A7] hover:border-white/[0.25] hover:text-[#CBD2DC]"
              >
                <Upload className="mb-2.5 h-6 w-6" aria-hidden="true" />
                <span className="text-[14px] font-medium">{t.pdfChooseToMerge}</span>
              </button>
            ) : (
              <ul className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#0B0D10]">
                {mergeFiles.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                    <span className="truncate font-medium text-[#EEF0F4]">{idx + 1}. {f.name}</span>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono-num text-[12px] text-[#7D8798]">{formatBytes(f.size)}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => setMergeFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#7D8798] hover:text-[#F87171]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* SPLIT MODE */}
        {subMode === 'split' && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4]"
              >
                <FileText className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
                {activeFile ? activeFile.name : t.pdfSelectPdf}
              </button>
              <input
                type="text"
                value={splitRange}
                onChange={(e) => setSplitRange(e.target.value)}
                placeholder="1-3, 5"
                aria-label={t.pageRange}
                className="font-mono-num h-9 w-40 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4] focus:border-[#3B82F6] focus:outline-none"
              />
              <button
                type="button"
                disabled={!activeFile || busy}
                onClick={handleRunSplit}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-[12.5px] font-semibold text-white hover:bg-[#60A5FA] disabled:opacity-40"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {t.pdfExtractPages}
              </button>
            </div>
            <p className="text-[12.5px] text-[#7D8798]">
              {activeFile ? fmt(t.pdfDocLoaded, { n: pages.length }) : t.pdfLoadToExtract}
            </p>
          </div>
        )}

        {/* VISUAL PDF EDITOR MODE */}
        {subMode === 'editor' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              {!activeFile ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[300px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.13] bg-[#12151A] px-6 text-center transition-colors hover:border-white/[0.24]"
                >
                  <FileText className="mb-3 h-7 w-7 text-[#60A5FA]" aria-hidden="true" />
                  <span className="font-display text-[17px] font-semibold text-[#EEF0F4]">
                    {t.pdfOpenToEdit}
                  </span>
                  <span className="mt-1 text-[13px] text-[#8B95A7]">
                    {t.pdfOpenToEditSub}
                  </span>
                </button>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[13px] text-[#98A2B3]">
                      <strong className="text-[#EEF0F4]">{activeFile.name}</strong> ·{' '}
                      <span className="font-mono-num">{pages.length} {pages.length === 1 ? t.pageOne : t.pageMany}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={rotateAllPages}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#171B22] px-3 text-[12px] font-medium text-[#CBD2DC] hover:text-[#EEF0F4]"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.pdfRotateAll}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-8 items-center rounded-md border border-white/[0.1] px-3 text-[12px] text-[#98A2B3] hover:text-[#EEF0F4]"
                      >
                        {t.pdfReplace}
                      </button>
                    </div>
                  </div>

                  {/* Visual page grid */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {pages.map((pg, idx) => (
                      <div
                        key={pg.id}
                        className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#12151A] p-3"
                      >
                        <div className="flex aspect-[3/4] flex-col items-center justify-center rounded-lg border border-white/[0.06] bg-[#0B0D10] p-2">
                          <div
                            className="flex h-16 w-12 items-center justify-center rounded border border-[#3B82F6]/30 bg-[#171B22] font-mono-num text-[14px] font-semibold text-[#EEF0F4] transition-transform"
                            style={{ transform: `rotate(${pg.rotation}deg)` }}
                          >
                            {pg.originalIndex + 1}
                          </div>
                          <span className="mt-2 font-mono-num text-[11px] text-[#7D8798]">
                            {pg.rotation}° · {pg.width}×{pg.height}
                          </span>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => movePage(idx, idx - 1)}
                            disabled={idx === 0}
                            aria-label={`Move page ${idx + 1} left`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B95A7] hover:bg-white/[0.06] disabled:opacity-30"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => rotatePage(idx)}
                            aria-label={`Rotate page ${idx + 1}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#93C5FD] hover:bg-white/[0.06]"
                          >
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePage(idx)}
                            aria-label={`Delete page ${idx + 1}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B95A7] hover:bg-white/[0.06] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePage(idx, idx + 1)}
                            disabled={idx === pages.length - 1}
                            aria-label={`Move page ${idx + 1} right`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B95A7] hover:bg-white/[0.06] disabled:opacity-30"
                          >
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Editor side inspector */}
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
              {/* Watermark */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#EEF0F4]">{t.addWatermark}</span>
                  {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                </div>
                <input
                  type="text"
                  disabled={!isPro}
                  placeholder={t.pdfWatermarkPlaceholder}
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  className="h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4] placeholder-[#5B6474] disabled:opacity-55"
                />
                <input
                  type="range"
                  min={0.08}
                  max={0.55}
                  step={0.02}
                  disabled={!isPro}
                  value={watermarkOpacity}
                  onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                  aria-label={t.addWatermark}
                  className="dp-slider"
                />
              </div>

              <hr className="border-white/[0.07]" />

              {/* Text Annotation */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#EEF0F4]">{t.addTextAnnotation}</span>
                  {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                </div>
                <input
                  type="text"
                  disabled={!isPro}
                  placeholder={t.pdfAnnotationPlaceholder}
                  value={annotationText}
                  onChange={(e) => setAnnotationText(e.target.value)}
                  className="h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4] placeholder-[#5B6474] disabled:opacity-55"
                />
                <div className="grid grid-cols-3 gap-1.5 text-[11.5px]">
                  <input
                    type="number"
                    min={0}
                    max={Math.max(1, pages.length)}
                    disabled={!isPro}
                    value={annotationPage}
                    onChange={(e) => setAnnotationPage(Number(e.target.value))}
                    aria-label={t.pdfPageShort}
                    placeholder={t.pdfPageShort}
                    className="font-mono-num h-8 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[#EEF0F4] disabled:opacity-55"
                  />
                  <input
                    type="number"
                    disabled={!isPro}
                    value={annotationX}
                    onChange={(e) => setAnnotationX(Number(e.target.value))}
                    aria-label="X"
                    className="font-mono-num h-8 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[#EEF0F4] disabled:opacity-55"
                  />
                  <input
                    type="number"
                    disabled={!isPro}
                    value={annotationY}
                    onChange={(e) => setAnnotationY(Number(e.target.value))}
                    aria-label="Y"
                    className="font-mono-num h-8 rounded border border-white/[0.1] bg-[#0B0D10] px-2 text-[#EEF0F4] disabled:opacity-55"
                  />
                </div>
                <input
                  type="color"
                  disabled={!isPro}
                  value={annotationColor}
                  onChange={(e) => setAnnotationColor(e.target.value)}
                  aria-label={t.addTextAnnotation}
                  className="h-7 w-12 cursor-pointer rounded border border-white/[0.1] bg-transparent disabled:opacity-50"
                />
              </div>

              <hr className="border-white/[0.07]" />

              {/* Signature Pad / Image Stamp */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1 font-medium text-[#EEF0F4]">
                    <PenTool className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                    {t.addSignature}
                  </span>
                  {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                </div>
                <canvas
                  ref={sigCanvasRef}
                  width={276}
                  height={88}
                  onPointerDown={startDraw}
                  onPointerMove={moveDraw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  className={`w-full touch-none rounded-md border border-white/[0.12] bg-[#F8FAFC] ${
                    isPro ? 'cursor-crosshair' : 'pointer-events-none opacity-45'
                  }`}
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isPro}
                    onClick={captureSignature}
                    className="h-7 rounded border border-white/[0.12] bg-[#171B22] px-2.5 text-[11.5px] font-medium text-[#EEF0F4] disabled:opacity-45"
                  >
                    {t.pdfUseDrawing}
                  </button>
                  <button
                    type="button"
                    disabled={!isPro}
                    onClick={() => stampInputRef.current?.click()}
                    className="h-7 rounded border border-white/[0.12] bg-[#171B22] px-2.5 text-[11.5px] font-medium text-[#CBD2DC] disabled:opacity-45"
                  >
                    {t.pdfUploadPng}
                  </button>
                  <button
                    type="button"
                    disabled={!isPro}
                    onClick={clearSignature}
                    className="h-7 px-2 text-[11.5px] text-[#8B95A7] hover:text-[#F87171]"
                  >
                    {t.clear}
                  </button>
                </div>
                {stampDataUrl && (
                  <div className="flex items-center justify-between text-[11px] text-[#4ADE80]">
                    <span>{t.pdfStampReady}</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(1, pages.length)}
                      value={stampPage}
                      onChange={(e) => setStampPage(Number(e.target.value))}
                      className="font-mono-num ml-1 h-6 w-12 rounded border border-white/[0.1] bg-[#0B0D10] px-1 text-[#EEF0F4]"
                    />
                    <span>)</span>
                  </div>
                )}
              </div>

              <label className="flex items-center justify-between pt-1 text-[12px] text-[#CBD2DC]">
                <span>{t.pdfFlattenCompress}</span>
                <input
                  type="checkbox"
                  checked={flatten}
                  onChange={(e) => setFlatten(e.target.checked)}
                  className="accent-[#3B82F6]"
                />
              </label>

              <button
                type="button"
                disabled={!activeFile || busy}
                onClick={handleExportEdited}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-[13px] font-semibold text-white transition-colors hover:bg-[#60A5FA] disabled:opacity-40"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {busy ? t.pdfExporting : t.pdfExportEdited}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
