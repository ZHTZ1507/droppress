export type LocalChatModelId =
  | 'HuggingFaceTB/SmolLM2-360M-Instruct'
  | 'onnx-community/Qwen2.5-0.5B-Instruct';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

type TextGenFn = ((
  input: unknown,
  options?: Record<string, unknown>
) => Promise<unknown>) & {
  tokenizer?: unknown;
  dispose?: () => Promise<void> | void;
};

let cachedPromise: Promise<TextGenFn> | null = null;
let cachedModelId: LocalChatModelId | null = null;
let cachedDevice: 'webgpu' | 'wasm' | null = null;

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

export function isChatModelLoaded(): boolean {
  return cachedPromise !== null;
}

export async function unloadChatModel(): Promise<void> {
  const pending = cachedPromise;
  cachedPromise = null;
  cachedModelId = null;
  cachedDevice = null;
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

async function getOrCreateChatPipeline(
  modelId: LocalChatModelId,
  device: 'webgpu' | 'wasm',
  onProgress?: (pct: number, label: string) => void
): Promise<TextGenFn> {
  if (cachedPromise && cachedModelId === modelId && cachedDevice === device) {
    return cachedPromise;
  }
  if (cachedPromise) {
    await unloadChatModel();
  }

  cachedModelId = modelId;
  cachedDevice = device;
  const fileProgress = new Map<string, number>();

  cachedPromise = (async () => {
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;

    const pipe = await transformers.pipeline(
      'text-generation',
      modelId,
      {
        device,
        dtype: 'q4',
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
                  : 0.15;
            fileProgress.set(key, ratio);
            let avg = 0;
            for (const v of fileProgress.values()) avg += v;
            avg /= Math.max(1, fileProgress.size);
            onProgress(
              Math.min(92, Math.max(8, Math.round(8 + avg * 84))),
              'Downloading Local AI Brain (~250MB, cached offline forever)…'
            );
          } else if (info.status === 'ready') {
            onProgress(95, `Ready (${device === 'webgpu' ? 'WebGPU' : 'WASM'})`);
          }
        },
      } as unknown as Parameters<typeof transformers.pipeline>[2]
    );
    return pipe as unknown as TextGenFn;
  })();

  cachedPromise.catch(() => {
    cachedPromise = null;
    cachedModelId = null;
    cachedDevice = null;
  });

  return cachedPromise;
}

/**
 * Generates a streaming local AI response using @huggingface/transformers TextStreamer
 * (WebGPU with automatic WASM fallback, zero API keys, zero backend).
 */
export async function streamLocalChatReply(
  history: readonly ChatTurn[],
  options: {
    modelId: LocalChatModelId;
    activeToolContext?: string;
    onToken?: (accumulatedText: string) => void;
    onProgress?: (pct: number, label: string) => void;
  }
): Promise<string> {
  const systemPrompt = [
    'You are the concise, helpful offline assistant built into DropPress, a 100% browser-local file and media studio.',
    'Available local tools: Video Shrinker, BG & Image Studio (RMBG-1.4 background remover), 3D Studio (Emblem/Depth Pillow/Text-to-3D), PDF Toolkit, Photo & Batch, Design Studio, Text Polisher & OCR, Audio Studio, AI Studio (TTS/Whisper STT), Code Studio, Quick Utils.',
    options.activeToolContext ? `User is currently in: ${options.activeToolContext}.` : '',
    'Reply in 2-4 clear sentences naming the best DropPress tool when relevant. Never ask for API keys or suggest cloud uploads.',
  ]
    .filter(Boolean)
    .join(' ');

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
  ];

  let device = await detectDevice();
  options.onProgress?.(4, `Initializing local AI (${device === 'webgpu' ? 'WebGPU' : 'WASM'})…`);

  const transformers = await import('@huggingface/transformers');
  const TextStreamerCtor = (
    transformers as unknown as {
      TextStreamer?: new (
        tokenizer: unknown,
        opts: { skip_prompt?: boolean; skip_special_tokens?: boolean; callback_function?: (t: string) => void }
      ) => unknown;
    }
  ).TextStreamer;

  const runWithDevice = async (targetDevice: 'webgpu' | 'wasm') => {
    const pipe = await getOrCreateChatPipeline(options.modelId, targetDevice, options.onProgress);
    let streamed = '';
    const streamer =
      TextStreamerCtor && pipe.tokenizer
        ? new TextStreamerCtor(pipe.tokenizer, {
            skip_prompt: true,
            skip_special_tokens: true,
            callback_function: (token: string) => {
              streamed += token;
              options.onToken?.(streamed);
            },
          })
        : undefined;

    const output = await pipe(messages, {
      max_new_tokens: 220,
      temperature: 0.45,
      do_sample: true,
      ...(streamer ? { streamer } : {}),
    });

    if (streamed.trim()) return streamed.trim();

    if (Array.isArray(output) && output[0] && typeof output[0] === 'object') {
      const gen = (output[0] as { generated_text?: unknown }).generated_text;
      if (Array.isArray(gen) && gen.length > 0) {
        const last = gen[gen.length - 1] as { content?: string };
        return String(last?.content ?? '').trim();
      }
      if (typeof gen === 'string') return gen.trim();
    }
    return '';
  };

  try {
    const result = await runWithDevice(device);
    options.onProgress?.(100, 'Ready · Cached Offline');
    return result;
  } catch (err) {
    if (device === 'webgpu') {
      device = 'wasm';
      options.onProgress?.(25, 'Switching local AI to WASM CPU…');
      const result = await runWithDevice('wasm');
      options.onProgress?.(100, 'Ready · Cached Offline');
      return result;
    }
    throw err;
  }
}
