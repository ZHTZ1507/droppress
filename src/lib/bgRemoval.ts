import {
  compositeMattePipeline,
  computeInferenceDimensions,
  extractAlphaChannel,
  upscaleAlphaBilinear,
  type AlphaRefinementOptions,
} from './alphaMatte';
import { swapExtension } from './format';
import type { ProcessedOutput } from './types';

export type AiMattingModel = 'isnet_fp16' | 'isnet' | 'isnet_quint8';
export type AiComputeDevice = 'gpu' | 'cpu';

export interface SegmentationSession {
  width: number;
  height: number;
  originalRgba: Uint8ClampedArray;
  baseAlpha: Uint8ClampedArray;
  sourceName: string;
  engine: 'neural' | 'chroma';
  model?: AiMattingModel;
  device?: AiComputeDevice;
  durationMs: number;
}

export interface StudioBackdropOptions {
  type: 'transparent' | 'solid' | 'gradient' | 'bokeh';
  solidHex?: string;
  gradientCss?: [string, string, number]; // [startHex, endHex, angleDeg]
  bokehBlurPx?: number;
  dropShadow?: boolean;
  shadowIntensity?: number; // 0..1
}

const MODEL_CACHE_PREFIX = 'droppress.ai.model.cached.v1.';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

export async function detectAiAccelDevice(): Promise<AiComputeDevice> {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'gpu';
    }
  } catch {
    // WebGPU unavailable or blocked — fall back to WASM SIMD CPU
  }
  return 'cpu';
}

