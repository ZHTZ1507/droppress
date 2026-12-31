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
  const r = Math.max(1, Math.min(16, Math.ceil(radius)));
  const sigma = Math.max(0.55, radius * 0.6);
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
  const r = Math.max(1, Math.min(16, Math.ceil(radius)));
  const kernel = buildGaussianKernel(radius);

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
 * Fast O(N) separable sliding-window box filter for guided matting.
 */
function boxFilterFloat(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(1, Math.min(12, Math.round(radius)));
  const horiz = new Float32Array(width * height);
  const out = new Float32Array(width * height);

  // Horizontal pass with prefix-sum sliding window
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    let sum = 0;
    let count = 0;
    const initEnd = Math.min(width - 1, r);
    for (let x = 0; x <= initEnd; x++) {
      sum += src[rowOff + x];
      count++;
    }
    for (let x = 0; x < width; x++) {
      if (x > 0) {
        const addX = x + r;
        if (addX < width) {
          sum += src[rowOff + addX];
          count++;
        }
        const remX = x - r - 1;
        if (remX >= 0) {
          sum -= src[rowOff + remX];
          count--;
        }
      }
      horiz[rowOff + x] = sum / Math.max(1, count);
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    let count = 0;
    const initEnd = Math.min(height - 1, r);
    for (let y = 0; y <= initEnd; y++) {
      sum += horiz[y * width + x];
      count++;
    }
    for (let y = 0; y < height; y++) {
      if (y > 0) {
        const addY = y + r;
        if (addY < height) {
          sum += horiz[addY * width + x];
          count++;
        }
        const remY = y - r - 1;
        if (remY >= 0) {
          sum -= horiz[remY * width + x];
          count--;
        }
      }
      out[y * width + x] = sum / Math.max(1, count);
    }
  }

  return out;
}

/**
 * Full-resolution Guided Matting edge refinement (He et al. guided filter):
 * Aligns upscaled soft neural alpha boundaries to crisp original RGB luminance edges
 * so fine hair, fur, and product edges snap cleanly onto true pixel contours.
 */
export function refineAlphaGuided(
  originalRgba: Uint8ClampedArray,
  softAlpha: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 3,
  eps = 0.0025
): Uint8ClampedArray {
  const n = width * height;
  if (n <= 0 || width <= 2 || height <= 2) {
    return new Uint8ClampedArray(softAlpha);
  }

  const I = new Float32Array(n);
  const p = new Float32Array(n);
  const II = new Float32Array(n);
  const Ip = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const lum = (0.2126 * originalRgba[o] + 0.7152 * originalRgba[o + 1] + 0.0722 * originalRgba[o + 2]) / 255;
    const pv = (softAlpha[i] ?? 0) / 255;
    I[i] = lum;
    p[i] = pv;
    II[i] = lum * lum;
    Ip[i] = lum * pv;
  }

  const meanI = boxFilterFloat(I, width, height, radius);
  const meanP = boxFilterFloat(p, width, height, radius);
  const meanII = boxFilterFloat(II, width, height, radius);
  const meanIp = boxFilterFloat(Ip, width, height, radius);

  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const covIp = meanIp[i] - meanI[i] * meanP[i];
    const varI = Math.max(0, meanII[i] - meanI[i] * meanI[i]);
    const ai = covIp / (varI + eps);
    a[i] = ai;
    b[i] = meanP[i] - ai * meanI[i];
  }

  const meanA = boxFilterFloat(a, width, height, radius);
  const meanB = boxFilterFloat(b, width, height, radius);

  const out = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) {
    const pv = p[i];
    const qv = Math.max(0, Math.min(1, meanA[i] * I[i] + meanB[i]));
    // Keep confident core foreground & deep background untouched; snap semi-transparent boundary
    const localTransition = 1 - Math.abs(meanP[i] * 2 - 1);
    const blend = Math.max(0, Math.min(1, localTransition * 1.4));
    const finalVal = pv * (1 - blend) + qv * blend;
    out[i] = Math.max(0, Math.min(255, Math.round(finalVal * 255)));
  }

  return out;
}

/**
 * Stage A — Guided Contrast Snap:
 * Sharpens soft neural probability transitions (15 < alpha < 240) specifically along
 * high-contrast RGB luminance edges so hair strands, logos, and product outlines lock
 * cleanly onto real pixel boundaries without turning flat soft shadows brittle.
 */
