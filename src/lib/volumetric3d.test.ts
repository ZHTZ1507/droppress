import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoCutoutBorderFlood,
  buildVolumetricInflatedMeshArrays,
  computeEuclideanDistanceTransform,
  hasMeaningfulTransparency,
} from './volumetric3d';

test('hasMeaningfulTransparency detects cutouts vs solid photos', () => {
  const w = 10;
  const h = 10;
  const opaque = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) opaque[i * 4 + 3] = 255;
  assert.equal(hasMeaningfulTransparency(opaque, w, h), false);

  const cutout = new Uint8ClampedArray(opaque);
  for (let i = 0; i < 20; i++) cutout[i * 4 + 3] = 0;
  assert.equal(hasMeaningfulTransparency(cutout, w, h), true);
});

test('autoCutoutBorderFlood removes solid outer background while preserving center subject', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inSubject = x >= 5 && x <= 10 && y >= 5 && y <= 10;
      rgba[idx] = inSubject ? 230 : 250;
      rgba[idx + 1] = inSubject ? 40 : 250;
      rgba[idx + 2] = inSubject ? 90 : 250;
      rgba[idx + 3] = 255;
    }
  }
  const res = autoCutoutBorderFlood(rgba, w, h, 30);
  // Corner background erased
  assert.equal(res[3], 0);
  assert.equal(res[(15 * w + 15) * 4 + 3], 0);
  // Center red subject preserved
  assert.equal(res[(8 * w + 8) * 4 + 3], 255);
});

test('computeEuclideanDistanceTransform peaks at center of circular mask', () => {
  const w = 21;
  const h = 21;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - 10;
      const dy = y - 10;
      if (dx * dx + dy * dy <= 49) mask[y * w + x] = 1;
    }
  }
  const dist = computeEuclideanDistanceTransform(mask, w, h);
  assert.equal(dist[0], 0);
  assert.ok(dist[10 * w + 10] >= 7 && dist[10 * w + 10] <= 8.5, `Expected ~7-8, got ${dist[10 * w + 10]}`);
  assert.ok(dist[10 * w + 10] > dist[10 * w + 15]);
});

test('buildVolumetricInflatedMeshArrays produces symmetric +Z/-Z closed 360 mesh with zero outer rectangle', () => {
  const w = 32;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - 16;
      const dy = y - 16;
      if (dx * dx + dy * dy <= 100) {
        const idx = (y * w + x) * 4;
        rgba[idx] = 40;
        rgba[idx + 1] = 200;
        rgba[idx + 2] = 240;
        rgba[idx + 3] = 255;
      }
    }
  }
  const arrays = buildVolumetricInflatedMeshArrays(rgba, w, h, {
    inflation: 0.55,
    smoothing: 1,
    alphaThreshold: 120,
  });

  assert.ok(arrays.positions.length > 0);
  assert.ok(arrays.indices.length > 0);
  let minZ = Infinity;
  let maxZ = -Infinity;
  let zeroSeamCount = 0;
  for (let i = 0; i < arrays.positions.length; i += 3) {
    const z = arrays.positions[i + 2];
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    if (z === 0) zeroSeamCount++;
  }
  // Must inflate symmetrically in BOTH +Z and -Z directions and stitch at Z = 0
  assert.ok(maxZ > 0.35, `Expected positive +Z bulge, got ${maxZ}`);
  assert.ok(minZ < -0.35, `Expected symmetric -Z bulge, got ${minZ}`);
  assert.ok(Math.abs(maxZ + minZ) < 0.05, 'Front & back inflation must be symmetric');
  assert.ok(zeroSeamCount > 20, 'Expected watertight stitched seam vertices at z=0');
});
