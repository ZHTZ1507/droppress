/**
 * Pure Lanczos3 sharp image upscaler + subtle unsharp mask + auto-rename template formatter.
 * Zero DOM dependencies for fast unit testing and Worker execution.
 */

export type WatermarkCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

function sinc(x: number): number {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

export function lanczosWeight(x: number, a = 3): number {
  const ax = Math.abs(x);
  if (ax >= a) return 0;
  if (ax < 1e-6) return 1;
  return sinc(ax) * sinc(ax / a);
}

/**
 * Separable Lanczos-3 resampling for crisp 2× / 4× photo & graphic upscaling.
 */
export function resampleLanczos3(
  srcRgba: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
  a = 3
): Uint8ClampedArray {
  if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) {
    return new Uint8ClampedArray(0);
  }
  if (sw === dw && sh === dh) {
    return new Uint8ClampedArray(srcRgba);
  }

  const xScale = sw / dw;
  const yScale = sh / dh;
  const xFilterScale = Math.max(1, xScale);
  const yFilterScale = Math.max(1, yScale);
  const xSupport = a * xFilterScale;
  const ySupport = a * yFilterScale;

  // Horizontal pass: sw × sh -> dw × sh
  const temp = new Float32Array(dw * sh * 4);

  // Precompute X weights per destination column
  const xIndices: Int32Array[] = new Array(dw);
  const xWeights: Float32Array[] = new Array(dw);
  for (let dx = 0; dx < dw; dx++) {
    const center = (dx + 0.5) * xScale - 0.5;
    const start = Math.max(0, Math.floor(center - xSupport));
    const end = Math.min(sw - 1, Math.ceil(center + xSupport));
    const count = end - start + 1;
    const idxs = new Int32Array(count);
    const wts = new Float32Array(count);
    let wSum = 0;
    for (let i = 0; i < count; i++) {
      const sx = start + i;
      const w = lanczosWeight((sx - center) / xFilterScale, a);
      idxs[i] = sx;
      wts[i] = w;
      wSum += w;
    }
    if (wSum !== 0) {
      for (let i = 0; i < count; i++) wts[i] /= wSum;
    }
    xIndices[dx] = idxs;
    xWeights[dx] = wts;
  }

  for (let sy = 0; sy < sh; sy++) {
    const srcRow = sy * sw * 4;
    const tmpRow = sy * dw * 4;
    for (let dx = 0; dx < dw; dx++) {
      const idxs = xIndices[dx];
      const wts = xWeights[dx];
      let r = 0;
      let g = 0;
      let b = 0;
      let al = 0;
      for (let i = 0; i < idxs.length; i++) {
        const w = wts[i];
        const o = srcRow + idxs[i] * 4;
        r += srcRgba[o] * w;
        g += srcRgba[o + 1] * w;
        b += srcRgba[o + 2] * w;
        al += srcRgba[o + 3] * w;
      }
      const to = tmpRow + dx * 4;
      temp[to] = r;
      temp[to + 1] = g;
      temp[to + 2] = b;
      temp[to + 3] = al;
    }
  }

  // Vertical pass: dw × sh -> dw × dh
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let dy = 0; dy < dh; dy++) {
    const center = (dy + 0.5) * yScale - 0.5;
    const start = Math.max(0, Math.floor(center - ySupport));
    const end = Math.min(sh - 1, Math.ceil(center + ySupport));
    const count = end - start + 1;
    const wts = new Float32Array(count);
    let wSum = 0;
    for (let i = 0; i < count; i++) {
      const w = lanczosWeight((start + i - center) / yFilterScale, a);
      wts[i] = w;
      wSum += w;
    }
    if (wSum !== 0) {
      for (let i = 0; i < count; i++) wts[i] /= wSum;
    }

    const dstRow = dy * dw * 4;
    for (let dx = 0; dx < dw; dx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let al = 0;
      for (let i = 0; i < count; i++) {
        const sy = start + i;
        const w = wts[i];
        const to = (sy * dw + dx) * 4;
        r += temp[to] * w;
        g += temp[to + 1] * w;
        b += temp[to + 2] * w;
        al += temp[to + 3] * w;
      }
      const doff = dstRow + dx * 4;
      out[doff] = Math.max(0, Math.min(255, Math.round(r)));
      out[doff + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out[doff + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out[doff + 3] = Math.max(0, Math.min(255, Math.round(al)));
    }
  }

  return out;
}

/**
 * Applies a crisp 3×3 unsharp-mask pass over RGB channels while preserving alpha.
 */
export function applyUnsharpMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.35
): Uint8ClampedArray {
  const k = Math.max(0, Math.min(1.5, amount));
  if (k <= 0.01 || width < 3 || height < 3) {
    return new Uint8ClampedArray(rgba);
  }
  const out = new Uint8ClampedArray(rgba);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const top = idx - width * 4;
      const bot = idx + width * 4;
      for (let c = 0; c < 3; c++) {
        const center = rgba[idx + c];
        const blur = (rgba[top + c] + rgba[bot + c] + rgba[idx - 4 + c] + rgba[idx + 4 + c] + center * 4) / 8;
        const sharpened = center + (center - blur) * k * 2;
        out[idx + c] = Math.max(0, Math.min(255, Math.round(sharpened)));
      }
      out[idx + 3] = rgba[idx + 3];
    }
  }
  return out;
}

/**
 * Formats bulk auto-rename patterns such as `{name}-{index}` or `promo-{n}-{w}x{h}`.
 */
export function formatAutoRenameTemplate(
  originalName: string,
  pattern: string,
  index: number,
  newExt: string,
  dims?: { width?: number; height?: number }
): string {
  const trimmedPattern = pattern.trim();
  const dot = originalName.lastIndexOf('.');
  const baseName = (dot > 0 ? originalName.slice(0, dot) : originalName)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim() || 'image';
  const safeExt = newExt.replace(/^\.+/, '').toLowerCase() || 'webp';

  if (!trimmedPattern) {
    return `${baseName}.${safeExt}`;
  }

  const padded = String(index + 1).padStart(2, '0');
  const today = new Date().toISOString().slice(0, 10);
  const rendered = trimmedPattern
    .replace(/\{name\}/gi, baseName)
    .replace(/\{index\}/gi, padded)
    .replace(/\{n\}/gi, String(index + 1))
    .replace(/\{date\}/gi, today)
    .replace(/\{w\}/gi, String(dims?.width ?? ''))
    .replace(/\{h\}/gi, String(dims?.height ?? ''))
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim();

  const finalBase = rendered || baseName;
  return `${finalBase}.${safeExt}`;
}
