import { diffLines } from 'diff';

export type DiffRowKind = 'equal' | 'add' | 'remove' | 'modify';

export interface SideBySideDiffRow {
  leftNum: number | null;
  leftText: string;
  rightNum: number | null;
  rightText: string;
  kind: DiffRowKind;
}

export interface DiffResult {
  rows: SideBySideDiffRow[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
}

function splitLinesPreserve(value: string): string[] {
  if (!value) return [];
  const lines = value.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

/**
 * Converts two text buffers into aligned side-by-side diff rows with line numbers.
 */
export function buildSideBySideDiff(beforeText: string, afterText: string): DiffResult {
  const parts = diffLines(beforeText, afterText);
  const rows: SideBySideDiffRow[] = [];
  let leftNum = 1;
  let rightNum = 1;
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  let i = 0;
  while (i < parts.length) {
    const part = parts[i];

    // Pair removed immediately followed by added as side-by-side modifications
    if (part.removed && i + 1 < parts.length && parts[i + 1].added) {
      const remLines = splitLinesPreserve(part.value);
      const addLines = splitLinesPreserve(parts[i + 1].value);
      const maxLen = Math.max(remLines.length, addLines.length);

      for (let k = 0; k < maxLen; k++) {
        const hasLeft = k < remLines.length;
        const hasRight = k < addLines.length;
        if (hasLeft) removedCount++;
        if (hasRight) addedCount++;
        rows.push({
          leftNum: hasLeft ? leftNum++ : null,
          leftText: hasLeft ? remLines[k] : '',
          rightNum: hasRight ? rightNum++ : null,
          rightText: hasRight ? addLines[k] : '',
          kind: hasLeft && hasRight ? 'modify' : hasLeft ? 'remove' : 'add',
        });
      }
      i += 2;
      continue;
    }

    const lines = splitLinesPreserve(part.value);
    if (part.removed) {
      for (const line of lines) {
        removedCount++;
        rows.push({
          leftNum: leftNum++,
          leftText: line,
          rightNum: null,
          rightText: '',
          kind: 'remove',
        });
      }
    } else if (part.added) {
      for (const line of lines) {
        addedCount++;
        rows.push({
          leftNum: null,
          leftText: '',
          rightNum: rightNum++,
          rightText: line,
          kind: 'add',
        });
      }
    } else {
      for (const line of lines) {
        unchangedCount++;
        rows.push({
          leftNum: leftNum++,
          leftText: line,
          rightNum: rightNum++,
          rightText: line,
          kind: 'equal',
        });
      }
    }
    i++;
  }

  return { rows, addedCount, removedCount, unchangedCount };
}
