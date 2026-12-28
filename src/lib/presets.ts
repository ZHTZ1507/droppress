import type { Preset } from './types';

export const CUSTOM_PRESETS_STORAGE_KEY = 'droppress.customPresets.v1';

export const DEFAULT_PRESETS: Preset[] = [
  {
    id: 'discord-10',
    name: 'Discord 10MB',
    description: 'Fits standard 10 MB upload cap',
    category: 'all',
    image: { format: 'image/webp', quality: 82, maxDimension: 1920, targetSizeMb: 9.8 },
    video: { targetSizeMb: 9.6, audioKbps: 96, maxHeight: 720, fps: 30, muteAudio: false },
  },
  {
    id: 'discord-25',
    name: 'Discord 25MB',
    description: 'Higher clarity for 25 MB limit',
    category: 'video',
    video: { targetSizeMb: 24, audioKbps: 128, maxHeight: 1080, fps: 30, muteAudio: false },
  },
  {
    id: 'email-20',
    name: 'Email 20MB',
    description: 'Safe attachment budget for mail apps',
    category: 'all',
    image: { format: 'image/jpeg', quality: 84, maxDimension: 2560, targetSizeMb: 19 },
    video: { targetSizeMb: 19, audioKbps: 96, maxHeight: 720, fps: 30, muteAudio: false },
  },
  {
    id: 'webp-80',
    name: 'WebP 80%',
    description: 'Crisp modern web assets',
    category: 'image',
    image: { format: 'image/webp', quality: 80, maxDimension: 0, targetSizeMb: null },
  },
  {
    id: 'avif-65',
    name: 'AVIF 65%',
    description: 'Smallest photo output (auto fallback)',
    category: 'image',
    image: { format: 'image/avif', quality: 65, maxDimension: 0, targetSizeMb: null },
  },
  {
    id: 'privacy-jpeg',
    name: 'Clean JPEG',
    description: 'Strip EXIF & save portable JPEG',
    category: 'image',
    isProOnly: true,
    image: { format: 'image/jpeg', quality: 86, maxDimension: 1920, stripMetadata: true, targetSizeMb: null },
  },
];

export function validateCustomPreset(input: {
  name: string;
  description?: string;
  category: 'all' | 'image' | 'video';
  image?: Preset['image'];
  video?: Preset['video'];
}): Preset {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Preset name is required.');
  }
  if (trimmedName.length > 28) {
    throw new Error('Preset name must be 28 characters or fewer.');
  }
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmedName,
    description: (input.description || 'Saved custom preset').trim().slice(0, 60),
    category: input.category,
    isCustom: true,
    image: input.image,
    video: input.video,
  };
}

export function loadCustomPresets(): Preset[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is Preset =>
        Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && p.isCustom)
    );
  } catch {
    return [];
  }
}

export function saveCustomPresets(presets: Preset[]): void {
  try {
    window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage errors
  }
}
