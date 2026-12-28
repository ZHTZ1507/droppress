import { swapExtension } from './format';
import type { ProcessedOutput } from './types';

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

/**
 * Free instant solid-color background eraser running 100% locally on Canvas pixel data.
 */
export async function eraseSolidColorBackground(
  file: File,
  options: { targetHex: string; tolerance: number; sampleCorners?: boolean }
): Promise<ProcessedOutput> {
  const started = performance.now();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Could not initialize canvas context.');
    ctx.drawImage(bitmap, 0, 0);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    let [tr, tg, tb] = hexToRgb(options.targetHex);
    if (options.sampleCorners) {
      // Sample top-left pixel when auto-detect is enabled
      tr = data[0];
      tg = data[1];
      tb = data[2];
    }

    const tol = Math.max(4, Math.min(180, options.tolerance));
    const feather = tol * 0.35;
    let clearedPixels = 0;

    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - tr;
      const dg = data[i + 1] - tg;
      const db = data[i + 2] - tb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist <= tol) {
        data[i + 3] = 0;
        clearedPixels++;
      } else if (dist < tol + feather) {
        const factor = (dist - tol) / feather;
        data[i + 3] = Math.round(data[i + 3] * factor);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('Failed to encode transparent PNG.');

    const pct = Math.round((clearedPixels / (canvas.width * canvas.height)) * 100);
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: swapExtension(file.name, 'png', '-nobg'),
      mimeType: 'image/png',
      size: blob.size,
      width: canvas.width,
      height: canvas.height,
      note: `Erased ~${pct}% matching solid background pixels locally.`,
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Pro client-side ONNX/WASM AI Background Removal loaded strictly on demand
 * via dynamic import() so initial app boot stays instantaneous.
 */
export async function removeBackgroundWithAI(
  file: File,
  onProgress?: (pct: number, label: string) => void
): Promise<ProcessedOutput> {
  const started = performance.now();
  onProgress?.(8, 'Loading local AI model runtime…');

  const mod = await import('@imgly/background-removal');
  const removeBackgroundFn = mod.removeBackground || mod.default;
  if (typeof removeBackgroundFn !== 'function') {
    throw new Error('Background removal runtime failed to initialize.');
  }

  onProgress?.(18, 'Running ONNX segmentation in browser…');
  const blob = await removeBackgroundFn(file, {
    output: { format: 'image/png', quality: 0.92 },
    progress: (key: string, current: number, total: number) => {
      if (total > 0) {
        const pct = Math.min(96, Math.round(15 + (current / total) * 80));
        const nice = key.includes('fetch') ? 'Caching local model assets…' : 'Removing background…';
        onProgress?.(pct, nice);
      }
    },
  });

  onProgress?.(100, 'Complete');
  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: swapExtension(file.name, 'png', '-cutout'),
    mimeType: 'image/png',
    size: blob.size,
    note: 'AI background removed 100% locally via WebAssembly/ONNX.',
    durationMs: Math.round(performance.now() - started),
  };
}
