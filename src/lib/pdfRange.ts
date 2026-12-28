/**
 * Parses a human-readable 1-based page range string such as "1-3, 5, 8-10"
 * into sorted, deduplicated 0-based page indices bounded by [0, maxPages - 1].
 */
export function parsePageRange(input: string, maxPages: number): number[] {
  if (maxPages <= 0) return [];
  const trimmed = input.trim();
  if (!trimmed) {
    return Array.from({ length: maxPages }, (_, i) => i);
  }

  const indices = new Set<number>();
  const tokens = trimmed.split(/[,;\s]+/).filter(Boolean);

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > end) {
        throw new Error(`Invalid page range "${token}". Use ascending numbers like 1-3.`);
      }
      if (start > maxPages) {
        throw new Error(`Page ${start} exceeds document length (${maxPages} pages).`);
      }
      const clampedEnd = Math.min(end, maxPages);
      for (let p = start; p <= clampedEnd; p++) {
        indices.add(p - 1);
      }
    } else if (/^\d+$/.test(token)) {
      const page = parseInt(token, 10);
      if (page < 1 || page > maxPages) {
        throw new Error(`Page ${page} is out of bounds (1–${maxPages}).`);
      }
      indices.add(page - 1);
    } else {
      throw new Error(`Unrecognized page token "${token}". Use numbers and ranges like "1-3, 5".`);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}
