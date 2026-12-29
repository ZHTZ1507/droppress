/**
 * Pure, dependency-free 360° Symmetric Volumetric Inflation engine
 * (Monster-Mash / Teddy 3D algorithm) + exact O(N) Felzenszwalb-Huttenlocher
 * Euclidean Distance Transform + fast border-flood auto subject cutout.
 */

import { blurHeightfield, type MeshArrays } from './threeMeshBuilder';

export interface VolumetricOptions {
  inflation?: number; // max half-thickness of the inflated 3D volume (default 0.62)
  microDetail?: number; // subtle luminance relief layered onto dome (default 0.14)
  alphaThreshold?: number; // foreground alpha cutoff (default 110)
  smoothing?: number; // heightfield smoothing passes (default 2)
  invert?: boolean; // invert luminance micro-detail
  spanSize?: number; // max XY world extent (default 2.35)
}

/**
 * Checks whether an RGBA image already has meaningful alpha transparency
 * (e.g., a PNG logo or prior AI cutout).
 */
export function hasMeaningfulTransparency(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 200
): boolean {
  const total = width * height;
  if (total === 0) return false;
  let transparent = 0;
  for (let i = 0; i < total; i++) {
    if ((rgba[i * 4 + 3] ?? 255) < alphaThreshold) transparent++;
  }
  const ratio = transparent / total;
  return ratio > 0.03 && ratio < 0.985;
}

/**
 * Fast, offline border-flood-fill background remover (<10ms).
 * Samples the border colors and floods inward so outer studio/solid backgrounds
 * are erased cleanly while matching interior subject colors stay intact.
 */
export function autoCutoutBorderFlood(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 42
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  if (width <= 2 || height <= 2) return out;
  if (hasMeaningfulTransparency(rgba, width, height, 200)) return out;

  // Estimate dominant corner/border color (median-like average of 4 corners + edge midpoints)
  const samplePoints: [number, number][] = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const [sx, sy] of samplePoints) {
    const idx = (sy * width + sx) * 4;
    sumR += rgba[idx];
    sumG += rgba[idx + 1];
    sumB += rgba[idx + 2];
  }
  const bgR = sumR / samplePoints.length;
  const bgG = sumG / samplePoints.length;
  const bgB = sumB / samplePoints.length;

  const tolSq = tolerance * tolerance * 3;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBgLike = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    const dr = rgba[idx] - bgR;
    const dg = rgba[idx + 1] - bgG;
    const db = rgba[idx + 2] - bgB;
    return dr * dr + dg * dg + db * db <= tolSq;
  };

  const push = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    if (!isBgLike(x, y)) return;
    visited[p] = 1;
    queue[tail++] = p;
  };

  // Seed along all 4 borders
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    push(0, y);
    push(width - 1, y);
  }

  // BFS flood fill through matching border background
  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;
    out[p * 4 + 3] = 0;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  // Feather 1px boundary ring slightly so silhouettes never look harsh
  const alphaCopy = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) alphaCopy[i] = out[i * 4 + 3];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (alphaCopy[p] === 0) continue;
      let bgNeighbors = 0;
      if (alphaCopy[p - 1] === 0) bgNeighbors++;
      if (alphaCopy[p + 1] === 0) bgNeighbors++;
      if (alphaCopy[p - width] === 0) bgNeighbors++;
      if (alphaCopy[p + width] === 0) bgNeighbors++;
      if (bgNeighbors > 0) {
        out[p * 4 + 3] = Math.round(alphaCopy[p] * (bgNeighbors >= 3 ? 0.55 : 0.8));
      }
    }
  }

  return out;
}

/**
 * 1D squared Euclidean Distance Transform using lower envelope of parabolas
 * (Felzenszwalb & Huttenlocher, exact O(n)).
 */
function edt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;

  for (let q = 1; q < n; q++) {
    let s = 0;
    while (true) {
      const r = v[k];
      s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r);
      if (s <= z[k]) {
        k--;
      } else {
        break;
      }
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const diff = q - v[k];
    d[q] = diff * diff + f[v[k]];
  }
}

/**
 * Computes exact Euclidean distance from each foreground pixel (mask[i] === 1)
 * to the nearest background pixel (mask[i] === 0).
 */
