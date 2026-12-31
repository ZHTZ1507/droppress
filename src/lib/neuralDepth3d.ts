import { blurHeightfieldGaussian } from './threeMeshBuilder';

type DepthEstimatorFn = ((
  input: unknown,
  options?: Record<string, unknown>
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

const DEPTH_MODEL_ID = 'Xenova/depth-anything-small-hf';

let cachedDepthPromise: Promise<DepthEstimatorFn> | null = null;
let cachedDepthDevice: 'webgpu' | 'wasm' | null = null;

async function detectDepthDevice(): Promise<'webgpu' | 'wasm'> {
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

async function getOrCreateDepthEstimator(
  device: 'webgpu' | 'wasm',
  onProgress?: (pct: number, label: string) => void
): Promise<DepthEstimatorFn> {
  if (cachedDepthPromise && cachedDepthDevice === device) {
    return cachedDepthPromise;
  }
  if (cachedDepthPromise) {
    await disposeDepthPipeline();
  }

  cachedDepthDevice = device;
  const fileProgress = new Map<string, number>();

  cachedDepthPromise = (async () => {
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;

    const pipe = await transformers.pipeline(
      'depth-estimation',
      DEPTH_MODEL_ID,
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
              Math.min(88, Math.max(12, Math.round(12 + avg * 76))),
              'Caching AI Depth Model locally...'
            );
          } else if (info.status === 'ready') {
            onProgress(90, `Estimating 3D depth (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);
          }
        },
      } as unknown as Parameters<typeof transformers.pipeline>[2]
    );
    return pipe as unknown as DepthEstimatorFn;
  })();

  cachedDepthPromise.catch(() => {
    cachedDepthPromise = null;
    cachedDepthDevice = null;
  });

  return cachedDepthPromise;
}

/**
 * Releases cached Depth-Anything pipeline tensors to protect mobile RAM.
 */
export async function disposeDepthPipeline(): Promise<void> {
  const pending = cachedDepthPromise;
  cachedDepthPromise = null;
  cachedDepthDevice = null;
  if (!pending) return;
  try {
    const pipe = await pending;
    if (pipe && typeof pipe.dispose === 'function') {
      await pipe.dispose();
    }
  } catch {
    // ignore disposal errors on aborted loads
  }
}

/**
 * Bilinearly resamples a scalar depth map, normalizes it into [0, 1] using the
 * 2nd–98th percentile range (to avoid outliers flattening the subject), and
 * applies separable Gaussian blur so the 3D surface has zero jagged spikes.
 */
export function normalizeAndSmoothDepthMap(
  raw: ArrayLike<number>,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  smoothPasses = 6
): Float32Array {
  const out = new Float32Array(Math.max(1, dstW * dstH));
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0 || raw.length === 0) {
    return out;
  }

  // Bilinear resample to destination grid
  const xRatio = srcW > 1 ? (srcW - 1) / Math.max(1, dstW - 1) : 0;
  const yRatio = srcH > 1 ? (srcH - 1) / Math.max(1, dstH - 1) : 0;
  const stride = Math.max(1, Math.round(raw.length / Math.max(1, srcW * srcH)));

  for (let y = 0; y < dstH; y++) {
    const sy = y * yRatio;
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;
    const invFy = 1 - fy;

    for (let x = 0; x < dstW; x++) {
      const sx = x * xRatio;
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;
      const invFx = 1 - fx;

      const v00 = Number(raw[(y0 * srcW + x0) * stride] ?? 0);
      const v10 = Number(raw[(y0 * srcW + x1) * stride] ?? 0);
      const v01 = Number(raw[(y1 * srcW + x0) * stride] ?? 0);
      const v11 = Number(raw[(y1 * srcW + x1) * stride] ?? 0);

      const top = v00 * invFx + v10 * fx;
      const bot = v01 * invFx + v11 * fx;
      out[y * dstW + x] = top * invFy + bot * fy;
    }
  }

  // Robust percentile normalization [0..1]
  const samples: number[] = [];
  const sampleStep = Math.max(1, Math.floor(out.length / 2048));
  for (let i = 0; i < out.length; i += sampleStep) {
    const val = out[i];
    if (Number.isFinite(val)) samples.push(val);
  }
  samples.sort((a, b) => a - b);
  const lo = samples.length > 0 ? samples[Math.floor(samples.length * 0.02)] : 0;
  const hi = samples.length > 0 ? samples[Math.floor(samples.length * 0.98)] : 1;
  const span = Math.max(1e-6, hi - lo);

  for (let i = 0; i < out.length; i++) {
    const n = (out[i] - lo) / span;
    out[i] = n < 0 ? 0 : n > 1 ? 1 : n;
  }

  return smoothPasses > 0
    ? blurHeightfieldGaussian(out, dstW, dstH, Math.min(6, Math.max(1, smoothPasses)))
    : out;
}

export interface NeuralDepthResult {
  depthMap: Float32Array;
  width: number;
  height: number;
  device: 'webgpu' | 'wasm';
}

/**
 * Estimates a smooth, normalized 3D neural depth map locally in the browser
 * via Xenova/depth-anything-small-hf (WebGPU with automatic WASM fallback).
 */
export async function estimateNeuralDepthFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  onProgress?: (pct: number, label: string) => void
): Promise<NeuralDepthResult> {
  let device = await detectDepthDevice();
  onProgress?.(6, `Initializing AI Depth (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);

  // Cap inference input for fast mobile execution while preserving aspect ratio
  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(1, sourceCanvas.width, sourceCanvas.height));
  const infW = Math.max(32, Math.round(sourceCanvas.width * scale));
  const infH = Math.max(32, Math.round(sourceCanvas.height * scale));
  const inferCanvas = document.createElement('canvas');
  inferCanvas.width = infW;
  inferCanvas.height = infH;
  const ctx = inferCanvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas context for depth estimation.');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, infW, infH);
  ctx.drawImage(sourceCanvas, 0, 0, infW, infH);

  const { RawImage } = await import('@huggingface/transformers');
  const rawInput = RawImage.fromCanvas(inferCanvas);

  let output: unknown;
  try {
    const estimator = await getOrCreateDepthEstimator(device, onProgress);
    onProgress?.(90, 'Computing smooth neural depth map…');
    output = await estimator(rawInput);
  } catch (err) {
    if (device === 'webgpu') {
      device = 'wasm';
      onProgress?.(42, 'Switching AI Depth to WASM CPU…');
      const wasmEstimator = await getOrCreateDepthEstimator('wasm', onProgress);
      output = await wasmEstimator(rawInput);
    } else {
      throw err;
    }
  }

  type DepthOutputShape = {
    predicted_depth?: { data: ArrayLike<number>; dims?: number[] };
    depth?: { data: ArrayLike<number>; width: number; height: number };
  };
  const typed = (output || {}) as DepthOutputShape;

  let rawData: ArrayLike<number>;
  let rawW = infW;
  let rawH = infH;

  if (typed.predicted_depth?.data) {
    rawData = typed.predicted_depth.data;
    const dims = typed.predicted_depth.dims;
    if (Array.isArray(dims) && dims.length >= 2) {
      rawH = dims[dims.length - 2] || infH;
      rawW = dims[dims.length - 1] || infW;
    }
  } else if (typed.depth?.data && typed.depth.width > 0 && typed.depth.height > 0) {
    rawData = typed.depth.data;
    rawW = typed.depth.width;
    rawH = typed.depth.height;
  } else {
    throw new Error('Neural depth estimator returned an empty depth map.');
  }

  const depthMap = normalizeAndSmoothDepthMap(
    rawData,
    rawW,
    rawH,
    sourceCanvas.width,
    sourceCanvas.height,
    6
  );
  onProgress?.(98, 'Building 3D solid mesh…');

  return {
    depthMap,
    width: sourceCanvas.width,
    height: sourceCanvas.height,
    device,
  };
}
