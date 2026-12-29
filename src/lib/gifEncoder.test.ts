import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeAnimatedGif, lzwEncodeGif, quantizeRgbaToPalette } from './gifEncoder.ts';

test('quantizeRgbaToPalette maps pure colors to valid 0..255 indices', () => {
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 255,
    0, 255, 0, 255,
    0, 0, 255, 255,
    255, 255, 255, 255,
  ]);
  const indices = quantizeRgbaToPalette(rgba, 2, 2);
  assert.equal(indices.length, 4);
  for (const idx of indices) {
    assert.ok(idx >= 0 && idx < 256);
  }
});

test('lzwEncodeGif emits valid minCodeSize header and zero terminator', () => {
  const sample = new Uint8Array(100).fill(7);
  const packed = lzwEncodeGif(sample, 8);
  assert.equal(packed[0], 8);
  assert.equal(packed[packed.length - 1], 0);
  assert.ok(packed.length < sample.length);
});

test('encodeAnimatedGif produces valid GIF89a binary with trailer', () => {
  const frameA = new Uint8ClampedArray(4 * 4 * 4).fill(255);
  const frameB = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    frameB[i * 4] = 220;
    frameB[i * 4 + 1] = 40;
    frameB[i * 4 + 2] = 60;
    frameB[i * 4 + 3] = 255;
  }
  const gif = encodeAnimatedGif([
    { rgba: frameA, width: 4, height: 4, delayMs: 120 },
    { rgba: frameB, width: 4, height: 4, delayMs: 120 },
  ]);
  const header = String.fromCharCode(...gif.slice(0, 6));
  assert.equal(header, 'GIF89a');
  assert.equal(gif[gif.length - 1], 0x3b);
  assert.ok(gif.length > 780);
});
