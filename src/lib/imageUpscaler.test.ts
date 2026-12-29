import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyUnsharpMask,
  formatAutoRenameTemplate,
  lanczosWeight,
  resampleLanczos3,
} from './imageUpscaler.ts';

test('lanczosWeight is 1 at origin and 0 outside support window', () => {
  assert.equal(lanczosWeight(0, 3), 1);
  assert.equal(lanczosWeight(3, 3), 0);
  assert.equal(lanczosWeight(-4.2, 3), 0);
});

test('resampleLanczos3 upscales 2x cleanly preserving constant field', () => {
  const sw = 4;
  const sh = 4;
  const src = new Uint8ClampedArray(sw * sh * 4);
  for (let i = 0; i < sw * sh; i++) {
    src[i * 4] = 80;
    src[i * 4 + 1] = 160;
    src[i * 4 + 2] = 220;
    src[i * 4 + 3] = 255;
  }
  const out = resampleLanczos3(src, sw, sh, 8, 8);
  assert.equal(out.length, 8 * 8 * 4);
  assert.ok(Math.abs(out[3 * 8 * 4 + 4] - 80) <= 2);
  assert.ok(Math.abs(out[3 * 8 * 4 + 5] - 160) <= 2);
  assert.equal(out[3 * 8 * 4 + 7], 255);
});

test('applyUnsharpMask sharpens high-contrast step edge', () => {
  const w = 5;
  const h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const val = x >= 2 ? 200 : 50;
      const o = (y * w + x) * 4;
      rgba[o] = val;
      rgba[o + 1] = val;
      rgba[o + 2] = val;
      rgba[o + 3] = 255;
    }
  }
  const out = applyUnsharpMask(rgba, w, h, 0.5);
  assert.ok(out[(2 * w + 2) * 4] > 200);
  assert.ok(out[(2 * w + 1) * 4] < 50);
});

test('formatAutoRenameTemplate expands tokens and sanitizes invalid characters', () => {
  const res = formatAutoRenameTemplate('my photo:01.JPG', '{name}-v{n}-{index}-{w}x{h}', 2, 'webp', {
    width: 1920,
    height: 1080,
  });
  assert.equal(res, 'my photo-01-v3-03-1920x1080.webp');
  assert.equal(formatAutoRenameTemplate('cat.png', '', 0, '.jpg'), 'cat.jpg');
});
