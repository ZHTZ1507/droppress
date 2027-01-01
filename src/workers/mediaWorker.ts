import { parsePageRange } from '../lib/pdfRange';

export type MediaWorkerRequest =
  | {
      id: number;
      type: 'zip';
      files: { name: string; buffer: ArrayBuffer }[];
    }
  | {
      id: number;
      type: 'pdf-merge';
      buffers: ArrayBuffer[];
      stripMetadata: boolean;
    }
  | {
      id: number;
      type: 'pdf-optimize';
      buffer: ArrayBuffer;
      stripMetadata: boolean;
      splitRange?: string;
    }
  | {
      id: number;
      type: 'pdf-burst-zip';
      buffer: ArrayBuffer;
      baseName: string;
      stripMetadata: boolean;
    }
  | {
      id: number;
      type: 'image-encode';
      buffer: ArrayBuffer;
      mimeType: string;
      targetW: number;
      targetH: number;
      quality: number;
      outputMime: string;
    }
  | {
      id: number;
      type: 'image-target-encode';
      buffer: ArrayBuffer;
      mimeType: string;
      srcW: number;
      srcH: number;
      initialScale: number;
      outputMime: string;
      baseQuality: number;
      targetBytes: number;
    };

export type MediaWorkerResponse =
  | {
      id: number;
      ok: true;
      buffer: ArrayBuffer;
      mimeType: string;
      width?: number;
      height?: number;
      pageCount?: number;
      extractedCount?: number;
    }
  | { id: number; ok: false; error: string };

function scrubPdfMeta(doc: {
  setTitle: (v: string) => void;
  setAuthor: (v: string) => void;
  setSubject: (v: string) => void;
  setKeywords: (v: string[]) => void;
  setProducer: (v: string) => void;
  setCreator: (v: string) => void;
}): void {
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setProducer('DropPress');
  doc.setCreator('DropPress');
}

function swapPdfExt(filename: string, ext: string, suffix: string): string {
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return `${base}${suffix}.${ext}`;
}

