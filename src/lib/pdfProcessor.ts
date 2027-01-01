import type { PDFDocument } from 'pdf-lib';
import { swapExtension } from './format';
import { parsePageRange } from './pdfRange';
import type { PdfSettings, ProcessedOutput } from './types';
import { runWorkerPdfBurstZip, runWorkerPdfMerge, runWorkerPdfOptimize } from './workerClient';

function scrubPdfMetadata(doc: PDFDocument): void {
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setProducer('DropPress');
  doc.setCreator('DropPress');
}

export async function probePdfPageCount(file: File): Promise<number | undefined> {
  try {
    const { PDFDocument: PdfDoc } = await import('pdf-lib');
    const bytes = await file.arrayBuffer();
    const doc = await PdfDoc.load(bytes, { ignoreEncryption: true });
    return doc.getPageCount();
  } catch {
    return undefined;
  }
}

export async function optimizeSinglePdf(
  file: File,
  settings: PdfSettings,
  onProgress?: (pct: number) => void
): Promise<ProcessedOutput> {
  const started = performance.now();
  onProgress?.(15);

  const bytes = await file.arrayBuffer();
  onProgress?.(32);

  // Off-main-thread Web Worker fast path for optimize, split-range, and burst-zip
  if (settings.mode === 'split-range') {
    const workerRes = await runWorkerPdfOptimize(bytes.slice(0), settings.stripMetadata, settings.splitRange);
    if (workerRes) {
      const total = workerRes.pageCount ?? 0;
      const count = workerRes.extractedCount ?? 0;
      onProgress?.(100);
      return {
        blob: workerRes.blob,
        url: URL.createObjectURL(workerRes.blob),
        filename: swapExtension(file.name, 'pdf', `-pages-${count}`),
        mimeType: 'application/pdf',
        size: workerRes.blob.size,
        note: `Extracted ${count} of ${total} page${total === 1 ? '' : 's'} with object-stream compression.`,
        strippedMetadata: settings.stripMetadata,
        durationMs: Math.round(performance.now() - started),
      };
    }
  } else if (settings.mode === 'burst-zip') {
    const workerRes = await runWorkerPdfBurstZip(bytes.slice(0), file.name, settings.stripMetadata);
    if (workerRes) {
      const total = workerRes.pageCount ?? 0;
      onProgress?.(100);
      return {
        blob: workerRes.blob,
        url: URL.createObjectURL(workerRes.blob),
        filename: swapExtension(file.name, 'zip', '-pages'),
        mimeType: 'application/zip',
        size: workerRes.blob.size,
        note: `Split ${total} page${total === 1 ? '' : 's'} into individual PDFs inside one ZIP.`,
        strippedMetadata: settings.stripMetadata,
        durationMs: Math.round(performance.now() - started),
      };
    }
  } else {
    const workerRes = await runWorkerPdfOptimize(bytes.slice(0), settings.stripMetadata);
    if (workerRes) {
      onProgress?.(100);
      return {
        blob: workerRes.blob,
        url: URL.createObjectURL(workerRes.blob),
        filename: swapExtension(file.name, 'pdf', '-compressed'),
        mimeType: 'application/pdf',
        size: workerRes.blob.size,
        note: settings.stripMetadata
          ? 'Rebuilt PDF object streams and stripped document metadata.'
          : 'Rebuilt PDF with compressed object streams (lossless structure).',
        strippedMetadata: settings.stripMetadata,
        durationMs: Math.round(performance.now() - started),
      };
    }
  }

  const { PDFDocument: PdfDoc } = await import('pdf-lib');
  const srcDoc = await PdfDoc.load(bytes, { ignoreEncryption: true });
  onProgress?.(45);

  if (settings.mode === 'split-range') {
    const pageCount = srcDoc.getPageCount();
    const indices = parsePageRange(settings.splitRange, pageCount);
    if (indices.length === 0) {
      throw new Error('No pages matched the specified range.');
    }
    const outDoc = await PdfDoc.create();
    const copied = await outDoc.copyPages(srcDoc, indices);
    for (const page of copied) outDoc.addPage(page);
    if (settings.stripMetadata) scrubPdfMetadata(outDoc);

    const saved = await outDoc.save({ useObjectStreams: true });
    const blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
    onProgress?.(100);
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: swapExtension(file.name, 'pdf', `-pages-${indices.length}`),
      mimeType: 'application/pdf',
      size: blob.size,
      note: `Extracted ${indices.length} of ${pageCount} page${pageCount === 1 ? '' : 's'} with object-stream compression.`,
      strippedMetadata: settings.stripMetadata,
      durationMs: Math.round(performance.now() - started),
    };
  }

  if (settings.mode === 'burst-zip') {
    const pageCount = srcDoc.getPageCount();
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (let i = 0; i < pageCount; i++) {
      const pageDoc = await PdfDoc.create();
      const [copied] = await pageDoc.copyPages(srcDoc, [i]);
      pageDoc.addPage(copied);
      if (settings.stripMetadata) scrubPdfMetadata(pageDoc);
      const outBytes = await pageDoc.save({ useObjectStreams: true });
      const padded = String(i + 1).padStart(String(pageCount).length, '0');
      zip.file(swapExtension(file.name, 'pdf', `-p${padded}`), outBytes);
      onProgress?.(Math.round(45 + ((i + 1) / pageCount) * 45));
    }
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    onProgress?.(100);
    return {
      blob: zipBlob,
      url: URL.createObjectURL(zipBlob),
      filename: swapExtension(file.name, 'zip', '-pages'),
      mimeType: 'application/zip',
      size: zipBlob.size,
      note: `Split ${pageCount} page${pageCount === 1 ? '' : 's'} into individual PDFs inside one ZIP.`,
      strippedMetadata: settings.stripMetadata,
      durationMs: Math.round(performance.now() - started),
    };
  }

  // Standard clean optimize pass (rebuilds cross-reference table + object streams)
  const outDoc = await PdfDoc.create();
  const pageIndices = Array.from({ length: srcDoc.getPageCount() }, (_, i) => i);
  const copied = await outDoc.copyPages(srcDoc, pageIndices);
  for (const page of copied) outDoc.addPage(page);
  if (settings.stripMetadata) scrubPdfMetadata(outDoc);

  onProgress?.(78);
  const saved = await outDoc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
  onProgress?.(100);

  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: swapExtension(file.name, 'pdf', '-compressed'),
    mimeType: 'application/pdf',
    size: blob.size,
    note: settings.stripMetadata
      ? 'Rebuilt PDF object streams and stripped document metadata.'
      : 'Rebuilt PDF with compressed object streams (lossless structure).',
    strippedMetadata: settings.stripMetadata,
    durationMs: Math.round(performance.now() - started),
  };
}

