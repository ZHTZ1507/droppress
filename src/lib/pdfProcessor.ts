import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { swapExtension } from './format';
import { parsePageRange } from './pdfRange';
import type { PdfSettings, ProcessedOutput } from './types';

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
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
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
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  onProgress?.(45);

  if (settings.mode === 'split-range') {
    const pageCount = srcDoc.getPageCount();
    const indices = parsePageRange(settings.splitRange, pageCount);
    if (indices.length === 0) {
      throw new Error('No pages matched the specified range.');
    }
    const outDoc = await PDFDocument.create();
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
    const zip = new JSZip();
    for (let i = 0; i < pageCount; i++) {
      const pageDoc = await PDFDocument.create();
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
  const outDoc = await PDFDocument.create();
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
  const merged = await PDFDocument.create();
  let totalPages = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const indices = Array.from({ length: doc.getPageCount() }, (_, idx) => idx);
    const copied = await merged.copyPages(doc, indices);
    for (const page of copied) merged.addPage(page);
    totalPages += indices.length;
    onProgress?.(Math.round(((i + 1) / files.length) * 85));
  }

  if (stripMetadata) scrubPdfMetadata(merged);
  const saved = await merged.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
  onProgress?.(100);

  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: `droppress-merged-${files.length}-files.pdf`,
    mimeType: 'application/pdf',
    size: blob.size,
    note: `Merged ${files.length} PDFs (${totalPages} total pages) in your exact queue order.`,
    strippedMetadata: stripMetadata,
    durationMs: Math.round(performance.now() - started),
  };
}
