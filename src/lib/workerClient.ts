import type { MediaWorkerRequest, MediaWorkerResponse } from '../workers/mediaWorker';

type WorkerOkPayload = Extract<MediaWorkerResponse, { ok: true }>;

let sharedWorker: Worker | null = null;
let workerDisabled = false;
let reqCounter = 1;
const pending = new Map<
  number,
  { resolve: (res: WorkerOkPayload) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker | null {
  if (workerDisabled || typeof Worker === 'undefined') return null;
  if (sharedWorker) return sharedWorker;
  try {
    const w = new Worker(new URL('../workers/mediaWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (event: MessageEvent<MediaWorkerResponse>) => {
      const res = event.data;
      const entry = pending.get(res.id);
      if (!entry) return;
      pending.delete(res.id);
      if (res.ok) {
        entry.resolve(res);
      } else {
        entry.reject(new Error(res.error));
      }
    };
    w.onerror = () => {
      workerDisabled = true;
      for (const [, p] of pending) {
        p.reject(new Error('Worker failed'));
      }
      pending.clear();
      sharedWorker = null;
    };
    sharedWorker = w;
    return w;
  } catch {
    workerDisabled = true;
    return null;
  }
}

export async function runWorkerZip(
  files: { name: string; buffer: ArrayBuffer }[]
): Promise<Blob | null> {
  const w = getWorker();
  if (!w) return null;
  const id = reqCounter++;
  const transfers = files.map((f) => f.buffer);
  try {
    const out = await new Promise<WorkerOkPayload>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const msg: MediaWorkerRequest = { id, type: 'zip', files };
      w.postMessage(msg, transfers);
    });
    return new Blob([out.buffer], { type: out.mimeType });
  } catch {
    return null;
  }
}

export async function runWorkerPdfMerge(
  buffers: ArrayBuffer[],
  stripMetadata: boolean
): Promise<{ blob: Blob; pageCount?: number } | null> {
  const w = getWorker();
  if (!w) return null;
  const id = reqCounter++;
  try {
    const out = await new Promise<WorkerOkPayload>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const msg: MediaWorkerRequest = { id, type: 'pdf-merge', buffers, stripMetadata };
      w.postMessage(msg, buffers);
    });
    return {
      blob: new Blob([out.buffer], { type: out.mimeType }),
      pageCount: out.pageCount,
    };
  } catch {
    return null;
  }
}

export async function runWorkerPdfOptimize(
  buffer: ArrayBuffer,
  stripMetadata: boolean,
  splitRange?: string
): Promise<{ blob: Blob; pageCount?: number; extractedCount?: number } | null> {
  const w = getWorker();
  if (!w) return null;
  const id = reqCounter++;
  try {
    const out = await new Promise<WorkerOkPayload>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const msg: MediaWorkerRequest = {
        id,
        type: 'pdf-optimize',
        buffer,
        stripMetadata,
        splitRange,
      };
      w.postMessage(msg, [buffer]);
    });
    return {
      blob: new Blob([out.buffer], { type: out.mimeType }),
      pageCount: out.pageCount,
      extractedCount: out.extractedCount,
    };
  } catch {
    return null;
  }
}

export async function runWorkerPdfBurstZip(
  buffer: ArrayBuffer,
  baseName: string,
  stripMetadata: boolean
): Promise<{ blob: Blob; pageCount?: number } | null> {
  const w = getWorker();
  if (!w) return null;
  const id = reqCounter++;
  try {
    const out = await new Promise<WorkerOkPayload>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const msg: MediaWorkerRequest = {
        id,
        type: 'pdf-burst-zip',
        buffer,
        baseName,
        stripMetadata,
      };
      w.postMessage(msg, [buffer]);
    });
    return {
      blob: new Blob([out.buffer], { type: out.mimeType }),
      pageCount: out.pageCount,
    };
  } catch {
    return null;
  }
}

export async function runWorkerImageEncode(
  file: Blob,
  targetW: number,
  targetH: number,
  outputMime: string,
  quality: number
): Promise<Blob | null> {
  const w = getWorker();
  if (!w || typeof OffscreenCanvas === 'undefined') return null;
  const id = reqCounter++;
  const buffer = await file.arrayBuffer();
  try {
    const out = await new Promise<WorkerOkPayload>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const msg: MediaWorkerRequest = {
        id,
        type: 'image-encode',
        buffer,
        mimeType: file.type || 'image/png',
        targetW,
        targetH,
        quality,
        outputMime,
      };
      w.postMessage(msg, [buffer]);
    });
    return new Blob([out.buffer], { type: out.mimeType });
  } catch {
    return null;
  }
}

export async function runWorkerImageTargetEncode(
  file: Blob,
  srcW: number,
  srcH: number,
  initialScale: number,
  outputMime: string,
  baseQuality: number,
  targetBytes: number
): Promise<{ blob: Blob; width: number; height: number } | null> {
  const w = getWorker();
  if (!w || typeof OffscreenCanvas === 'undefined') return null;
  const id = reqCounter++;
  const buffer = await file.arrayBuffer();
  try {
    const out = await new Promise<WorkerOkPayload>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const msg: MediaWorkerRequest = {
        id,
        type: 'image-target-encode',
        buffer,
        mimeType: file.type || 'image/png',
        srcW,
        srcH,
        initialScale,
        outputMime,
        baseQuality,
        targetBytes,
      };
      w.postMessage(msg, [buffer]);
    });
    return {
      blob: new Blob([out.buffer], { type: out.mimeType }),
      width: out.width ?? Math.max(1, Math.round(srcW * initialScale)),
      height: out.height ?? Math.max(1, Math.round(srcH * initialScale)),
    };
  } catch {
    return null;
  }
}