export async function mergePdfFiles(
  files: File[],
  stripMetadata: boolean,
  onProgress?: (pct: number) => void
): Promise<ProcessedOutput> {
  if (files.length < 2) {
    throw new Error('Add at least 2 PDF files to merge.');
  }
  const started = performance.now();
  onProgress?.(15);

  const buffers: ArrayBuffer[] = [];
  for (let i = 0; i < files.length; i++) {
    buffers.push(await files[i].arrayBuffer());
  }

  // Offload multi-PDF merge to Web Worker when available
  const workerMerged = await runWorkerPdfMerge(
    buffers.map((b) => b.slice(0)),
    stripMetadata
  );

  let blob = workerMerged?.blob ?? null;
  let totalPages = workerMerged?.pageCount ?? 0;
  if (!blob) {
    const { PDFDocument: PdfDoc } = await import('pdf-lib');
    const merged = await PdfDoc.create();
    for (let i = 0; i < buffers.length; i++) {
      const doc = await PdfDoc.load(buffers[i], { ignoreEncryption: true });
      const indices = Array.from({ length: doc.getPageCount() }, (_, idx) => idx);
      const copied = await merged.copyPages(doc, indices);
      for (const page of copied) merged.addPage(page);
      totalPages += indices.length;
      onProgress?.(Math.round(((i + 1) / buffers.length) * 85));
    }
    if (stripMetadata) scrubPdfMetadata(merged);
    const saved = await merged.save({ useObjectStreams: true });
    blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
  } else {
    onProgress?.(85);
  }

  onProgress?.(100);
  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: `droppress-merged-${files.length}-files.pdf`,
    mimeType: 'application/pdf',
    size: blob.size,
    note: `Merged ${files.length} PDFs${totalPages ? ` (${totalPages} total pages)` : ''} in your exact queue order.`,
    strippedMetadata: stripMetadata,
    durationMs: Math.round(performance.now() - started),
  };
}

/**
 * Converts one or more PNG/JPG/WebP images into a clean multi-page PDF document via pdf-lib.
 */
export async function imagesToPdf(
  files: File[],
  stripMetadata = true,
  onProgress?: (pct: number) => void
): Promise<ProcessedOutput> {
  if (files.length === 0) {
    throw new Error('Select at least 1 image to build a PDF.');
  }
  const started = performance.now();
  const { PDFDocument: PdfDoc } = await import('pdf-lib');
  const doc = await PdfDoc.create();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    let embedded;
    if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
      embedded = await doc.embedJpg(await file.arrayBuffer());
    } else if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
      embedded = await doc.embedPng(await file.arrayBuffer());
    } else {
      // Transcode WebP/AVIF/GIF to PNG via canvas before embedding
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      canvas.getContext('2d')?.drawImage(bmp, 0, 0);
      bmp.close();
      const pngBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!pngBlob) continue;
      embedded = await doc.embedPng(await pngBlob.arrayBuffer());
    }

    const page = doc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
    onProgress?.(Math.min(90, Math.round(((i + 1) / files.length) * 85)));
  }

  if (stripMetadata) scrubPdfMetadata(doc);
  const saved = await doc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
  onProgress?.(100);

  return {
    blob,
    url: URL.createObjectURL(blob),
    filename:
      files.length === 1
        ? swapExtension(files[0].name, 'pdf')
        : `droppress-images-${files.length}-pages.pdf`,
    mimeType: 'application/pdf',
    size: blob.size,
    note: `Combined ${files.length} image${files.length === 1 ? '' : 's'} into a crisp multi-page PDF locally.`,
    strippedMetadata: stripMetadata,
    durationMs: Math.round(performance.now() - started),
  };
}
