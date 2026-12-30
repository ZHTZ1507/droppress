import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LIGHTING_PRESETS,
  MATERIAL_PRESETS,
  PRIMITIVE_OPTIONS,
  computeAutoFitScale,
  formatCountCompact,
  get3DFileExtension,
  is3DModelFile,
  replaceFileExt,
  sampleHeightfieldFromRgba,
} from './threeStudio.ts';

test('get3DFileExtension and is3DModelFile detect supported 3D formats', () => {
  assert.equal(get3DFileExtension('helmet.glb'), 'glb');
  assert.equal(get3DFileExtension('SCENE.GLTF'), 'gltf');
  assert.equal(get3DFileExtension('bracket.obj'), 'obj');
  assert.equal(get3DFileExtension('mini.stl'), 'stl');
  assert.equal(get3DFileExtension('photo.png'), null);
  assert.equal(is3DModelFile({ name: 'model.bin', type: 'model/gltf-binary' }), true);
  assert.equal(is3DModelFile({ name: 'clip.mp4', type: 'video/mp4' }), false);
});

test('defines all 3 studio lighting presets, 6 material presets, and 6 primitives', () => {
  assert.deepEqual(Object.keys(LIGHTING_PRESETS), [
    'obsidian-rim',
    'daylight-softbox',
    'cyber-neon',
  ]);
  assert.deepEqual(Object.keys(MATERIAL_PRESETS), [
    'original',
    'brushed-gold',
    'liquid-chrome',
    'frosted-glass',
    'cyber-neon',
    'clay',
  ]);
  assert.equal(LIGHTING_PRESETS['daylight-softbox'].isLight, true);
  assert.equal(LIGHTING_PRESETS['obsidian-rim'].isLight, false);
  assert.equal(PRIMITIVE_OPTIONS.length, 6);
});

test('computeAutoFitScale normalizes large and tiny meshes cleanly', () => {
  assert.equal(computeAutoFitScale(22, 11, 5, 2.2), 0.1);
  assert.equal(computeAutoFitScale(0.22, 0.1, 0.1, 2.2), 10);
});

test('sampleHeightfieldFromRgba computes luminance and respects alpha/invert', () => {
  // [white opaque, black opaque, white transparent, mid green opaque]
  const rgba = new Uint8ClampedArray([
    255, 255, 255, 255,
    0, 0, 0, 255,
    255, 255, 255, 0,
    0, 255, 0, 255,
  ]);
  const h = sampleHeightfieldFromRgba(rgba, 2, 2, false);
  assert.equal(h.length, 4);
  assert.ok(h[0] > 0.99);
  assert.equal(h[1], 0);
  assert.equal(h[2], 0);
  assert.ok(Math.abs(h[3] - 0.7152) < 0.01);

  const inverted = sampleHeightfieldFromRgba(rgba, 2, 2, true);
  assert.equal(inverted[0], 0);
  assert.ok(inverted[1] > 0.99);
});

test('formatCountCompact and replaceFileExt format cleanly', () => {
  assert.equal(formatCountCompact(420), '420');
  assert.equal(formatCountCompact(12500), '12.5k');
  assert.equal(formatCountCompact(2340000), '2.34M');
  assert.equal(replaceFileExt('robot.obj', 'glb'), 'robot.glb');
  assert.equal(replaceFileExt('noext', '.stl'), 'noext.stl');
});
