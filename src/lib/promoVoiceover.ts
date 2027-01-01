export interface VoiceoverCue {
  id: string;
  sceneIndex: number;
  startSec: number;
  endSec: number;
  text: string;
  words: readonly string[];
}

export interface LofiChord {
  name: string;
  bassHz: number;
  notesHz: readonly number[];
}

export const FULL_VOICEOVER_SCRIPT =
  'Stop uploading your private videos and photos to sketchy websites full of pop-up ads. I built DropPress, a free browser studio that runs 100 percent offline on your device. Shrink a 48 megabyte video for Discord in less than a second, erase photo backgrounds with local AI, turn images into 3D models, and merge PDFs with zero uploads. Try the free beta right now at droppress dot vercel dot app.';

function makeCue(
  id: string,
  sceneIndex: number,
  startSec: number,
  endSec: number,
  text: string
): VoiceoverCue {
  return {
    id,
    sceneIndex,
    startSec,
    endSec,
    text,
    words: text.trim().split(/\s+/),
  };
}

// Synced tightly to our 10-chapter 150s VFX Director's Cut timeline (scales cleanly for 60s / 30s cuts)
export const VOICEOVER_CUES: readonly VoiceoverCue[] = [
  makeCue(
    'vo-1',
    0,
    1.2,
    13.8,
    'Stop uploading your private videos and photos to sketchy websites full of pop-up ads.'
  ),
  makeCue(
    'vo-2',
    1,
    16.2,
    28.8,
    'I built DropPress, a free browser studio that runs 100 percent offline on your device.'
  ),
  makeCue(
    'vo-3',
    2,
    31.5,
    44.5,
    'Shrink a 48 megabyte video for Discord in less than a second,'
  ),
  makeCue(
    'vo-4',
    3,
    47.5,
    60.5,
    'erase photo backgrounds with local AI,'
  ),
  makeCue(
    'vo-5',
    4,
    63.5,
    76.5,
    'turn images into 3D models,'
  ),
  makeCue(
    'vo-6',
    5,
    79.5,
    92.5,
    'and merge PDFs with zero uploads.'
  ),
  makeCue(
    'vo-7',
    6,
    95.5,
    108.5,
    'Chat, synthesize speech, and transcribe audio right inside your browser with zero API keys.'
  ),
  makeCue(
    'vo-8',
    7,
    111.5,
    124.5,
    'Zero bytes uploaded, airplane mode ready, and built in 8 languages.'
  ),
  makeCue(
    'vo-9',
    8,
    127.0,
    138.8,
    'Video, photos, design, audio, code, and your local vault — all in one fast tab.'
  ),
  makeCue(
    'vo-10',
    9,
    140.8,
    149.0,
    'Try the free beta right now at droppress dot vercel dot app.'
  ),
];

// Modern ambient lo-fi / tech progression: Am9 -> Fmaj9 -> Cmaj9 -> G6
export const LOFI_CHORD_PROGRESSION: readonly LofiChord[] = [
  { name: 'Am9', bassHz: 55.0, notesHz: [220.0, 261.63, 329.63, 392.0, 493.88] },
  { name: 'Fmaj9', bassHz: 43.65, notesHz: [174.61, 220.0, 261.63, 329.63, 392.0] },
  { name: 'Cmaj9', bassHz: 65.41, notesHz: [261.63, 329.63, 392.0, 493.88, 587.33] },
  { name: 'G6', bassHz: 49.0, notesHz: [196.0, 246.94, 293.66, 329.63, 440.0] },
];

export interface ActiveVoiceoverState {
  cue: VoiceoverCue;
  progress: number;
  activeWordIndex: number;
}

export function resolveActiveCue(timelineSec: number): ActiveVoiceoverState | null {
  if (!Number.isFinite(timelineSec)) return null;
  for (const cue of VOICEOVER_CUES) {
    if (timelineSec >= cue.startSec && timelineSec <= cue.endSec) {
      const span = Math.max(0.01, cue.endSec - cue.startSec);
      const progress = Math.max(0, Math.min(1, (timelineSec - cue.startSec) / span));
      const activeWordIndex = Math.min(
        cue.words.length - 1,
        Math.floor(progress * cue.words.length)
      );
      return { cue, progress, activeWordIndex };
    }
  }
  return null;
}

export function splitCaptionLines(words: readonly string[], maxCharsPerLine = 34): string[][] {
  const lines: string[][] = [];
  let current: string[] = [];
  let len = 0;
  for (const w of words) {
    const nextLen = current.length === 0 ? w.length : len + 1 + w.length;
    if (current.length > 0 && nextLen > maxCharsPerLine) {
      lines.push(current);
      current = [w];
      len = w.length;
    } else {
      current.push(w);
      len = nextLen;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

export function pickPreferredEnglishVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  if (!voices || voices.length === 0) return null;
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length > 0 ? english : voices;
  const preferredKeywords = ['natural', 'neural', 'aria', 'samantha', 'google us english', 'daniel', 'alex'];
  for (const kw of preferredKeywords) {
    const match = pool.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }
  return pool[0] ?? null;
}
