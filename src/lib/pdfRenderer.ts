import { swapExtension } from './format';
import type { ProcessedOutput } from './types';
import { runWorkerZip } from './workerClient';

let pdfjsConfigured = false;

async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjsConfigured && typeof window !== 'undefined') {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    pdfjsConfigured = true;
  }
  return pdfjs;
}

/**
 * Renders crisp thumbnail previews (data URLs) for each page of a PDF file using pdfjs-dist.
 * Keyed by 0-based original page index.
 */
export async function renderPdfThumbnails(
  file: File,
  maxThumbWidth = 240
): Promise<Record<number, string>> {
  const result: Record<number, string> = {};
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, Math.max(0.18, maxThumbWidth / Math.max(1, baseVp.width)));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
      result[i - 1] = canvas.toDataURL('image/jpeg', 0.8);
    }
  } finally {
    await loadingTask.destroy();
  }
  return result;
}

/**
 * Exports all pages of a PDF as high-resolution PNG images bundled into a single .zip archive.
 */
export async function exportPdfToPngZip(
  file: File,
  scale = 2,
  onProgress?: (pct: number) => void
): Promise<ProcessedOutput> {
  const started = performance.now();
  onProgress?.(5);
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;

  try {
    const numPages = doc.numPages;
    const workerEntries: { name: string; buffer: ArrayBuffer }[] = [];
    const padLen = String(numPages).length;

    for (let i = 1; i <= numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas } as unknown as Parameters<typeof page.render>[0]).promise;
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob) {
        const name = swapExtension(file.name, 'png', `-p${String(i).padStart(padLen, '0')}`);
        workerEntries.push({ name, buffer: await blob.arrayBuffer() });
      }
      onProgress?.(Math.min(90, Math.round((i / numPages) * 85)));
    }

    let zipBlob = await runWorkerZip(workerEntries.map((e) => ({ name: e.name, buffer: e.buffer.slice(0) })));
    if (!zipBlob) {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const entry of workerEntries) {
        zip.file(entry.name, entry.buffer);
      }
      zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    }
    onProgress?.(100);

    return {
      blob: zipBlob,
      url: URL.createObjectURL(zipBlob),
      filename: swapExtension(file.name, 'zip', '-png-pages'),
      mimeType: 'application/zip',
      size: zipBlob.size,
      note: `Rendered ${numPages} page${numPages === 1 ? '' : 's'} at ${scale}× DPI to PNG inside one ZIP.`,
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    await loadingTask.destroy();
  }
}
