import { diffLines, type Change } from 'diff';
import { dump as yamlDump, load as yamlLoad } from 'js-yaml';
import { format as formatSqlQuery } from 'sql-formatter';

export type CodeLanguage = 'json' | 'xml' | 'sql' | 'html' | 'css';

/**
 * Pure local best-effort repair for broken JSON (comments, single quotes, trailing commas, unquoted keys).
 */
export function autoRepairJson(raw: string): string {
  let s = raw.trim();
  // Remove single-line // and multi-line /* */ comments outside strings
  s = s.replace(/\/\*[\s\S]*?\*\//g, '');
  s = s.replace(/(^|\s)\/\/.*$/gm, '$1');
  // Replace curly smart quotes with straight quotes
  s = s.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'");
  // Convert single-quoted strings to double-quoted strings
  s = s.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_, inner) =>
    `"${inner.replace(/"/g, '\\"')}"`
  );
  // Quote unquoted object keys: { foo: 1, bar_baz: "x" }
  s = s.replace(/([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)(\s*:)/g, '$1"$2"$3');
  // Remove trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, '$1');
  // Convert Python-style booleans / None
  s = s.replace(/:\s*True\b/g, ': true').replace(/:\s*False\b/g, ': false').replace(/:\s*None\b/g, ': null');

  const parsed = JSON.parse(s);
  return JSON.stringify(parsed, null, 2);
}

function beautifyMarkup(raw: string): string {
  const tokens = raw.replace(/>\s+</g, '><').trim().split(/(<[^>]+>)/g).filter(Boolean);
  let indent = 0;
  const lines: string[] = [];
  const voidTags = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;

  for (const tok of tokens) {
    if (tok.startsWith('</')) {
      indent = Math.max(0, indent - 1);
      lines.push(`${'  '.repeat(indent)}${tok.trim()}`);
    } else if (tok.startsWith('<')) {
      const tagMatch = tok.match(/^<\s*([A-Za-z0-9:-]+)/);
      const tagName = tagMatch ? tagMatch[1] : '';
      const selfClosing = tok.endsWith('/>') || tok.startsWith('<?') || tok.startsWith('<!') || voidTags.test(tagName);
      lines.push(`${'  '.repeat(indent)}${tok.trim()}`);
      if (!selfClosing && tagName) indent++;
    } else if (tok.trim()) {
      lines.push(`${'  '.repeat(indent)}${tok.trim()}`);
    }
  }
  return lines.join('\n');
}