export function guidedContrastSnap(
  originalRgba: Uint8ClampedArray,
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.65
): Uint8ClampedArray {
  const n = width * height;
  const s = Math.max(0, Math.min(1, strength));
  if (n <= 0 || width <= 2 || height <= 2 || s <= 0.01) {
    return new Uint8ClampedArray(alpha);
  }

  const out = new Uint8ClampedArray(n);
  const lumAt = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
    const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
    const o = (cy * width + cx) * 4;
    return (
      (0.2126 * originalRgba[o] + 0.7152 * originalRgba[o + 1] + 0.0722 * originalRgba[o + 2]) / 255
    );
  };

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const i = rowOff + x;
      const a = alpha[i];
      if (a <= 15 || a >= 240) {
        out[i] = a;
        continue;
      }

      const gx = lumAt(x + 1, y) - lumAt(x - 1, y);
      const gy = lumAt(x, y + 1) - lumAt(x, y - 1);
      const grad = Math.min(1, Math.hypot(gx, gy) * 2.4);

      if (grad <= 0.08) {
        out[i] = a;
        continue;
      }

      // Smoothstep S-curve steepened proportional to local RGB edge contrast
      const t = a / 255;
      const snapped = t * t * (3 - 2 * t);
      const sharpened = snapped * snapped * (3 - 2 * snapped);
      const mix = s * grad;
      const finalVal = t * (1 - mix) + sharpened * mix;
      out[i] = Math.max(0, Math.min(255, Math.round(finalVal * 255)));
    }
  }

  return out;
}

/**
 * Computes the foreground subject bounding footprint for placing realistic 3D Ground Contact Shadows.
 */
export function computeForegroundFootprint(
  rgbaOrAlpha: Uint8ClampedArray,
  width: number,
  height: number,
  isSingleChannel = false,
  alphaThreshold = 36
): {
  hasSubject: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  footY: number;
  spanW: number;
} {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const i = rowOff + x;
      const a = isSingleChannel ? rgbaOrAlpha[i] : rgbaOrAlpha[i * 4 + 3];
      if (a >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      hasSubject: false,
      minX: 0,
      maxX: width - 1,
      minY: 0,
      maxY: height - 1,
      centerX: width / 2,
      footY: height * 0.85,
      spanW: width * 0.45,
    };
  }

  return {
    hasSubject: true,
    minX,
    maxX,
    minY,
    maxY,
    centerX: (minX + maxX) / 2,
    footY: maxY,
    spanW: Math.max(1, maxX - minX + 1),
  };
}

/**
 * Stage C — Color decontamination removes background spill/halo from semi-transparent edge pixels
 * (10 < alpha < 245) by sampling the nearest opaque interior pixels (alpha >= 245) within a 4px radius
 * (falling back to alpha >= 215 when no core >= 245 pixel lies inside the window).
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

  const searchRadius = 4;
  const primaryThreshold = 245;
  const fallbackThreshold = 215;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const p = rowOffset + x;
      const a = alpha[p];
      const o = p * 4;
      out[o + 3] = a;

      // Target semi-transparent edge pixels (10 < alpha < 245)
      if (a <= 10 || a >= 245) continue;

      let bestR = 0;
      let bestG = 0;
      let bestB = 0;
      let weightSum = 0;

      let fbR = 0;
      let fbG = 0;
      let fbB = 0;
      let fbWeight = 0;

      const y0 = Math.max(0, y - searchRadius);
      const y1 = Math.min(height - 1, y + searchRadius);
      const x0 = Math.max(0, x - searchRadius);
      const x1 = Math.min(width - 1, x + searchRadius);

      for (let yy = y0; yy <= y1; yy++) {
        const yyOff = yy * width;
        for (let xx = x0; xx <= x1; xx++) {
          const np = yyOff + xx;
          const na = alpha[np];
          if (na < fallbackThreshold) continue;
          const dx = xx - x;
          const dy = yy - y;
          const w = (na / 255) / (1 + dx * dx + dy * dy);
          const no = np * 4;
          if (na >= primaryThreshold) {
            bestR += rgba[no] * w;
            bestG += rgba[no + 1] * w;
            bestB += rgba[no + 2] * w;
            weightSum += w;
          } else {
            fbR += rgba[no] * w;
            fbG += rgba[no + 1] * w;
            fbB += rgba[no + 2] * w;
            fbWeight += w;
          }
        }
      }

      const usePrimary = weightSum > 0;
      const finalWeight = usePrimary ? weightSum : fbWeight;
      if (finalWeight > 0) {
        const fgR = (usePrimary ? bestR : fbR) / finalWeight;
        const fgG = (usePrimary ? bestG : fbG) / finalWeight;
        const fgB = (usePrimary ? bestB : fbB) / finalWeight;
        // Stronger pull on more transparent edge pixels
        const edgeMix = Math.min(1, s * (1 - a / 255) * 1.15);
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
 * Runs the complete 3-stage non-destructive refinement stack:
 * Stage A: Guided Contrast Snap -> Stage B: Choke (-5..+5) -> Feather -> Stage C: Color Spill Decontamination.
 */
export function compositeMattePipeline(
  originalRgba: Uint8ClampedArray,
  baseAlpha: Uint8ClampedArray,
  width: number,
  height: number,
  options: AlphaRefinementOptions
): Uint8ClampedArray {
  let refined = guidedContrastSnap(originalRgba, baseAlpha, width, height, 0.65);
  const clampedChoke = Math.max(-5, Math.min(5, Math.round(options.chokePx)));
  if (clampedChoke !== 0) {
    refined = erodeOrDilateAlpha(refined, width, height, clampedChoke);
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
