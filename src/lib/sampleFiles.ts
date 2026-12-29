import { injectSimulatedExifIntoJpeg } from './jpegExif';

export const BROKEN_JSON_SAMPLE = `{
  // Intentionally broken config — click "Auto-fix" to repair locally
  app: 'DropPress Studio',
  mode: 'offline',
  themes: ['obsidian', 'cyber', 'emerald', 'amber', 'daylight',],
  maxUploadMb: 0,
  features: {
    batchZip: true,
    exifScrubber: true,
    discordPreset: '10MB',
  },
}`;

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * Generates a rich 1600×1200 sunset mountain & cyber-cityscape studio JPEG locally
 * with embedded simulated Camera EXIF & GPS tags so users can immediately test
 * EXIF scrubbing, WebP/AVIF compression, and background removal.
 */
export async function createSamplePhotoFile(): Promise<File> {
  const width = 1600;
  const height = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const rand = seededRandom(202607);
  const horizonY = Math.round(height * 0.62);

  // 1. Multi-stop twilight sunset sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#070b1a');
  sky.addColorStop(0.28, '#17153b');
  sky.addColorStop(0.56, '#4c1d95');
  sky.addColorStop(0.78, '#db2777');
  sky.addColorStop(0.92, '#f97316');
  sky.addColorStop(1, '#fde047');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizonY);

  // Twinkling high-altitude stars
  for (let i = 0; i < 110; i++) {
    const sx = rand() * width;
    const sy = rand() * (horizonY * 0.56);
    const sr = 0.7 + rand() * 1.8;
    const alpha = 0.25 + rand() * 0.75;
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft atmospheric sunset haze bands
  const sunX = width * 0.52;
  const sunY = horizonY - 58;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 440);
  sunHalo.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
  sunHalo.addColorStop(0.22, 'rgba(253, 186, 116, 0.68)');
  sunHalo.addColorStop(0.52, 'rgba(236, 72, 153, 0.24)');
  sunHalo.addColorStop(1, 'rgba(236, 72, 153, 0)');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 440, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glowing sunset disc with stylized atmospheric slices
  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, 128, 0, Math.PI * 2);
  ctx.clip();
  const sunDisc = ctx.createLinearGradient(0, sunY - 128, 0, sunY + 128);
  sunDisc.addColorStop(0, '#fef9c3');
  sunDisc.addColorStop(0.5, '#fb923c');
  sunDisc.addColorStop(1, '#e11d48');
  ctx.fillStyle = sunDisc;
  ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
  ctx.restore();

  // 2. Layered alpine mountain ranges with atmospheric perspective
  const drawRidge = (
    points: [number, number][],
    topColor: string,
    bottomColor: string,
    rimColor?: string
  ) => {
    const grad = ctx.createLinearGradient(0, horizonY - 320, 0, horizonY + 10);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    for (const [px, py] of points) ctx.lineTo(px, py);
    ctx.lineTo(width, horizonY);
    ctx.closePath();
    ctx.fill();

    if (rimColor) {
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      points.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }
  };

  drawRidge(
    [
      [0, horizonY - 160],
      [180, horizonY - 260],
      [390, horizonY - 150],
      [620, horizonY - 295],
      [880, horizonY - 130],
      [1110, horizonY - 320],
      [1340, horizonY - 180],
      [1600, horizonY - 250],
    ],
    '#3b1d5e',
    '#160f30',
    'rgba(251, 146, 60, 0.35)'
  );

  drawRidge(
    [
      [0, horizonY - 90],
      [140, horizonY - 180],
      [340, horizonY - 96],
      [560, horizonY - 210],
      [760, horizonY - 75],
      [980, horizonY - 170],
      [1230, horizonY - 90],
      [1440, horizonY - 235],
      [1600, horizonY - 120],
    ],
    '#1e1b4b',
    '#0b0f22',
    'rgba(56, 189, 248, 0.35)'
  );

  // 3. Illuminated cyber-cityscape skyline silhouettes along the bay
  const towers: { x: number; w: number; h: number; accent: string }[] = [];
  let cursorX = 24;
  while (cursorX < width - 40) {
    const tw = 26 + Math.floor(rand() * 54);
    const centerFactor = 1 - Math.abs(cursorX - width * 0.5) / (width * 0.65);
    const th = Math.floor(42 + rand() * 145 + Math.max(0, centerFactor) * 95);
    const accent = rand() > 0.48 ? '#38bdf8' : rand() > 0.4 ? '#f472b6' : '#fbbf24';
    towers.push({ x: cursorX, w: tw, h: th, accent });
    cursorX += tw + 4 + Math.floor(rand() * 14);
  }

  for (const t of towers) {
    const topY = horizonY - t.h;
    const bGrad = ctx.createLinearGradient(t.x, topY, t.x + t.w, horizonY);
    bGrad.addColorStop(0, '#111827');
    bGrad.addColorStop(1, '#030712');
    ctx.fillStyle = bGrad;
    ctx.fillRect(t.x, topY, t.w, t.h);

    // Glowing roof beacon stripe
    ctx.fillStyle = t.accent;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(t.x + 2, topY, t.w - 4, 2.5);
    ctx.globalAlpha = 1;

    // Tiny lit windows grid
    for (let wy = topY + 12; wy < horizonY - 10; wy += 12) {
      for (let wx = t.x + 6; wx < t.x + t.w - 8; wx += 9) {
        if (rand() > 0.42) {
          ctx.fillStyle =
            rand() > 0.72 ? t.accent : rand() > 0.45 ? 'rgba(254, 240, 138, 0.75)' : 'rgba(148, 163, 184, 0.32)';
          ctx.fillRect(wx, wy, 4, 5);
        }
      }
    }
  }

  // 4. Reflective midnight water foreground
  const water = ctx.createLinearGradient(0, horizonY, 0, height);
  water.addColorStop(0, '#1e1b4b');
  water.addColorStop(0.24, '#0f172a');
  water.addColorStop(0.65, '#070b14');
  water.addColorStop(1, '#04060c');
  ctx.fillStyle = water;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Shimmering sun reflection path across water
  for (let y = horizonY + 4; y < height; y += 6) {
    const progress = (y - horizonY) / (height - horizonY);
    const span = 55 + progress * 340 + Math.sin(y * 0.25) * 28;
    const alpha = Math.max(0.04, 0.55 - progress * 0.5);
    ctx.fillStyle = `rgba(251, 146, 60, ${alpha.toFixed(3)})`;
    ctx.fillRect(sunX - span / 2, y, span, 2.2);
  }

  // Neon tower reflections in water
  for (const t of towers) {
    if (rand() > 0.32) {
      ctx.fillStyle = t.accent;
      ctx.globalAlpha = 0.08 + rand() * 0.14;
      ctx.fillRect(t.x + 2, horizonY + 6, t.w - 4, Math.min(height - horizonY - 20, t.h * 1.15));
    }
  }
  ctx.globalAlpha = 1;

  // Crisp glowing horizon line
  const shoreGlow = ctx.createLinearGradient(0, horizonY, width, horizonY);
  shoreGlow.addColorStop(0, 'rgba(56, 189, 248, 0.1)');
  shoreGlow.addColorStop(0.5, 'rgba(253, 224, 71, 0.8)');
  shoreGlow.addColorStop(1, 'rgba(244, 114, 182, 0.15)');
  ctx.fillStyle = shoreGlow;
  ctx.fillRect(0, horizonY - 1, width, 3);

  // Subtle horizontal ripple lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let i = 0; i < 60; i++) {
    const rx = rand() * width;
    const ry = horizonY + 12 + rand() * (height - horizonY - 20);
    ctx.fillRect(rx, ry, 20 + rand() * 110, 1.5);
  }

  // 5. Subtle analog studio film grain pass
  ctx.save();
  ctx.globalAlpha = 0.045;
  for (let i = 0; i < 6500; i++) {
    const gx = rand() * width;
    const gy = rand() * height;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.restore();

  // Subtle dark editorial corner vignette
  const vig = ctx.createRadialGradient(width / 2, height / 2, width * 0.28, width / 2, height / 2, width * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Encode as high-quality JPEG and inject simulated EXIF + GPS metadata
  const rawBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92)
  );
  if (!rawBlob) throw new Error('Failed to generate sample JPEG.');
  const rawBytes = new Uint8Array(await rawBlob.arrayBuffer());
  const exifBytes = injectSimulatedExifIntoJpeg(rawBytes);
  const safeCopy = new Uint8Array(exifBytes.byteLength);
  safeCopy.set(exifBytes);

  return new File([safeCopy.buffer], 'sample-studio-photo.jpg', { type: 'image/jpeg' });
}

