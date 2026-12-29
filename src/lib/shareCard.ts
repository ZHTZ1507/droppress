import { formatBytes } from './format.ts';
import { DROPPRESS_SHARE_URL, copyTextSafely } from './appLinks.ts';

export interface SavingsCardInput {
  filename: string;
  originalBytes: number;
  outputBytes: number;
  toolLabel?: string;
}

export interface QuickRecipe {
  id: 'discord-clean' | 'social-photo' | 'safe-pdf' | 'webp-favicon';
  title: string;
  subtitle: string;
  badge: string;
}

export const QUICK_RECIPES: readonly QuickRecipe[] = [
  {
    id: 'discord-clean',
    title: 'Discord 10MB + Strip Meta',
    subtitle: '9.6 MB cap · 720p · clean metadata',
    badge: 'Video',
  },
  {
    id: 'social-photo',
    title: 'Clean Social Photo + BG + GPS',
    subtitle: 'EXIF/GPS scrub · 1920px · WebP cutout',
    badge: 'Photo',
  },
  {
    id: 'safe-pdf',
    title: 'Safe Merged PDF + Watermark',
    subtitle: 'Combine PDFs · strip meta · stamp ready',
    badge: 'PDF',
  },
  {
    id: 'webp-favicon',
    title: 'WebP 80% + Favicon Pack',
    subtitle: 'Quality 80% · 1280px max · ICO ready',
    badge: 'Web',
  },
];

export function formatSavingsHeadline(
  originalBytes: number,
  outputBytes: number
): { before: string; after: string; pct: number; shareText: string } {
  const safeOrig = Math.max(0, originalBytes);
  const safeOut = Math.max(0, outputBytes);
  const pct =
    safeOrig > 0 ? Math.max(0, Math.round(((safeOrig - safeOut) / safeOrig) * 100)) : 0;
  const before = formatBytes(safeOrig);
  const after = formatBytes(safeOut);
  const shareText = `Shrunk ${before} → ${after} (${pct > 0 ? `-${pct}%` : 'optimized'}) offline on ${DROPPRESS_SHARE_URL.replace(/^https?:\/\//, '')}`;
  return { before, after, pct, shareText };
}

/**
 * Copies a Blob to the system clipboard. For image blobs that aren't PNG (e.g. WebP/JPEG),
 * re-encodes to PNG via an offscreen canvas so Chrome/Safari/Edge accept the ClipboardItem.
 * Falls back to copying a descriptive text label when binary clipboard writes are unsupported.
 */
export async function copyBlobToClipboard(
  blob: Blob,
  fallbackText: string
): Promise<'image' | 'text' | 'failed'> {
  const canWriteBinary =
    typeof navigator !== 'undefined' &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function';

  if (canWriteBinary && blob.type.startsWith('image/')) {
    try {
      let pngBlob = blob;
      if (blob.type !== 'image/png') {
        pngBlob = await rasterBlobToPng(blob);
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      return 'image';
    } catch {
      // Fall through to text copy fallback
    }
  }

  const textOk = await copyTextSafely(fallbackText);
  return textOk ? 'text' : 'failed';
}

async function rasterBlobToPng(blob: Blob): Promise<Blob> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image for clipboard'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1;
    canvas.height = img.naturalHeight || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');
    ctx.drawImage(img, 0, 0);
    const png = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!png) throw new Error('PNG conversion failed');
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Draws a sleek 1200×630 obsidian glassmorphic PNG stats card for social sharing
 * completely offline on HTML5 Canvas.
 */
export async function generateSavingsCardBlob(input: SavingsCardInput): Promise<Blob> {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize canvas for Share Savings Card.');

  const stats = formatSavingsHeadline(input.originalBytes, input.outputBytes);

  // Obsidian backdrop
  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, W, H);

  // Ambient cyan & indigo radial glows
  const cyanGlow = ctx.createRadialGradient(260, 120, 40, 260, 120, 560);
  cyanGlow.addColorStop(0, 'rgba(6, 182, 212, 0.28)');
  cyanGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, W, H);

  const indigoGlow = ctx.createRadialGradient(980, 520, 40, 980, 520, 540);
  indigoGlow.addColorStop(0, 'rgba(99, 102, 241, 0.28)');
  indigoGlow.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = indigoGlow;
  ctx.fillRect(0, 0, W, H);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 60; x < W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 60; y < H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Outer card frame
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 56, W - 112, H - 112, 32);
  ctx.fill();
  ctx.stroke();

  // Prism-and-drop brand emblem
  const iconX = 104;
  const iconY = 104;
  const iconGrad = ctx.createLinearGradient(iconX, iconY, iconX + 64, iconY + 64);
  iconGrad.addColorStop(0, '#06B6D4');
  iconGrad.addColorStop(1, '#6366F1');
  ctx.fillStyle = '#090D16';
  ctx.strokeStyle = iconGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(iconX, iconY, 64, 64, 18);
  ctx.fill();
  ctx.stroke();

  // Drop icon inside emblem
  ctx.fillStyle = iconGrad;
  ctx.beginPath();
  ctx.moveTo(iconX + 32, iconY + 14);
  ctx.bezierCurveTo(iconX + 32, iconY + 14, iconX + 18, iconY + 30, iconX + 18, iconY + 38);
  ctx.arc(iconX + 32, iconY + 38, 14, Math.PI, 0, true);
  ctx.bezierCurveTo(iconX + 46, iconY + 30, iconX + 32, iconY + 14, iconX + 32, iconY + 14);
  ctx.closePath();
  ctx.fill();

  // Specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(iconX + 27, iconY + 34, 3, 0, Math.PI * 2);
  ctx.fill();

  // Wordmark & subtitle
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('DropPress', 186, 134);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(input.toolLabel || '100% Offline Browser Studio · Zero Cloud Uploads', 186, 162);

  // Percentage badge on top right
  const badgeLabel = stats.pct > 0 ? `-${stats.pct}% SMALLER` : 'OPTIMIZED';
  ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(W - 318, 108, 214, 48, 24);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#4ADE80';
  ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(badgeLabel, W - 211, 139);
  ctx.textAlign = 'left';

  // Main headline stats
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  const safeName =
    input.filename.length > 48 ? `${input.filename.slice(0, 45)}…` : input.filename;
  ctx.fillText(safeName, 104, 250);

  const gradText = ctx.createLinearGradient(104, 290, 980, 380);
  gradText.addColorStop(0, '#FFFFFF');
  gradText.addColorStop(0.55, '#67E8F9');
  gradText.addColorStop(1, '#4ADE80');
  ctx.fillStyle = gradText;
  ctx.font = '800 84px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${stats.before}  →  ${stats.after}`, 104, 354);

  // Progress / comparison bar
  const barX = 104;
  const barY = 406;
  const barW = W - 208;
  const barH = 22;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 11);
  ctx.fill();

  const ratio =
    input.originalBytes > 0
      ? Math.max(0.08, Math.min(1, input.outputBytes / input.originalBytes))
      : 0.5;
  const fillGrad = ctx.createLinearGradient(barX, barY, barX + barW * ratio, barY);
  fillGrad.addColorStop(0, '#06B6D4');
  fillGrad.addColorStop(1, '#22C55E');
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW * ratio, barH, 11);
  ctx.fill();

  // Footer caption & URL
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Processed 100% locally on device · No file ever left the browser', 104, 514);

  ctx.fillStyle = '#67E8F9';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('droppress.vercel.app', W - 104, 514);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Could not encode savings card image.');
  return blob;
}
