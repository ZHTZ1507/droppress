/**
 * Pure, dependency-free geometry builders for DropPress 3D Studio:
 * - Separable box smoothing for noise-free sculpted reliefs
 * - Watertight closed-manifold Full-Color Relief Slab arrays (front + back + 4 walls)
 * - Alpha-Cutout Transparent Logo Extruder arrays (foreground-only solid badge)
 * - Voxel / Pixel-Art colored cube grid extraction
 * - Offline Marching-Squares contour + hole extraction for Canvas-to-3D extruded text
 * - Curved Arc cylindrical bend transform
 */

export type Image3DMode = 'emblem' | 'volumetric' | 'relief' | 'cutout' | 'voxel';

export type Text3DFontId = 'sans' | 'slab' | 'mono' | 'italic';
export type Text3DPresetId = 'two-tone' | 'neon' | 'gold' | 'arc';

export interface MeshArrays {
  positions: Float32Array;
  colors: Float32Array; // sRGB 0..1 per vertex
  uvs: Float32Array;
  indices: Uint32Array;
  uvBounds?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    gridW: number;
    gridH: number;
  };
}

export interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  r: number; // sRGB 0..1
  g: number;
  b: number;
  depth: number;
}

export interface Contour2D {
  outer: [number, number][];
  holes: [number, number][][];
}

export function blurHeightfield(
  heights: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(0, Math.min(6, Math.round(radius)));
  if (r === 0 || width <= 1 || height <= 1) return new Float32Array(heights);

  const tmp = new Float32Array(heights.length);
  const out = new Float32Array(heights.length);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width - 1, x + r);
      for (let kx = x0; kx <= x1; kx++) {
        sum += heights[rowOffset + kx];
        count++;
      }
      tmp[rowOffset + x] = sum / count;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let ky = y0; ky <= y1; ky++) {
        sum += tmp[ky * width + x];
        count++;
      }
      out[y * width + x] = sum / count;
    }
  }

  return out;
}

/**
 * Separable Gaussian heightfield blur for silky organic 3D surface sculpting
 * without high-frequency spikes or square box-filter artifacts.
 */
export function blurHeightfieldGaussian(
  heights: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(0, Math.min(8, Math.round(radius)));
  if (r === 0 || width <= 1 || height <= 1) return new Float32Array(heights);

  const sigma = Math.max(0.65, r * 0.55);
  const kSize = r * 2 + 1;
  const kernel = new Float32Array(kSize);
  let kSum = 0;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = w;
    kSum += w;
  }
  for (let i = 0; i < kSize; i++) kernel[i] /= kSum;

  const tmp = new Float32Array(heights.length);
  const out = new Float32Array(heights.length);

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i < 0 ? 0 : x + i >= width ? width - 1 : x + i;
        acc += heights[rowOff + xx] * kernel[i + r];
      }
      tmp[rowOff + x] = acc;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) {
        const yy = y + i < 0 ? 0 : y + i >= height ? height - 1 : y + i;
        acc += tmp[yy * width + x] * kernel[i + r];
      }
      out[y * width + x] = acc;
    }
  }

  return out;
}

/**
 * Generates a watertight, closed-manifold 3D Relief Slab:
 * - Sculpted front surface (oriented +Z, CCW triangles) with vertex colors + exact UVs
 * - Flat solid backplate (oriented -Z, CCW triangles) at z = -baseThickness
 * - 4 stitched perimeter side walls sealing top, bottom, left, and right edges
 */
