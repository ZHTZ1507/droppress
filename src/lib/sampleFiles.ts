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

/**
 * Generates a realistic, high-contrast sample PNG photo locally via Canvas
 * so first-time visitors can test compression, EXIF, and cutout tools in 1 click.
 */
export async function createSamplePhotoFile(): Promise<File> {
  const width = 1280;
  const height = 800;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Vibrant sunset sky gradient
  const sky = ctx.createLinearGradient(0, 0, width, height);
  sky.addColorStop(0, '#0F172A');
  sky.addColorStop(0.45, '#1D4ED8');
  sky.addColorStop(0.75, '#06B6D4');
  sky.addColorStop(1, '#F59E0B');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Glowing sun orb
  const sun = ctx.createRadialGradient(930, 290, 12, 930, 290, 190);
  sun.addColorStop(0, 'rgba(255, 251, 235, 0.98)');
  sun.addColorStop(0.35, 'rgba(251, 191, 36, 0.55)');
  sun.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(930, 290, 190, 0, Math.PI * 2);
  ctx.fill();

  // Layered geometric mountain silhouettes
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.lineTo(260, 390);
  ctx.lineTo(540, 560);
  ctx.lineTo(820, 350);
  ctx.lineTo(1100, 520);
  ctx.lineTo(1280, 440);
  ctx.lineTo(1280, 800);
  ctx.lineTo(0, 800);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, 690);
  ctx.lineTo(220, 530);
  ctx.lineTo(480, 660);
  ctx.lineTo(740, 490);
  ctx.lineTo(1040, 650);
  ctx.lineTo(1280, 570);
  ctx.lineTo(1280, 800);
  ctx.lineTo(0, 800);
  ctx.closePath();
  ctx.fill();

  // Subtle card watermark so before/after compression savings are easy to inspect
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('DropPress Sample', 72, 120);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = '500 24px sans-serif';
  ctx.fillText('1280 × 800 PNG · Generated locally in your browser', 74, 162);

  // Solid badge cluster on the bottom-left for crisp detail comparison
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.fillRect(72, 668, 360, 68);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(72, 668, 360, 68);
  ctx.fillStyle = '#67E8F9';
  ctx.font = '600 22px monospace';
  ctx.fillText('0 KB uploaded · 100% local', 96, 710);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Failed to generate sample PNG.');
  return new File([blob], 'sample-landscape.png', { type: 'image/png' });
}

/**
 * Generates a real 2-page PDF document locally via pdf-lib so visitors can
 * immediately test PDF optimization, splitting, merging, and metadata stripping.
 */
export async function createSamplePdfFile(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('DropPress Sample Contract');
  doc.setAuthor('DropPress Local Studio');
  doc.setSubject('Offline PDF Demo Document');

  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontBody = await doc.embedFont(StandardFonts.Helvetica);

  const p1 = doc.addPage([595, 842]);
  p1.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.04, 0.08, 0.16) });
  p1.drawText('DROPPRESS SAMPLE AGREEMENT', {
    x: 48,
    y: 786,
    size: 22,
    font: fontBold,
    color: rgb(0.95, 0.97, 1),
  });
  p1.drawText('Page 1 of 2  ·  Generated locally inside your browser', {
    x: 48,
    y: 760,
    size: 11,
    font: fontBody,
    color: rgb(0.4, 0.85, 0.95),
  });

  const lines1 = [
    '1. Purpose',
    'This 2-page sample PDF lets you test DropPress optimization, page-range splitting,',
    'watermarking, merging, and metadata scrubbing with zero cloud uploads.',
    '',
    '2. Local-First Privacy Guarantee',
    'Every page in this document was generated in memory using pdf-lib. Nothing is',
    'transmitted to any external server or API endpoint.',
    '',
    '3. Try Next',
    'Switch to "Split range" and enter "1" or "2" to extract an individual page,',
    'or enable "Strip metadata" to scrub the embedded Title and Author fields.',
  ];
  let y = 690;
  for (const line of lines1) {
    const isHeading = /^\d\./.test(line);
    p1.drawText(line, {
      x: 48,
      y,
      size: isHeading ? 14 : 11.5,
      font: isHeading ? fontBold : fontBody,
      color: isHeading ? rgb(0.05, 0.1, 0.2) : rgb(0.25, 0.3, 0.38),
    });
    y -= isHeading ? 24 : 20;
  }

  const p2 = doc.addPage([595, 842]);
  p2.drawRectangle({ x: 48, y: 720, width: 499, height: 64, color: rgb(0.92, 0.96, 1) });
  p2.drawText('APPENDIX A — VERIFICATION SUMMARY', {
    x: 68,
    y: 748,
    size: 16,
    font: fontBold,
    color: rgb(0.04, 0.25, 0.45),
  });
  p2.drawText('Page 2 of 2  ·  Ready for Burst Split or Signature Stamp', {
    x: 68,
    y: 730,
    size: 10.5,
    font: fontBody,
    color: rgb(0.25, 0.38, 0.52),
  });
  p2.drawText('Signature: ___________________________________   Date: _______________', {
    x: 48,
    y: 620,
    size: 12,
    font: fontBody,
    color: rgb(0.2, 0.24, 0.3),
  });

  const bytes = await doc.save();
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes.buffer], { type: 'application/pdf' });
  return new File([blob], 'sample-contract.pdf', { type: 'application/pdf' });
}
