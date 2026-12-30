import {
  ArrowLeft,
  ArrowRight,
  Download,
  FilePlus2,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Lock,
  PenTool,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildEncryptedHtmlViewer, encryptBytesWithPassword } from '../lib/encryptedExport';
import { formatBytes, swapExtension } from '../lib/format';
import { fmt, type SupportedLocale, type Translations } from '../lib/i18n';
import { buildEditedPdf, inspectPdfPages, type PdfPageItem } from '../lib/pdfEditor';
import { imagesToPdf, mergePdfFiles, optimizeSinglePdf } from '../lib/pdfProcessor';
import { exportPdfToPngZip, renderPdfThumbnails } from '../lib/pdfRenderer';
import { isCelebrationSavings } from '../lib/retentionStats';
import { createSamplePdfFile } from '../lib/sampleFiles';
import { formatSavedBanner, type ToolModule } from '../lib/smartRouter';
import { STUDIO_PRO_LOCALES } from '../lib/studioProLocales';
import { UX_LOCALES } from '../lib/uxLocales';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { triggerDownload } from '../lib/zipExporter';
import { AdvancedAccordion } from './AdvancedAccordion';
import { SendToMenu } from './SendToMenu';
import { ToolStepHeader } from './ToolStepHeader';

interface PdfToolkitViewProps {
  isPro: boolean;
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  initialMergeFiles?: { files: File[]; token: number } | null;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onRecordSavings?: (originalBytes: number, outputBytes: number, celebrate?: boolean) => void;
}

type PdfSubMode = 'editor' | 'merge' | 'split' | 'images';