export function buildReliefSlabArrays(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    depth?: number;
    baseThickness?: number;
    smoothing?: number;
    invert?: boolean;
    spanSize?: number;
  } = {}
): MeshArrays {
  const depth = options.depth ?? 0.55;
  const baseThickness = Math.max(0.06, options.baseThickness ?? 0.16);
  const smoothing = options.smoothing ?? 1;
  const invert = options.invert ?? false;
  const span = options.spanSize ?? 2.4;

  const aspect = width / Math.max(1, height);
  const planeW = aspect >= 1 ? span : span * aspect;
  const planeH = aspect >= 1 ? span / aspect : span;

  // Compute raw luminance heightfield (composite onto white so transparent pixels read cleanly)
  const rawHeights = new Float32Array(width * height);
  const rgbSrgb = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const a = (rgba[idx + 3] ?? 255) / 255;
    const r = (rgba[idx] ?? 0) / 255;
    const g = (rgba[idx + 1] ?? 0) / 255;
    const b = (rgba[idx + 2] ?? 0) / 255;
    // Blend transparent pixels slightly darker slate for clean edge contrast
    const cr = r * a + 0.08 * (1 - a);
    const cg = g * a + 0.1 * (1 - a);
    const cb = b * a + 0.14 * (1 - a);
    rgbSrgb[i * 3] = cr;
    rgbSrgb[i * 3 + 1] = cg;
    rgbSrgb[i * 3 + 2] = cb;

    let lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
    if (invert) lum = 1 - lum;
    rawHeights[i] = Math.max(0, Math.min(1, lum * Math.max(a, 0.05)));
  }

  const heights = blurHeightfield(rawHeights, width, height, smoothing);

  const vPerFace = width * height;
  // Extra perimeter vertices for crisp normal creases on side walls
  const totalVerts =
    vPerFace + // front face (0 .. vPerFace - 1)
    vPerFace + // back face (vPerFace .. 2*vPerFace - 1)
    width * 4 + // top wall (front+back) & bottom wall (front+back)
    height * 4; // left wall (front+back) & right wall (front+back)

  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  const halfW = planeW / 2;
  const halfH = planeH / 2;
  const backZ = -baseThickness;

  // Front & back grid vertices
  for (let y = 0; y < height; y++) {
    const v = height > 1 ? 1 - y / (height - 1) : 0.5;
    const py = halfH - (height > 1 ? (y / (height - 1)) * planeH : planeH * 0.5);
    for (let x = 0; x < width; x++) {
      const u = width > 1 ? x / (width - 1) : 0.5;
      const px = -halfW + (width > 1 ? (x / (width - 1)) * planeW : planeW * 0.5);
      const i = y * width + x;
      const pz = heights[i] * depth;

      const r = rgbSrgb[i * 3];
      const g = rgbSrgb[i * 3 + 1];
      const b = rgbSrgb[i * 3 + 2];

      // Front vertex
      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;

      // Back vertex (subtle darker satin backplate hue matching image edge)
      const bi = vPerFace + i;
      positions[bi * 3] = px;
      positions[bi * 3 + 1] = py;
      positions[bi * 3 + 2] = backZ;
      colors[bi * 3] = r * 0.45 + 0.06;
      colors[bi * 3 + 1] = g * 0.45 + 0.08;
      colors[bi * 3 + 2] = b * 0.45 + 0.12;
      uvs[bi * 2] = u;
      uvs[bi * 2 + 1] = v;
    }
  }

  const trisPerFace = (width - 1) * (height - 1) * 2;
  const trisPerWallH = (width - 1) * 2;
  const trisPerWallV = (height - 1) * 2;
  const indices = new Uint32Array((trisPerFace * 2 + trisPerWallH * 2 + trisPerWallV * 2) * 3);
  let ptr = 0;

  // Front face (+Z CCW): (x,y), (x,y+1), (x+1,y)
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const a = y * width + x;
      const b = (y + 1) * width + x;
      const c = (y + 1) * width + (x + 1);
      const d = y * width + (x + 1);
      indices[ptr++] = a;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  // Back face (-Z CCW looking from -Z)
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const a = vPerFace + y * width + x;
      const b = vPerFace + (y + 1) * width + x;
      const c = vPerFace + (y + 1) * width + (x + 1);
      const d = vPerFace + y * width + (x + 1);
      indices[ptr++] = a;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = c;
    }
  }

  // Dedicated vertices for crisp side wall normals
  let vCursor = vPerFace * 2;
  const pushVert = (srcIdx: number, zOverride?: number, darken = 0.85) => {
    const dst = vCursor++;
    positions[dst * 3] = positions[srcIdx * 3];
    positions[dst * 3 + 1] = positions[srcIdx * 3 + 1];
    positions[dst * 3 + 2] = zOverride ?? positions[srcIdx * 3 + 2];
    colors[dst * 3] = colors[srcIdx * 3] * darken;
    colors[dst * 3 + 1] = colors[srcIdx * 3 + 1] * darken;
    colors[dst * 3 + 2] = colors[srcIdx * 3 + 2] * darken;
    uvs[dst * 2] = uvs[srcIdx * 2];
    uvs[dst * 2 + 1] = uvs[srcIdx * 2 + 1];
    return dst;
  };

  // Top wall (y = 0, normal +Y)
  const topF: number[] = [];
  const topB: number[] = [];
  for (let x = 0; x < width; x++) {
    topF.push(pushVert(x));
    topB.push(pushVert(x, backZ, 0.52));
  }
  for (let x = 0; x < width - 1; x++) {
    indices[ptr++] = topF[x];
    indices[ptr++] = topF[x + 1];
    indices[ptr++] = topB[x];
    indices[ptr++] = topB[x];
    indices[ptr++] = topF[x + 1];
    indices[ptr++] = topB[x + 1];
  }

  // Bottom wall (y = height - 1, normal -Y)
  const botRow = (height - 1) * width;
  const botF: number[] = [];
  const botB: number[] = [];
  for (let x = 0; x < width; x++) {
    botF.push(pushVert(botRow + x));
    botB.push(pushVert(botRow + x, backZ, 0.52));
  }
  for (let x = 0; x < width - 1; x++) {
    indices[ptr++] = botF[x];
    indices[ptr++] = botB[x];
    indices[ptr++] = botF[x + 1];
    indices[ptr++] = botB[x];
    indices[ptr++] = botB[x + 1];
    indices[ptr++] = botF[x + 1];
  }

  // Left wall (x = 0, normal -X)
  const leftF: number[] = [];
  const leftB: number[] = [];
  for (let y = 0; y < height; y++) {
    leftF.push(pushVert(y * width));
    leftB.push(pushVert(y * width, backZ, 0.52));
  }
  for (let y = 0; y < height - 1; y++) {
    indices[ptr++] = leftF[y];
    indices[ptr++] = leftB[y];
    indices[ptr++] = leftF[y + 1];
    indices[ptr++] = leftB[y];
    indices[ptr++] = leftB[y + 1];
    indices[ptr++] = leftF[y + 1];
  }

  // Right wall (x = width - 1, normal +X)
  const rightF: number[] = [];
  const rightB: number[] = [];
  for (let y = 0; y < height; y++) {
    rightF.push(pushVert(y * width + (width - 1)));
    rightB.push(pushVert(y * width + (width - 1), backZ, 0.52));
  }
  for (let y = 0; y < height - 1; y++) {
    indices[ptr++] = rightF[y];
    indices[ptr++] = rightF[y + 1];
    indices[ptr++] = rightB[y];
    indices[ptr++] = rightB[y];
    indices[ptr++] = rightF[y + 1];
    indices[ptr++] = rightB[y + 1];
  }

  return { positions, colors, uvs, indices };
}

