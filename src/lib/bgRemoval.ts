import {
  compositeMattePipeline,
  computeForegroundFootprint,
  computeInferenceDimensions,
  refineAlphaGuided,
  upscaleAlphaBilinear,
  type AlphaRefinementOptions,
} from './alphaMatte';
import { swapExtension } from './format';
import type { ProcessedOutput } from './types';

export type AiMattingModel = 'briaai/RMBG-1.4' | 'Xenova/modnet';
export type LegacyAiMattingModel = 'isnet_fp16' | 'isnet' | 'isnet_quint8';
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
  type: 'transparent' | 'solid' | 'gradient' | 'bokeh' | 'custom-image';
  solidHex?: string;
  gradientCss?: [string, string, number]; // [startHex, endHex, angleDeg]
  bokehBlurPx?: number;
  customImage?: HTMLImageElement | HTMLCanvasElement | ImageBitmap | null;
  dropShadow?: boolean;
  shadowIntensity?: number; // 0..1
  contactShadow?: boolean;
  contactShadowIntensity?: number; // 0..1
  rimGlow?: boolean;
  rimGlowColor?: string;
  rimGlowIntensity?: number; // 0..1
}

const MODEL_CACHE_PREFIX = 'droppress.hf.model.cached.v1.';

export function normalizeAiModelId(
  model?: AiMattingModel | LegacyAiMattingModel
): AiMattingModel {
  if (model === 'Xenova/modnet' || model === 'isnet_quint8') return 'Xenova/modnet';
  return 'briaai/RMBG-1.4';
}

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