async function encodeOffscreen(
  bitmap: ImageBitmap,
  targetW: number,
  targetH: number,
  outputMime: string,
  quality: number
): Promise<Blob> {
  const canvas = new OffscreenCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Worker 2D context unavailable.');
  if (outputMime === 'image/jpeg') {
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  return canvas.convertToBlob({
    type: outputMime,
    quality: outputMime === 'image/png' ? undefined : quality,
  });
}

self.onmessage = async (event: MessageEvent<MediaWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'zip') {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const f of msg.files) {
        zip.file(f.name, f.buffer);
      }
      const out = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
      const res: MediaWorkerResponse = { id: msg.id, ok: true, buffer: out, mimeType: 'application/zip' };
      (self as unknown as Worker).postMessage(res, [out]);
      return;
    }

    if (msg.type === 'pdf-merge') {
      const { PDFDocument } = await import('pdf-lib');
      const merged = await PDFDocument.create();
      let totalPages = 0;
      for (const buf of msg.buffers) {
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
        const indices = Array.from({ length: doc.getPageCount() }, (_, i) => i);
        const copied = await merged.copyPages(doc, indices);
        for (const page of copied) merged.addPage(page);
        totalPages += indices.length;
      }
      if (msg.stripMetadata) scrubPdfMeta(merged);
      const saved = await merged.save({ useObjectStreams: true });
      const outBuf = saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength) as ArrayBuffer;
      const res: MediaWorkerResponse = {
        id: msg.id,
        ok: true,
        buffer: outBuf,
        mimeType: 'application/pdf',
        pageCount: totalPages,
      };
      (self as unknown as Worker).postMessage(res, [outBuf]);
      return;
    }

    if (msg.type === 'pdf-optimize') {
      const { PDFDocument } = await import('pdf-lib');
      const srcDoc = await PDFDocument.load(msg.buffer, { ignoreEncryption: true });
      const pageCount = srcDoc.getPageCount();
      const indices =
        msg.splitRange !== undefined
          ? parsePageRange(msg.splitRange, pageCount)
          : Array.from({ length: pageCount }, (_, i) => i);

      if (indices.length === 0) {
        throw new Error('No pages matched the specified range.');
      }

      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, indices);
      for (const page of copied) outDoc.addPage(page);
      if (msg.stripMetadata) scrubPdfMeta(outDoc);

      const saved = await outDoc.save({ useObjectStreams: true });
      const outBuf = saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength) as ArrayBuffer;
      const res: MediaWorkerResponse = {
        id: msg.id,
        ok: true,
        buffer: outBuf,
        mimeType: 'application/pdf',
        pageCount,
        extractedCount: indices.length,
      };
      (self as unknown as Worker).postMessage(res, [outBuf]);
      return;
    }

    if (msg.type === 'pdf-burst-zip') {
      const [{ PDFDocument }, { default: JSZip }] = await Promise.all([
        import('pdf-lib'),
        import('jszip'),
      ]);
      const srcDoc = await PDFDocument.load(msg.buffer, { ignoreEncryption: true });
      const pageCount = srcDoc.getPageCount();
      const zip = new JSZip();
      for (let i = 0; i < pageCount; i++) {
        const pageDoc = await PDFDocument.create();
        const [copied] = await pageDoc.copyPages(srcDoc, [i]);
        pageDoc.addPage(copied);
        if (msg.stripMetadata) scrubPdfMeta(pageDoc);
        const outBytes = await pageDoc.save({ useObjectStreams: true });
        const padded = String(i + 1).padStart(String(pageCount).length, '0');
        zip.file(swapPdfExt(msg.baseName, 'pdf', `-p${padded}`), outBytes);
      }
      const out = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
      const res: MediaWorkerResponse = {
        id: msg.id,
        ok: true,
        buffer: out,
        mimeType: 'application/zip',
        pageCount,
      };
      (self as unknown as Worker).postMessage(res, [out]);
      return;
    }

    if (msg.type === 'image-encode') {
      if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
        throw new Error('OffscreenCanvas unavailable in worker.');
      }
      const blob = new Blob([msg.buffer], { type: msg.mimeType });
      const bitmap = await createImageBitmap(blob);
      try {
        const encoded = await encodeOffscreen(bitmap, msg.targetW, msg.targetH, msg.outputMime, msg.quality);
        const outBuf = await encoded.arrayBuffer();
        const res: MediaWorkerResponse = {
          id: msg.id,
          ok: true,
          buffer: outBuf,
          mimeType: encoded.type || msg.outputMime,
          width: msg.targetW,
          height: msg.targetH,
        };
        (self as unknown as Worker).postMessage(res, [outBuf]);
        return;
      } finally {
        bitmap.close();
      }
    }

    if (msg.type === 'image-target-encode') {
      if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
        throw new Error('OffscreenCanvas unavailable in worker.');
      }
      const blob = new Blob([msg.buffer], { type: msg.mimeType });
      const bitmap = await createImageBitmap(blob);
      try {
        let scale = msg.initialScale;
        let outW = Math.max(1, Math.round(msg.srcW * scale));
        let outH = Math.max(1, Math.round(msg.srcH * scale));
        let bestBlob = await encodeOffscreen(bitmap, outW, outH, msg.outputMime, msg.baseQuality);

        if (bestBlob.size > msg.targetBytes) {
          let low = 0.14;
          let high = msg.baseQuality;
          for (let step = 0; step < 6; step++) {
            const mid = (low + high) / 2;
            const candidate = await encodeOffscreen(bitmap, outW, outH, msg.outputMime, mid);
            if (candidate.size <= msg.targetBytes) {
              bestBlob = candidate;
              low = mid;
            } else {
              if (bestBlob.size > msg.targetBytes) bestBlob = candidate;
              high = mid;
            }
          }
        }

        let resizeTries = 0;
        while (bestBlob.size > msg.targetBytes && resizeTries < 3 && outW > 480 && outH > 480) {
          scale *= 0.78;
          outW = Math.max(1, Math.round(msg.srcW * scale));
          outH = Math.max(1, Math.round(msg.srcH * scale));
          bestBlob = await encodeOffscreen(bitmap, outW, outH, msg.outputMime, 0.72);
          resizeTries++;
        }

        const outBuf = await bestBlob.arrayBuffer();
        const res: MediaWorkerResponse = {
          id: msg.id,
          ok: true,
          buffer: outBuf,
          mimeType: bestBlob.type || msg.outputMime,
          width: outW,
          height: outH,
        };
        (self as unknown as Worker).postMessage(res, [outBuf]);
        return;
      } finally {
        bitmap.close();
      }
    }
  } catch (err) {
    const res: MediaWorkerResponse = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker processing failed.',
    };
    (self as unknown as Worker).postMessage(res);
  }
};
