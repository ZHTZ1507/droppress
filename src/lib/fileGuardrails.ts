/**
 * Memory guardrails for 100% client-side file processing.
 * Files larger than 250 MB trigger a non-blocking warning banner so users
 * understand large media uses local browser RAM.
 */
export const LARGE_FILE_WARNING_BYTES = 250 * 1024 * 1024;

export interface FileSizeLike {
  name: string;
  size: number;
}

export interface LargeFileReport {
  count: number;
  maxFile: FileSizeLike | null;
  totalLargeBytes: number;
  names: string[];
}

/**
 * Returns a summary of files exceeding the memory guardrail threshold (default 250 MB).
 */
export function detectLargeFiles(
  files: readonly FileSizeLike[],
  thresholdBytes: number = LARGE_FILE_WARNING_BYTES
): LargeFileReport {
  const oversized = files.filter((file) => Number.isFinite(file.size) && file.size > thresholdBytes);
  if (oversized.length === 0) {
    return { count: 0, maxFile: null, totalLargeBytes: 0, names: [] };
  }
  let maxFile = oversized[0];
  let totalLargeBytes = 0;
  for (const file of oversized) {
    totalLargeBytes += file.size;
    if (file.size > maxFile.size) maxFile = file;
  }
  return {
    count: oversized.length,
    maxFile,
    totalLargeBytes,
    names: oversized.map((f) => f.name),
  };
}

/**
 * Returns true if the keyboard event should open or toggle the shortcuts cheat sheet.
 */
export function isShortcutsCheatSheetKey(event: {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  isTyping?: boolean;
}): boolean {
  if (event.isTyping || event.metaKey || event.ctrlKey || event.altKey) return false;
  return event.key === '?';
}
