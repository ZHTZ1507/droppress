import { getExtensionForMime, swapExtension } from './format';
import { convertImageFileToIco } from './icoEncoder';
import type { ImageOutputFormat, ImageSettings, ProcessedOutput } from './types';

let cachedAvifSupport: boolean | null = null;

export async function supportsImageFormat(mime: ImageOutputFormat): Promise<boolean> {
  if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp' || mime === 'image/x-icon') {
    return true;
  }
  if (mime === 'image/avif' && cachedAvifSupport !== null) {
    return cachedAvifSupport;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(0, 0, 4, 4);
    }
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), mime, 0.7);
      } catch {
        resolve(null);
      }
    });
    const ok = Boolean(blob && blob.type === mime);
    if (mime === 'image/avif') cachedAvifSupport = ok;
    return ok;
  } catch {
    if (mime === 'image/avif') cachedAvifSupport = false;
    return false;
  }
}

async function decodeImage(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function' && file.type !== 'image/svg+xml') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            `This browser could not decode "${file.name}". Try converting HEIC/TIFF files to PNG or JPEG first.`
          )
        );
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function encodeFromSource(
  source: ImageBitmap | HTMLImageElement,
  targetW: number,
  targetH: number,
  mime: ImageOutputFormat,
  quality01: number
): Promise<Blob> {
  // Use OffscreenCanvas when available for smooth non-blocking rendering
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const offscreen = new OffscreenCanvas(targetW, targetH);
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#0b0d10';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, 0, 0, targetW, targetH);
        const blob = await offscreen.convertToBlob({
          type: mime,
          quality: mime === 'image/png' ? undefined : quality01,
        });
        if (blob && blob.size > 0) return blob;
      }
    } catch {
      // Fall back cleanly to HTMLCanvasElement
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetW, targetH);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      (b) => resolve(b),
      mime,
      mime === 'image/png' ? undefined : quality01
    );
  });

  if (!blob) {
    throw new Error('Canvas encoding failed — image may exceed browser memory limits.');
  }
  return blob;
}

export async function probeImageDimensions(file: File): Promise<{ width?: number; height?: number }> {
  try {
    const decoded = await decodeImage(file);
    const info = { width: decoded.width, height: decoded.height };
    decoded.cleanup();
    return info;
  } catch {
    return {};
  }
}

export async function processImageFile(
  file: File,
  settings: ImageSettings,
  onProgress?: (pct: number) => void
): Promise<ProcessedOutput> {
  const started = performance.now();
  onProgress?.(10);

  let effectiveFormat: ImageOutputFormat = settings.format;
  let usedFallbackFormat: string | undefined;

  if (effectiveFormat === 'image/x-icon') {
    onProgress?.(40);
    const icoSize = settings.maxDimension > 0 && settings.maxDimension <= 256 ? settings.maxDimension : 128;
    const icoBlob = await convertImageFileToIco(file, icoSize);
    onProgress?.(100);
    return {
      blob: icoBlob,
      url: URL.createObjectURL(icoBlob),
      filename: swapExtension(file.name, 'ico'),
      mimeType: 'image/x-icon',
      size: icoBlob.size,
      width: icoSize,
      height: icoSize,
      note: `Exported ${icoSize}×${icoSize} Windows/Favicon .ico locally.`,
      durationMs: Math.round(performance.now() - started),
    };
  }

  if (effectiveFormat === 'image/avif') {
    const ok = await supportsImageFormat('image/avif');
    if (!ok) {
      effectiveFormat = 'image/webp';
      usedFallbackFormat = 'AVIF encoding is not supported by this browser — exported as WebP instead.';
    }
  }

  const decoded = await decodeImage(file);
  try {
    onProgress?.(35);

    const maxEdge = settings.maxDimension > 0 ? settings.maxDimension : Infinity;
    const longest = Math.max(decoded.width, decoded.height);
    let scale = longest > maxEdge ? maxEdge / longest : 1;
    let outW = Math.max(1, Math.round(decoded.width * scale));
    let outH = Math.max(1, Math.round(decoded.height * scale));

    const targetBytes =
      settings.targetSizeMb && settings.targetSizeMb > 0
        ? Math.round(settings.targetSizeMb * 1024 * 1024)
        : null;

    let finalBlob: Blob;
    const baseQuality = Math.min(1, Math.max(0.1, settings.quality / 100));

    if (targetBytes && effectiveFormat !== 'image/png') {
      // First attempt at configured quality
      finalBlob = await encodeFromSource(decoded.source, outW, outH, effectiveFormat, baseQuality);
      onProgress?.(60);

      // Binary search quality down if larger than targetBytes
      if (finalBlob.size > targetBytes) {
        let low = 0.14;
        let high = baseQuality;
        let bestBlob = finalBlob;
        for (let step = 0; step < 5; step++) {
          const mid = (low + high) / 2;
          const candidate = await encodeFromSource(decoded.source, outW, outH, effectiveFormat, mid);
          if (candidate.size <= targetBytes) {
            bestBlob = candidate;
            low = mid;
          } else {
            bestBlob = candidate;
            high = mid;
          }
        }
        finalBlob = bestBlob;
      }

      // Still over target? Gently downscale up to 2 passes
      let resizeTries = 0;
      while (finalBlob.size > targetBytes && resizeTries < 2 && outW > 640 && outH > 640) {
        scale *= 0.78;
        outW = Math.max(1, Math.round(decoded.width * scale));
        outH = Math.max(1, Math.round(decoded.height * scale));
        finalBlob = await encodeFromSource(decoded.source, outW, outH, effectiveFormat, 0.72);
        resizeTries++;
      }
    } else {
      finalBlob = await encodeFromSource(decoded.source, outW, outH, effectiveFormat, baseQuality);
    }

    onProgress?.(92);

    const ext = getExtensionForMime(effectiveFormat);
    const filename = swapExtension(file.name, ext);
    const url = URL.createObjectURL(finalBlob);

    const notes: string[] = [];
    if (usedFallbackFormat) notes.push(usedFallbackFormat);
    if (settings.stripMetadata) {
      notes.push('EXIF, GPS, and embedded metadata stripped via clean canvas re-encode.');
    }
    if (file.type === 'image/gif') {
      notes.push('Static frame extracted from GIF. Use Video mode for animated shrinking.');
    }

    onProgress?.(100);
    return {
      blob: finalBlob,
      url,
      filename,
      mimeType: effectiveFormat,
      size: finalBlob.size,
      width: outW,
      height: outH,
      note: notes.length ? notes.join(' ') : undefined,
      usedFallbackFormat,
      strippedMetadata: settings.stripMetadata,
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    decoded.cleanup();
  }
}