/**
 * Transparent Logo / Sticker Extruder:
 * Ignores pixels with alpha < alphaThreshold, generating ONLY the solid opaque silhouette
 * with crisp full-color front/back faces and watertight stitched outer perimeter walls.
 */
export function buildAlphaExtrudeArrays(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    depth?: number;
    alphaThreshold?: number;
    spanSize?: number;
    reliefStrength?: number;
    smoothing?: number;
    invert?: boolean;
  } = {}
): MeshArrays {
  const baseDepth = Math.max(0.08, options.depth ?? 0.34);
  const alphaThreshold = options.alphaThreshold ?? 128;
  const span = options.spanSize ?? 2.3;
  const reliefStrength = options.reliefStrength ?? 0.08;
  const invert = options.invert ?? false;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    return (rgba[(y * width + x) * 4 + 3] ?? 0) >= alphaThreshold;
  };

  // Optional slight luminance bump on front face of opaque logo pixels
  const rawLum = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    let l = (0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2]) / 255;
    if (invert) l = 1 - l;
    rawLum[i] = l;
  }
  const smoothLum = blurHeightfield(rawLum, width, height, options.smoothing ?? 1);

  const aspect = width / Math.max(1, height);
  const planeW = aspect >= 1 ? span : span * aspect;
  const planeH = aspect >= 1 ? span / aspect : span;
  const cellW = planeW / width;
  const cellH = planeH / height;
  const halfW = planeW / 2;
  const halfH = planeH / 2;
  const halfD = baseDepth / 2;

  const posList: number[] = [];
  const colList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    r: number,
    g: number,
    b: number,
    u0: number,
    v0: number,
    u1: number,
    v1: number
  ) => {
    const base = posList.length / 3;
    posList.push(...p0, ...p1, ...p2, ...p3);
    for (let k = 0; k < 4; k++) colList.push(r, g, b);
    uvList.push(u0, v0, u0, v1, u1, v1, u1, v0);
    idxList.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let y = 0; y < height; y++) {
    const y0 = halfH - y * cellH;
    const y1 = y0 - cellH;
    const v0 = 1 - y / height;
    const v1 = 1 - (y + 1) / height;

    for (let x = 0; x < width; x++) {
      if (!isOpaque(x, y)) continue;
      const i = y * width + x;
      const idx = i * 4;
      const r = rgba[idx] / 255;
      const g = rgba[idx + 1] / 255;
      const b = rgba[idx + 2] / 255;

      const x0 = -halfW + x * cellW;
      const x1 = x0 + cellW;
      const u0 = x / width;
      const u1 = (x + 1) / width;

      const zFront = halfD + smoothLum[i] * reliefStrength;
      const zBack = -halfD;

      // Front face (+Z)
      pushQuad([x0, y0, zFront], [x0, y1, zFront], [x1, y1, zFront], [x1, y0, zFront], r, g, b, u0, v0, u1, v1);

      // Back face (-Z)
      pushQuad(
        [x1, y0, zBack],
        [x1, y1, zBack],
        [x0, y1, zBack],
        [x0, y0, zBack],
        r * 0.85,
        g * 0.85,
        b * 0.85,
        u1,
        v0,
        u0,
        v1
      );

      // Exposed side walls (only on outer contour or hole edges!)
      const sr = r * 0.72;
      const sg = g * 0.72;
      const sb = b * 0.72;

      if (!isOpaque(x, y - 1)) {
        // Top (+Y)
        pushQuad([x0, y0, zBack], [x0, y0, zFront], [x1, y0, zFront], [x1, y0, zBack], sr, sg, sb, u0, v0, u1, v0);
      }
      if (!isOpaque(x, y + 1)) {
        // Bottom (-Y)
        pushQuad([x0, y1, zFront], [x0, y1, zBack], [x1, y1, zBack], [x1, y1, zFront], sr, sg, sb, u0, v1, u1, v1);
      }
      if (!isOpaque(x - 1, y)) {
        // Left (-X)
        pushQuad([x0, y0, zBack], [x0, y1, zBack], [x0, y1, zFront], [x0, y0, zFront], sr, sg, sb, u0, v0, u0, v1);
      }
      if (!isOpaque(x + 1, y)) {
        // Right (+X)
        pushQuad([x1, y0, zFront], [x1, y1, zFront], [x1, y1, zBack], [x1, y0, zBack], sr, sg, sb, u1, v0, u1, v1);
      }
    }
  }

  return {
    positions: new Float32Array(posList),
    colors: new Float32Array(colList),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList),
  };
}

