import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ERROR_SHARDS,
  ORBIT_RING_VERTICES,
  PRISM_EDGES,
  PRISM_FACES,
  PRISM_VERTICES,
  PROMO_DURATION_PRESETS,
  PROMO_DURATION_SEC,
  PROMO_HEIGHT,
  PROMO_SCENES,
  PROMO_WIDTH,
  SOURCE_VIDEO_MB,
  STAR_PARTICLES,
  TARGET_VIDEO_MB,
  buildOrbitRingVertices,
  clamp01,
  computeCameraShake,
  computeVideoShrinkState,
  createErrorShards,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  formatClock,
  pickPromoRecorderMime,
  projectPrismVertex,
  resolvePromoScene,
} from './promoTimeline.ts';

test('canvas dimensions match 1080x1920 vertical 9:16 and 10x 150s duration', () => {
  assert.equal(PROMO_WIDTH, 1080);
  assert.equal(PROMO_HEIGHT, 1920);
  assert.equal(PROMO_DURATION_SEC, 150);
  assert.equal(PROMO_SCENES.length, 10);
  assert.equal(PROMO_DURATION_PRESETS[0].durationSec, 150);
  assert.equal(PROMO_SCENES[0].startSec, 0);
  assert.equal(PROMO_SCENES[PROMO_SCENES.length - 1].endSec, 150);
});

test('resolvePromoScene maps timestamps across all 10 chapters cleanly', () => {
  assert.equal(resolvePromoScene(-5).scene.id, 'overture');
  assert.equal(resolvePromoScene(0).scene.id, 'overture');
  assert.equal(resolvePromoScene(15).scene.id, 'shatter');
  assert.equal(resolvePromoScene(30).scene.id, 'video');
  assert.equal(resolvePromoScene(46).scene.id, 'bgremove');
  assert.equal(resolvePromoScene(62).scene.id, 'studio3d');
  assert.equal(resolvePromoScene(78).scene.id, 'pdf');
  assert.equal(resolvePromoScene(94).scene.id, 'aihub');
  assert.equal(resolvePromoScene(110).scene.id, 'privacy');
  assert.equal(resolvePromoScene(126).scene.id, 'montage');
  assert.equal(resolvePromoScene(140).scene.id, 'cta');
  assert.equal(resolvePromoScene(200).globalSec, 150);
});

test('easing helpers return exact boundary values', () => {
  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(1.5), 1);
  assert.equal(clamp01(Number.NaN), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeOutBack(0), 0);
  assert.equal(easeOutBack(1), 1);
  assert.equal(easeOutExpo(0), 0);
  assert.equal(easeOutExpo(1), 1);
});

test('formatClock formats minutes and seconds', () => {
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(9.8), '0:09');
  assert.equal(formatClock(65), '1:05');
  assert.equal(formatClock(150), '2:30');
});

test('starfield and 64 shatter shards are deterministic', () => {
  assert.equal(STAR_PARTICLES.length, 110);
  const a = createErrorShards(16);
  const b = createErrorShards(16);
  assert.deepEqual(a, b);
  assert.equal(ERROR_SHARDS.length, 64);
});

test('computeVideoShrinkState transitions smoothly from 48.2 MB to 8.9 MB', () => {
  const before = computeVideoShrinkState(0.5);
  assert.equal(before.sizeMb, SOURCE_VIDEO_MB);
  assert.equal(before.isComplete, false);

  const mid = computeVideoShrinkState(7.4);
  assert.ok(mid.sizeMb < SOURCE_VIDEO_MB && mid.sizeMb > TARGET_VIDEO_MB);

  const done = computeVideoShrinkState(13.0);
  assert.equal(done.sizeMb, TARGET_VIDEO_MB);
  assert.equal(done.isComplete, true);
  assert.equal(done.elapsedLabel, '0.3s');
});

test('computeCameraShake decays to zero outside active window', () => {
  assert.deepEqual(computeCameraShake(1, 5, 1), { dx: 0, dy: 0, rot: 0 });
  const peak = computeCameraShake(5.05, 5, 1, 20);
  assert.ok(Math.abs(peak.dx) > 0 || Math.abs(peak.dy) > 0);
  assert.deepEqual(computeCameraShake(7, 5, 1), { dx: 0, dy: 0, rot: 0 });
});

test('crystalline 3D prism mesh and orbit ring project finite coordinates', () => {
  assert.equal(PRISM_VERTICES.length, 20);
  assert.equal(PRISM_FACES.length, 36);
  assert.ok(PRISM_EDGES.length > 40);
  assert.equal(ORBIT_RING_VERTICES.length, 40);
  assert.equal(buildOrbitRingVertices(1.5, 12).length, 12);

  const p0 = projectPrismVertex(PRISM_VERTICES[0], 0, 0, 540, 960, 180);
  assert.ok(Number.isFinite(p0.x) && Number.isFinite(p0.y));
  assert.equal(Math.round(p0.x), 540);
  assert.ok(p0.y < 960);
});

test('pickPromoRecorderMime selects video and audio/video codecs with safe fallbacks', () => {
  assert.equal(pickPromoRecorderMime(() => true), 'video/webm;codecs=vp9');
  assert.equal(pickPromoRecorderMime(() => true, true), 'video/webm;codecs=vp9,opus');
  assert.equal(
    pickPromoRecorderMime((m) => m === 'video/webm;codecs=vp8,opus', true),
    'video/webm;codecs=vp8,opus'
  );
  assert.equal(pickPromoRecorderMime(() => false, true), null);
  assert.equal(pickPromoRecorderMime(undefined), null);
});