/**
 * Generates a professionally styled 3-page Studio Invoice & Brand Deck PDF locally via pdf-lib
 * with formatted headers, vector accent bars, tables, brand swatches, and page numbers.
 */
export async function createSamplePdfFile(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('DropPress Studio — Brand Deck & Invoice');
  doc.setAuthor('DropPress Local Studio');
  doc.setSubject('3-Page Offline Sample PDF Document');

  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontBody = await doc.embedFont(StandardFonts.Helvetica);

  const W = 595;
  const H = 842;

  const drawFooter = (page: ReturnType<typeof doc.addPage>, pageNum: number, total: number) => {
    page.drawRectangle({ x: 48, y: 48, width: W - 96, height: 0.75, color: rgb(0.82, 0.86, 0.92) });
    page.drawText('DropPress Studio  ·  100% Client-Side Offline Document', {
      x: 48,
      y: 30,
      size: 9,
      font: fontBody,
      color: rgb(0.42, 0.48, 0.56),
    });
    page.drawText(`Page ${pageNum} of ${total}`, {
      x: W - 102,
      y: 30,
      size: 9,
      font: fontBold,
      color: rgb(0.2, 0.28, 0.4),
    });
  };

  // --- PAGE 1: Executive Cover & Brand Deck Overview ---
  const p1 = doc.addPage([W, H]);
  p1.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.985, 0.99, 1) });
  p1.drawRectangle({ x: 0, y: 580, width: W, height: 262, color: rgb(0.035, 0.055, 0.11) });
  p1.drawRectangle({ x: 0, y: 572, width: W, height: 8, color: rgb(0.02, 0.71, 0.83) });

  p1.drawText('DROPPRESS STUDIO', {
    x: 48,
    y: 786,
    size: 11,
    font: fontBold,
    color: rgb(0.4, 0.91, 0.98),
  });
  p1.drawText('Brand Deck & Client Invoice', {
    x: 48,
    y: 716,
    size: 32,
    font: fontBold,
    color: rgb(0.96, 0.98, 1),
  });
  p1.drawText('Q4 Creative Production Summary  ·  Generated Offline in Browser', {
    x: 48,
    y: 682,
    size: 13,
    font: fontBody,
    color: rgb(0.68, 0.76, 0.86),
  });

  // Accent stat strip
  const stats = [
    { label: 'INVOICE NO.', value: 'DP-2026-0418' },
    { label: 'ISSUE DATE', value: 'Dec 29, 2026' },
    { label: 'DELIVERY', value: '100% Local' },
  ];
  stats.forEach((st, idx) => {
    const sx = 48 + idx * 172;
    p1.drawRectangle({ x: sx, y: 468, width: 156, height: 74, color: rgb(0.93, 0.96, 0.99) });
    p1.drawRectangle({ x: sx, y: 538, width: 156, height: 4, color: rgb(0.02, 0.71, 0.83) });
    p1.drawText(st.label, { x: sx + 14, y: 512, size: 8.5, font: fontBold, color: rgb(0.38, 0.45, 0.56) });
    p1.drawText(st.value, { x: sx + 14, y: 488, size: 13.5, font: fontBold, color: rgb(0.06, 0.1, 0.18) });
  });

  p1.drawText('Overview', { x: 48, y: 416, size: 16, font: fontBold, color: rgb(0.06, 0.1, 0.18) });
  const coverBody = [
    'This 3-page document demonstrates DropPress PDF Toolkit capabilities: crisp page',
    'inspection, reordering, 90-degree rotation, page-range splitting, custom diagonal',
    'watermarking, handwritten signature stamping, and multi-file PDF merging.',
    '',
    'Zero bytes left your computer during creation. All vector graphics, tables, and',
    'typography were compiled directly in memory using pdf-lib.',
  ];
  let cy = 386;
  for (const line of coverBody) {
    p1.drawText(line, { x: 48, y: cy, size: 11.5, font: fontBody, color: rgb(0.24, 0.3, 0.4) });
    cy -= 20;
  }
  drawFooter(p1, 1, 3);

  // --- PAGE 2: Formatted Studio Invoice Table ---
  const p2 = doc.addPage([W, H]);
  p2.drawRectangle({ x: 0, y: 748, width: W, height: 94, color: rgb(0.05, 0.09, 0.17) });
  p2.drawText('STUDIO INVOICE', { x: 48, y: 794, size: 22, font: fontBold, color: rgb(0.97, 0.98, 1) });
  p2.drawText('Invoice #DP-2026-0418  ·  Net 30', { x: 48, y: 772, size: 11, font: fontBody, color: rgb(0.4, 0.9, 0.97) });

  // Table Header
  const tableTop = 668;
  p2.drawRectangle({ x: 48, y: tableTop, width: 499, height: 32, color: rgb(0.07, 0.12, 0.22) });
  p2.drawText('DELIVERABLE', { x: 60, y: tableTop + 11, size: 9.5, font: fontBold, color: rgb(0.96, 0.98, 1) });
  p2.drawText('QTY', { x: 350, y: tableTop + 11, size: 9.5, font: fontBold, color: rgb(0.96, 0.98, 1) });
  p2.drawText('RATE', { x: 405, y: tableTop + 11, size: 9.5, font: fontBold, color: rgb(0.96, 0.98, 1) });
  p2.drawText('AMOUNT', { x: 478, y: tableTop + 11, size: 9.5, font: fontBold, color: rgb(0.96, 0.98, 1) });

  const lineItems = [
    ['Brand Identity & Typography System', '1', '$1,800', '$1,800.00'],
    ['3D Studio Product Hero Renders (2x Retina)', '4', '$450', '$1,800.00'],
    ['Motion Reel & Social Cutdowns (1280×720)', '2', '$650', '$1,300.00'],
    ['PDF Deck Layout & Offline Asset Kit', '1', '$600', '$600.00'],
  ];
  let ry = tableTop - 36;
  lineItems.forEach((row, idx) => {
    if (idx % 2 === 0) {
      p2.drawRectangle({ x: 48, y: ry - 10, width: 499, height: 36, color: rgb(0.95, 0.97, 0.99) });
    }
    p2.drawText(row[0], { x: 60, y: ry + 4, size: 10.5, font: fontBody, color: rgb(0.12, 0.16, 0.24) });
    p2.drawText(row[1], { x: 354, y: ry + 4, size: 10.5, font: fontBody, color: rgb(0.24, 0.3, 0.38) });
    p2.drawText(row[2], { x: 405, y: ry + 4, size: 10.5, font: fontBody, color: rgb(0.24, 0.3, 0.38) });
    p2.drawText(row[3], { x: 472, y: ry + 4, size: 10.5, font: fontBold, color: rgb(0.06, 0.1, 0.18) });
    ry -= 36;
  });

  // Total Box
  p2.drawRectangle({ x: 342, y: ry - 52, width: 205, height: 48, color: rgb(0.04, 0.08, 0.16) });
  p2.drawText('TOTAL DUE', { x: 358, y: ry - 32, size: 10, font: fontBold, color: rgb(0.4, 0.9, 0.97) });
  p2.drawText('$5,500.00', { x: 446, y: ry - 34, size: 15, font: fontBold, color: rgb(1, 1, 1) });

  p2.drawText('Authorized Signature', { x: 48, y: 210, size: 10, font: fontBold, color: rgb(0.25, 0.32, 0.42) });
  p2.drawRectangle({ x: 48, y: 174, width: 220, height: 1, color: rgb(0.4, 0.48, 0.58) });
  p2.drawText('Date', { x: 320, y: 210, size: 10, font: fontBold, color: rgb(0.25, 0.32, 0.42) });
  p2.drawRectangle({ x: 320, y: 174, width: 160, height: 1, color: rgb(0.4, 0.48, 0.58) });
  drawFooter(p2, 2, 3);

  // --- PAGE 3: Brand Palette & Visual Guidelines ---
  const p3 = doc.addPage([W, H]);
  p3.drawRectangle({ x: 0, y: 748, width: W, height: 94, color: rgb(0.07, 0.04, 0.14) });
  p3.drawRectangle({ x: 0, y: 742, width: W, height: 6, color: rgb(0.85, 0.27, 0.94) });
  p3.drawText('BRAND COLOR SYSTEM', { x: 48, y: 794, size: 22, font: fontBold, color: rgb(0.98, 0.96, 1) });
  p3.drawText('Appendix  ·  Studio Theme Swatches & Typography Spec', { x: 48, y: 772, size: 11, font: fontBody, color: rgb(0.9, 0.65, 0.98) });

  const swatches: { name: string; hex: string; color: [number, number, number] }[] = [
    { name: 'Obsidian Cyan', hex: '#06B6D4', color: [0.02, 0.71, 0.83] },
    { name: 'Cyber Neon', hex: '#D946EF', color: [0.85, 0.27, 0.94] },
    { name: 'Emerald Matrix', hex: '#10B981', color: [0.06, 0.73, 0.51] },
    { name: 'Solar Amber', hex: '#F59E0B', color: [0.96, 0.62, 0.04] },
    { name: 'Pure Daylight', hex: '#0284C7', color: [0.01, 0.52, 0.78] },
  ];

  swatches.forEach((sw, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 48 + col * 258;
    const by = 602 - row * 124;
    p3.drawRectangle({ x: bx, y: by, width: 238, height: 100, color: rgb(0.96, 0.97, 0.99) });
    p3.drawRectangle({ x: bx, y: by + 40, width: 238, height: 60, color: rgb(sw.color[0], sw.color[1], sw.color[2]) });
    p3.drawText(sw.name, { x: bx + 14, y: by + 19, size: 12, font: fontBold, color: rgb(0.06, 0.1, 0.18) });
    p3.drawText(sw.hex, { x: bx + 168, y: by + 19, size: 10, font: fontBody, color: rgb(0.35, 0.42, 0.52) });
  });

  p3.drawText('Test Tip: Try rotating Page 3, adding a CONFIDENTIAL watermark, or splitting "1-2".', {
    x: 48,
    y: 120,
    size: 11,
    font: fontBold,
    color: rgb(0.16, 0.24, 0.36),
  });
  drawFooter(p3, 3, 3);

  const bytes = await doc.save();
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes.buffer], { type: 'application/pdf' });
  return new File([blob], 'sample-studio-deck.pdf', { type: 'application/pdf' });
}

