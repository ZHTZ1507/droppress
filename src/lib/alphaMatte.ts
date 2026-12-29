/**
 * Pure alpha-matte post-processing & brush refinement math.
 * Zero DOM dependencies so every stage is fast, deterministic, and unit-testable.
 */

export interface AlphaRefinementOptions {
  /** Edge shrink/expand (choke) in pixels: -5 (erode) to +5 (dilate). */
  chokePx: number;
  /** Separable Gaussian edge feather radius in pixels: 0 to 12. */
  featherPx: number;
  /** Foreground color decontamination strength: 0 to 1. */
  decontaminate: number;
}

/**
 * Computes morphological erosion (negative radius) or dilation (positive radius)
 * on a single-channel 0..255 alpha mask using a separable square kernel.
 */
export function erodeOrDilateAlpha(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  const r = Math.max(-8, Math.min(8, Math.round(radius)));
  if (r === 0 || width <= 0 || height <= 0) {
    return new Uint8ClampedArray(alpha);
  }
  const isErode = r < 0;
  const k = Math.abs(r);

  const horiz = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const start = Math.max(0, x - k);
      const end = Math.min(width - 1, x + k);
      let extreme = isErode ? 255 : 0;
      for (let xx = start; xx <= end; xx++) {
        const val = alpha[rowOffset + xx];
        if (isErode) {
          if (val < extreme) extreme = val;
        } else if (val > extreme) {
          extreme = val;
        }
      }
      horiz[rowOffset + x] = extreme;
    }
  }

  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const start = Math.max(0, y - k);
    const end = Math.min(height - 1, y + k);
    for (let x = 0; x < width; x++) {
      let extreme = isErode ? 255 : 0;
      for (let yy = start; yy <= end; yy++) {
        const val = horiz[yy * width + x];
        if (isErode) {
          if (val < extreme) extreme = val;
        } else if (val > extreme) {
          extreme = val;
        }
      }
      out[y * width + x] = extreme;
    }
  }

  return out;
}

function buildGaussianKernel(radius: number): Float32Array {
  const r = Math.max(1, Math.min(16, Math.round(radius)));
  const sigma = Math.max(0.6, r * 0.45);
  const size = r * 2 + 1;
  const kernel = new Float32Array(size);
  let sum = 0;
  const denom = 2 * sigma * sigma;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / denom);
    kernel[i + r] = w;
    sum += w;
  }
  for (let i = 0; i < size; i++) {
    kernel[i] /= sum;
  }
  return kernel;
}

/**
 * Separable Gaussian blur applied exclusively to the alpha channel for silky hair/edge feathering.
 */
export function blurAlphaGaussian(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  if (radius <= 0.1 || width <= 0 || height <= 0) {
    return new Uint8ClampedArray(alpha);
  }
  const r = Math.max(1, Math.min(16, Math.round(radius)));
  const kernel = buildGaussianKernel(r);

  const horiz = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i < 0 ? 0 : x + i >= width ? width - 1 : x + i;
        acc += alpha[rowOffset + xx] * kernel[i + r];
      }
      horiz[rowOffset + x] = acc;
    }
  }

  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) {
        const yy = y + i < 0 ? 0 : y + i >= height ? height - 1 : y + i;
        acc += horiz[yy * width + x] * kernel[i + r];
      }
      out[y * width + x] = Math.max(0, Math.min(255, Math.round(acc)));
    }
  }
  return out;
}

/**
 * Color decontamination removes background spill/halo from semi-transparent edge pixels
 * by pulling nearby confident foreground RGB values (alpha >= 220) outward into boundary pixels.
 */
export function decontaminateEdges(
  rgba: Uint8ClampedArray,
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const s = Math.max(0, Math.min(1, strength));
  if (s <= 0.01 || width <= 0 || height <= 0) {
    for (let i = 0; i < alpha.length; i++) {
      out[i * 4 + 3] = alpha[i];
    }
    return out;
  }

  const searchRadius = 3;
  const solidThreshold = 215;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const p = rowOffset + x;
      const a = alpha[p];
      const o = p * 4;
      out[o + 3] = a;

      // Only bleed-correct semi-transparent edge zone
      if (a <= 2 || a >= solidThreshold) continue;

      let bestR = 0;
      let bestG = 0;
      let bestB = 0;
      let weightSum = 0;

      const y0 = Math.max(0, y - searchRadius);
      const y1 = Math.min(height - 1, y + searchRadius);
      const x0 = Math.max(0, x - searchRadius);
      const x1 = Math.min(width - 1, x + searchRadius);

      for (let yy = y0; yy <= y1; yy++) {
        const yyOff = yy * width;
        for (let xx = x0; xx <= x1; xx++) {
          const np = yyOff + xx;
          const na = alpha[np];
          if (na < solidThreshold) continue;
          const dx = xx - x;
          const dy = yy - y;
          const w = 1 / (1 + dx * dx + dy * dy);
          const no = np * 4;
          bestR += rgba[no] * w;
          bestG += rgba[no + 1] * w;
          bestB += rgba[no + 2] * w;
          weightSum += w;
        }
      }

      if (weightSum > 0) {
        const fgR = bestR / weightSum;
        const fgG = bestG / weightSum;
        const fgB = bestB / weightSum;
        // Stronger pull on more transparent edge pixels
        const edgeMix = s * (1 - a / 255);
        out[o] = Math.round(rgba[o] * (1 - edgeMix) + fgR * edgeMix);
        out[o + 1] = Math.round(rgba[o + 1] * (1 - edgeMix) + fgG * edgeMix);
        out[o + 2] = Math.round(rgba[o + 2] * (1 - edgeMix) + fgB * edgeMix);
      }
    }
  }

  return out;
}

