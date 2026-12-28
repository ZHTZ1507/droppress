import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateTwoPassBitrate } from './bitrateMath';

test('calculates safe 2-pass target bitrate under container overhead', () => {
  const plan = calculateTwoPassBitrate({
    targetSizeMb: 10,
    durationSeconds: 30,
    sourceWidth: 1920,
    sourceHeight: 1080,
    sourceSizeBytes: 25 * 1024 * 1024,
    audioKbps: 96,
  });
  assert.equal(plan.alreadyFits, false);
  assert.ok(plan.usableBytes < plan.targetBytes);
  assert.ok(plan.videoKbps > 2000 && plan.videoKbps < 2700);
  assert.equal(plan.outputWidth % 2, 0);
  assert.equal(plan.outputHeight % 2, 0);
  assert.equal(plan.qualityWarning, null);
});

test('marks file as alreadyFits when source is smaller than target', () => {
  const plan = calculateTwoPassBitrate({
    targetSizeMb: 25,
    durationSeconds: 10,
    sourceSizeBytes: 5 * 1024 * 1024,
  });
  assert.equal(plan.alreadyFits, true);
});

test('mutes audio and downscales gracefully for very tight durations', () => {
  const plan = calculateTwoPassBitrate({
    targetSizeMb: 2,
    durationSeconds: 120,
    sourceWidth: 1920,
    sourceHeight: 1080,
    muteAudio: true,
  });
  assert.equal(plan.audioKbps, 0);
  assert.equal(plan.outputHeight, 480);
  assert.ok(plan.recommendedFps <= 24);
  assert.ok(plan.qualityWarning !== null);
});