/**
 * Generates per-voxel position, color, and luminance-based block depth arrays
 * for the 3D Voxel / Pixel Art Block Builder.
 */
export function buildVoxelGridData(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    depth?: number;
    alphaThreshold?: number;
    spanSize?: number;
    invert?: boolean;
    reliefStrength?: number;
  } = {}
): { voxels: VoxelBlock[]; cellSize: number } {
  const baseDepth = Math.max(0.08, options.depth ?? 0.25);
  const alphaThreshold = options.alphaThreshold ?? 128;
  const span = options.spanSize ?? 2.3;
  const invert = options.invert ?? false;
  const reliefStrength = options.reliefStrength ?? 0.35;

  const maxDim = Math.max(width, height, 1);
  const cellSize = span / maxDim;
  const halfW = (width * cellSize) / 2;
  const halfH = (height * cellSize) / 2;

  const voxels: VoxelBlock[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3] ?? 255;
      if (a < alphaThreshold) continue;
      const r = rgba[idx] / 255;
      const g = rgba[idx + 1] / 255;
      const b = rgba[idx + 2] / 255;
      let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (invert) lum = 1 - lum;
      const d = baseDepth + lum * reliefStrength;

      voxels.push({
        x: -halfW + (x + 0.5) * cellSize,
        y: halfH - (y + 0.5) * cellSize,
        z: d / 2,
        r,
        g,
        b,
        depth: d,
      });
    }
  }
  return { voxels, cellSize };
}

