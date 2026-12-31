import assert from 'node:assert/strict';
import test from 'node:test';
import {
  encodeMonoWavBytes,
  formatSrtTimestamp,
  formatTranscriptSrt,
  formatTranscriptTxt,
  resampleLinearTo16kHz,
  suggestToolActions,
} from './aiHubHelpers';
import { compositeMattePipeline, decontaminateEdges, guidedContrastSnap } from './alphaMatte';
import { hasSignificantTransparency, sampleDominantSubjectColor } from './emblem3d';
import { normalizeAndSmoothDepthMap } from './neuralDepth3d';
import { chaikinSmoothPoints } from './threeMeshBuilder';

test('suggestToolActions maps intent keywords to DropPress tool chips', () => {
  const chips = suggestToolActions('please remove background and convert photo to 3d', 'Open ');
  assert.ok(chips.some((c) => c.tool === 'media'));
  assert.ok(chips.some((c) => c.tool === 'studio3d'));
  assert.ok(chips.every((c) => c.label.startsWith('Open ')));

  const pdfChips = suggestToolActions('merge two pdf documents', 'Go: ');
  assert.ok(pdfChips.some((c) => c.tool === 'pdf'));
});

test('encodeMonoWavBytes writes valid RIFF/WAVE PCM 16-bit header', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const wav = encodeMonoWavBytes(samples, 16000);
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

  assert.equal(wav.byteLength, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 16000); // sample rate
  assert.equal(view.getUint16(34, true), 16); // bits per sample
  assert.equal(view.getInt16(44, true), 0);
  assert.ok(view.getInt16(46, true) > 15000);
  assert.ok(view.getInt16(48, true) < -15000);
});

test('SRT and TXT transcript formatters produce valid timestamps', () => {
  assert.equal(formatSrtTimestamp(0), '00:00:00,000');
  assert.equal(formatSrtTimestamp(65.432), '00:01:05,432');

  const segments = [
    { start: 0, end: 2.5, text: 'Hello world' },
    { start: 2.5, end: 5.0, text: 'Local offline AI' },
  ];
  const srt = formatTranscriptSrt(segments);
  assert.match(srt, /1\n00:00:00,000 --> 00:00:02,500\nHello world/);
  assert.match(srt, /2\n00:00:02,500 --> 00:00:05,000\nLocal offline AI/);

  const txtStamped = formatTranscriptTxt(segments, true);
  assert.match(txtStamped, /\[00:00\] Hello world/);
  const txtPlain = formatTranscriptTxt(segments, false);
  assert.equal(txtPlain, 'Hello world Local offline AI');
});

test('resampleLinearTo16kHz preserves endpoints and length ratio', () => {
  const src = new Float32Array(4800);
  for (let i = 0; i < src.length; i++) src[i] = i / (src.length - 1);
  const out = resampleLinearTo16kHz(src, 48000);
  assert.equal(out.length, 1600);
  assert.ok(Math.abs(out[0]) < 1e-4);
  assert.ok(Math.abs(out[out.length - 1] - 1) < 1e-3);
});

test('guidedContrastSnap sharpens transition alpha along high-contrast RGB edges', () => {
  const w = 8;
  const h = 8;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      const isBright = x >= 4;
      rgba[o] = isBright ? 255 : 0;
      rgba[o + 1] = isBright ? 255 : 0;
      rgba[o + 2] = isBright ? 255 : 0;
      rgba[o + 3] = 255;
      // Soft mid-transition right across the sharp luminance edge
      alpha[i] = x === 3 ? 90 : x === 4 ? 170 : isBright ? 255 : 0;
    }
  }
  const snapped = guidedContrastSnap(rgba, alpha, w, h, 0.85);
  assert.ok(snapped[4 * w + 3] < alpha[4 * w + 3], 'low side of edge should snap lower');
  assert.ok(snapped[4 * w + 4] > alpha[4 * w + 4], 'high side of edge should snap higher');
});

test('decontaminateEdges pulls halo pixel (10 < a < 245) toward opaque >= 245 interior color', () => {
  const w = 7;
  const h = 7;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      if (x <= 2) {
        // Solid cyan subject interior (alpha 255)
        rgba[o] = 10;
        rgba[o + 1] = 220;
        rgba[o + 2] = 240;
        rgba[o + 3] = 255;
        alpha[i] = 255;
      } else if (x === 3) {
        // White halo fringe pixel (alpha 80)
        rgba[o] = 255;
        rgba[o + 1] = 255;
        rgba[o + 2] = 255;
        rgba[o + 3] = 80;
        alpha[i] = 80;
      } else {
        alpha[i] = 0;
      }
    }
  }
  const out = decontaminateEdges(rgba, alpha, w, h, 1.0);
  const haloOff = (3 * w + 3) * 4;
  assert.ok(out[haloOff] < 180, 'red white-halo spill should be pulled strongly toward cyan');
  assert.ok(out[haloOff + 2] > 230);

  const piped = compositeMattePipeline(rgba, alpha, w, h, {
    chokePx: -1,
    featherPx: 1.2,
    decontaminate: 0.75,
  });
  assert.equal(piped.length, rgba.length);
});

test('sampleDominantSubjectColor and hasSignificantTransparency work on transparent emblems', () => {
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Top half transparent, bottom half vibrant magenta
  for (let y = 5; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 236;
      rgba[o + 1] = 72;
      rgba[o + 2] = 153;
      rgba[o + 3] = 255;
    }
  }
  assert.equal(hasSignificantTransparency(rgba, 128), true);
  const hex = sampleDominantSubjectColor(rgba, w, h, 128);
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  assert.equal(hex.toLowerCase(), '#ec4899');

  // Fully opaque rectangle should return false
  const opaque = new Uint8ClampedArray(w * h * 4);
  opaque.fill(255);
  assert.equal(hasSignificantTransparency(opaque, 128), false);
});

test('chaikinSmoothPoints doubles vertex count per pass for smooth rounded bevels', () => {
  const square: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const pass1 = chaikinSmoothPoints(square, 1);
  const pass2 = chaikinSmoothPoints(square, 2);
  assert.equal(pass1.length, 8);
  assert.equal(pass2.length, 16);
});

test('normalizeAndSmoothDepthMap removes sharp impulse spikes with 6px Gaussian smoothing', () => {
  const w = 17;
  const h = 17;
  const raw = new Float32Array(w * h).fill(0.2);
  // Single huge spike in center
  raw[8 * w + 8] = 1.0;
  const smooth = normalizeAndSmoothDepthMap(raw, w, h, w, h, 6);
  assert.ok(smooth[8 * w + 8] < 0.75, 'single-pixel spike must be strongly smoothed');
});
