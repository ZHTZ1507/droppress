import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCurvedArcToPositions,
  blurHeightfield,
  buildAlphaExtrudeArrays,
  buildReliefSlabArrays,
  buildVoxelGridData,
  extractGlyphContoursFromMask,
  pointInPolygon,
  polygonSignedArea,
} from './threeMeshBuilder.ts';

test('blurHeightfield smooths sharp spikes while preserving flat values', () => {
  const flat = new Float32Array(25).fill(0.6);
  const flatBlurred = blurHeightfield(flat, 5, 5, 2);
  assert.ok(Math.abs(flatBlurred[12] - 0.6) < 1e-6);

  const spike = new Float32Array(25).fill(0);
  spike[12] = 1;
  const smoothed = blurHeightfield(spike, 5, 5, 1);
  assert.ok(smoothed[12] < 0.25 && smoothed[12] > 0.05);
  assert.ok(smoothed[11] > 0);
});

test('buildReliefSlabArrays creates closed watertight manifold with front, back, and 4 side walls', () => {
  const w = 6;
  const h = 4;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = i % 2 === 0 ? 255 : 40;
    rgba[i * 4 + 1] = 180;
    rgba[i * 4 + 2] = 240;
    rgba[i * 4 + 3] = 255;
  }

  const res = buildReliefSlabArrays(rgba, w, h, {
    depth: 0.6,
    baseThickness: 0.2,
    smoothing: 1,
  });

  const vCount = res.positions.length / 3;
  assert.equal(res.colors.length, res.positions.length);
  assert.equal(res.uvs.length, vCount * 2);

  // Expected triangles: 2 faces + 2 horizontal walls + 2 vertical walls
  const expectedTris = (w - 1) * (h - 1) * 4 + (w - 1) * 4 + (h - 1) * 4;
  assert.equal(res.indices.length, expectedTris * 3);

  // Every index must be valid
  for (let i = 0; i < res.indices.length; i++) {
    assert.ok(res.indices[i] < vCount, `index ${res.indices[i]} out of bounds (${vCount})`);
  }

  // Check backplate lies strictly at z = -0.2
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 2; i < res.positions.length; i += 3) {
    if (res.positions[i] < minZ) minZ = res.positions[i];
    if (res.positions[i] > maxZ) maxZ = res.positions[i];
  }
  assert.ok(Math.abs(minZ - -0.2) < 1e-5);
  assert.ok(maxZ > 0.1);
});

test('buildAlphaExtrudeArrays ignores transparent pixels and extrudes opaque shapes only', () => {
  const w = 4;
  const h = 4;
  const rgba = new Uint8ClampedArray(w * h * 4); // all alpha = 0
  // Paint a single opaque 2x2 center block in vibrant cyan
  for (const [x, y] of [
    [1, 1],
    [2, 1],
    [1, 2],
    [2, 2],
  ]) {
    const idx = (y * w + x) * 4;
    rgba[idx] = 6;
    rgba[idx + 1] = 182;
    rgba[idx + 2] = 212;
    rgba[idx + 3] = 255;
  }

  const res = buildAlphaExtrudeArrays(rgba, w, h, { depth: 0.3, alphaThreshold: 128 });
  // 4 opaque cells -> 4 front + 4 back + 8 exposed outer perimeter side walls = 16 quads = 32 tris
  assert.equal(res.indices.length, 16 * 6);
  // Ensure vivid cyan color is preserved on front vertices
  assert.ok(Math.abs(res.colors[1] - 182 / 255) < 0.01);
  assert.ok(Math.abs(res.colors[2] - 212 / 255) < 0.01);
});

test('buildVoxelGridData skips transparent pixels and preserves block colors', () => {
  const w = 3;
  const h = 2;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Cell (0,0) red opaque
  rgba[0] = 255;
  rgba[1] = 0;
  rgba[2] = 0;
  rgba[3] = 255;
  // Cell (2,1) transparent -> must be skipped
  rgba[5 * 4 + 3] = 50;
  // Cell (1,1) white opaque (taller depth due to luminance)
  const wIdx = 4 * 4;
  rgba[wIdx] = 255;
  rgba[wIdx + 1] = 255;
  rgba[wIdx + 2] = 255;
  rgba[wIdx + 3] = 255;

  const { voxels, cellSize } = buildVoxelGridData(rgba, w, h, {
    depth: 0.2,
    reliefStrength: 0.4,
    alphaThreshold: 128,
  });

  assert.equal(voxels.length, 2);
  assert.ok(cellSize > 0);
  assert.equal(voxels[0].r, 1);
  assert.equal(voxels[0].g, 0);
  assert.ok(voxels[1].depth > voxels[0].depth);
});

test('extractGlyphContoursFromMask extracts outer ring AND nested hole for hollow O mask', () => {
  const w = 48;
  const h = 48;
  const mask = new Uint8Array(w * h);
  const cx = 24;
  const cy = 24;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= 18 && dist >= 9) {
        mask[y * w + x] = 1;
      }
    }
  }

  const contours = extractGlyphContoursFromMask(mask, w, h, {
    scale: 0.05,
    simplifyEpsilon: 0.4,
    smoothIterations: 1,
    minArea: 12,
  });

  assert.equal(contours.length, 1);
  assert.ok(contours[0].outer.length >= 6);
  assert.equal(contours[0].holes.length, 1);
  assert.ok(contours[0].holes[0].length >= 6);
  // Outer must be CCW (+area) and hole must be CW (-area)
  assert.ok(polygonSignedArea(contours[0].outer) > 0);
  assert.ok(polygonSignedArea(contours[0].holes[0]) < 0);
  assert.equal(pointInPolygon(0, 0, contours[0].outer), true);
  assert.equal(pointInPolygon(0, 0, contours[0].holes[0]), true);
});

test('applyCurvedArcToPositions bends flat coordinates smoothly along circular arc', () => {
  const pos = new Float32Array([-1.2, 0, 0, 0, 0, 0, 1.2, 0, 0]);
  applyCurvedArcToPositions(pos, 2.4);
  // Center remains at origin
  assert.ok(Math.abs(pos[3]) < 1e-6 && Math.abs(pos[5]) < 1e-6);
  // Symmetric endpoints curve backward in Z
  assert.ok(Math.abs(pos[0] + pos[6]) < 1e-5);
  assert.ok(pos[2] < -0.1 && Math.abs(pos[2] - pos[8]) < 1e-5);
});