/**
 * Signed polygon area via shoelace formula (positive = CCW, negative = CW).
 */
export function polygonSignedArea(pts: [number, number][]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

/**
 * Ray-casting point-in-polygon check used to nest hollow letter holes (O, A, B, D, etc.).
 */
export function pointInPolygon(px: number, py: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersects =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Smooths staircase pixel-edge contours with Chaikin corner cutting,
 * keeping sharp letter silhouettes crisp while eliminating jagged stair steps.
 */
function smoothClosedLoop(pts: [number, number][], iterations = 1): [number, number][] {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 4) break;
    const next: [number, number][] = [];
    for (let i = 0; i < cur.length; i++) {
      const p0 = cur[i];
      const p1 = cur[(i + 1) % cur.length];
      next.push([p0[0] * 0.75 + p1[0] * 0.25, p0[1] * 0.75 + p1[1] * 0.25]);
      next.push([p0[0] * 0.25 + p1[0] * 0.75, p0[1] * 0.25 + p1[1] * 0.75]);
    }
    cur = next;
  }
  return cur;
}

/**
 * Chaikin corner-cutting smoother for closed 2D polygon contours.
 */
export function chaikinSmoothPoints(
  pts: [number, number][],
  iterations = 2
): [number, number][] {
  return smoothClosedLoop(pts, iterations);
}

/**
 * Douglas-Peucker simplification for closed polygons so extruded geometry stays fast & smooth.
 */
