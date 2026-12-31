import { encodeMonoWavBlob } from './aiHubHelpers';

export type TtsVoicePresetId = 'narrator' | 'warm' | 'female' | 'male';

export interface TtsSynthesisResult {
  wavBlob: Blob;
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}

type TtsPipelineFn = ((
  input: string,
  options?: Record<string, unknown>
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

const SPEECHT5_MODEL_ID = 'Xenova/speecht5_tts';
const SPEAKER_EMBEDDINGS_URL =
  'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/speaker_embeddings.bin';

let cachedTtsPromise: Promise<TtsPipelineFn> | null = null;
let cachedTtsDevice: 'webgpu' | 'wasm' | null = null;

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

export function isTtsModelLoaded(): boolean {
  return cachedTtsPromise !== null;
}

export async function unloadTtsModel(): Promise<void> {
  const pending = cachedTtsPromise;
  cachedTtsPromise = null;
  cachedTtsDevice = null;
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

async function getOrCreateTtsPipeline(
  device: 'webgpu' | 'wasm',
  onProgress?: (pct: number, label: string) => void
): Promise<TtsPipelineFn> {
  if (cachedTtsPromise && cachedTtsDevice === device) {
    return cachedTtsPromise;
  }
  if (cachedTtsPromise) {
    await unloadTtsModel();
  }

  cachedTtsDevice = device;
  const fileProgress = new Map<string, number>();

  cachedTtsPromise = (async () => {
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;

    const pipe = await transformers.pipeline(
      'text-to-audio',
      SPEECHT5_MODEL_ID,
      {
        device,
        dtype: 'fp32',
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
              Math.min(90, Math.max(8, Math.round(8 + avg * 82))),
              'Downloading Neural Voice model (cached offline)…'
            );
          } else if (info.status === 'ready') {
            onProgress(92, `Synthesizing voice (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);
          }
        },
      } as unknown as Parameters<typeof transformers.pipeline>[2]
    );
    return pipe as unknown as TtsPipelineFn;
  })();

  cachedTtsPromise.catch(() => {
    cachedTtsPromise = null;
    cachedTtsDevice = null;
  });

  return cachedTtsPromise;
}

/**
 * Resamples audio smoothly for speed/pitch adjustment when exporting WAV.
 */
function adjustPlaybackRate(
  samples: Float32Array,
  sampleRate: number,
  speed: number,
  pitch: number
): { out: Float32Array; rate: number } {
  const safeSpeed = Math.max(0.7, Math.min(1.5, speed || 1));
  const safePitch = Math.max(0.8, Math.min(1.25, pitch || 1));
  const rate = Math.round(sampleRate * safePitch);
  const len = Math.max(1, Math.round(samples.length / safeSpeed));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const idx = i * safeSpeed;
    const i0 = Math.floor(idx);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const f = idx - i0;
    out[i] = samples[i0] * (1 - f) + samples[i1] * f;
  }
  return { out, rate };
}

/**
 * Synthesizes downloadable 16-bit mono .WAV speech locally via Xenova/speecht5_tts.
 */
export async function synthesizeNeuralSpeech(
  text: string,
  options: {
    voice: TtsVoicePresetId;
    speed: number;
    pitch: number;
    onProgress?: (pct: number, label: string) => void;
  }
): Promise<TtsSynthesisResult> {
  const clean = text.trim();
  if (!clean) throw new Error('Enter text to synthesize speech.');

  let device = await detectDevice();
  options.onProgress?.(4, `Initializing Neural TTS (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);

  // Subtle preset pitch multipliers differentiate the 4 studio voices naturally
  const presetPitchMul =
    options.voice === 'male'
      ? 0.88
      : options.voice === 'female'
        ? 1.09
        : options.voice === 'warm'
          ? 0.96
          : 1.0;

  let output: unknown;
  try {
    const pipe = await getOrCreateTtsPipeline(device, options.onProgress);
    output = await pipe(clean.slice(0, 600), {
      speaker_embeddings: SPEAKER_EMBEDDINGS_URL,
    });
  } catch (err) {
    if (device === 'webgpu') {
      device = 'wasm';
      options.onProgress?.(30, 'Switching Neural TTS to WASM CPU…');
      const wasmPipe = await getOrCreateTtsPipeline('wasm', options.onProgress);
      output = await wasmPipe(clean.slice(0, 600), {
        speaker_embeddings: SPEAKER_EMBEDDINGS_URL,
      });
    } else {
      throw err;
    }
  }

  const typed = output as { audio?: Float32Array; sampling_rate?: number };
  if (!typed?.audio || typed.audio.length === 0) {
    throw new Error('Neural voice synthesis returned empty audio.');
  }

  const rawSamples =
    typed.audio instanceof Float32Array ? typed.audio : new Float32Array(typed.audio);
  const rawRate = typed.sampling_rate || 16000;
  const { out, rate } = adjustPlaybackRate(
    rawSamples,
    rawRate,
    options.speed,
    options.pitch * presetPitchMul
  );
  const wavBlob = encodeMonoWavBlob(out, rate);

  options.onProgress?.(100, 'Ready');
  return {
    wavBlob,
    samples: out,
    sampleRate: rate,
    durationSec: out.length / rate,
  };
}

/**
 * Instant zero-download system voice playback using the browser SpeechSynthesis API.
 */
export function speakWithSystemVoice(
  text: string,
  options: { voice: TtsVoicePresetId; speed: number; pitch: number; onEnd?: () => void }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    throw new Error('System speech synthesis is unavailable in this browser.');
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text.trim());
  utter.rate = Math.max(0.7, Math.min(1.5, options.speed || 1));
  const basePitch =
    options.voice === 'male'
      ? 0.85
      : options.voice === 'female'
        ? 1.15
        : options.voice === 'warm'
          ? 0.96
          : 1.0;
  utter.pitch = Math.max(0.5, Math.min(1.8, basePitch * (options.pitch || 1)));
  if (options.onEnd) {
    utter.onend = () => options.onEnd?.();
    utter.onerror = () => options.onEnd?.();
  }
  window.speechSynthesis.speak(utter);
}

export function stopSystemVoice(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
