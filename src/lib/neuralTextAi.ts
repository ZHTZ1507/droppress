export type LocalTextAiMode = 'summarize' | 'polish';

type Text2TextFn = ((
  input: string,
  options?: Record<string, unknown>
) => Promise<unknown>) & { dispose?: () => Promise<void> | void };

const TEXT_AI_MODEL_ID = 'Xenova/flan-t5-small';

let cachedTextAiPromise: Promise<Text2TextFn> | null = null;
let cachedTextAiDevice: 'webgpu' | 'wasm' | null = null;

/**
 * Pure helper: splits long drafts into sentence/paragraph-friendly chunks
 * so flan-t5-small never truncates content beyond its context window.
 */
export function chunkTextForLocalAi(text: string, maxChars = 1100): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks: string[] = [];
  const paragraphs = clean.split(/\n{2,}/);
  let current = '';

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      const candidate = current ? `${current}\n\n${para}` : para;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) chunks.push(current);
        current = para;
      }
      continue;
    }

    // Split overly long paragraph along sentence boundaries
    const sentences = para.split(/(?<=[.!?])\s+/);
    for (const s of sentences) {
      if (s.length > maxChars) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        for (let i = 0; i < s.length; i += maxChars) {
          chunks.push(s.slice(i, i + maxChars).trim());
        }
      } else {
        const candidate = current ? `${current} ${s}` : s;
        if (candidate.length <= maxChars) {
          current = candidate;
        } else {
          if (current) chunks.push(current);
          current = s;
        }
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.filter(Boolean);
}

/**
 * Pure helper: constructs an effective instruction prompt for Flan-T5-small.
 */
export function buildLocalAiPrompt(chunk: string, mode: LocalTextAiMode): string {
  const clean = chunk.trim();
  if (mode === 'summarize') {
    return `Summarize the following text concisely in 1 to 2 clear sentences:\n${clean}`;
  }
  return `Fix spelling, grammar, and clarity while keeping the same meaning:\n${clean}`;
}

async function detectTextAiDevice(): Promise<'webgpu' | 'wasm'> {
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

export async function disposeTextAiPipeline(): Promise<void> {
  const pending = cachedTextAiPromise;
  cachedTextAiPromise = null;
  cachedTextAiDevice = null;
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

async function getOrCreateTextAiPipeline(
  device: 'webgpu' | 'wasm',
  onProgress?: (pct: number, label: string) => void
): Promise<Text2TextFn> {
  if (cachedTextAiPromise && cachedTextAiDevice === device) {
    return cachedTextAiPromise;
  }
  if (cachedTextAiPromise) {
    await disposeTextAiPipeline();
  }
  cachedTextAiDevice = device;
  const fileProgress = new Map<string, number>();

  cachedTextAiPromise = (async () => {
    const transformers = await import('@huggingface/transformers');
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;

    const pipe = await transformers.pipeline(
      'text2text-generation',
      TEXT_AI_MODEL_ID,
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
                  : 0.25;
            fileProgress.set(key, ratio);
            let avg = 0;
            for (const v of fileProgress.values()) avg += v;
            avg /= Math.max(1, fileProgress.size);
            onProgress(
              Math.min(86, Math.max(10, Math.round(10 + avg * 76))),
              'Caching Local AI Writing Model...'
            );
          } else if (info.status === 'ready') {
            onProgress(88, `Running offline AI (${device === 'webgpu' ? 'WebGPU' : 'WASM'})...`);
          }
        },
      } as unknown as Parameters<typeof transformers.pipeline>[2]
    );
    return pipe as unknown as Text2TextFn;
  })();

  cachedTextAiPromise.catch(() => {
    cachedTextAiPromise = null;
    cachedTextAiDevice = null;
  });

  return cachedTextAiPromise;
}

/**
 * Runs offline seq2seq summarization or grammar polishing locally in the browser
 * via Xenova/flan-t5-small (lazy-loaded on click, zero API keys, zero uploads).
 */
export async function runLocalAiTextRewrite(
  text: string,
  mode: LocalTextAiMode,
  onProgress?: (pct: number, label: string) => void
): Promise<string> {
  const chunks = chunkTextForLocalAi(text, 1100);
  if (chunks.length === 0) return '';

  let device = await detectTextAiDevice();
  onProgress?.(6, `Initializing local AI (${device === 'webgpu' ? 'WebGPU' : 'WASM'})...`);

  let pipe: Text2TextFn;
  try {
    pipe = await getOrCreateTextAiPipeline(device, onProgress);
  } catch (err) {
    if (device === 'webgpu') {
      device = 'wasm';
      onProgress?.(35, 'Switching local AI to WASM CPU...');
      pipe = await getOrCreateTextAiPipeline('wasm', onProgress);
    } else {
      throw err;
    }
  }

  const results: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const stepPct = Math.round(88 + ((i + 1) / chunks.length) * 10);
    onProgress?.(
      stepPct,
      chunks.length > 1
        ? `${mode === 'summarize' ? 'Summarizing' : 'Polishing'} part ${i + 1}/${chunks.length}...`
        : mode === 'summarize'
          ? 'Summarizing locally...'
          : 'Polishing grammar locally...'
    );
    const prompt = buildLocalAiPrompt(chunks[i], mode);
    const out = await pipe(prompt, {
      max_new_tokens: mode === 'summarize' ? 128 : 220,
      do_sample: false,
    });
    const first = Array.isArray(out) ? out[0] : out;
    const generated =
      first && typeof first === 'object' && 'generated_text' in first
        ? String((first as { generated_text?: unknown }).generated_text ?? '').trim()
        : '';
    results.push(generated || chunks[i]);
  }

  onProgress?.(100, 'Done');
  return results.join(mode === 'summarize' ? ' ' : '\n\n').trim();
}
