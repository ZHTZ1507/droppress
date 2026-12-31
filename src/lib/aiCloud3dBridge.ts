/**
 * Zero-Key Public Hugging Face Gradio Space Bridge for True 360° 3D Generation:
 * - Image-to-3D multi-Space failover: stabilityai/TripoSR -> JeffreyXiang/TRELLIS -> Tencent/Hunyuan3D-2
 * - Text-to-Concept-Image multi-Space failover: black-forest-labs/FLUX.1-schnell -> stabilityai/sdxl-turbo
 *
 * Dynamically imports @gradio/client ONLY when invoked so initial load stays instant.
 * If offline, CORS-blocked, rate-limited, or queued, returns null cleanly so the UI shows
 * a non-blocking retry banner and generates an instant local 3D mesh instead.
 */

export interface Cloud3DResult {
  blob: Blob;
  filename: string;
  ext: 'glb' | 'obj';
  spaceId: string;
}

export interface CloudConceptImageResult {
  blob: Blob;
  spaceId: string;
  mimeType: string;
}

export const CLOUD_3D_SPACES: readonly { spaceId: string; label: string; apiCandidates: readonly string[] }[] = [
  { spaceId: 'stabilityai/TripoSR', label: 'TripoSR', apiCandidates: ['/generate', '/run'] },
  { spaceId: 'JeffreyXiang/TRELLIS', label: 'TRELLIS', apiCandidates: ['/generate_and_extract_glb', '/generate'] },
  { spaceId: 'Tencent/Hunyuan3D-2', label: 'Hunyuan3D-2', apiCandidates: ['/generation_all', '/shape_generation', '/generate'] },
];

export const CLOUD_TEXT_TO_IMAGE_SPACES: readonly { spaceId: string; label: string; apiCandidates: readonly string[] }[] = [
  { spaceId: 'black-forest-labs/FLUX.1-schnell', label: 'FLUX.1-schnell', apiCandidates: ['/infer', '/predict'] },
  { spaceId: 'stabilityai/sdxl-turbo', label: 'SDXL-Turbo', apiCandidates: ['/infer', '/predict'] },
];

/**
 * Pure helper that wraps a user's 3D object prompt into a studio product shot prompt
 * ideal for clean background removal and 360° mesh reconstruction.
 */
export function buildConceptImagePrompt(rawPrompt: string): string {
  const clean = (rawPrompt || '').trim();
  if (!clean) return 'sleek minimalist 3d object, studio product shot, centered, pure solid white background';
  if (/white background|studio product/i.test(clean)) return clean;
  return `${clean}, single centered object, studio product shot, pure solid white background, crisp lighting, clean 3d render`;
}

/**
 * Pure helper extracting a downloadable .GLB or .OBJ URL from varying Gradio prediction payloads.
 */
