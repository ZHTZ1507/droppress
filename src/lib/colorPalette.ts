export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
}

export function getContrastTextColor(hex: string): '#0F172A' | '#FFFFFF' {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#0F172A';
  const yiq = (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000;
  return yiq >= 150 ? '#0F172A' : '#FFFFFF';
}

interface ColorBucket {
  sumR: number;
  sumG: number;
  sumB: number;
  count: number;
  score: number;
}

export function extractDominantColors(
  rgbaData: Uint8ClampedArray,
  width: number,
  height: number,
  count = 6
): string[] {
  if (!rgbaData || rgbaData.length < 4 || width <= 0 || height <= 0) return [];

  const totalPixels = Math.floor(rgbaData.length / 4);
  const step = Math.max(1, Math.floor(totalPixels / 6000));
  const buckets = new Map<number, ColorBucket>();

  for (let i = 0; i < totalPixels; i += step) {
    const idx = i * 4;
    const a = rgbaData[idx + 3];
    if (a < 96) continue;

    const r = rgbaData[idx];
    const g = rgbaData[idx + 1];
    const b = rgbaData[idx + 2];

    const qr = r >> 4;
    const qg = g >> 4;
    const qb = b >> 4;
    const key = (qr << 8) | (qg << 4) | qb;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturationBoost = 1 + ((max - min) / 255) * 0.65;

    const existing = buckets.get(key);
    if (existing) {
      existing.sumR += r;
      existing.sumG += g;
      existing.sumB += b;
      existing.count += 1;
      existing.score += saturationBoost;
    } else {
      buckets.set(key, {
        sumR: r,
        sumG: g,
        sumB: b,
        count: 1,
        score: saturationBoost,
      });
    }
  }

  const sorted = Array.from(buckets.values())
    .map((b) => ({
      r: Math.round(b.sumR / b.count),
      g: Math.round(b.sumG / b.count),
      b: Math.round(b.sumB / b.count),
      score: b.score,
    }))
    .sort((a, b) => b.score - a.score);

  const selected: { r: number; g: number; b: number }[] = [];
  const minDistanceSq = 40 * 40;

  for (const candidate of sorted) {
    const tooClose = selected.some((picked) => {
      const dr = picked.r - candidate.r;
      const dg = picked.g - candidate.g;
      const db = picked.b - candidate.b;
      return dr * dr + dg * dg + db * db < minDistanceSq;
    });
    if (!tooClose) {
      selected.push(candidate);
      if (selected.length >= count) break;
    }
  }

  if (selected.length < count) {
    for (const candidate of sorted) {
      const hex = rgbToHex(candidate.r, candidate.g, candidate.b);
      if (!selected.some((s) => rgbToHex(s.r, s.g, s.b) === hex)) {
        selected.push(candidate);
        if (selected.length >= count) break;
      }
    }
  }

  return selected.map((c) => rgbToHex(c.r, c.g, c.b));
}

export function extractDominantColorsFromCanvas(canvas: HTMLCanvasElement, count = 6): string[] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return [];
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return extractDominantColors(data, canvas.width, canvas.height, count);
}

export function sampleCanvasPixelHex(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number
): string | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = Math.max(0, Math.min(canvas.width - 1, Math.floor(((clientX - rect.left) / rect.width) * canvas.width)));
  const y = Math.max(0, Math.min(canvas.height - 1, Math.floor(((clientY - rect.top) / rect.height) * canvas.height)));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const pixel = ctx.getImageData(x, y, 1, 1).data;
  return rgbToHex(pixel[0], pixel[1], pixel[2]);
}

export function supportsNativeEyeDropper(): boolean {
  return typeof window !== 'undefined' && 'EyeDropper' in window;
}

export async function pickColorWithEyeDropper(): Promise<string | null> {
  if (!supportsNativeEyeDropper()) return null;
  try {
    const EyeDropperCtor = (window as unknown as {
      EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> };
    }).EyeDropper;
    const dropper = new EyeDropperCtor();
    const res = await dropper.open();
    return res?.sRGBHex ? res.sRGBHex.toUpperCase() : null;
  } catch {
    return null;
  }
}
