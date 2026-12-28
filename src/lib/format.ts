import type { FileKind } from './types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIdx]}`;
}

export interface SavingsSummary {
  originalBytes: number;
  newBytes: number;
  deltaBytes: number;
  percentSaved: number; // positive when smaller, negative when larger
  label: string;
  isSmaller: boolean;
}

export function computeSavings(originalBytes: number, newBytes: number): SavingsSummary {
  const safeOrig = Math.max(0, originalBytes);
  const safeNew = Math.max(0, newBytes);
  const deltaBytes = safeOrig - safeNew;
  const percentSaved = safeOrig > 0 ? Math.round((deltaBytes / safeOrig) * 100) : 0;
  const isSmaller = deltaBytes > 0;
  const pctLabel =
    percentSaved > 0 ? `-${percentSaved}%` : percentSaved < 0 ? `+${Math.abs(percentSaved)}%` : '0%';
  return {
    originalBytes: safeOrig,
    newBytes: safeNew,
    deltaBytes,
    percentSaved,
    label: `${formatBytes(safeOrig)} → ${formatBytes(safeNew)} (${pctLabel})`,
    isSmaller,
  };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}:${String(remMins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function detectFileKind(file: { type?: string; name?: string }): FileKind {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();

  if (type === 'image/gif' || name.endsWith('.gif')) {
    return 'gif';
  }
  if (
    type.startsWith('image/') ||
    /\.(png|jpe?g|webp|avif|bmp|tiff?|heic|heif|svg)$/.test(name)
  ) {
    return 'image';
  }
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    type.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|mkv|avi|ogv|3gp)$/.test(name)
  ) {
    return 'video';
  }
  return 'unsupported';
}

export function getExtensionForMime(mime: string): string {
  switch (mime) {
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/avif':
      return 'avif';
    case 'image/x-icon':
      return 'ico';
    case 'application/pdf':
      return 'pdf';
    case 'video/webm':
      return 'webm';
    case 'video/mp4':
      return 'mp4';
    case 'application/zip':
      return 'zip';
    default:
      return 'bin';
  }
}

export function swapExtension(filename: string, newExt: string, suffix = ''): string {
  const cleanExt = newExt.replace(/^\./, '');
  const dotIdx = filename.lastIndexOf('.');
  const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const safeBase = base.trim() || 'droppress-output';
  return `${safeBase}${suffix}.${cleanExt}`;
}

export function getKindLabel(kind: FileKind): string {
  switch (kind) {
    case 'image':
      return 'Image';
    case 'pdf':
      return 'PDF';
    case 'video':
      return 'Video';
    case 'gif':
      return 'GIF';
    default:
      return 'Unsupported';
  }
}
