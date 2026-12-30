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
      type: 'image-encode';
      buffer: ArrayBuffer;
      mimeType: string;
      targetW: number;
      targetH: number;
      quality: number;
      outputMime: string;
    };

export type MediaWorkerResponse =
  | { id: number; ok: true; buffer: ArrayBuffer; mimeType: string }
  | { id: number; ok: false; error: string };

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
      for (const buf of msg.buffers) {
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
        const indices = Array.from({ length: doc.getPageCount() }, (_, i) => i);
        const copied = await merged.copyPages(doc, indices);
        for (const page of copied) merged.addPage(page);
      }
      if (msg.stripMetadata) {
        merged.setTitle('');
        merged.setAuthor('');
        merged.setSubject('');
        merged.setKeywords([]);
        merged.setProducer('DropPress');
        merged.setCreator('DropPress');
      }
      const saved = await merged.save({ useObjectStreams: true });
      const outBuf = saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength) as ArrayBuffer;
      const res: MediaWorkerResponse = { id: msg.id, ok: true, buffer: outBuf, mimeType: 'application/pdf' };
      (self as unknown as Worker).postMessage(res, [outBuf]);
      return;
    }

    if (msg.type === 'image-encode') {
      if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
        throw new Error('OffscreenCanvas unavailable in worker.');
      }
      const blob = new Blob([msg.buffer], { type: msg.mimeType });
      const bitmap = await createImageBitmap(blob);
      try {
        const canvas = new OffscreenCanvas(msg.targetW, msg.targetH);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Worker 2D context unavailable.');
        if (msg.outputMime === 'image/jpeg') {
          ctx.fillStyle = '#0b0d10';
          ctx.fillRect(0, 0, msg.targetW, msg.targetH);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, msg.targetW, msg.targetH);
        const encoded = await canvas.convertToBlob({
          type: msg.outputMime,
          quality: msg.outputMime === 'image/png' ? undefined : msg.quality,
        });
        const outBuf = await encoded.arrayBuffer();
        const res: MediaWorkerResponse = { id: msg.id, ok: true, buffer: outBuf, mimeType: encoded.type || msg.outputMime };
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