export function computeEuclideanDistanceTransform(
  mask: Uint8Array,
  width: number,
  height: number
): Float32Array {
  const INF = 1e12;
  const grid = new Float32Array(width * height);
  // Distance to background: background pixels have cost 0, foreground pixels have INF
  for (let i = 0; i < width * height; i++) {
    grid[i] = mask[i] ? INF : 0;
  }

  // Also treat image edges as virtual background boundaries so subjects flush to edge still round off cleanly
  const maxDim = Math.max(width, height);
  const f = new Float32Array(maxDim);
  const d = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  // Transform columns
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
    edt1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
  }

  // Transform rows
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) f[x] = grid[rowOff + x];
    edt1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) grid[rowOff + x] = Math.sqrt(d[x]);
  }

  return grid;
}

/**
 * Generates a closed, watertight 360° Symmetric Volumetric Mesh (Monster-Mash / Teddy 3D).
 * - Isolates foreground pixels where alpha >= alphaThreshold (no flat rectangular slab!)
 * - Computes exact Euclidean Distance Transform from outer silhouette inward
 * - Inflates BOTH front (+Z) and symmetric back (-Z) smoothly along an elliptical pillow dome
 * - Adds subtle luminance micro-detail and stitches perimeter vertices at z = 0 for a rounded bevel seam
 */
