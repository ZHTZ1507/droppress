export interface BatchRenameOptions {
  pattern?: string;
  prefix?: string;
  suffix?: string;
  slugify?: boolean;
  appendDate?: boolean;
  startIndex?: number;
  dateStr?: string;
}

export interface BatchRenamePreviewItem {
  id: string;
  oldName: string;
  nextName: string;
}

function splitBaseAndExt(name: string): { base: string; ext: string } {
  const clean = name.trim() || 'file';
  const dot = clean.lastIndexOf('.');
  if (dot > 0 && dot < clean.length - 1) {
    return { base: clean.slice(0, dot), ext: clean.slice(dot) };
  }
  return { base: clean, ext: '' };
}

function toSlug(raw: string): string {
  const slugged = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slugged || 'file';
}

export function previewBatchRename(
  records: readonly { id: string; name: string }[],
  opts: BatchRenameOptions
): BatchRenamePreviewItem[] {
  const start = Math.max(1, Math.round(opts.startIndex ?? 1));
  const dateToken = opts.dateStr || new Date().toISOString().slice(0, 10);
  const used = new Set<string>();
  const rawPattern = (opts.pattern || '').trim();
  const prefix = (opts.prefix || '').trim();
  const suffix = (opts.suffix || '').trim();

  return records.map((rec, idx) => {
    const { base, ext } = splitBaseAndExt(rec.name);
    const seq = start + idx;
    const safeBase = opts.slugify ? toSlug(base) : base;

    let stem = safeBase;
    if (rawPattern) {
      stem = rawPattern
        .replace(/\{name\}/gi, safeBase)
        .replace(/\{date\}/gi, dateToken)
        .replace(/\{(0+\d*|#+)\}/g, (_, token: string) => String(seq).padStart(token.length, '0'))
        .replace(/\{n\}/gi, String(seq));
      if (stem === rawPattern && !/\{/.test(rawPattern)) {
        stem = `${rawPattern}-${String(seq).padStart(3, '0')}`;
      }
    }

    if (prefix) stem = `${prefix}${stem}`;
    if (suffix) stem = `${stem}${suffix}`;
    if (opts.appendDate && !rawPattern.toLowerCase().includes('{date}')) {
      stem = `${stem}-${dateToken}`;
    }
    if (opts.slugify) {
      stem = toSlug(stem);
    }

    let candidate = `${stem}${ext}`;
    if (used.has(candidate.toLowerCase())) {
      let dup = 2;
      while (used.has(`${stem}-${dup}${ext}`.toLowerCase())) {
        dup++;
      }
      candidate = `${stem}-${dup}${ext}`;
    }
    used.add(candidate.toLowerCase());

    return {
      id: rec.id,
      oldName: rec.name,
      nextName: candidate,
    };
  });
}