export async function checkAiModelCached(model: AiMattingModel): Promise<boolean> {
  try {
    if (localStorage.getItem(MODEL_CACHE_PREFIX + model) === '1') {
      return true;
    }
    if (typeof caches !== 'undefined') {
      const names = await caches.keys();
      for (const name of names) {
        if (name.toLowerCase().includes('imgly') || name.toLowerCase().includes('onnx')) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          if (keys.length > 0) return true;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function markAiModelCached(model: AiMattingModel): void {
  try {
    localStorage.setItem(MODEL_CACHE_PREFIX + model, '1');
  } catch {
    // ignore storage errors
  }
}

async function decodeToFullRgba(file: File | Blob): Promise<{
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Could not initialize canvas context.');
    ctx.drawImage(bitmap, 0, 0);
    const imgData = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    return {
      width: bitmap.width,
      height: bitmap.height,
      rgba: new Uint8ClampedArray(imgData.data),
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Extracts a live, editable chroma/solid-color alpha matte session (instant & 100% offline).
 */
export async function extractSolidChromaSession(
  file: File,
  options: { targetHex: string; tolerance: number; sampleCorners?: boolean }
): Promise<SegmentationSession> {
  const started = performance.now();
  const { width, height, rgba } = await decodeToFullRgba(file);
  const baseAlpha = new Uint8ClampedArray(width * height);

  let [tr, tg, tb] = hexToRgb(options.targetHex);
  if (options.sampleCorners) {
    // Average the 4 corner pixels for robust background color detection
    const corners = [
      0,
      (width - 1) * 4,
      (height - 1) * width * 4,
      (height * width - 1) * 4,
    ];
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const c of corners) {
      sr += rgba[c];
      sg += rgba[c + 1];
      sb += rgba[c + 2];
    }
    tr = Math.round(sr / 4);
    tg = Math.round(sg / 4);
    tb = Math.round(sb / 4);
  }

  const tol = Math.max(4, Math.min(180, options.tolerance));
  const feather = tol * 0.4;

  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const dr = rgba[o] - tr;
    const dg = rgba[o + 1] - tg;
    const db = rgba[o + 2] - tb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist <= tol) {
      baseAlpha[i] = 0;
    } else if (dist < tol + feather) {
      baseAlpha[i] = Math.round(rgba[o + 3] * ((dist - tol) / feather));
    } else {
      baseAlpha[i] = rgba[o + 3];
    }
  }

  return {
    width,
    height,
    originalRgba: rgba,
    baseAlpha,
    sourceName: file.name,
    engine: 'chroma',
    durationMs: Math.round(performance.now() - started),
  };
}

/**
 * Free instant solid-color background eraser returning a ready-to-download transparent PNG.
 */
export async function eraseSolidColorBackground(
  file: File,
  options: { targetHex: string; tolerance: number; sampleCorners?: boolean }
): Promise<ProcessedOutput> {
  const session = await extractSolidChromaSession(file, options);
  const refinedRgba = compositeMattePipeline(
    session.originalRgba,
    session.baseAlpha,
    session.width,
    session.height,
    { chokePx: 0, featherPx: 1, decontaminate: 0.45 }
  );

  let cleared = 0;
  for (let i = 0; i < session.baseAlpha.length; i++) {
    if (session.baseAlpha[i] < 16) cleared++;
  }

  const blob = await renderSessionToBlob(
    session,
    session.baseAlpha,
    { chokePx: 0, featherPx: 1, decontaminate: 0.45 },
    { type: 'transparent' },
    'image/png',
    0.95,
    refinedRgba
  );

  const pct = Math.round((cleared / Math.max(1, session.width * session.height)) * 100);
  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: swapExtension(file.name, 'png', '-nobg'),
    mimeType: 'image/png',
    size: blob.size,
    width: session.width,
    height: session.height,
    note: `Erased ~${pct}% matching solid background pixels locally with edge feather & decontamination.`,
    durationMs: session.durationMs,
  };
}

/**
 * Studio-grade ONNX/WebGPU neural background removal with Smart Downscale-for-Mask
 * + Full-Resolution Alpha Apply so 4K originals stay razor-sharp 4K.
 */
export async function runNeuralSegmentationSession(
  file: File,
  options: {
    model?: AiMattingModel;
    maxInferenceSide?: number;
    onProgress?: (pct: number, label: string) => void;
  } = {}
): Promise<SegmentationSession> {
  const started = performance.now();
  const model: AiMattingModel = options.model ?? 'isnet_fp16';
  const maxInferenceSide = options.maxInferenceSide ?? 1280;
  const cached = await checkAiModelCached(model);
  const device = await detectAiAccelDevice();

  options.onProgress?.(
    6,
    cached
      ? `Cached Offline · Initializing ${device === 'gpu' ? 'WebGPU' : 'WASM SIMD'}…`
      : 'Downloading AI Model (1st time only)…'
  );

  const { width: origW, height: origH, rgba: originalRgba } = await decodeToFullRgba(file);

  // Smart downscale-for-mask when image is larger than inference threshold
  const infDims = computeInferenceDimensions(origW, origH, maxInferenceSide);
  let inputForModel: Blob = file;
  if (infDims.downscaled) {
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = infDims.width;
    tmpCanvas.height = infDims.height;
    const tCtx = tmpCanvas.getContext('2d');
    if (tCtx) {
      const fullImgData = new ImageData(
        new Uint8ClampedArray(originalRgba),
        origW,
        origH
      );
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = origW;
      srcCanvas.height = origH;
      srcCanvas.getContext('2d')?.putImageData(fullImgData, 0, 0);
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.drawImage(srcCanvas, 0, 0, infDims.width, infDims.height);
      const scaledBlob = await new Promise<Blob | null>((res) =>
        tmpCanvas.toBlob(res, 'image/png')
      );
      if (scaledBlob) inputForModel = scaledBlob;
    }
  }

  const mod = await import('@imgly/background-removal');
  const removeBackgroundFn = mod.removeBackground || mod.default;
  if (typeof removeBackgroundFn !== 'function') {
    throw new Error('Background removal runtime failed to initialize.');
  }

  options.onProgress?.(
    18,
    cached
      ? `Running ${model} (${device === 'gpu' ? 'WebGPU' : 'WASM SIMD'})…`
      : 'Downloading AI Model (1st time only)…'
  );

  const maskBlob = await removeBackgroundFn(inputForModel, {
    model,
    device,
    output: { format: 'image/png', quality: 0.95 },
    progress: (key: string, current: number, total: number) => {
      if (total > 0) {
        const pct = Math.min(92, Math.round(18 + (current / total) * 72));
        const nice = key.includes('fetch')
          ? cached
            ? 'Loading cached AI weights…'
            : 'Downloading AI Model (1st time only)…'
          : `Neural matting (${device === 'gpu' ? 'WebGPU' : 'WASM SIMD'})…`;
        options.onProgress?.(pct, nice);
      }
    },
  });

  markAiModelCached(model);
  options.onProgress?.(94, 'Upscaling alpha matte to full resolution…');

  const decodedMask = await decodeToFullRgba(maskBlob);
  const lowResAlpha = extractAlphaChannel(decodedMask.rgba);
  const baseAlpha = upscaleAlphaBilinear(
    lowResAlpha,
    decodedMask.width,
    decodedMask.height,
    origW,
    origH
  );

  options.onProgress?.(100, 'Cached Offline · Ready');
  return {
    width: origW,
    height: origH,
    originalRgba,
    baseAlpha,
    sourceName: file.name,
    engine: 'neural',
    model,
    device,
    durationMs: Math.round(performance.now() - started),
  };
}

/**
 * Renders a SegmentationSession with live alpha refinements + studio backdrop/shadow to a canvas.
 */
export function renderSessionToCanvas(
  canvas: HTMLCanvasElement,
  session: SegmentationSession,
  workingAlpha: Uint8ClampedArray,
  refinement: AlphaRefinementOptions,
  backdrop: StudioBackdropOptions,
  precomputedRgba?: Uint8ClampedArray
): void {
  const { width, height, originalRgba } = session;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  // 1. Background layer
  if (backdrop.type === 'solid') {
    ctx.fillStyle = backdrop.solidHex || '#ffffff';
    ctx.fillRect(0, 0, width, height);
  } else if (backdrop.type === 'gradient') {
    const [c1, c2, deg] = backdrop.gradientCss || ['#0f172a', '#2563eb', 135];
    const rad = (deg * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const halfDiag = Math.hypot(width, height) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * halfDiag,
      cy - Math.sin(rad) * halfDiag,
      cx + Math.cos(rad) * halfDiag,
      cy + Math.sin(rad) * halfDiag
    );
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (backdrop.type === 'bokeh') {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = width;
    bgCanvas.height = height;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      const fullImg = new ImageData(new Uint8ClampedArray(originalRgba), width, height);
      bgCtx.putImageData(fullImg, 0, 0);
      ctx.save();
      const blur = Math.max(2, backdrop.bokehBlurPx ?? 16);
      ctx.filter = `blur(${blur}px) saturate(1.12)`;
      // Scale slightly so blurred border edges don't show transparency
      const pad = blur * 2;
      ctx.drawImage(bgCanvas, -pad, -pad, width + pad * 2, height + pad * 2);
      ctx.restore();
    }
  }

  // 2. Refined cutout foreground canvas
  const refined =
    precomputedRgba ?? compositeMattePipeline(originalRgba, workingAlpha, width, height, refinement);
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = width;
  fgCanvas.height = height;
  const fgCtx = fgCanvas.getContext('2d');
  if (fgCtx) {
    fgCtx.putImageData(new ImageData(new Uint8ClampedArray(refined), width, height), 0, 0);
  }

  // 3. Optional realistic drop shadow beneath cutout subject
  if (backdrop.dropShadow) {
    ctx.save();
    const intensity = Math.max(0.1, Math.min(1, backdrop.shadowIntensity ?? 0.45));
    ctx.shadowColor = `rgba(0, 0, 0, ${intensity.toFixed(2)})`;
    ctx.shadowBlur = Math.max(12, Math.round(Math.min(width, height) * 0.045));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(8, Math.round(Math.min(width, height) * 0.025));
    ctx.drawImage(fgCanvas, 0, 0);
    ctx.restore();
  } else {
    ctx.drawImage(fgCanvas, 0, 0);
  }
}

export async function renderSessionToBlob(
  session: SegmentationSession,
  workingAlpha: Uint8ClampedArray,
  refinement: AlphaRefinementOptions,
  backdrop: StudioBackdropOptions,
  mime: 'image/png' | 'image/webp' = 'image/png',
  quality = 0.94,
  precomputedRgba?: Uint8ClampedArray
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  renderSessionToCanvas(canvas, session, workingAlpha, refinement, backdrop, precomputedRgba);
  const blob = await new Promise<Blob | null>((res) =>
    canvas.toBlob(res, mime, mime === 'image/png' ? undefined : quality)
  );
  if (!blob) throw new Error('Failed to export refined cutout image.');
  return blob;
}

/**
 * Direct one-click neural cutout returning ProcessedOutput (for Inspector quick button).
 */
export async function removeBackgroundWithAI(
  file: File,
  onProgress?: (pct: number, label: string) => void,
  model: AiMattingModel = 'isnet_fp16'
): Promise<ProcessedOutput> {
  const session = await runNeuralSegmentationSession(file, { model, onProgress });
  const blob = await renderSessionToBlob(
    session,
    session.baseAlpha,
    { chokePx: 0, featherPx: 0.8, decontaminate: 0.5 },
    { type: 'transparent' },
    'image/png'
  );
  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: swapExtension(file.name, 'png', '-cutout'),
    mimeType: 'image/png',
    size: blob.size,
    width: session.width,
    height: session.height,
    note: `Full-res ${session.width}×${session.height} neural cutout (${session.model}, ${session.device === 'gpu' ? 'WebGPU' : 'WASM SIMD'}).`,
    durationMs: session.durationMs,
  };
}
