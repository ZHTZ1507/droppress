import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NARRATION_VOICE_PRESETS,
  SHORTS_NARRATION_BEATS,
  buildShortsStageWindows,
  computeTotalDurationForClips,
  resolveScheduledCaption,
  resolveShortsStage,
  scheduleNarrationBeats,
} from './promoNarration.ts';

test('SHORTS_NARRATION_BEATS covers the exact requested user script', () => {
  assert.equal(SHORTS_NARRATION_BEATS.length, 6);
  assert.equal(NARRATION_VOICE_PRESETS.length, 4);
  const full = SHORTS_NARRATION_BEATS.map((b) => b.spokenText).join(' ');
  assert.ok(full.includes('Stop uploading your private videos and photos'));
  assert.ok(full.includes('I built DropPress'));
  assert.ok(full.includes('forty-eight megabyte video for Discord'));
  assert.ok(full.includes('erase photo backgrounds with local AI'));
  assert.ok(full.includes('turn images into 3D models'));
  assert.ok(full.includes('merge PDFs with zero uploads'));
  assert.ok(full.includes('droppress dot vercel dot app'));
});

test('scheduleNarrationBeats guarantees non-overlapping playback from real clip durations', () => {
  const clips = SHORTS_NARRATION_BEATS.map((b, i) => ({
    beatId: b.id,
    samples: new Float32Array(1600),
    sampleRate: 16000,
    durationSec: 3.5 + (i % 2) * 0.6,
  }));
  const schedule = scheduleNarrationBeats(clips, 30);
  assert.equal(schedule.length, 6);
  for (let i = 1; i < schedule.length; i++) {
    assert.ok(schedule[i].startSec > schedule[i - 1].endSec);
  }
  const total = computeTotalDurationForClips(clips, 20);
  assert.ok(total >= schedule[schedule.length - 1].endSec);
});

test('resolveScheduledCaption tracks active word index accurately', () => {
  const clips = SHORTS_NARRATION_BEATS.map((b) => ({
    beatId: b.id,
    samples: new Float32Array(1600),
    sampleRate: 16000,
    durationSec: 4,
  }));
  const schedule = scheduleNarrationBeats(clips, 30);
  const first = schedule[0];
  const mid = resolveScheduledCaption(first.startSec + 2.0, schedule);
  assert.ok(mid);
  assert.equal(mid.item.beat.id, first.beat.id);
  assert.ok(mid.activeWordIndex >= Math.floor(first.words.length / 2) - 1);
  assert.equal(resolveScheduledCaption(first.endSec + 100, schedule), null);
});

test('resolveShortsStage steps cleanly through all 8 real-website visual beats', () => {
  assert.equal(resolveShortsStage(0.5, 30).stage, 'hook-ads');
  assert.equal(resolveShortsStage(7, 30).stage, 'real-home');
  assert.equal(resolveShortsStage(13, 30).stage, 'real-video');
  assert.equal(resolveShortsStage(17.5, 30).stage, 'real-bg');
  assert.equal(resolveShortsStage(20.5, 30).stage, 'real-3d');
  assert.equal(resolveShortsStage(22.5, 30).stage, 'real-pdf');
  assert.equal(resolveShortsStage(24.0, 30).stage, 'real-privacy');
  assert.equal(resolveShortsStage(27, 30).stage, 'cta');
});

test('every narration beat stays locked to its matching visual stage with real clip durations', () => {
  const clips = [
    { beatId: 'beat-1', samples: new Float32Array(800), sampleRate: 16000, durationSec: 4.9 },
    { beatId: 'beat-2', samples: new Float32Array(800), sampleRate: 16000, durationSec: 5.2 },
    { beatId: 'beat-3', samples: new Float32Array(800), sampleRate: 16000, durationSec: 3.1 },
    { beatId: 'beat-4', samples: new Float32Array(800), sampleRate: 16000, durationSec: 2.3 },
    { beatId: 'beat-5', samples: new Float32Array(800), sampleRate: 16000, durationSec: 4.4 },
    { beatId: 'beat-6', samples: new Float32Array(800), sampleRate: 16000, durationSec: 3.6 },
  ];
  const total = computeTotalDurationForClips(clips, 30);
  const schedule = scheduleNarrationBeats(clips, total);
  const windows = buildShortsStageWindows(total, schedule);
  assert.equal(windows.length, 8);

  const checkMid = (beatIdx: number, expectedStages: string[]) => {
    const b = schedule[beatIdx];
    const mid = (b.startSec + b.endSec) / 2;
    const cap = resolveScheduledCaption(mid, schedule);
    const st = resolveShortsStage(mid, total, schedule);
    assert.equal(cap?.item.beat.id, b.beat.id);
    assert.ok(
      expectedStages.includes(st.stage),
      `beat-${beatIdx + 1} at ${mid.toFixed(2)}s showed ${st.stage}`
    );
  };

  checkMid(0, ['hook-ads']);
  checkMid(1, ['real-home']);
  checkMid(2, ['real-video']);
  checkMid(3, ['real-bg']);
  checkMid(4, ['real-3d', 'real-pdf', 'real-privacy']);
  checkMid(5, ['cta']);

  // Preview mode (no clips yet) should also match every beat midpoint.
  const previewSchedule = scheduleNarrationBeats([], 30);
  assert.equal(resolveShortsStage(14.0, 30, previewSchedule).stage, 'real-video');
  assert.equal(resolveScheduledCaption(14.0, previewSchedule)?.item.beat.id, 'beat-3');
});
