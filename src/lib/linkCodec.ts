export interface ShortLinkPayload {
  id: string;
  url: string;
  label?: string;
  createdAt: number;
}

export interface ShortLinkRecord extends ShortLinkPayload {
  hashToken: string;
  clicks: number;
}

export const SHORT_LINKS_STORAGE_KEY = 'droppress.shortlinks.v1';

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function randomBase62(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += BASE62[bytes[i] % BASE62.length];
  }
  return out;
}

export function normalizeTargetUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token: string): Uint8Array {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeShortLinkToken(payload: ShortLinkPayload): string {
  const compact = JSON.stringify({
    i: payload.id,
    u: payload.url,
    l: payload.label || undefined,
    t: payload.createdAt,
  });
  const bytes = new TextEncoder().encode(compact);
  return toBase64Url(bytes);
}

export function decodeShortLinkToken(token: string): ShortLinkPayload | null {
  try {
    const clean = token.trim().replace(/^#?r=/, '');
    if (!clean) return null;
    const json = new TextDecoder().decode(fromBase64Url(clean));
    const parsed = JSON.parse(json) as { i?: string; u?: string; l?: string; t?: number };
    if (!parsed.u) return null;
    const safeUrl = normalizeTargetUrl(parsed.u);
    if (!safeUrl) return null;
    return {
      id: parsed.i || 'link',
      url: safeUrl,
      label: parsed.l,
      createdAt: typeof parsed.t === 'number' ? parsed.t : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadShortLinks(): ShortLinkRecord[] {
  try {
    const raw = window.localStorage.getItem(SHORT_LINKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShortLinkRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveShortLinks(items: ShortLinkRecord[]): void {
  try {
    window.localStorage.setItem(SHORT_LINKS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function incrementShortLinkClick(id: string): ShortLinkRecord[] {
  const list = loadShortLinks();
  const next = list.map((row) => (row.id === id ? { ...row, clicks: row.clicks + 1 } : row));
  saveShortLinks(next);
  return next;
}

export interface EmbeddedBundleItem {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Packages selected local files as Data-URIs inside a single self-contained
 * offline HTML viewer that opens in any browser with zero server dependency.
 */
export function buildSelfContainedHtmlBundle(
  bundleTitle: string,
  items: readonly EmbeddedBundleItem[],
  note = ''
): string {
  const safeTitle = escapeHtml(bundleTitle || 'DropPress Offline Bundle');
  const safeNote = escapeHtml(note);
  const cardsHtml = items
    .map((item) => {
      const safeName = escapeHtml(item.name);
      const isImg = item.mimeType.startsWith('image/');
      const preview = isImg
        ? `<img src="${item.dataUrl}" alt="${safeName}" style="max-width:100%;max-height:260px;border-radius:10px;display:block;margin:12px auto;" />`
        : '';
      const kb = (item.size / 1024).toFixed(1);
      return `<article class="card">
        <div class="row">
          <div>
            <strong>${safeName}</strong>
            <div class="meta">${escapeHtml(item.mimeType || 'application/octet-stream')} · ${kb} KB</div>
          </div>
          <a class="btn" href="${item.dataUrl}" download="${safeName}">Download</a>
        </div>
        ${preview}
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  body { margin:0; font-family: system-ui,-apple-system,sans-serif; background:#090d16; color:#f1f5f9; padding:32px 16px; }
  main { max-width:780px; margin:0 auto; }
  h1 { margin:0 0 8px; font-size:24px; }
  p.sub { margin:0 0 24px; color:#94a3b8; font-size:14px; }
  .card { background:#111827; border:1px solid rgba(148,163,184,.2); border-radius:14px; padding:16px; margin-bottom:14px; }
  .row { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
  .meta { font-size:12px; color:#94a3b8; margin-top:4px; }
  .btn { background:#06b6d4; color:#041e27; text-decoration:none; font-weight:600; font-size:13px; padding:8px 14px; border-radius:8px; }
</style>
</head>
<body>
<main>
  <h1>${safeTitle}</h1>
  <p class="sub">${safeNote || 'Self-contained offline bundle generated by DropPress. Every file is embedded directly inside this HTML file.'}</p>
  ${cardsHtml}
</main>
</body>
</html>`;
}
