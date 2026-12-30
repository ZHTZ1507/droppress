import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rgbToHex,
  hexToRgb,
  getContrastTextColor,
  extractDominantColors,
} from './colorPalette.ts';

test('rgbToHex and hexToRgb round-trip accurately', () => {
  assert.equal(rgbToHex(15, 23, 42), '#0F172A');
  assert.equal(rgbToHex(300, -5, 128), '#FF0080');
  assert.deepEqual(hexToRgb('#0f172a'), { r: 15, g: 23, b: 42 });
  assert.deepEqual(hexToRgb('#abc'), { r: 170, g: 187, b: 204 });
  assert.equal(hexToRgb('invalid'), null);
});

test('getContrastTextColor chooses dark or white foreground appropriately', () => {
  assert.equal(getContrastTextColor('#FFFFFF'), '#0F172A');
  assert.equal(getContrastTextColor('#0F172A'), '#FFFFFF');
});

test('extractDominantColors extracts distinct colors and ignores transparent pixels', () => {
  const width = 4;
  const height = 2;
  const data = new Uint8ClampedArray(width * height * 4);
  const pixels: [number, number, number, number][] = [
    [239, 68, 68, 255],   // red
    [239, 68, 68, 255],   // red
    [34, 197, 94, 255],   // green
    [59, 130, 246, 255],  // blue
    [245, 158, 11, 255],  // amber
    [168, 85, 247, 255],  // purple
    [20, 184, 166, 255],  // teal
    [0, 0, 0, 0],         // transparent ignored
  ];
  pixels.forEach(([r, g, b, a], i) => {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = a;
  });

  const palette = extractDominantColors(data, width, height, 6);
  assert.equal(palette.length, 6);
  assert.equal(palette[0], '#EF4444');
  assert.ok(!palette.includes('#000000'));
});
