import type { ToolModule } from './smartRouter';

export const RETENTION_STATS_KEY = 'droppress.retention.stats.v1';
export const PINNED_TOOLS_KEY = 'droppress.pinned.tools.v1';
export const SOUND_ENABLED_KEY = 'droppress.sound.enabled.v1';
export const SPOTLIGHT_SEEN_KEY = 'droppress.spotlight.dismissed.v1';
export const SCRATCHPAD_NOTE_KEY = 'droppress.scratchpad.note.v1';

export interface RetentionStats {
  bytesSaved: number;
  filesProcessed: number;
}

const DEFAULT_STATS: RetentionStats = {
  bytesSaved: 0,
  filesProcessed: 0,
};

function safeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore private frame restrictions
  }
  return null;
}

export function loadRetentionStats(storage: Pick<Storage, 'getItem'> | null = safeStorage()): RetentionStats {
  if (!storage) return { ...DEFAULT_STATS };
  try {
    const raw = storage.getItem(RETENTION_STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<RetentionStats>;
    return {
      bytesSaved:
        typeof parsed.bytesSaved === 'number' && Number.isFinite(parsed.bytesSaved) && parsed.bytesSaved >= 0
          ? Math.round(parsed.bytesSaved)
          : 0,
      filesProcessed:
        typeof parsed.filesProcessed === 'number' && Number.isFinite(parsed.filesProcessed) && parsed.filesProcessed >= 0
          ? Math.round(parsed.filesProcessed)
          : 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveRetentionStats(
  stats: RetentionStats,
  storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(
      RETENTION_STATS_KEY,
      JSON.stringify({
        bytesSaved: Math.max(0, Math.round(stats.bytesSaved)),
        filesProcessed: Math.max(0, Math.round(stats.filesProcessed)),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function accumulateRetentionStats(
  current: RetentionStats,
  originalBytes: number,
  outputBytes: number,
  fileCount = 1
): RetentionStats {
  const savedDelta = Math.max(0, Math.round(originalBytes) - Math.round(outputBytes));
  const filesDelta = Math.max(1, Math.round(fileCount));
  return {
    bytesSaved: current.bytesSaved + savedDelta,
    filesProcessed: current.filesProcessed + filesDelta,
  };
}

export function isCelebrationSavings(originalBytes: number, outputBytes: number): boolean {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return false;
  if (!Number.isFinite(outputBytes) || outputBytes < 0) return false;
  const ratioSaved = (originalBytes - outputBytes) / originalBytes;
  return ratioSaved > 0.4;
}

const VALID_PINNABLE_TOOLS = new Set<ToolModule>([
  'media',
  'video',
  'pdf',
  'photo',
  'design',
  'studio3d',
  'audio',
  'text',
  'math',
  'forms',
  'code',
  'workspace',
  'utils',
]);

export function loadPinnedTools(storage: Pick<Storage, 'getItem'> | null = safeStorage()): ToolModule[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(PINNED_TOOLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is ToolModule => typeof id === 'string' && VALID_PINNABLE_TOOLS.has(id as ToolModule))
      .slice(0, 4);
  } catch {
    return [];
  }
}

export function savePinnedTools(
  tools: readonly ToolModule[],
  storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PINNED_TOOLS_KEY, JSON.stringify(tools.slice(0, 4)));
  } catch {
    // ignore storage errors
  }
}

export function togglePinnedTool(current: readonly ToolModule[], tool: ToolModule, max = 4): ToolModule[] {
  if (!VALID_PINNABLE_TOOLS.has(tool)) return [...current];
  if (current.includes(tool)) {
    return current.filter((t) => t !== tool);
  }
  const next = [...current, tool];
  if (next.length > max) {
    next.shift();
  }
  return next;
}

export function loadSoundEnabled(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(SOUND_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveSoundEnabled(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SOUND_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function isSpotlightDismissed(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(SPOTLIGHT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSpotlightDismissed(
  dismissed: boolean,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null = safeStorage()
): void {
  if (!storage) return;
  try {
    if (dismissed) storage.setItem(SPOTLIGHT_SEEN_KEY, '1');
    else storage.removeItem(SPOTLIGHT_SEEN_KEY);
  } catch {
    // ignore
  }
}

export function loadScratchpadNote(storage: Pick<Storage, 'getItem'> | null = safeStorage()): string {
  if (!storage) return '';
  try {
    return storage.getItem(SCRATCHPAD_NOTE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveScratchpadNote(
  note: string,
  storage: Pick<Storage, 'setItem'> | null = safeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SCRATCHPAD_NOTE_KEY, note);
  } catch {
    // ignore
  }
}