export async function checkAiModelCached(
  model: AiMattingModel | LegacyAiMattingModel
): Promise<boolean> {
  const normalized = normalizeAiModelId(model);
  try {
    if (localStorage.getItem(MODEL_CACHE_PREFIX + normalized) === '1') {
      return true;
    }
    if (typeof caches !== 'undefined') {
      const names = await caches.keys();
      for (const name of names) {
        if (name.toLowerCase().includes('transformers')) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          if (keys.some((req) => req.url.includes(normalized))) {
            return true;
          }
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

type SegmenterFn = ((
  input: unknown,
  options?: Record<string, unknown>
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

const pipelineCache = new Map<string, Promise<SegmenterFn>>();

/**
 * Disposes all cached segmentation pipelines to free WebGPU / WASM memory on mobile.
 */
export async function disposeSegmentationPipelines(): Promise<void> {
  const entries = Array.from(pipelineCache.values());
  pipelineCache.clear();
  for (const pending of entries) {
    try {
      const pipe = await pending;
      if (pipe && typeof pipe.dispose === 'function') {
        await pipe.dispose();
      }
    } catch {
      // ignore disposal errors on partially loaded pipelines
    }
  }
}

async function getOrCreateSegmenter(
  modelId: AiMattingModel,
  device: 'webgpu' | 'wasm',
  cached: boolean,
  onProgress?: (pct: number, label: string) => void
): Promise<SegmenterFn> {
  const cacheKey = `${modelId}::${device}`;
  let pending = pipelineCache.get(cacheKey);

  if (!pending) {
    pending = (async () => {
      const transformers = await import('@huggingface/transformers');
      transformers.env.allowLocalModels = false;
      transformers.env.useBrowserCache = true;

      const fileProgress = new Map<string, number>();
      const pipeOptions = {
        device,
        dtype: 'q8' as const,
        ...(modelId === 'briaai/RMBG-1.4'
          ? { config: { model_type: 'isnet' } }
          : {}),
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
            const pct = Math.min(86, Math.max(10, Math.round(10 + avg * 76)));
            onProgress(
              pct,
              cached
                ? 'Loading cached AI weights…'
                : 'Caching AI Cutout Model locally...'
            );
          } else if (info.status === 'ready') {
            onProgress(88, `Running ${modelId} (${device === 'webgpu' ? 'WebGPU' : 'WASM SIMD'})…`);
          }
        },
      };
      const pipe = await transformers.pipeline(
        'background-removal',
        modelId,
        pipeOptions as unknown as Parameters<typeof transformers.pipeline>[2]
      );
      return pipe as unknown as SegmenterFn;
    })();

    pipelineCache.set(cacheKey, pending);
    pending.catch(() => {
      pipelineCache.delete(cacheKey);
    });
  }

  return pending;
}

function extractMaskFromPipelineOutput(output: unknown): {
  data: Uint8ClampedArray;
  width: number;
  height: number;
} {
  type RawImgLike = {
    data: Uint8ClampedArray | Uint8Array | Float32Array;
    width: number;
    height: number;
    channels?: number;
  };
  let maskImg: RawImgLike | null = null;

  if (Array.isArray(output) && output.length > 0) {
    // Prefer foreground/largest-score segment if multiple entries exist
    const nonBg = output.find(
      (seg) =>
        seg &&
        typeof seg === 'object' &&
        (seg as { mask?: RawImgLike; label?: string | null }).mask &&
        String((seg as { label?: string | null }).label || '').toLowerCase() !== 'background'
    ) as { mask?: RawImgLike } | undefined;
    const first = output[0] as { mask?: RawImgLike } | undefined;
    maskImg = nonBg?.mask ?? first?.mask ?? null;
  } else if (output && typeof output === 'object' && 'data' in output && 'width' in output) {
    maskImg = output as RawImgLike;
  } else if (output && typeof output === 'object' && 'mask' in output) {
    maskImg = (output as { mask: RawImgLike }).mask;
  }

  if (!maskImg || !maskImg.data || maskImg.width <= 0 || maskImg.height <= 0) {
    throw new Error('Neural segmentation produced an empty matte.');
  }

  const count = maskImg.width * maskImg.height;
  const channels = maskImg.channels ?? Math.max(1, Math.round(maskImg.data.length / count));
  const out = new Uint8ClampedArray(count);

  if (channels === 1) {
    for (let i = 0; i < count; i++) {
      const v = maskImg.data[i];
      out[i] = v <= 1 && !(maskImg.data instanceof Uint8ClampedArray || maskImg.data instanceof Uint8Array)
        ? Math.round(v * 255)
        : Math.max(0, Math.min(255, Math.round(v)));
    }
  } else {
    const chOffset = channels >= 4 ? 3 : 0;
    for (let i = 0; i < count; i++) {
      const v = maskImg.data[i * channels + chOffset];
      out[i] = v <= 1 && !(maskImg.data instanceof Uint8ClampedArray || maskImg.data instanceof Uint8Array)
        ? Math.round(v * 255)
        : Math.max(0, Math.min(255, Math.round(v)));
    }
  }

  return { data: out, width: maskImg.width, height: maskImg.height };
}

/**
 * Upscales a soft neural grayscale alpha mask (0..255) to the exact original photo
 * dimensions using high-quality offscreen canvas interpolation.
 */
function upscaleMaskWithHighQualityCanvas(
  maskData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8ClampedArray {
  if (srcW === dstW && srcH === dstH) {
    return new Uint8ClampedArray(maskData);
  }
  try {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = srcW;
    srcCanvas.height = srcH;
    const sCtx = srcCanvas.getContext('2d');
    if (sCtx) {
      const rgba = new Uint8ClampedArray(srcW * srcH * 4);
      for (let i = 0; i < srcW * srcH; i++) {
        const a = maskData[i];
        const o = i * 4;
        rgba[o] = a;
        rgba[o + 1] = a;
        rgba[o + 2] = a;
        rgba[o + 3] = 255;
      }
      sCtx.putImageData(new ImageData(rgba, srcW, srcH), 0, 0);

      const dstCanvas = document.createElement('canvas');
      dstCanvas.width = dstW;
      dstCanvas.height = dstH;
      const dCtx = dstCanvas.getContext('2d', { willReadFrequently: true });
      if (dCtx) {
        dCtx.imageSmoothingEnabled = true;
        dCtx.imageSmoothingQuality = 'high';
        dCtx.drawImage(srcCanvas, 0, 0, dstW, dstH);
        const outRgba = dCtx.getImageData(0, 0, dstW, dstH).data;
        const out = new Uint8ClampedArray(dstW * dstH);
        for (let i = 0; i < dstW * dstH; i++) {
          out[i] = outRgba[i * 4];
        }
        return out;
      }
    }
  } catch {
    // fallback to pure bilinear upscaling
  }
  return upscaleAlphaBilinear(maskData, srcW, srcH, dstW, dstH);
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
 * Studio-grade client-side neural segmentation via @huggingface/transformers
 * (briaai/RMBG-1.4 or Xenova/modnet) cached in browser CacheStorage, followed by
 * full-resolution bilinear upscaling + guided RGB edge refinement.
 */
export async function runNeuralSegmentationSession(
  file: File,
  options: {
    model?: AiMattingModel | LegacyAiMattingModel;
    maxInferenceSide?: number;
    onProgress?: (pct: number, label: string) => void;
  } = {}
): Promise<SegmentationSession> {
  const started = performance.now();
  const model = normalizeAiModelId(options.model);
  const maxInferenceSide = options.maxInferenceSide ?? 1280;
  const cached = await checkAiModelCached(model);
  let device = await detectAiAccelDevice();

  options.onProgress?.(
    6,
    cached
      ? `Cached Offline · Initializing ${device === 'gpu' ? 'WebGPU' : 'WASM SIMD'}…`
      : 'Caching AI Cutout Model locally...'
  );

  const { width: origW, height: origH, rgba: originalRgba } = await decodeToFullRgba(file);

  // Build inference canvas (capped to maxInferenceSide while preserving exact aspect ratio)
  const infDims = computeInferenceDimensions(origW, origH, maxInferenceSide);
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = origW;
  srcCanvas.height = origH;
  srcCanvas.getContext('2d')?.putImageData(
    new ImageData(new Uint8ClampedArray(originalRgba), origW, origH),
    0,
    0
  );

  let inferCanvas = srcCanvas;
  if (infDims.downscaled) {
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = infDims.width;
    tmpCanvas.height = infDims.height;
    const tCtx = tmpCanvas.getContext('2d');
    if (tCtx) {
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.drawImage(srcCanvas, 0, 0, infDims.width, infDims.height);
      inferCanvas = tmpCanvas;
    }
  }

  const { RawImage } = await import('@huggingface/transformers');
  const rawInput = RawImage.fromCanvas(inferCanvas);

  let output: unknown;
  try {
    const segmenter = await getOrCreateSegmenter(
      model,
      device === 'gpu' ? 'webgpu' : 'wasm',
      cached,
      options.onProgress
    );
    options.onProgress?.(
      88,
      `Neural matting (${model} · ${device === 'gpu' ? 'WebGPU' : 'WASM SIMD'})…`
    );
    output = await segmenter(rawInput);
  } catch (err) {
    if (device === 'gpu') {
      device = 'cpu';
      options.onProgress?.(40, 'Switching to multi-threaded WASM SIMD…');
      const wasmSegmenter = await getOrCreateSegmenter(
        model,
        'wasm',
        cached,
        options.onProgress
      );
      output = await wasmSegmenter(rawInput);
    } else {
      throw err;
    }
  }

  markAiModelCached(model);
  options.onProgress?.(94, 'Running full-resolution guided edge matting…');

  const rawMask = extractMaskFromPipelineOutput(output);
  const upscaledAlpha = upscaleMaskWithHighQualityCanvas(
    rawMask.data,
    rawMask.width,
    rawMask.height,
    origW,
    origH
  );

  // Full-resolution Guided Matting snaps hair/fur strands onto original RGB edges
  const baseAlpha = refineAlphaGuided(originalRgba, upscaledAlpha, origW, origH, 3, 0.0025);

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
 * Renders a SegmentationSession with live alpha refinements + studio backdrop,
 * 3D ground contact shadow, and directional rim glow to a canvas.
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
      const pad = blur * 2;
      ctx.drawImage(bgCanvas, -pad, -pad, width + pad * 2, height + pad * 2);
      ctx.restore();
    }
  } else if (backdrop.type === 'custom-image' && backdrop.customImage) {
    const img = backdrop.customImage;
    const iw =
      'naturalWidth' in img && img.naturalWidth > 0 ? img.naturalWidth : img.width || width;
    const ih =
      'naturalHeight' in img && img.naturalHeight > 0 ? img.naturalHeight : img.height || height;
    // Object-cover fit onto output canvas
    const scale = Math.max(width / Math.max(1, iw), height / Math.max(1, ih));
    const drawW = iw * scale;
    const drawH = ih * scale;
    const dx = (width - drawW) / 2;
    const dy = (height - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  // 2. Refined cutout foreground canvas composited with high-quality destination-in masking
  const refined =
    precomputedRgba ?? compositeMattePipeline(originalRgba, workingAlpha, width, height, refinement);
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = width;
  fgCanvas.height = height;
  const fgCtx = fgCanvas.getContext('2d');
  if (fgCtx) {
    // Draw decontaminated RGB layer fully opaque first, then mask cleanly via destination-in
    const rgbOnly = new Uint8ClampedArray(refined);
    const maskRgba = new Uint8ClampedArray(refined.length);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      const a = refined[o + 3];
      rgbOnly[o + 3] = 255;
      maskRgba[o] = 255;
      maskRgba[o + 1] = 255;
      maskRgba[o + 2] = 255;
      maskRgba[o + 3] = a;
    }
    fgCtx.putImageData(new ImageData(rgbOnly, width, height), 0, 0);

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = width;
    maskCanvas.height = height;
    const maskCtx = maskCanvas.getContext('2d');
    if (maskCtx) {
      maskCtx.putImageData(new ImageData(maskRgba, width, height), 0, 0);
      fgCtx.save();
      fgCtx.globalCompositeOperation = 'destination-in';
      fgCtx.imageSmoothingEnabled = true;
      fgCtx.imageSmoothingQuality = 'high';
      fgCtx.drawImage(maskCanvas, 0, 0, width, height);
      fgCtx.restore();
    }
  }

  // 3. Optional 3D Ground Contact Shadow right beneath subject footprint
  if (backdrop.contactShadow) {
    const fp = computeForegroundFootprint(refined, width, height, false, 48);
    if (fp.hasSubject) {
      const rx = Math.max(24, fp.spanW * 0.48);
      const ry = Math.max(10, Math.min(height * 0.085, fp.spanW * 0.11));
      const shadowY = Math.min(height - ry * 0.35, fp.footY + ry * 0.12);
      const intensity = Math.max(0.15, Math.min(0.95, backdrop.contactShadowIntensity ?? 0.62));
      ctx.save();
      ctx.translate(fp.centerX, shadowY);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, `rgba(2, 6, 23, ${intensity.toFixed(2)})`);
      grad.addColorStop(0.55, `rgba(2, 6, 23, ${(intensity * 0.45).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 4. Optional VFX Rim Glow behind subject edge
  if (backdrop.rimGlow) {
    const rimInt = Math.max(0.15, Math.min(1, backdrop.rimGlowIntensity ?? 0.72));
    const [rr, rg, rb] = hexToRgb(backdrop.rimGlowColor || '#22D3EE');
    const blur = Math.max(10, Math.round(Math.min(width, height) * 0.032 * rimInt));
    ctx.save();
    ctx.shadowColor = `rgba(${rr}, ${rg}, ${rb}, ${Math.min(0.95, rimInt * 0.92).toFixed(2)})`;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.drawImage(fgCanvas, 0, 0);
    ctx.restore();
  }

  // 5. Optional Studio Drop Shadow + crisp Foreground draw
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
  model: AiMattingModel | LegacyAiMattingModel = 'briaai/RMBG-1.4'
): Promise<ProcessedOutput> {
  const session = await runNeuralSegmentationSession(file, { model, onProgress });
  const blob = await renderSessionToBlob(
    session,
    session.baseAlpha,
    { chokePx: -1, featherPx: 1.2, decontaminate: 0.6 },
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
