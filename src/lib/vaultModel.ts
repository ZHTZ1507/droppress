export type VaultEntryKind =
  | 'image'
  | 'video'
  | 'pdf'
  | 'audio'
  | 'text'
  | 'code'
  | 'archive';

export type VaultEntryRole = 'original' | 'enhanced';

export type VaultFilter = 'all' | 'enhanced' | 'originals' | 'images' | 'videos' | 'pdfs';

export interface VaultRecordMetadata {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  originalSize?: number;
  percentSaved?: number;
  role: VaultEntryRole;
  kind: VaultEntryKind;
  toolUsed: string;
  pairedOriginalId?: string;
  createdAt: number;
  updatedAt: number;
  width?: number;
  height?: number;
  duration?: number;
  pageCount?: number;
}

export interface VaultRecord extends VaultRecordMetadata {
  blob: Blob;
}

export interface VaultStats {
  totalCount: number;
  totalBytes: number;
  enhancedCount: number;
  originalCount: number;
  totalSavedBytes: number;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'ico', 'bmp', 'svg', 'heic']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'ogg', 'aac', 'flac', 'opus']);
const CODE_EXTS = new Set([
  'json',
  'csv',
  'js',
  'mjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'html',
  'htm',
  'css',
  'xml',
  'sql',
  'yaml',
  'yml',
]);
const ARCHIVE_EXTS = new Set(['zip', 'tar', 'gz']);

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function classifyVaultKind(mimeType: string, name: string): VaultEntryKind {
  const mime = (mimeType || '').toLowerCase();
  const ext = getExt(name);

  if (mime.startsWith('image/') || IMAGE_EXTS.has(ext)) return 'image';
  if (mime.startsWith('video/') || VIDEO_EXTS.has(ext)) return 'video';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('audio/') || AUDIO_EXTS.has(ext)) return 'audio';
  if (mime === 'application/zip' || ARCHIVE_EXTS.has(ext)) return 'archive';
  if (
    mime === 'application/json' ||
    mime === 'text/csv' ||
    mime === 'text/html' ||
    mime === 'text/css' ||
    mime.includes('javascript') ||
    mime.includes('xml') ||
    CODE_EXTS.has(ext)
  ) {
    return 'code';
  }
  return 'text';
}

export function computeSavingsPercent(originalSize?: number, newSize?: number): number | undefined {
  if (typeof originalSize !== 'number' || typeof newSize !== 'number' || originalSize <= 0) {
    return undefined;
  }
  const pct = Math.round(((originalSize - newSize) / originalSize) * 100);
  return pct > 0 ? pct : undefined;
}

export function sanitizeVaultFilename(input: string, fallback = 'untitled-file'): string {
  const trimmed = input.trim().replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '-');
  const collapsed = trimmed.replace(/\s+/g, ' ').slice(0, 140);
  return collapsed || fallback;
}

export function filterVaultRecords<T extends VaultRecordMetadata>(
  records: readonly T[],
  filter: VaultFilter,
  query = ''
): T[] {
  const q = query.trim().toLowerCase();
  return records.filter((rec) => {
    if (filter === 'enhanced' && rec.role !== 'enhanced') return false;
    if (filter === 'originals' && rec.role !== 'original') return false;
    if (filter === 'images' && rec.kind !== 'image') return false;
    if (filter === 'videos' && rec.kind !== 'video') return false;
    if (filter === 'pdfs' && rec.kind !== 'pdf') return false;
    if (q) {
      const hay = `${rec.name} ${rec.toolUsed} ${rec.kind}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeVaultStats(records: readonly VaultRecordMetadata[]): VaultStats {
  let totalBytes = 0;
  let enhancedCount = 0;
  let originalCount = 0;
  let totalSavedBytes = 0;

  for (const r of records) {
    totalBytes += Math.max(0, r.size);
    if (r.role === 'enhanced') {
      enhancedCount++;
      if (typeof r.originalSize === 'number' && r.originalSize > r.size) {
        totalSavedBytes += r.originalSize - r.size;
      }
    } else {
      originalCount++;
    }
  }

  return {
    totalCount: records.length,
    totalBytes,
    enhancedCount,
    originalCount,
    totalSavedBytes,
  };
}

export function deduplicateZipFilename(name: string, used: Set<string>): string {
  const clean = sanitizeVaultFilename(name, 'file');
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let n = 2;
  while (used.has(`${base}-${n}${ext}`)) n++;
  const next = `${base}-${n}${ext}`;
  used.add(next);
  return next;
}

export function findCounterpartEntry<T extends VaultRecordMetadata>(
  entry: T,
  allEntries: readonly T[]
): T | null {
  if (entry.role === 'enhanced' && entry.pairedOriginalId) {
    return allEntries.find((e) => e.id === entry.pairedOriginalId) || null;
  }
  if (entry.role === 'original') {
    return (
      allEntries.find((e) => e.role === 'enhanced' && e.pairedOriginalId === entry.id) || null
    );
  }
  return null;
}
