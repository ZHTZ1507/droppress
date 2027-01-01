import type { TtsVoicePresetId } from './localTtsAi';

export interface NarrationBeat {
  id: string;
  spokenText: string;
  captionText: string;
  chapterIndex: number; // Maps to PROMO_SCENES 0..9
  idealStartRatio: number; // 0..1 position inside the export video
  pauseAfterSec: number;
}

export interface ScheduledNarrationBeat {
  beat: NarrationBeat;
  startSec: number;
  endSec: number;
  durationSec: number;
  words: readonly string[];
}

export const NARRATION_VOICE_PRESETS: readonly { id: TtsVoicePresetId; label: string }[] = [
  { id: 'narrator', label: 'Studio Narrator' },
  { id: 'warm', label: 'Warm Host' },
  { id: 'female', label: 'Bright Female' },
  { id: 'male', label: 'Deep Male' },
];

// Exact script requested by the user, split into 6 snappy YouTube Shorts beats
// with crisp display captions and natural spoken phrasing.
export const SHORTS_NARRATION_BEATS: readonly NarrationBeat[] = [
  {
    id: 'beat-1',
    spokenText:
      'Stop uploading your private videos and photos to sketchy websites full of pop-up ads.',
    captionText:
      'Stop uploading your private videos and photos to sketchy websites full of pop-up ads.',
    chapterIndex: 0,
    idealStartRatio: 0.02,
    pauseAfterSec: 0.25,
  },
  {
    id: 'beat-2',
    spokenText:
      'I built DropPress, a free browser studio that runs one hundred percent offline on your device.',
    captionText:
      'I built DropPress, a free browser studio that runs 100% offline on your device.',
    chapterIndex: 1,
    idealStartRatio: 0.19,
    pauseAfterSec: 0.28,
  },
  {
    id: 'beat-3',
    spokenText:
      'Shrink a forty-eight megabyte video for Discord in less than a second,',
    captionText:
      'Shrink a 48 MB video for Discord in less than a second,',
    chapterIndex: 2,
    idealStartRatio: 0.38,
    pauseAfterSec: 0.2,
  },
  {
    id: 'beat-4',
    spokenText: 'erase photo backgrounds with local AI,',
    captionText: 'erase photo backgrounds with local AI,',
    chapterIndex: 3,
    idealStartRatio: 0.54,
    pauseAfterSec: 0.2,
  },
  {
    id: 'beat-5',
    spokenText: 'turn images into 3D models, and merge PDFs with zero uploads.',
    captionText: 'turn images into 3D models, and merge PDFs with zero uploads.',
    chapterIndex: 4,
    idealStartRatio: 0.66,
    pauseAfterSec: 0.32,
  },
  {
    id: 'beat-6',
    spokenText: 'Try the free beta right now at droppress dot vercel dot app.',
    captionText: 'Try the free beta right now at droppress.vercel.app',
    chapterIndex: 9,
    idealStartRatio: 0.82,
    pauseAfterSec: 0.4,
  },
];

export interface SynthesizedBeatClip {
  beatId: string;
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}

/**
 * Schedules real synthesized audio clips cleanly across the export duration
 * with zero overlap and natural breathing pauses between sentences.
 */
export function scheduleNarrationBeats(
  clips: readonly SynthesizedBeatClip[],
  totalDurationSec: number,
  beats: readonly NarrationBeat[] = SHORTS_NARRATION_BEATS
): ScheduledNarrationBeat[] {
  const byId = new Map<string, SynthesizedBeatClip>();
  for (const c of clips) byId.set(c.beatId, c);

  const scheduled: ScheduledNarrationBeat[] = [];
  const hasRealClips = clips.length > 0;
  let cursor = 0.28; // crisp instant hook open

  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    const clip = byId.get(beat.id);
    const idealStart = Math.max(0.25, beat.idealStartRatio * totalDurationSec);
    const nextIdealStart =
      i < beats.length - 1
        ? beats[i + 1].idealStartRatio * totalDurationSec
        : totalDurationSec - 0.6;
    const slotDuration = Math.max(1.6, nextIdealStart - idealStart - beat.pauseAfterSec);
    const estDuration = clip ? Math.max(0.4, clip.durationSec) : slotDuration;

    // With real synthesized audio clips in 30s mode, pack tightly with natural pauses;
    // in preview mode (no clips yet) or longer cuts, align cleanly to idealStartRatio so the full video is well-paced.
    const startSec = hasRealClips && totalDurationSec <= 40 ? cursor : Math.max(cursor, idealStart);
    const endSec = startSec + estDuration;
    scheduled.push({
      beat,
      startSec,
      endSec,
      durationSec: estDuration,
      words: beat.captionText.trim().split(/\s+/),
    });
    cursor = endSec + beat.pauseAfterSec;
  }

  return scheduled;
}

