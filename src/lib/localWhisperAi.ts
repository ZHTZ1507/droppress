import { resampleLinearTo16kHz, type TranscriptSegment } from './aiHubHelpers';

type WhisperPipelineFn = ((
  input: unknown,
  options?: Record<string, unknown>
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

const WHISPER_MODEL_ID = 'onnx-community/whisper-tiny.en';

let cachedWhisperPromise: Promise<WhisperPipelineFn> | null = null;
let cachedWhisperDevice: 'webgpu' | 'wasm' | null = null;

async function detectDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable — fall back to WASM
  }
  return 'wasm';
}

export function isWhisperModelLoaded(): boolean {
  return cachedWhisperPromise !== null;
}

export async function unloadWhisperModel(): Promise<void> {
  const pending = cachedWhisperPromise;
  cachedWhisperPromise = null;
  cachedWhisperDevice = null;
  if (!pending) return;
  try {
    const pipe = await pending;
    if (pipe && typeof pipe.dispose === 'function') {
      await pipe.dispose();
    }
  } catch {
    // ignore disposal errors
  }
}

async function getOrCreateWhisperPipeline(
  device: 'webgpu' | 'wasm',
  onProgress?: (pct: number, label: string) => void
): Promise<WhisperPipelineFn> {
  if (cachedWhisperPromise && cachedWhisperDevice === device) {
    return cachedWhisperPromise;
  }
  if (cachedWhisperPromise) {
    await unloadWhisperModel();
  }

  cachedWhisperDevice = device;
  const fileProgress = new Map<string, number>();

  cachedWhisperPromise = (async () => {
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;

    const pipe = await transformers.pipeline(
      'automatic-speech-recognition',
      WHISPER_MODEL_ID,
      {
        device,
        dtype: 'q8',
        progress_callback: (info: {
          status?: string;
          file?: string;
          progress?: number;
          loaded?: number;
          total?: number;
        }) => {
          if (!onProgress) return;
          if (info.status === 'progress' || info.status === 'download') {
            const key = info.file || 'weights';
            const ratio =
              typeof info.progress === 'number'
                ? Math.max(0, Math.min(1, info.progress / 100))
                : info.total && info.total > 0 && info.loaded
                  ? Math.max(0, Math.min(1, info.loaded / info.total))
                  : 0.2;
            fileProgress.set(key, ratio);
            let avg = 0;
            for (const v of fileProgress.values()) avg += v;
            avg /= Math.max(1, fileProgress.size);
            onProgress(
              Math.min(88, Math.max(8, Math.round(8 + avg * 80))),
              'Downloading Whisper Tiny model (cached offline)…'
            );
          } else if (info.status === 'ready') {
            onProgress(92, `Transcribing locally (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);
          }
        },
      } as unknown as Parameters<typeof transformers.pipeline>[2]
    );
    return pipe as unknown as WhisperPipelineFn;
  })();

  cachedWhisperPromise.catch(() => {
    cachedWhisperPromise = null;
    cachedWhisperDevice = null;
  });

  return cachedWhisperPromise;
}

/**
 * Decodes any browser-supported audio or video file (.mp3, .wav, .m4a, .ogg, .mp4, .webm)
 * locally via AudioContext and resamples it to mono 16kHz Float32Array for Whisper.
 */
export async function decodeAudioFileTo16kHzMono(file: File | Blob): Promise<Float32Array> {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const channels = decoded.numberOfChannels;
    const len = decoded.length;
    const mono = new Float32Array(len);
    for (let ch = 0; ch < channels; ch++) {
      const data = decoded.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        mono[i] += data[i] / channels;
      }
    }
    return resampleLinearTo16kHz(mono, decoded.sampleRate);
  } finally {
    await ctx.close().catch(() => {});
  }
}

export interface WhisperTranscriptionResult {
  text: string;
  segments: TranscriptSegment[];
  device: 'webgpu' | 'wasm';
}

/**
 * Runs local Whisper Tiny speech-to-text transcription on 16kHz mono PCM samples.
 */
export async function transcribeSamplesWithWhisper(
  samples16k: Float32Array,
  options: {
    onProgress?: (pct: number, label: string) => void;
  } = {}
): Promise<WhisperTranscriptionResult> {
  if (!samples16k || samples16k.length < 1600) {
    throw new Error('Audio clip is too short to transcribe.');
  }

  let device = await detectDevice();
  options.onProgress?.(4, `Initializing Whisper (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);

  let output: unknown;
  try {
    const pipe = await getOrCreateWhisperPipeline(device, options.onProgress);
    options.onProgress?.(92, 'Transcribing locally at 16kHz…');
    output = await pipe(samples16k, {
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
    });
  } catch (err) {
    if (device === 'webgpu') {
      device = 'wasm';
      options.onProgress?.(35, 'Switching Whisper to WASM CPU…');
      const wasmPipe = await getOrCreateWhisperPipeline('wasm', options.onProgress);
      output = await wasmPipe(samples16k, {
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
      });
    } else {
      throw err;
    }
  }

  const typed = output as {
    text?: string;
    chunks?: Array<{ text?: string; timestamp?: [number | null, number | null] }>;
  };

  const fullText = String(typed?.text ?? '').trim();
  const segments: TranscriptSegment[] = Array.isArray(typed?.chunks)
    ? typed.chunks
        .map((c, idx) => {
          const start = typeof c.timestamp?.[0] === 'number' ? c.timestamp[0] : idx * 4;
          const end =
            typeof c.timestamp?.[1] === 'number' && c.timestamp[1] > start
              ? c.timestamp[1]
              : start + 3;
          return { text: String(c.text ?? '').trim(), start, end };
        })
        .filter((s) => s.text.length > 0)
    : fullText
      ? [{ text: fullText, start: 0, end: Math.max(2, samples16k.length / 16000) }]
      : [];

  options.onProgress?.(100, 'Ready');
  return { text: fullText, segments, device };
}