export function PdfToolkitView({
  isPro,
  locale = 'en',
  initialFile,
  initialMergeFiles,
  t,
  onOpenProModal,
  onNotify,
  onSaveToVault,
  onSendTo,
  onRecordSavings,
}: PdfToolkitViewProps) {
  const u = UX_LOCALES[locale];
  const sp = STUDIO_PRO_LOCALES[locale];
  const [subMode, setSubMode] = useState<PdfSubMode>('editor');
  const [activeFile, setActiveFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PdfPageItem[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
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
  const [lockPassword, setLockPassword] = useState('');
  const [flatten, setFlatten] = useState(true);
  const [busy, setBusy] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<{
    blob: Blob;
    filename: string;
    mimeType: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const imagesInputRef = useRef<HTMLInputElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const originalVaultIdRef = useRef<string | null>(null);

  const handleLoadPdf = useCallback(
    async (file: File) => {
      try {
        const inspected = await inspectPdfPages(file);
        setActiveFile(file);
        setPages(inspected);
        setThumbnails({});
        setSavedBanner(null);
        onNotify('info', fmt(t.pdfLoadedToast, { name: file.name, n: inspected.length }));
        // Render crisp page thumbnails in background via pdfjs-dist
        void renderPdfThumbnails(file, 220)
          .then((thumbs) => setThumbnails(thumbs))
          .catch(() => {});
        if (onSaveToVault) {
          const rec = await onSaveToVault({
            file,
            name: file.name,
            role: 'original',
            toolUsed: t.navPdf,
          });
          originalVaultIdRef.current = rec?.id ?? null;
        }
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : t.pdfLoadToExtract);
      }
    },
    [onNotify, onSaveToVault, t.navPdf, t.pdfLoadToExtract, t.pdfLoadedToast]
  );

  useEffect(() => {
    if (initialFile?.file) {
      setSubMode('editor');
      void handleLoadPdf(initialFile.file);
    }
  }, [initialFile?.token, initialFile?.file, handleLoadPdf]);

  useEffect(() => {
    if (initialMergeFiles?.files?.length) {
      setSubMode('merge');
      setMergeFiles(initialMergeFiles.files);
      setSavedBanner(null);
    }
  }, [initialMergeFiles?.token, initialMergeFiles?.files]);

  const handleReset = () => {
    setActiveFile(null);
    setPages([]);
    setThumbnails({});
    setMergeFiles([]);
    setImageFiles([]);
    setWatermarkText('');
    setAnnotationText('');
    setStampDataUrl(null);
    setLockPassword('');
    setSavedBanner(null);
  };

  const handleTrySample = async () => {
    try {
      const sample1 = await createSamplePdfFile();
      if (subMode === 'merge') {
        const sample2 = new File([sample1], 'sample-appendix.pdf', { type: 'application/pdf' });
        setMergeFiles([sample1, sample2]);
        setSavedBanner(null);
        onNotify('success', `${sample1.name} + ${sample2.name}`);
      } else {
        await handleLoadPdf(sample1);
      }
    } catch {
      onNotify('error', t.pdfLoadToExtract);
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
      setSavedBanner(
        formatSavedBanner(activeFile.size, out.size, u.savedBannerTemplate, formatBytes).text
      );
      setLastExport({ blob: out.blob, filename: out.filename, mimeType: 'application/pdf' });
      onRecordSavings?.(activeFile.size, out.size, isCelebrationSavings(activeFile.size, out.size));
      onNotify('success', `${out.filename} (${formatBytes(out.size)})`);
      if (onSaveToVault) {
        void onSaveToVault({
          file: out.blob,
          name: out.filename,
          role: 'enhanced',
          toolUsed: t.navPdf,
          originalSize: activeFile.size,
          pairedId: originalVaultIdRef.current ?? undefined,
        });
      }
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
      const totalBefore = mergeFiles.reduce((sum, f) => sum + f.size, 0);
      const out = await mergePdfFiles(mergeFiles, isPro && flatten);
      triggerDownload(out.url, out.filename);
      window.setTimeout(() => URL.revokeObjectURL(out.url), 10000);
      setSavedBanner(
        formatSavedBanner(totalBefore, out.size, u.savedBannerTemplate, formatBytes).text
      );
      setLastExport({ blob: out.blob, filename: out.filename, mimeType: 'application/pdf' });
      onRecordSavings?.(totalBefore, out.size, isCelebrationSavings(totalBefore, out.size));
      onNotify('success', fmt(t.pdfMergedToast, { n: mergeFiles.length, size: formatBytes(out.size) }));
      if (onSaveToVault) {
        void onSaveToVault({
          file: out.blob,
          name: out.filename,
          role: 'enhanced',
          toolUsed: t.navPdf,
          originalSize: totalBefore,
        });
      }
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
      setSavedBanner(
        formatSavedBanner(activeFile.size, out.size, u.savedBannerTemplate, formatBytes).text
      );
      setLastExport({ blob: out.blob, filename: out.filename, mimeType: 'application/pdf' });
      onRecordSavings?.(activeFile.size, out.size, isCelebrationSavings(activeFile.size, out.size));
      onNotify('success', fmt(t.pdfSplitSavedToast, { size: formatBytes(out.size) }));
      if (onSaveToVault) {
        void onSaveToVault({
          file: out.blob,
          name: out.filename,
          role: 'enhanced',
          toolUsed: t.navPdf,
          originalSize: activeFile.size,
          pairedId: originalVaultIdRef.current ?? undefined,
        });
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.toastProcessingFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleExportPngZip = async () => {
    if (!activeFile) return;
    setBusy(true);
    try {
      const out = await exportPdfToPngZip(activeFile, 2);
      triggerDownload(out.url, out.filename);
      window.setTimeout(() => URL.revokeObjectURL(out.url), 10000);
      setLastExport({ blob: out.blob, filename: out.filename, mimeType: 'application/zip' });
      onRecordSavings?.(activeFile.size, out.size, false);
      onNotify('success', `${out.filename} (${formatBytes(out.size)})`);
      if (onSaveToVault) {
        void onSaveToVault({
          file: out.blob,
          name: out.filename,
          role: 'enhanced',
          toolUsed: t.navPdf,
          originalSize: activeFile.size,
        });
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBuildImagesPdf = async () => {
    if (imageFiles.length === 0) return;
    setBusy(true);
    try {
      const totalBefore = imageFiles.reduce((sum, img) => sum + img.size, 0);
      const out = await imagesToPdf(imageFiles, flatten);
      triggerDownload(out.url, out.filename);
      window.setTimeout(() => URL.revokeObjectURL(out.url), 10000);
      setLastExport({ blob: out.blob, filename: out.filename, mimeType: 'application/pdf' });
      onRecordSavings?.(totalBefore, out.size, isCelebrationSavings(totalBefore, out.size));
      onNotify('success', `${out.filename} (${formatBytes(out.size)})`);
      if (onSaveToVault) {
        void onSaveToVault({
          file: out.blob,
          name: out.filename,
          role: 'enhanced',
          toolUsed: t.navPdf,
          originalSize: totalBefore,
        });
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Images to PDF failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportLockedHtml = async () => {
    if (!activeFile) return;
    if (lockPassword.length < 4) {
      onNotify('error', sp.pdfLockPlaceholder);
      return;
    }
    setBusy(true);
    try {
      const raw = new Uint8Array(await activeFile.arrayBuffer());
      const payload = await encryptBytesWithPassword(raw, lockPassword, activeFile.name, 'application/pdf');
      const html = buildEncryptedHtmlViewer(payload);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const filename = swapExtension(activeFile.name, 'html', '-locked');
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      onNotify('success', `${filename} (${formatBytes(blob.size)})`);
      if (onSaveToVault) {
        void onSaveToVault({
          file: blob,
          name: filename,
          role: 'enhanced',
          toolUsed: t.navPdf,
        });
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  };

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

  const hasLoadedContent = subMode === 'merge' ? mergeFiles.length > 0 : Boolean(activeFile);
  const activeStep: 1 | 2 | 3 = savedBanner ? 3 : hasLoadedContent ? 2 : 1;

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#0B0D10] p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <ToolStepHeader
          title={t.pdfTitle}
          subtitle={t.pdfSub}
          locale={locale}
          activeStep={activeStep}
          onTrySample={() => void handleTrySample()}
          onReset={hasLoadedContent ? handleReset : undefined}
          savedBanner={savedBanner}
        />

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#12151A] p-1">
          {(
            [
              { id: 'editor', label: t.pdfEditor },
              { id: 'merge', label: t.mergePdfs },
              { id: 'split', label: t.pdfSplitRangeTab },
              { id: 'images', label: sp.pdfImagesToPdf },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubMode(tab.id)}
              className={`min-h-[44px] flex-1 whitespace-nowrap rounded-lg px-3 text-[12.5px] font-medium transition-colors sm:min-h-[36px] sm:flex-none ${
                subMode === tab.id
                  ? 'bg-[#1D222B] text-[#EEF0F4]'
                  : 'text-[#8B95A7] hover:text-[#CBD2DC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleLoadPdf(f);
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
              setSavedBanner(null);
            }
            e.target.value = '';
          }}
        />
        <input
          ref={stampInputRef}
          type="file"
          accept="image/*,.png,.jpg,.jpeg,.webp,.heic"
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
        <input
          ref={imagesInputRef}
          type="file"
          multiple
          accept="image/*,.png,.jpg,.jpeg,.webp,.heic"
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) {
              setImageFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
            }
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
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => mergeInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] hover:border-white/[0.24] sm:min-h-[38px]"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  {t.pdfAddPdfs}
                </button>
                <button
                  type="button"
                  disabled={busy || mergeFiles.length < 2}
                  onClick={handleRunMerge}
                  className="dp-accent-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold disabled:opacity-40 sm:min-h-[38px]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {u.downloadResult}
                </button>
                {lastExport && onSendTo && (
                  <SendToMenu
                    file={lastExport.blob}
                    filename={lastExport.filename}
                    mimeType={lastExport.mimeType}
                    excludeTool="pdf"
                    locale={locale}
                    onSendTo={onSendTo}
                  />
                )}
              </div>
            </div>

            {mergeFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-white/[0.12] py-12 text-center">
                <Upload className="h-6 w-6 text-[#8B95A7]" aria-hidden="true" />
                <span className="text-[14px] font-medium text-[#CBD2DC]">{t.pdfChooseToMerge}</span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => mergeInputRef.current?.click()}
                    className="dp-accent-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold"
                  >
                    {t.pdfAddPdfs}
                  </button>
                </div>
              </div>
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
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-[#7D8798] hover:text-[#F87171]"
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
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] sm:min-h-[38px]"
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
                className="font-mono-num h-10 w-40 rounded-lg border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4] focus:border-[#3B82F6] focus:outline-none"
              />
              <button
                type="button"
                disabled={!activeFile || busy}
                onClick={handleRunSplit}
                className="dp-accent-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold disabled:opacity-40 sm:min-h-[38px]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {u.downloadResult}
              </button>
              {lastExport && onSendTo && (
                <SendToMenu
                  file={lastExport.blob}
                  filename={lastExport.filename}
                  mimeType={lastExport.mimeType}
                  excludeTool="pdf"
                  locale={locale}
                  onSendTo={onSendTo}
                />
              )}
            </div>
            <p className="text-[12.5px] text-[#7D8798]">
              {activeFile ? fmt(t.pdfDocLoaded, { n: pages.length }) : t.pdfLoadToExtract}
            </p>
          </div>
        )}

        {/* IMAGES -> PDF MODE */}
        {subMode === 'images' && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] text-[#98A2B3]">
                {imageFiles.length} image{imageFiles.length === 1 ? '' : 's'} queued
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => imagesInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] hover:border-white/[0.24]"
                >
                  <ImageIcon className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
                  {sp.pdfAddImages}
                </button>
                <button
                  type="button"
                  disabled={busy || imageFiles.length === 0}
                  onClick={() => void handleBuildImagesPdf()}
                  className="dp-accent-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold disabled:opacity-40"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {u.downloadResult}
                </button>
                {lastExport && onSendTo && (
                  <SendToMenu
                    file={lastExport.blob}
                    filename={lastExport.filename}
                    mimeType={lastExport.mimeType}
                    excludeTool="pdf"
                    locale={locale}
                    onSendTo={onSendTo}
                  />
                )}
              </div>
            </div>

            {imageFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/[0.12] py-12 text-center">
                <ImageIcon className="h-6 w-6 text-[#8B95A7]" aria-hidden="true" />
                <span className="text-[13.5px] font-medium text-[#CBD2DC]">{sp.pdfImagesToPdf}</span>
                <button
                  type="button"
                  onClick={() => imagesInputRef.current?.click()}
                  className="dp-accent-btn inline-flex min-h-[40px] items-center rounded-xl px-4 text-[13px] font-semibold"
                >
                  {sp.pdfAddImages}
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#0B0D10]">
                {imageFiles.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                    <span className="truncate font-medium text-[#EEF0F4]">
                      {idx + 1}. {f.name}
                    </span>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono-num text-[12px] text-[#7D8798]">{formatBytes(f.size)}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => setImageFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-[#7D8798] hover:text-[#F87171]"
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

        {/* VISUAL PDF EDITOR MODE */}
        {subMode === 'editor' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_328px]">
            <div className="space-y-4">
              {!activeFile ? (
                <div className="flex min-h-[280px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.13] bg-[#12151A] px-6 py-10 text-center">
                  <FileText className="mb-3 h-7 w-7 text-[#60A5FA]" aria-hidden="true" />
                  <span className="font-display text-[17px] font-semibold text-[#EEF0F4]">
                    {t.pdfOpenToEdit}
                  </span>
                  <span className="mt-1 text-[13px] text-[#8B95A7]">{t.pdfOpenToEditSub}</span>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="dp-accent-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-[13px] font-semibold"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      {t.pdfSelectPdf}
                    </button>
                  </div>
                </div>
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
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#171B22] px-3 text-[12px] font-medium text-[#CBD2DC] hover:text-[#EEF0F4] sm:min-h-[34px]"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.pdfRotateAll}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-white/[0.1] px-3 text-[12px] text-[#98A2B3] hover:text-[#EEF0F4] sm:min-h-[34px]"
                      >
                        {t.pdfReplace}
                      </button>
                    </div>
                  </div>

                  {/* Visual Thumbnail Page Grid with Drag-and-Drop Reorder */}
                  <p className="text-[11.5px] text-[#7D8798]">{sp.pdfDragHint}</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {pages.map((pg, idx) => {
                      const thumbUrl = thumbnails[pg.originalIndex];
                      return (
                        <div
                          key={pg.id}
                          draggable
                          onDragStart={() => setDragIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragIdx !== null && dragIdx !== idx) {
                              movePage(dragIdx, idx);
                            }
                            setDragIdx(null);
                          }}
                          onDragEnd={() => setDragIdx(null)}
                          className={`flex cursor-grab flex-col justify-between rounded-xl border bg-[#12151A] p-3 transition-all active:cursor-grabbing ${
                            dragIdx === idx
                              ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/30'
                              : 'border-white/[0.08] hover:border-white/[0.18]'
                          }`}
                        >
                          <div className="relative flex aspect-[3/4] flex-col items-center justify-center overflow-hidden rounded-lg border border-white/[0.06] bg-[#0B0D10] p-2">
                            <GripVertical
                              className="absolute left-1.5 top-1.5 h-3.5 w-3.5 text-white/35"
                              aria-hidden="true"
                            />
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={`Page ${pg.originalIndex + 1}`}
                                className="max-h-full max-w-full rounded object-contain shadow transition-transform"
                                style={{ transform: `rotate(${pg.rotation}deg)` }}
                              />
                            ) : (
                              <div
                                className="flex h-16 w-12 items-center justify-center rounded border border-[#3B82F6]/30 bg-[#171B22] font-mono-num text-[14px] font-semibold text-[#EEF0F4] transition-transform"
                                style={{ transform: `rotate(${pg.rotation}deg)` }}
                              >
                                {pg.originalIndex + 1}
                              </div>
                            )}
                            <span className="mt-1.5 font-mono-num text-[10.5px] text-[#7D8798]">
                              P.{pg.originalIndex + 1} · {pg.rotation}°
                            </span>
                          </div>
                          <div className="mt-2.5 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => movePage(idx, idx - 1)}
                              disabled={idx === 0}
                              aria-label={`Move page ${idx + 1} left`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded text-[#8B95A7] hover:bg-white/[0.06] disabled:opacity-30"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => rotatePage(idx)}
                              aria-label={`Rotate page ${idx + 1}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded text-[#93C5FD] hover:bg-white/[0.06]"
                            >
                              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePage(idx)}
                              aria-label={`Delete page ${idx + 1}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded text-[#8B95A7] hover:bg-white/[0.06] hover:text-[#F87171]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => movePage(idx, idx + 1)}
                              disabled={idx === pages.length - 1}
                              aria-label={`Move page ${idx + 1} right`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded text-[#8B95A7] hover:bg-white/[0.06] disabled:opacity-30"
                            >
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Editor side inspector — simple Primary Action + Advanced Options */}
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
              <button
                type="button"
                disabled={!activeFile}
                onClick={rotateAllPages}
                className="dp-surface-btn inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border text-[13px] font-medium disabled:opacity-40 sm:min-h-[38px]"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                {t.pdfRotateAll}
              </button>

              <button
                type="button"
                disabled={!activeFile || busy}
                onClick={handleExportEdited}
                className="dp-accent-btn inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold disabled:opacity-40"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {busy ? t.pdfExporting : u.downloadResult}
              </button>

              <button
                type="button"
                disabled={!activeFile || busy}
                onClick={() => void handleExportPngZip()}
                className="dp-surface-btn inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border text-[12px] font-medium disabled:opacity-40"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                {sp.pdfExportPngZip}
              </button>

              {lastExport && onSendTo && (
                <div className="flex justify-end">
                  <SendToMenu
                    file={lastExport.blob}
                    filename={lastExport.filename}
                    mimeType={lastExport.mimeType}
                    excludeTool="pdf"
                    locale={locale}
                    onSendTo={onSendTo}
                  />
                </div>
              )}

              <AdvancedAccordion locale={locale}>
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
                      className="h-8 rounded border border-white/[0.12] bg-[#171B22] px-2.5 text-[11.5px] font-medium text-[#EEF0F4] disabled:opacity-45"
                    >
                      {t.pdfUseDrawing}
                    </button>
                    <button
                      type="button"
                      disabled={!isPro}
                      onClick={() => stampInputRef.current?.click()}
                      className="h-8 rounded border border-white/[0.12] bg-[#171B22] px-2.5 text-[11.5px] font-medium text-[#CBD2DC] disabled:opacity-45"
                    >
                      {t.pdfUploadPng}
                    </button>
                    <button
                      type="button"
                      disabled={!isPro}
                      onClick={clearSignature}
                      className="h-8 px-2 text-[11.5px] text-[#8B95A7] hover:text-[#F87171]"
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

                <div className="space-y-2 border-t border-white/[0.08] pt-3">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#EEF0F4]">
                    <Lock className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                    {sp.pdfLockHtml}
                  </div>
                  <p className="text-[11px] text-[#7D8798]">{sp.pdfLockHint}</p>
                  <input
                    type="password"
                    value={lockPassword}
                    onChange={(e) => setLockPassword(e.target.value)}
                    placeholder={sp.pdfLockPlaceholder}
                    className="h-8 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12px] text-[#EEF0F4]"
                  />
                  <button
                    type="button"
                    disabled={!activeFile || busy || lockPassword.length < 4}
                    onClick={() => void handleExportLockedHtml()}
                    className="h-8 w-full rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/12 text-[11.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20 disabled:opacity-40"
                  >
                    {sp.pdfLockBtn}
                  </button>
                </div>
              </AdvancedAccordion>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
