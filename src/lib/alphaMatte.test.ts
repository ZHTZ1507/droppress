import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyBrushStroke,
  blurAlphaGaussian,
  compositeMattePipeline,
  computeInferenceDimensions,
  decontaminateEdges,
  erodeOrDilateAlpha,
  extractAlphaChannel,
  upscaleAlphaBilinear,
} from './alphaMatte.ts';

test('erodeOrDilateAlpha shrinks opaque mask on negative radius and expands on positive', () => {
  const w = 7;
  const h = 7;
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 2; y <= 4; y++) {
    for (let x = 2; x <= 4; x++) {
      alpha[y * w + x] = 255;
    }
  }

  const eroded = erodeOrDilateAlpha(alpha, w, h, -1);
  assert.equal(eroded[3 * w + 3], 255); // center survives
  assert.equal(eroded[2 * w + 2], 0); // corner eroded

  const dilated = erodeOrDilateAlpha(alpha, w, h, 1);
  assert.equal(dilated[1 * w + 1], 255); // expanded outward by 1
  assert.equal(dilated[0], 0);
});

test('blurAlphaGaussian softens hard binary edge into intermediate values', () => {
  const w = 9;
  const h = 5;
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 4; x < w; x++) alpha[y * w + x] = 255;
  }
  const blurred = blurAlphaGaussian(alpha, w, h, 2);
  const edgeVal = blurred[2 * w + 3];
  assert.ok(edgeVal > 0 && edgeVal < 255, `Expected feathered alpha, got ${edgeVal}`);
  assert.ok(blurred[2 * w + 8] > 200);
});

test('decontaminateEdges pulls clean foreground RGB into semi-transparent boundary', () => {
  const w = 3;
  const h = 1;
  // pixel 0: pure red solid foreground, pixel 1: green-contaminated halo (alpha 100), pixel 2: transparent
  const rgba = new Uint8ClampedArray([
    240, 20, 20, 255,
    10, 230, 10, 100,
    0, 255, 0, 0,
  ]);
  const alpha = extractAlphaChannel(rgba);
  const out = decontaminateEdges(rgba, alpha, w, h, 1);
  assert.ok(out[4] > rgba[4], 'Red channel should move toward foreground red');
  assert.ok(out[5] < rgba[5], 'Green spill should decrease');
  assert.equal(out[7], 100);
});

test('upscaleAlphaBilinear preserves endpoints and interpolates midpoint smoothly', () => {
  const src = new Uint8ClampedArray([0, 255, 0, 255]); // 2x2
  const dst = upscaleAlphaBilinear(src, 2, 2, 3, 3);
  assert.equal(dst[0], 0);
  assert.equal(dst[2], 255);
  assert.equal(dst[1], 128);
  assert.equal(dst[4], 128);
});

test('applyBrushStroke restores and erases circular dab accurately', () => {
  const w = 11;
  const h = 11;
  const alpha = new Uint8ClampedArray(w * h);
  applyBrushStroke(alpha, w, h, 5, 5, 3, 'restore', 1);
  assert.equal(alpha[5 * w + 5], 255);
  assert.equal(alpha[0], 0);

  applyBrushStroke(alpha, w, h, 5, 5, 2, 'erase', 1);
  assert.equal(alpha[5 * w + 5], 0);
});

test('compositeMattePipeline returns full RGBA buffer with refined alpha', () => {
  const w = 5;
  const h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 100;
    rgba[i * 4 + 1] = 150;
    rgba[i * 4 + 2] = 200;
    rgba[i * 4 + 3] = 255;
    alpha[i] = i === 12 ? 255 : 0;
  }
  const res = compositeMattePipeline(rgba, alpha, w, h, {
    chokePx: 1,
    featherPx: 1,
    decontaminate: 0.5,
  });
  assert.equal(res.length, w * h * 4);
  assert.ok(res[12 * 4 + 3] > 150);
  assert.ok(res[11 * 4 + 3] > 0);
});

test('computeInferenceDimensions caps large 4K inputs while preserving aspect ratio', () => {
  const small = computeInferenceDimensions(800, 600, 1280);
  assert.equal(small.downscaled, false);
  assert.equal(small.width, 800);

  const large = computeInferenceDimensions(3840, 2160, 1280);
  assert.equal(large.downscaled, true);
  assert.equal(large.width, 1280);
  assert.equal(large.height, 720);
});