function beautifyCss(raw: string): string {
  return raw
    .replace(/\/\*[\s\S]*?\*\//g, (m) => `\n${m}\n`)
    .replace(/\s*{\s*/g, ' {\n  ')
    .replace(/;\s*/g, ';\n  ')
    .replace(/\s*}\s*/g, '\n}\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function autoRepairCss(raw: string): string {
  let s = raw.trim();
  const opens = (s.match(/\{/g) || []).length;
  const closes = (s.match(/\}/g) || []).length;
  // Insert missing semicolons between property lines
  s = s.replace(/([a-zA-Z0-9)%'"#])\s*\n(\s*[a-z-]+\s*:)/g, '$1;\n$2');
  if (opens > closes) {
    s += '\n' + '}'.repeat(opens - closes);
  }
  return beautifyCss(s);
}

export function autoRepairHtml(raw: string): string {
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const stack: string[] = [];
  const tagRe = /<\/?([A-Za-z][A-Za-z0-9-]*)[^>]*\/?>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(raw)) !== null) {
    const full = match[0];
    const tag = match[1].toLowerCase();
    if (full.endsWith('/>') || voidTags.has(tag)) continue;
    if (full.startsWith('</')) {
      const idx = stack.lastIndexOf(tag);
      if (idx !== -1) stack.splice(idx, 1);
    } else {
      stack.push(tag);
    }
  }
  const closing = stack.reverse().map((t) => `</${t}>`).join('');
  return beautifyMarkup(raw + closing);
}

export function formatCode(raw: string, lang: CodeLanguage): { output: string; valid: boolean; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { output: '', valid: true, message: 'Ready' };

  try {
    if (lang === 'json') {
      const parsed = JSON.parse(trimmed);
      return { output: JSON.stringify(parsed, null, 2), valid: true, message: 'Valid JSON' };
    }
    if (lang === 'sql') {
      return { output: formatSqlQuery(trimmed), valid: true, message: 'Formatted SQL' };
    }
    if (lang === 'css') {
      return { output: beautifyCss(trimmed), valid: true, message: 'Formatted CSS' };
    }
    return { output: beautifyMarkup(trimmed), valid: true, message: `Formatted ${lang.toUpperCase()}` };
  } catch (err) {
    return {
      output: raw,
      valid: false,
      message: err instanceof Error ? err.message : 'Syntax error',
    };
  }
}

export function minifyCode(raw: string, lang: CodeLanguage): { output: string; valid: boolean; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { output: '', valid: true, message: 'Ready' };
  try {
    if (lang === 'json') {
      return { output: JSON.stringify(JSON.parse(trimmed)), valid: true, message: 'Minified JSON' };
    }
    if (lang === 'css') {
      return {
        output: trimmed
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .replace(/\s*([{}:;,])\s*/g, '$1')
          .replace(/;}/g, '}')
          .trim(),
        valid: true,
        message: 'Minified CSS',
      };
    }
    return {
      output: trimmed.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim(),
      valid: true,
      message: `Minified ${lang.toUpperCase()}`,
    };
  } catch (err) {
    return { output: raw, valid: false, message: err instanceof Error ? err.message : 'Minify failed' };
  }
}

export function jsonToTypeScript(jsonStr: string, rootName = 'RootObject'): string {
  const parsed = JSON.parse(jsonStr);
  const inferType = (val: unknown, indent = 0): string => {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (val.length === 0) return 'unknown[]';
      const inner = Array.from(new Set(val.map((v) => inferType(v, indent)))).join(' | ');
      return inner.includes('|') ? `(${inner})[]` : `${inner}[]`;
    }
    if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      if (entries.length === 0) return 'Record<string, unknown>';
      const pad = '  '.repeat(indent + 1);
      const closePad = '  '.repeat(indent);
      const lines = entries.map(([k, v]) => {
        const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return `${pad}${key}: ${inferType(v, indent + 1)};`;
      });
      return `{\n${lines.join('\n')}\n${closePad}}`;
    }
    return typeof val;
  };
  return `export interface ${rootName} ${inferType(parsed, 0)}\n`;
}

export function jsonToCsv(jsonStr: string): string {
  const data = JSON.parse(jsonStr);
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0 || typeof rows[0] !== 'object' || rows[0] === null) {
    throw new Error('JSON must be an array of objects or a single object.');
  }
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r as Record<string, unknown>))));
  const esc = (v: unknown) => {
    const str = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [
    headers.map(esc).join(','),
    ...rows.map((r) => headers.map((h) => esc((r as Record<string, unknown>)[h])).join(',')),
  ].join('\n');
}

export function csvToJson(csvStr: string): string {
  const lines = csvStr.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error('CSV requires a header row and at least one data row.');
  const splitRow = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const headers = splitRow(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const vals = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    return obj;
  });
  return JSON.stringify(rows, null, 2);
}

export function jsonToYaml(jsonStr: string): string {
  return yamlDump(JSON.parse(jsonStr), { indent: 2 });
}

export function yamlToJson(yamlStr: string): string {
  return JSON.stringify(yamlLoad(yamlStr), null, 2);
}

export function decodeJwtPayload(token: string): string {
  const parts = token.trim().split('.');
  if (parts.length < 2) throw new Error('JWT must contain header.payload.signature parts.');
  const dec = (seg: string) => {
    const pad = seg.replace(/-/g, '+').replace(/_/g, '/');
    const full = pad + '='.repeat((4 - (pad.length % 4)) % 4);
    return JSON.parse(atob(full));
  };
  return JSON.stringify(
    { header: dec(parts[0]), payload: dec(parts[1]), signaturePresent: Boolean(parts[2]) },
    null,
    2
  );
}

export function computeLineDiff(before: string, after: string): Change[] {
  return diffLines(before, after);
}