export interface ActiveScheduledCaption {
  item: ScheduledNarrationBeat;
  progress: number;
  activeWordIndex: number;
}

export function resolveScheduledCaption(
  exportSec: number,
  schedule: readonly ScheduledNarrationBeat[]
): ActiveScheduledCaption | null {
  for (const item of schedule) {
    if (exportSec >= item.startSec - 0.08 && exportSec <= item.endSec + 0.16) {
      const progress = Math.max(0, Math.min(1, (exportSec - item.startSec) / Math.max(0.05, item.durationSec)));
      const activeWordIndex = Math.min(
        item.words.length - 1,
        Math.floor(progress * item.words.length)
      );
      return { item, progress, activeWordIndex };
    }
  }
  return null;
}

/**
 * Estimates minimum video duration needed so all real voice clips fit comfortably without clipping.
 */
export function computeTotalDurationForClips(
  clips: readonly SynthesizedBeatClip[],
  baseDurationSec: number
): number {
  const scheduled = scheduleNarrationBeats(clips, baseDurationSec);
  const lastEnd = scheduled.length > 0 ? scheduled[scheduled.length - 1].endSec + 1.0 : baseDurationSec;
  return Math.max(baseDurationSec, Math.ceil(lastEnd));
}

/**
 * Maps real export clock time to a YouTube Shorts 8-chapter visual beat index so the
 * screen showcase jumps tightly with every spoken phrase.
 */
export type ShortsVisualStage =
  | 'hook-ads'
  | 'real-home'
  | 'real-video'
  | 'real-bg'
  | 'real-3d'
  | 'real-pdf'
  | 'real-privacy'
  | 'cta';

export interface ShortsStageWindow {
  stage: ShortsVisualStage;
  startSec: number;
  endSec: number;
}

/**
 * Builds the 8 visual stage windows directly from the scheduled narration beats so every
 * spoken sentence always matches the exact website tool shown on screen.
 */
export function buildShortsStageWindows(
  totalSec: number,
  schedule?: readonly ScheduledNarrationBeat[]
): ShortsStageWindow[] {
  const safeTotal = Math.max(1, totalSec);
  const activeSchedule =
    schedule && schedule.length >= 6 ? schedule : scheduleNarrationBeats([], safeTotal);

  const b2 = activeSchedule[1].startSec;
  const b3 = activeSchedule[2].startSec;
  const b4 = activeSchedule[3].startSec;
  const b5 = activeSchedule[4].startSec;
  const b6 = activeSchedule[5].startSec;

  // Split beat-5 ("turn images into 3D models, and merge PDFs with zero uploads.") across 3D, PDF, and Airplane Proof.
  const b5Span = Math.max(0.6, b6 - b5);
  const pdfStart = b5 + b5Span * 0.44;
  const privacyStart = b5 + b5Span * 0.78;
  const finalEnd = Math.max(safeTotal, b6 + 0.5);

  return [
    { stage: 'hook-ads', startSec: 0, endSec: b2 },
    { stage: 'real-home', startSec: b2, endSec: b3 },
    { stage: 'real-video', startSec: b3, endSec: b4 },
    { stage: 'real-bg', startSec: b4, endSec: b5 },
    { stage: 'real-3d', startSec: b5, endSec: pdfStart },
    { stage: 'real-pdf', startSec: pdfStart, endSec: privacyStart },
    { stage: 'real-privacy', startSec: privacyStart, endSec: b6 },
    { stage: 'cta', startSec: b6, endSec: finalEnd },
  ];
}

export function resolveShortsStage(
  exportSec: number,
  totalSec: number,
  schedule?: readonly ScheduledNarrationBeat[]
): {
  stage: ShortsVisualStage;
  stageLocalProgress: number;
  stageIndex: number;
} {
  const windows = buildShortsStageWindows(totalSec, schedule);
  const t = Math.max(0, exportSec);
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    if (t >= w.startSec && (t < w.endSec || i === windows.length - 1)) {
      const span = Math.max(0.05, w.endSec - w.startSec);
      return {
        stage: w.stage,
        stageIndex: i,
        stageLocalProgress: Math.max(0, Math.min(1, (t - w.startSec) / span)),
      };
    }
  }
  return { stage: 'cta', stageIndex: 7, stageLocalProgress: 1 };
}