export function buildVolumetricInflatedMeshArrays(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: VolumetricOptions = {}
): MeshArrays {
  const inflation = Math.max(0.12, options.inflation ?? 0.62);
  const microDetail = Math.max(0, options.microDetail ?? 0.14);
  const alphaThreshold = options.alphaThreshold ?? 100;
  const smoothing = Math.max(0, Math.min(4, Math.round(options.smoothing ?? 2)));
  const invert = options.invert ?? false;
  const span = options.spanSize ?? 2.35;

  // Build binary foreground mask (pad 1px virtual zero-border in EDT evaluation)
  const mask = new Uint8Array(width * height);
  let fgCount = 0;
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    const y = (i - x) / width;
    const onBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
    const isFg = !onBorder && (rgba[i * 4 + 3] ?? 0) >= alphaThreshold;
    mask[i] = isFg ? 1 : 0;
    if (isFg) fgCount++;
  }

  if (fgCount < 4) {
    // Fallback if entire frame was marked empty: treat inner ellipse as foreground
    mask.fill(0);
    const cx = width / 2;
    const cy = height / 2;
    const rx = Math.max(2, width * 0.44);
    const ry = Math.max(2, height * 0.44);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) mask[y * width + x] = 1;
      }
    }
  }

  // Exact Euclidean Distance Transform
  const dist = computeEuclideanDistanceTransform(mask, width, height);
  let maxDist = 1;
  for (let i = 0; i < dist.length; i++) {
    if (mask[i] && dist[i] > maxDist) maxDist = dist[i];
  }

  // Build organic pillow profile (sqrt spherical cap dome) + luminance micro-detail
  const rawZ = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    if (!mask[i]) {
      rawZ[i] = 0;
      continue;
    }
    // Smooth elliptical curve: rises steeply at seam (beveled edge), rounds smoothly across center
    const normD = Math.min(1, dist[i] / Math.max(1e-5, maxDist));
    // Blend spherical cap + soft cushion exponent for plush, lifelike 3D form
    const pillow = Math.pow(Math.max(0, 1 - Math.pow(1 - normD, 2)), 0.56);

    const idx = i * 4;
    const r = rgba[idx] / 255;
    const g = rgba[idx + 1] / 255;
    const b = rgba[idx + 2] / 255;
    let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (invert) lum = 1 - lum;
    const detailFade = Math.min(1, normD * 2.5);
    const detail = (lum - 0.35) * microDetail * detailFade;

    rawZ[i] = Math.max(0.015, pillow * inflation + detail);
  }

  // Smooth interior Z values while pinning silhouette boundary pixels cleanly at z = 0
  let zField = blurHeightfield(rawZ, width, height, smoothing);
  if (smoothing > 0) {
    zField = blurHeightfield(zField, width, height, Math.max(1, smoothing - 1));
  }
  for (let i = 0; i < width * height; i++) {
    if (!mask[i]) zField[i] = 0;
  }

  // Identify boundary pixels that touch a foreground cell so the seam closes tightly at z = 0
  const activeVert = new Uint8Array(width * height);
  const quadCells: [number, number][] = [];
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const i00 = y * width + x;
      const i10 = i00 + 1;
      const i01 = i00 + width;
      const i11 = i01 + 1;
      if (mask[i00] || mask[i10] || mask[i01] || mask[i11]) {
        quadCells.push([x, y]);
        activeVert[i00] = 1;
        activeVert[i10] = 1;
        activeVert[i01] = 1;
        activeVert[i11] = 1;
      }
    }
  }

  // Compute tight bounding box of active silhouette so the object auto-centers accurately
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!activeVert[y * width + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const boxW = Math.max(1, maxX - minX);
  const boxH = Math.max(1, maxY - minY);
  const aspect = boxW / boxH;
  const worldW = aspect >= 1 ? span : span * aspect;
  const worldH = aspect >= 1 ? span / aspect : span;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  // Map grid indices -> compact front & back vertex indices
  const frontMap = new Int32Array(width * height).fill(-1);
  const backMap = new Int32Array(width * height).fill(-1);
  const posList: number[] = [];
  const colList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  const getVert = (gx: number, gy: number, isFront: boolean): number => {
    const gIdx = gy * width + gx;
    const map = isFront ? frontMap : backMap;
    if (map[gIdx] >= 0) return map[gIdx];

    // On outer silhouette seam (!mask), force front & back to SHARE exact Z=0 vertex index!
    // This makes the mesh strictly watertight with smooth wrapped seam normals.
    if (!mask[gIdx] && frontMap[gIdx] >= 0) {
      backMap[gIdx] = frontMap[gIdx];
      return frontMap[gIdx];
    }

    const px = ((gx - centerX) / boxW) * worldW;
    const py = ((centerY - gy) / boxH) * worldH;
    const pz = mask[gIdx] ? (isFront ? zField[gIdx] : -zField[gIdx]) : 0;

    // Sample color from nearest opaque foreground neighbor if this is a seam vertex
    let sampleIdx = gIdx * 4;
    if (!mask[gIdx] && rgba[sampleIdx + 3] < alphaThreshold) {
      let bestR = 128;
      let bestG = 128;
      let bestB = 128;
      let found = false;
      for (let dy = -1; dy <= 1 && !found; dy++) {
        for (let dx = -1; dx <= 1 && !found; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height && mask[ny * width + nx]) {
            const ni = (ny * width + nx) * 4;
            bestR = rgba[ni];
            bestG = rgba[ni + 1];
            bestB = rgba[ni + 2];
            found = true;
          }
        }
      }
      colList.push(bestR / 255, bestG / 255, bestB / 255);
    } else {
      colList.push(rgba[sampleIdx] / 255, rgba[sampleIdx + 1] / 255, rgba[sampleIdx + 2] / 255);
    }

    const u = width > 1 ? gx / (width - 1) : 0.5;
    const v = height > 1 ? 1 - gy / (height - 1) : 0.5;
    const vIdx = posList.length / 3;
    posList.push(px, py, pz);
    uvList.push(u, v);
    map[gIdx] = vIdx;
    if (!mask[gIdx]) {
      frontMap[gIdx] = vIdx;
      backMap[gIdx] = vIdx;
    }
    return vIdx;
  };

  // Emit front (+Z CCW) and symmetrical back (-Z CCW) triangles
  for (const [x, y] of quadCells) {
    const f00 = getVert(x, y, true);
    const f01 = getVert(x, y + 1, true);
    const f11 = getVert(x + 1, y + 1, true);
    const f10 = getVert(x + 1, y, true);

    const b00 = getVert(x, y, false);
    const b01 = getVert(x, y + 1, false);
    const b11 = getVert(x + 1, y + 1, false);
    const b10 = getVert(x + 1, y, false);

    // Front shell (+Z facing camera)
    idxList.push(f00, f01, f10, f01, f11, f10);
    // Back shell (-Z facing rear, mirrored winding)
    idxList.push(b00, b10, b01, b01, b10, b11);
  }

  return {
    positions: new Float32Array(posList),
    colors: new Float32Array(colList),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList),
  };
}