export const SAMPLE_TEXT_DRAFT = `Hi team,

we just finished the offline launch build for DropPress Studio and it works really good without needing any backend servers.  There is is a few small grammar issues here, and we can click polish or auto-fix spelling to make this note much clearer for customers.

Thank you for testing everything locally on your device!`;

/**
 * Generates a real 2.2-second WAV audio file locally in memory (zero network requests).
 */
export async function createSampleAudioFile(): Promise<File> {
  const sampleRate = 22050;
  const durationSec = 2.2;
  const numSamples = Math.floor(sampleRate * durationSec);
  const numChannels = 1;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const freqs = [261.63, 329.63, 392.0];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.08) * Math.max(0, 1 - t / durationSec);
    let sample = 0;
    for (const f of freqs) sample += Math.sin(2 * Math.PI * f * t);
    const val = Math.max(-1, Math.min(1, (sample / freqs.length) * 0.45 * env));
    view.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }

  return new File([buffer], 'sample-voice-chime.wav', { type: 'audio/wav' });
}

/**
 * Generates a vibrant, smooth 1280×720 animated motion-graphic WebM clip locally
 * with glowing geometric waves, a live frame counter, and audio equalizer pulse bars.
 */
export async function createSampleVideoFile(): Promise<File> {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:1280px;height:720px;pointer-events:none;opacity:0.01;z-index:-1;';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const drawFrame = (progress: number, frameIdx: number) => {
    const t = progress * Math.PI * 2;

    // Deep studio sweep background
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#070b16');
    bg.addColorStop(0.5, '#0f172a');
    bg.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle moving aurora glow pools
    const glow1 = ctx.createRadialGradient(
      width * (0.3 + Math.sin(t) * 0.2),
      height * (0.35 + Math.cos(t) * 0.14),
      20,
      width * (0.3 + Math.sin(t) * 0.2),
      height * (0.35 + Math.cos(t) * 0.14),
      460
    );
    glow1.addColorStop(0, 'rgba(6, 182, 212, 0.42)');
    glow1.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, width, height);

    const glow2 = ctx.createRadialGradient(
      width * (0.72 + Math.cos(t) * 0.18),
      height * (0.62 + Math.sin(t) * 0.14),
      20,
      width * (0.72 + Math.cos(t) * 0.18),
      height * (0.62 + Math.sin(t) * 0.14),
      440
    );
    glow2.addColorStop(0, 'rgba(217, 70, 239, 0.34)');
    glow2.addColorStop(1, 'rgba(217, 70, 239, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, width, height);

    // Multi-layered glowing geometric sine waves
    const waveColors = ['rgba(34,211,238,0.65)', 'rgba(99,102,241,0.55)', 'rgba(232,121,249,0.5)'];
    waveColors.forEach((col, wIdx) => {
      ctx.beginPath();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = col;
      for (let x = 0; x <= width; x += 24) {
        const y =
          height * 0.56 +
          Math.sin(x * 0.008 + t * 2 + wIdx * 1.1) * (48 + wIdx * 18) +
          Math.cos(x * 0.004 - t) * 24;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    // Animated audio equalizer pulse bars
    const barCount = 28;
    const totalBarW = barCount * 22;
    const startX = (width - totalBarW) / 2;
    for (let i = 0; i < barCount; i++) {
      const amp = 0.22 + 0.78 * Math.abs(Math.sin(t * 2.5 + i * 0.42));
      const bh = 18 + amp * 94;
      const bx = startX + i * 22;
      const by = height - 88 - bh;
      const barGrad = ctx.createLinearGradient(bx, by, bx, height - 88);
      barGrad.addColorStop(0, '#67e8f9');
      barGrad.addColorStop(1, '#6366f1');
      ctx.fillStyle = barGrad;
      ctx.fillRect(bx, by, 12, bh);
    }

    // Studio typography & live frame counter
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('DropPress Motion Reel', 72, 118);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 24px monospace';
    ctx.fillText(
      `1280×720 · FRAME ${String(frameIdx).padStart(3, '0')} · ${(progress * 100).toFixed(0)}% · 100% OFFLINE`,
      74,
      160
    );

    // Subtle progress bar at bottom edge
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(72, height - 44, width - 144, 6);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(72, height - 44, (width - 144) * progress, 6);
  };

  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('MediaRecorder unavailable in this browser.');
  }

  document.body?.appendChild(canvas);

  const recordOnce = async (options?: MediaRecorderOptions): Promise<Blob> => {
    const stream = canvas.captureStream(60);
    const videoTrack = stream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;
    const recorder = options ? new MediaRecorder(stream, options) : new MediaRecorder(stream);
    const chunks: BlobPart[] = [];

    return await new Promise<Blob>((resolve, reject) => {
      const start = performance.now();
      const durationMs = 1100;
      let stopped = false;
      let frameIdx = 0;

      const finishStop = () => {
        if (stopped) return;
        stopped = true;
        window.clearInterval(intervalId);
        try {
          if (recorder.state === 'recording') {
            recorder.requestData?.();
            recorder.stop();
          }
        } catch {
          // ignore stop race
        }
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => {
        window.clearInterval(intervalId);
        stream.getTracks().forEach((tr) => tr.stop());
        reject(new Error('Failed to record sample video.'));
      };
      recorder.onstop = () => {
        window.clearInterval(intervalId);
        stream.getTracks().forEach((tr) => tr.stop());
        resolve(new Blob(chunks, { type: recorder.mimeType || options?.mimeType || 'video/webm' }));
      };

      drawFrame(0, frameIdx++);
      recorder.start(100);
      videoTrack?.requestFrame?.();

      const intervalId = window.setInterval(() => {
        const elapsed = performance.now() - start;
        const p = Math.min(1, elapsed / durationMs);
        drawFrame(p, frameIdx++);
        videoTrack?.requestFrame?.();
        if (elapsed >= durationMs) finishStop();
      }, 33);
    });
  };

  try {
    const mimeTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mimeType = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m));
    let blob = await recordOnce(mimeType ? { mimeType, videoBitsPerSecond: 1_600_000 } : undefined);
    if (blob.size === 0) {
      blob = await recordOnce(undefined);
    }
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    return new File([blob], `sample-motion-reel.${ext}`, { type: blob.type || 'video/webm' });
  } finally {
    canvas.remove();
  }
}
