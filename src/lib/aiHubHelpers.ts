import type { ToolModule } from './smartRouter';

export interface ToolActionChip {
  tool: ToolModule;
  label: string;
}

export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
}

const TOOL_RULES: readonly {
  tool: ToolModule;
  defaultName: string;
  patterns: RegExp;
}[] = [
  {
    tool: 'video',
    defaultName: 'Video Shrinker',
    patterns: /\b(video|mp4|mov|webm|discord|gif|shrink|compress|trim|clip|frame|fps)\b/i,
  },
  {
    tool: 'media',
    defaultName: 'BG & Image Studio',
    patterns: /\b(background|bg|cutout|remove|transparent|png|webp|avif|jpeg|jpg|exif|halo|bokeh)\b/i,
  },
  {
    tool: 'studio3d',
    defaultName: '3D Studio',
    patterns: /\b(3d|glb|gltf|obj|stl|mesh|model|logo|badge|emblem|extrude|sculpt|pillow|text.?to.?3d)\b/i,
  },
  {
    tool: 'pdf',
    defaultName: 'PDF Toolkit',
    patterns: /\b(pdf|merge|split|sign|redact|watermark|pages|document)\b/i,
  },
  {
    tool: 'text',
    defaultName: 'Text Polisher & OCR',
    patterns: /\b(summarize|summary|grammar|polish|rewrite|ocr|screenshot|essay|notes|email|draft)\b/i,
  },
  {
    tool: 'ai-studio',
    defaultName: 'AI Studio (TTS / STT)',
    patterns: /\b(transcribe|transcript|srt|subtitle|whisper|voice|tts|speech|voiceover|mic|microphone|dictate)\b/i,
  },
  {
    tool: 'audio',
    defaultName: 'Audio Studio',
    patterns: /\b(audio|mp3|wav|m4a|podcast|waveform|noise|record|sound|volume)\b/i,
  },
  {
    tool: 'photo',
    defaultName: 'Photo & Batch',
    patterns: /\b(photo|batch|resize|crop|filter|passport|heic|zip)\b/i,
  },
  {
    tool: 'design',
    defaultName: 'Design Studio',
    patterns: /\b(design|canvas|banner|thumbnail|poster|collage|svg|draw)\b/i,
  },
  {
    tool: 'code',
    defaultName: 'Code Studio',
    patterns: /\b(json|csv|code|format|regex|sql|yaml|xml|minify|diff|base64)\b/i,
  },
  {
    tool: 'utils',
    defaultName: 'Quick Utils',
    patterns: /\b(qr|password|hash|color|palette|unit|timer|utility)\b/i,
  },
];

/**
 * Pure intent-based router mapping natural language prompts to 1-click DropPress navigation chips.
 */
export function suggestToolActions(
  prompt: string,
  openPrefix = 'Open',
  maxChips = 3
): ToolActionChip[] {
  const clean = (prompt || '').trim();
  if (!clean) return [];

  const matches: ToolActionChip[] = [];
  const seen = new Set<ToolModule>();
  for (const rule of TOOL_RULES) {
    if (seen.has(rule.tool)) continue;
    if (rule.patterns.test(clean)) {
      seen.add(rule.tool);
      matches.push({ tool: rule.tool, label: `${openPrefix} ${rule.defaultName} →` });
      if (matches.length >= maxChips) break;
    }
  }
  return matches;
}

/**
 * Encodes mono Float32Array PCM samples [-1, 1] into a standard 16-bit PCM WAV byte buffer.
 */
export function encodeMonoWavBytes(samples: Float32Array, sampleRate: number): Uint8Array {
  const sr = Math.max(8000, Math.round(sampleRate || 16000));
  const dataLen = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buf);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono channel
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataLen, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i] || 0));
    view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
  }

  return new Uint8Array(buf);
}

export function encodeMonoWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const bytes = encodeMonoWavBytes(samples, sampleRate);
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'audio/wav',
  });
}

/**
 * Formats seconds as MM:SS for compact transcript display.
 */
export function formatClockTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats seconds as SubRip SRT timestamp: HH:MM:SS,mmm
 */
export function formatSrtTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const secs = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const mins = totalMin % 60;
  const hrs = Math.floor(totalMin / 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatTranscriptTxt(
  segments: readonly TranscriptSegment[],
  includeTimestamps: boolean
): string {
  if (segments.length === 0) return '';
  if (!includeTimestamps) {
    return segments
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join(' ');
  }
  return segments
    .filter((s) => s.text.trim())
    .map((s) => `[${formatClockTimestamp(s.start)}] ${s.text.trim()}`)
    .join('\n');
}

export function formatTranscriptSrt(segments: readonly TranscriptSegment[]): string {
  const valid = segments.filter((s) => s.text.trim());
  if (valid.length === 0) return '';
  return valid
    .map((seg, idx) => {
      const start = Math.max(0, seg.start);
      const end = seg.end > start ? seg.end : start + 2.5;
      return `${idx + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${seg.text.trim()}`;
    })
    .join('\n\n');
}

/**
 * Pure linear resampler converting mono PCM audio from any sample rate to 16kHz (required by Whisper).
 */
export function resampleLinearTo16kHz(samples: Float32Array, srcRate: number): Float32Array {
  const targetRate = 16000;
  if (!samples.length || srcRate <= 0) return new Float32Array(0);
  if (Math.round(srcRate) === targetRate) return new Float32Array(samples);

  const ratio = srcRate / targetRate;
  const outLen = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const i0 = Math.floor(srcIdx);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = srcIdx - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}
