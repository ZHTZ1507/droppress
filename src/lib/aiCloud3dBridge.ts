/**
 * Optional Zero-Key Public Hugging Face Gradio Space Bridge.
 * Dynamically imports @gradio/client ONLY when the user toggles "AI Cloud Boost (Free · No Key)".
 * If offline, CORS-blocked, rate-limited, or queued, returns null cleanly so the UI seamlessly
 * falls back to our instant (<0.5s) local 360° Volumetric Sculptor.
 */

export interface Cloud3DResult {
  blob: Blob;
  filename: string;
  ext: 'glb' | 'obj';
  spaceId: string;
}

const PUBLIC_SPACES: { spaceId: string; apiName: string }[] = [
  { spaceId: 'stabilityai/TripoSR', apiName: '/generate' },
  { spaceId: 'JeffreyXiang/TRELLIS', apiName: '/generate_and_extract_glb' },
];

function extractModelUrl(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === 'string' && /^https?:\/\//i.test(data) && /\.(glb|obj)(\?|$)/i.test(data)) {
    return data;
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = extractModelUrl(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof data === 'object') {
    const rec = data as Record<string, unknown>;
    if (typeof rec.url === 'string' && /^https?:\/\//i.test(rec.url)) {
      return rec.url;
    }
    if (rec.value) {
      const found = extractModelUrl(rec.value);
      if (found) return found;
    }
    if (rec.video || rec.model) {
      const found = extractModelUrl(rec.model ?? rec.video);
      if (found) return found;
    }
  }
  return null;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer = 0;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function tryFreeCloudImageTo3D(
  imageBlob: Blob,
  baseName: string,
  timeoutMs = 16000
): Promise<Cloud3DResult | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  let ClientMod: { Client: { connect: (space: string) => Promise<{ predict: (endpoint: string, params: unknown) => Promise<{ data?: unknown }> }> } };
  try {
    ClientMod = (await import('@gradio/client')) as unknown as typeof ClientMod;
  } catch {
    return null;
  }

  for (const endpoint of PUBLIC_SPACES) {
    try {
      const client = await withTimeout(
        ClientMod.Client.connect(endpoint.spaceId),
        8000,
        endpoint.spaceId
      );
      const prediction = await withTimeout(
        client.predict(endpoint.apiName, {
          input_image: imageBlob,
          image: imageBlob,
        }),
        timeoutMs,
        endpoint.spaceId
      );
      const url = extractModelUrl(prediction?.data);
      if (!url) continue;

      const res = await withTimeout(fetch(url), 10000, 'model download');
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size < 200) continue;
      const ext: 'glb' | 'obj' = url.toLowerCase().includes('.obj') ? 'obj' : 'glb';
      const stem = baseName.replace(/\.[^.]+$/, '') || 'cloud-model';
      return {
        blob,
        filename: `${stem}-ai.${ext}`,
        ext,
        spaceId: endpoint.spaceId,
      };
    } catch {
      // Queue full, CORS blocked, sleeping Space, or network timeout -> try next / fallback locally
      continue;
    }
  }
  return null;
}
