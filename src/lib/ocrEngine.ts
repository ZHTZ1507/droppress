export type OcrEngineMode = 'tesseract' | 'trocr';

type ImageToTextFn = ((
  input: unknown,
  options?: Record<string, unknown>
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

let cachedTrOcrPromise: Promise<ImageToTextFn> | null = null;
let cachedTrOcrDevice: 'webgpu' | 'wasm' | null = null;

async function detectOcrDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable — fall back to WASM
  }
  return 'wasm';
}

export async function disposeTrOcrPipeline(): Promise<void> {
  const pending = cachedTrOcrPromise;
  cachedTrOcrPromise = null;
  cachedTrOcrDevice = null;
  if (!pending) return;
  try {
    const pipe = await pending;
    if (pipe && typeof pipe.dispose === 'function') {
      await pipe.dispose();
    }
  } catch {
    // ignore disposal errors
  }
}

async function getOrCreateTrOcr(
  device: 'webgpu' | 'wasm',
  onProgress?: (progress: number, status: string) => void
): Promise<ImageToTextFn> {
  if (cachedTrOcrPromise && cachedTrOcrDevice === device) {
    return cachedTrOcrPromise;
  }
  if (cachedTrOcrPromise) {
    await disposeTrOcrPipeline();
  }
  cachedTrOcrDevice = device;
  const fileProgress = new Map<string, number>();

  cachedTrOcrPromise = (async () => {
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;
    const pipe = await transformers.pipeline(
      'image-to-text',
      'Xenova/trocr-base-printed',
      {
        device,
        dtype: 'q8',
        progress_callback: (info: {
          status?: string;
          file?: string;
          progress?: number;
          loaded?: number;
          total?: number;
        }) => {
          if (!onProgress) return;
          if (info.status === 'progress' || info.status === 'download') {
            const key = info.file || 'weights';
            const ratio =
              typeof info.progress === 'number'
                ? Math.max(0, Math.min(1, info.progress / 100))
                : info.total && info.total > 0 && info.loaded
                  ? Math.max(0, Math.min(1, info.loaded / info.total))
                  : 0.25;
            fileProgress.set(key, ratio);
            let avg = 0;
            for (const v of fileProgress.values()) avg += v;
            avg /= Math.max(1, fileProgress.size);
            onProgress(
              Math.max(0.1, Math.min(0.88, 0.1 + avg * 0.78)),
              'Caching local TrOCR model...'
            );
          } else if (info.status === 'ready') {
            onProgress(0.9, 'Reading printed text...');
          }
        },
      } as unknown as Parameters<typeof transformers.pipeline>[2]
    );
    return pipe as unknown as ImageToTextFn;
  })();

  cachedTrOcrPromise.catch(() => {
    cachedTrOcrPromise = null;
    cachedTrOcrDevice = null;
  });

  return cachedTrOcrPromise;
}

/**
 * Extracts multi-line text from screenshots/images locally via Tesseract.js WASM.
 */
export async function extractTextFromImageFile(
  fileOrBlob: Blob,
  onProgress?: (progress: number, status: string) => void
): Promise<string> {
  onProgress?.(0.05, 'Loading local OCR engine...');
  const { createWorker } = await import('tesseract.js');

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    worker = await createWorker('eng', 1, {
      logger: (msg: { status?: string; progress?: number }) => {
        if (typeof msg.progress === 'number') {
          onProgress?.(Math.max(0.08, Math.min(0.96, msg.progress)), msg.status || 'Recognizing text...');
        }
      },
    });
    const result = await worker.recognize(fileOrBlob);
    onProgress?.(1, 'Done');
    return (result?.data?.text || '').replace(/\n{3,}/g, '\n\n').trim();
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine &&
      /fetch|network|load|traineddata|failed/i.test(rawMsg)
    ) {
      throw new Error(
        'Offline OCR language pack is not cached yet. Connect once to cache English OCR data, then it works offline.'
      );
    }
    throw err instanceof Error ? err : new Error('Failed to extract text from image.');
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore termination cleanup errors
      }
    }
  }
}

/**
 * Extracts single-line / tightly cropped printed text locally via Xenova/trocr-base-printed
 * (WebGPU with automatic WASM fallback).
 */
export async function extractTextWithTrOcr(
  fileOrBlob: Blob,
  onProgress?: (progress: number, status: string) => void
): Promise<string> {
  let device = await detectOcrDevice();
  onProgress?.(0.06, `Initializing TrOCR (${device === 'webgpu' ? 'WebGPU' : 'WASM'})...`);

  const url = URL.createObjectURL(fileOrBlob);
  try {
    let output: unknown;
    try {
      const pipe = await getOrCreateTrOcr(device, onProgress);
      onProgress?.(0.9, 'Recognizing printed line...');
      output = await pipe(url);
    } catch (err) {
      if (device === 'webgpu') {
        device = 'wasm';
        onProgress?.(0.4, 'Switching TrOCR to WASM CPU...');
        const wasmPipe = await getOrCreateTrOcr('wasm', onProgress);
        output = await wasmPipe(url);
      } else {
        throw err;
      }
    }

    const first = Array.isArray(output) ? output[0] : output;
    const text =
      first && typeof first === 'object' && 'generated_text' in first
        ? String((first as { generated_text?: unknown }).generated_text ?? '').trim()
        : '';
    onProgress?.(1, 'Done');
    return text;
  } finally {
    URL.revokeObjectURL(url);
  }
}