function simplifyOpenPolyline(pts: [number, number][], epsilon: number): [number, number][] {
  if (pts.length <= 2) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let maxDist = 0;
  let splitIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    let t = 0;
    if (lenSq > 1e-12) t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const projX = ax + t * dx;
    const projY = ay + t * dy;
    const dist = Math.hypot(px - projX, py - projY);
    if (dist > maxDist) {
      maxDist = dist;
      splitIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyOpenPolyline(pts.slice(0, splitIdx + 1), epsilon);
    const right = simplifyOpenPolyline(pts.slice(splitIdx), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[pts.length - 1]];
}

function simplifyClosedLoop(pts: [number, number][], epsilon: number): [number, number][] {
  if (pts.length < 6) return pts;
  const half = Math.floor(pts.length / 2);
  const a = simplifyOpenPolyline(pts.slice(0, half + 1), epsilon);
  const b = simplifyOpenPolyline(pts.slice(half).concat([pts[0]]), epsilon);
  const merged = a.slice(0, -1).concat(b.slice(0, -1));
  return merged.length >= 3 ? merged : pts;
}

/**
 * Extracts crisp closed vector glyph loops + nested holes directly from a binary alpha mask
 * using Marching Squares edge chaining — 100% offline with ZERO external font files required.
 */
export function extractGlyphContoursFromMask(
  mask: Uint8Array,
  width: number,
  height: number,
  options: {
    scale?: number;
    simplifyEpsilon?: number;
    smoothIterations?: number;
    minArea?: number;
  } = {}
): Contour2D[] {
  const scale = options.scale ?? 0.012;
  const eps = options.simplifyEpsilon ?? 0.55;
  const smoothIt = options.smoothIterations ?? 1;
  const minArea = options.minArea ?? 18;

  const sample = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return mask[y * width + x] ? 1 : 0;
  };

  // Quantize edge endpoints on 2x integer grid to eliminate floating-point seam gaps
  const keyOf = (x2: number, y2: number) => `${x2},${y2}`;
  const outEdges = new Map<string, [number, number][]>();

  const addSeg = (ax: number, ay: number, bx: number, by: number) => {
    const a2x = Math.round(ax * 2);
    const a2y = Math.round(ay * 2);
    const b2x = Math.round(bx * 2);
    const b2y = Math.round(by * 2);
    if (a2x === b2x && a2y === b2y) return;
    const k = keyOf(a2x, a2y);
    const arr = outEdges.get(k);
    if (arr) arr.push([b2x, b2y]);
    else outEdges.set(k, [[b2x, b2y]]);
  };

  // Marching squares CCW boundary orientation (keeps solid inside on the LEFT of each directed edge)
  for (let y = -1; y < height; y++) {
    for (let x = -1; x < width; x++) {
      const tl = sample(x, y);
      const tr = sample(x + 1, y);
      const br = sample(x + 1, y + 1);
      const bl = sample(x, y + 1);
      const code = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (code === 0 || code === 15) continue;

      // Edge midpoints in pixel coords (y downward here; flipped to +Y up at output)
      const T: [number, number] = [x + 0.5, y];
      const R: [number, number] = [x + 1, y + 0.5];
      const B: [number, number] = [x + 0.5, y + 1];
      const L: [number, number] = [x, y + 0.5];

      switch (code) {
        case 1: addSeg(B[0], B[1], L[0], L[1]); break;
        case 2: addSeg(R[0], R[1], B[0], B[1]); break;
        case 3: addSeg(R[0], R[1], L[0], L[1]); break;
        case 4: addSeg(T[0], T[1], R[0], R[1]); break;
        case 5:
          addSeg(T[0], T[1], L[0], L[1]);
          addSeg(B[0], B[1], R[0], R[1]);
          break;
        case 6: addSeg(T[0], T[1], B[0], B[1]); break;
        case 7: addSeg(T[0], T[1], L[0], L[1]); break;
        case 8: addSeg(L[0], L[1], T[0], T[1]); break;
        case 9: addSeg(B[0], B[1], T[0], T[1]); break;
        case 10:
          addSeg(L[0], L[1], B[0], B[1]);
          addSeg(R[0], R[1], T[0], T[1]);
          break;
        case 11: addSeg(R[0], R[1], T[0], T[1]); break;
        case 12: addSeg(L[0], L[1], R[0], R[1]); break;
        case 13: addSeg(B[0], B[1], R[0], R[1]); break;
        case 14: addSeg(L[0], L[1], B[0], B[1]); break;
      }
    }
  }

  // Chain directed segments into closed loops
  const loops: [number, number][][] = [];
  for (const [startKey] of outEdges) {
    while ((outEdges.get(startKey)?.length ?? 0) > 0) {
      const [sx, sy] = startKey.split(',').map(Number);
      const pts: [number, number][] = [[sx / 2, sy / 2]];
      let curKey = startKey;
      let guard = 0;
      while (guard++ < 100000) {
        const nextArr = outEdges.get(curKey);
        if (!nextArr || nextArr.length === 0) break;
        const [nx, ny] = nextArr.pop()!;
        const nk = keyOf(nx, ny);
        if (nk === startKey) break;
        pts.push([nx / 2, ny / 2]);
        curKey = nk;
      }
      if (pts.length >= 6) {
        const area = Math.abs(polygonSignedArea(pts));
        if (area >= minArea) {
          loops.push(pts);
        }
      }
    }
  }

  // Convert to world XY (+Y up), simplify & smooth
  const cx = width / 2;
  const cy = height / 2;
  const processed = loops.map((raw) => {
    const simplified = simplifyClosedLoop(raw, eps);
    const smoothed = smoothClosedLoop(simplified, smoothIt);
    const world: [number, number][] = smoothed.map(([x, y]) => [
      (x - cx) * scale,
      (cy - y) * scale,
    ]);
    const signedArea = polygonSignedArea(world);
    return { world, absArea: Math.abs(signedArea) };
  });

  // Sort largest -> smallest so outer rings always precede nested holes
  processed.sort((a, b) => b.absArea - a.absArea);

  const depthOf = new Array<number>(processed.length).fill(0);
  const parentOf = new Array<number>(processed.length).fill(-1);

  for (let i = 0; i < processed.length; i++) {
    const testPt = processed[i].world[0];
    let bestParent = -1;
    let bestArea = Infinity;
    for (let j = 0; j < i; j++) {
      if (processed[j].absArea < bestArea && pointInPolygon(testPt[0], testPt[1], processed[j].world)) {
        bestParent = j;
        bestArea = processed[j].absArea;
      }
    }
    if (bestParent >= 0) {
      parentOf[i] = bestParent;
      depthOf[i] = depthOf[bestParent] + 1;
    }
  }

  // Even depth (0, 2, 4...) = solid outer shapes; odd depth (1, 3...) = inner holes of their parent
  const contourMap = new Map<number, Contour2D>();
  for (let i = 0; i < processed.length; i++) {
    if (depthOf[i] % 2 === 0) {
      // Ensure CCW outer winding
      const poly = processed[i].world;
      if (polygonSignedArea(poly) < 0) poly.reverse();
      contourMap.set(i, { outer: poly, holes: [] });
    }
  }
  for (let i = 0; i < processed.length; i++) {
    if (depthOf[i] % 2 === 1) {
      const parentContour = contourMap.get(parentOf[i]);
      if (parentContour) {
        // Ensure CW hole winding for Three.js Shape.holes
        const hole = processed[i].world;
        if (polygonSignedArea(hole) > 0) hole.reverse();
        parentContour.holes.push(hole);
      }
    }
  }

  return Array.from(contourMap.values());
}

/**
 * Bends flat extruded 3D text coordinates symmetrically along a cylindrical vertical arc
 * (preserving local Z thickness along the radial outward normal).
 */
export function applyCurvedArcToPositions(
  positions: Float32Array,
  arcRadius = 2.6
): void {
  const rBase = Math.max(0.8, arcRadius);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const z = positions[i + 2];
    const theta = x / rBase;
    const r = rBase + z;
    positions[i] = Math.sin(theta) * r;
    positions[i + 2] = Math.cos(theta) * r - rBase;
  }
}

export function getFontCssForText3D(fontId: Text3DFontId, sizePx: number): string {
  switch (fontId) {
    case 'slab':
      return `900 ${sizePx}px Georgia, "Times New Roman", serif`;
    case 'mono':
      return `800 ${sizePx}px ui-monospace, SFMono-Regular, Menlo, Monaco, monospace`;
    case 'italic':
      return `italic 900 ${sizePx}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    case 'sans':
    default:
      return `900 ${sizePx}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  }
}
