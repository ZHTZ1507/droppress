import assert from 'node:assert/strict';
import test from 'node:test';
import { compositeMattePipeline } from './alphaMatte';
import { normalizeAndSmoothDepthMap } from './neuralDepth3d';
import { buildLocalAiPrompt, chunkTextForLocalAi } from './neuralTextAi';
import { buildVolumetricInflatedMeshArrays } from './volumetric3d';

test('normalizeAndSmoothDepthMap resamples, normalizes [0..1], and smooths spikes', () => {
  const srcW = 6;
  const srcH = 6;
  const raw = new Float32Array(srcW * srcH);
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      raw[y * srcW + x] = x < 3 ? 10 : 100;
    }
  }
  // Single outlier spike
  raw[1 * srcW + 1] = 10000;

  const smoothed = normalizeAndSmoothDepthMap(raw, srcW, srcH, 12, 12, 2);
  assert.equal(smoothed.length, 144);
  for (let i = 0; i < smoothed.length; i++) {
    assert.ok(smoothed[i] >= 0 && smoothed[i] <= 1, `depth out of [0,1]: ${smoothed[i]}`);
  }
  // Right side should remain higher than left side overall
  assert.ok(smoothed[6 * 12 + 10] > smoothed[6 * 12 + 2]);
});

test('buildVolumetricInflatedMeshArrays uses depthMap to sculpt front/back symmetrically and excludes alpha < 128', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const flatDepth = new Float32Array(w * h).fill(0.1);
  const highDepth = new Float32Array(w * h).fill(0.95);

  // Foreground disk with transparent corners (alpha = 0)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const o = (y * w + x) * 4;
      if (dx * dx + dy * dy <= 25) {
        rgba[o] = 40;
        rgba[o + 1] = 190;
        rgba[o + 2] = 240;
        rgba[o + 3] = 255;
      } else {
        rgba[o + 3] = 0;
      }
    }
  }

  const lowMesh = buildVolumetricInflatedMeshArrays(rgba, w, h, {
    alphaThreshold: 128,
    inflation: 0.8,
    depthMap: flatDepth,
    smoothing: 1,
  });
  const highMesh = buildVolumetricInflatedMeshArrays(rgba, w, h, {
    alphaThreshold: 128,
    inflation: 0.8,
    depthMap: highDepth,
    smoothing: 1,
  });

  const maxAbsZ = (arr: Float32Array) => {
    let m = 0;
    for (let i = 2; i < arr.length; i += 3) {
      m = Math.max(m, Math.abs(arr[i]));
    }
    return m;
  };
  assert.ok(maxAbsZ(highMesh.positions) > maxAbsZ(lowMesh.positions) * 1.4);

  // Ensure both +Z front and -Z back exist symmetrically
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 2; i < highMesh.positions.length; i += 3) {
    minZ = Math.min(minZ, highMesh.positions[i]);
    maxZ = Math.max(maxZ, highMesh.positions[i]);
  }
  assert.ok(minZ < -0.1 && maxZ > 0.1);
  assert.ok(Math.abs(maxZ + minZ) < 1e-4, `mesh should be symmetric in Z: min=${minZ}, max=${maxZ}`);
});

test('chunkTextForLocalAi and buildLocalAiPrompt split long drafts safely', () => {
  const longText = Array.from({ length: 40 }, (_, i) => `Sentence number ${i + 1} is concise and clear.`).join(' ');
  const chunks = chunkTextForLocalAi(longText, 300);
  assert.ok(chunks.length >= 4);
  for (const ch of chunks) {
    assert.ok(ch.length <= 300);
  }
  assert.equal(chunkTextForLocalAi('   ').length, 0);
  assert.match(buildLocalAiPrompt('Hello world.', 'summarize'), /Summarize/i);
  assert.match(buildLocalAiPrompt('teh quick fox', 'polish'), /Fix spelling, grammar/i);
});

test('compositeMattePipeline applies 1px inward choke and 1.2px fractional feather cleanly', () => {
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 2; y <= 7; y++) {
    for (let x = 2; x <= 7; x++) {
      const i = y * w + x;
      alpha[i] = 255;
      rgba[i * 4] = 30;
      rgba[i * 4 + 1] = 160;
      rgba[i * 4 + 2] = 220;
      rgba[i * 4 + 3] = 255;
    }
  }
  const out = compositeMattePipeline(rgba, alpha, w, h, {
    chokePx: -1,
    featherPx: 1.2,
    decontaminate: 0.6,
  });
  // Core interior stays mostly opaque
  assert.ok(out[(5 * w + 5) * 4 + 3] > 200);
  // Eroded outer edge (x=2, y=5) should be significantly attenuated compared to core
  assert.ok(out[(5 * w + 2) * 4 + 3] < out[(5 * w + 5) * 4 + 3]);
});
