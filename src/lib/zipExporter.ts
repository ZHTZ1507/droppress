import type { DropItem } from './types';
import { runWorkerZip } from './workerClient';

function deduplicateName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dotIdx = name.lastIndexOf('.');
  const base = dotIdx > 0 ? name.slice(0, dotIdx) : name;
  const ext = dotIdx > 0 ? name.slice(dotIdx) : '';
  let counter = 2;
  while (used.has(`${base}-${counter}${ext}`)) {
    counter++;
  }
  const finalName = `${base}-${counter}${ext}`;
  used.add(finalName);
  return finalName;
}

export async function exportBatchAsZip(items: DropItem[]): Promise<{ url: string; filename: string; size: number }> {
  const ready = items.filter((item) => item.output?.blob);
  if (ready.length === 0) {
    throw new Error('Process at least one file before exporting a ZIP archive.');
  }

  const usedNames = new Set<string>();
  const workerEntries: { name: string; buffer: ArrayBuffer }[] = [];
  for (const item of ready) {
    if (!item.output) continue;
    const entryName = deduplicateName(item.output.filename, usedNames);
    workerEntries.push({
      name: entryName,
      buffer: await item.output.blob.arrayBuffer(),
    });
  }

  // Try off-main-thread Web Worker compression first
  let blob = await runWorkerZip(workerEntries);
  if (!blob) {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const fallbackUsed = new Set<string>();
    for (const item of ready) {
      if (!item.output) continue;
      zip.file(deduplicateName(item.output.filename, fallbackUsed), item.output.blob);
    }
    blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return {
    url: URL.createObjectURL(blob),
    filename: `droppress-batch-${stamp}-${ready.length}-files.zip`,
    size: blob.size,
  };
}

export function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