/**
 * Bilinearly upscales a single-channel alpha matte from inference resolution (sw × sh)
 * back to full original image resolution (dw × dh) so 4K subjects stay sharp 4K.
 */
export function upscaleAlphaBilinear(
  srcAlpha: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Uint8ClampedArray {
  if (sw === dw && sh === dh) {
    return new Uint8ClampedArray(srcAlpha);
  }
  const out = new Uint8ClampedArray(dw * dh);
  if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return out;

  const xRatio = sw > 1 ? (sw - 1) / Math.max(1, dw - 1) : 0;
  const yRatio = sh > 1 ? (sh - 1) / Math.max(1, dh - 1) : 0;

  for (let y = 0; y < dh; y++) {
    const sy = y * yRatio;
    const y0 = Math.floor(sy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = sy - y0;
    const invFy = 1 - fy;
    const row0 = y0 * sw;
    const row1 = y1 * sw;
    const dRow = y * dw;

    for (let x = 0; x < dw; x++) {
      const sx = x * xRatio;
      const x0 = Math.floor(sx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = sx - x0;
      const invFx = 1 - fx;

      const v00 = srcAlpha[row0 + x0];
      const v10 = srcAlpha[row0 + x1];
      const v01 = srcAlpha[row1 + x0];
      const v11 = srcAlpha[row1 + x1];

      const top = v00 * invFx + v10 * fx;
      const bot = v01 * invFx + v11 * fx;
      out[dRow + x] = Math.max(0, Math.min(255, Math.round(top * invFy + bot * fy)));
    }
  }
  return out;
}

/**
 * Paints a circular restore or erase brush dab directly into an alpha mask.
 * `hardness` ranges from 0 (fully feathered) to 1 (crisp edge).
 */
export function applyBrushStroke(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  mode: 'restore' | 'erase',
  hardness = 0.65
): void {
  const r = Math.max(1, radius);
  const h = Math.max(0, Math.min(1, hardness));
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(height - 1, Math.ceil(cy + r));
  const inner = r * h;
  const rSq = r * r;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const rowOff = y * width;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const distSq = dx * dx + dy * dy;
      if (distSq > rSq) continue;

      const dist = Math.sqrt(distSq);
      let strength = 1;
      if (dist > inner && r > inner) {
        const t = (dist - inner) / (r - inner);
        // Smoothstep falloff
        strength = 1 - t * t * (3 - 2 * t);
      }

      const idx = rowOff + x;
      if (mode === 'restore') {
        const target = Math.round(255 * strength);
        alpha[idx] = Math.max(alpha[idx], target);
      } else {
        alpha[idx] = Math.round(alpha[idx] * (1 - strength));
      }
    }
  }
}

/**
 * Runs the complete non-destructive refinement stack (choke -> feather -> color decontamination)
 * over the original full-res RGB buffer and current alpha mask.
 */
export function compositeMattePipeline(
  originalRgba: Uint8ClampedArray,
  baseAlpha: Uint8ClampedArray,
  width: number,
  height: number,
  options: AlphaRefinementOptions
): Uint8ClampedArray {
  let refined = baseAlpha;
  if (Math.round(options.chokePx) !== 0) {
    refined = erodeOrDilateAlpha(refined, width, height, options.chokePx);
  }
  if (options.featherPx > 0.1) {
    refined = blurAlphaGaussian(refined, width, height, options.featherPx);
  }
  return decontaminateEdges(originalRgba, refined, width, height, options.decontaminate);
}

/**
 * Extracts a single-channel alpha array from an RGBA buffer.
 */
export function extractAlphaChannel(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const len = Math.floor(rgba.length / 4);
  const alpha = new Uint8ClampedArray(len);
  for (let i = 0; i < len; i++) {
    alpha[i] = rgba[i * 4 + 3];
  }
  return alpha;
}

/**
 * Computes optimal inference bounding dimensions so neural segmentation stays fast
 * while preserving full-resolution subject detail after alpha matte upscaling.
 */
export function computeInferenceDimensions(
  srcWidth: number,
  srcHeight: number,
  maxSide = 1280
): { width: number; height: number; downscaled: boolean } {
  const longest = Math.max(srcWidth, srcHeight);
  if (longest <= maxSide || maxSide <= 0) {
    return { width: srcWidth, height: srcHeight, downscaled: false };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
    downscaled: true,
  };
}