export function extractModelUrl(data: unknown): string | null {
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
      if (/\.(glb|obj)(\?|$)/i.test(rec.url) || String(rec.orig_name || '').match(/\.(glb|obj)$/i)) {
        return rec.url;
      }
      if (!rec.orig_name && !/\.(png|jpe?g|webp|mp4|webm)(\?|$)/i.test(rec.url)) {
        return rec.url;
      }
    }
    if (rec.value) {
      const found = extractModelUrl(rec.value);
      if (found) return found;
    }
    if (rec.model || rec.mesh || rec.video) {
      const found = extractModelUrl(rec.model ?? rec.mesh ?? rec.video);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Pure helper extracting a generated image URL from Gradio FLUX / SDXL-Turbo payloads.
 */
export function extractImageUrl(data: unknown): string | null {
  if (!data) return null;
  if (
    typeof data === 'string' &&
    (/^https?:\/\//i.test(data) || /^data:image\//i.test(data))
  ) {
    return data;
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = extractImageUrl(item);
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
      const found = extractImageUrl(rec.value);
      if (found) return found;
    }
    if (rec.image) {
      const found = extractImageUrl(rec.image);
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

type GradioClientLike = {
  predict: (endpoint: string, params: unknown) => Promise<{ data?: unknown }>;
};

async function loadGradioClient(): Promise<{
  Client: { connect: (space: string) => Promise<GradioClientLike> };
} | null> {
  try {
    return (await import('@gradio/client')) as unknown as {
      Client: { connect: (space: string) => Promise<GradioClientLike> };
    };
  } catch {
    return null;
  }
}

/**
 * Generates a studio concept image on a neutral white background via keyless public Spaces
 * (FLUX.1-schnell -> SDXL-Turbo failover) for Text-to-3D reconstruction.
 */
export async function tryFreeCloudTextToImage(
  userPrompt: string,
  options: {
    timeoutMs?: number;
    onProgress?: (pct: number, label: string) => void;
  } = {}
): Promise<CloudConceptImageResult | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  const ClientMod = await loadGradioClient();
  if (!ClientMod) return null;

  const studioPrompt = buildConceptImagePrompt(userPrompt);
  const timeoutMs = options.timeoutMs ?? 20000;

  for (const space of CLOUD_TEXT_TO_IMAGE_SPACES) {
    options.onProgress?.(12, `Generating studio concept via ${space.label}…`);
    try {
      const client = await withTimeout(
        ClientMod.Client.connect(space.spaceId),
        8000,
        space.spaceId
      );
      for (const api of space.apiCandidates) {
        try {
          const prediction = await withTimeout(
            client.predict(api, {
              prompt: studioPrompt,
              seed: 0,
              randomize_seed: true,
              width: 768,
              height: 768,
              num_inference_steps: 4,
            }),
            timeoutMs,
            `${space.spaceId}${api}`
          );
          const url = extractImageUrl(prediction?.data);
          if (!url) continue;
          const res = await withTimeout(fetch(url), 10000, 'concept image download');
          if (!res.ok) continue;
          const blob = await res.blob();
          if (blob.size < 400) continue;
          return {
            blob,
            spaceId: space.spaceId,
            mimeType: blob.type || 'image/webp',
          };
        } catch {
          continue;
        }
      }
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Reconstructs a true watertight 360° textured .GLB mesh via keyless public GPU Spaces
 * with automatic failover: stabilityai/TripoSR -> JeffreyXiang/TRELLIS -> Tencent/Hunyuan3D-2.
 */
export async function tryFreeCloudImageTo3D(
  imageBlob: Blob,
  baseName: string,
  optionsOrTimeout:
    | number
    | {
        timeoutMs?: number;
        onProgress?: (pct: number, label: string) => void;
      } = 22000
): Promise<Cloud3DResult | null> {
  const timeoutMs = typeof optionsOrTimeout === 'number' ? optionsOrTimeout : (optionsOrTimeout.timeoutMs ?? 22000);
  const onProgress = typeof optionsOrTimeout === 'object' ? optionsOrTimeout.onProgress : undefined;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const ClientMod = await loadGradioClient();
  if (!ClientMod) return null;

  for (let i = 0; i < CLOUD_3D_SPACES.length; i++) {
    const endpoint = CLOUD_3D_SPACES[i];
    const basePct = 38 + i * 16;
    onProgress?.(
      basePct,
      `2/3 Reconstructing 360° Mesh on Free GPU (${endpoint.label})…`
    );

    try {
      const client = await withTimeout(
        ClientMod.Client.connect(endpoint.spaceId),
        9000,
        endpoint.spaceId
      );

      for (const apiName of endpoint.apiCandidates) {
        try {
          const prediction = await withTimeout(
            client.predict(apiName, {
              input_image: imageBlob,
              image: imageBlob,
              do_remove_background: false,
            }),
            timeoutMs,
            `${endpoint.spaceId}${apiName}`
          );
          const url = extractModelUrl(prediction?.data);
          if (!url) continue;

          onProgress?.(86, '3/3 Loading PBR .GLB…');
          const res = await withTimeout(fetch(url), 14000, 'model download');
          if (!res.ok) continue;
          const blob = await res.blob();
          if (blob.size < 200) continue;
          const ext: 'glb' | 'obj' = url.toLowerCase().includes('.obj') ? 'obj' : 'glb';
          const stem = baseName.replace(/\.[^.]+$/, '') || 'cloud-model';
          return {
            blob,
            filename: `${stem}-360.${ext}`,
            ext,
            spaceId: endpoint.spaceId,
          };
        } catch {
          continue;
        }
      }
    } catch {
      // Queue full, CORS blocked, sleeping Space, or network timeout -> try next Space
      continue;
    }
  }
  return null;
}
