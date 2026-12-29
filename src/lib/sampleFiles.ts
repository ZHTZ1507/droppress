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

export const SAMPLE_TEXT_DRAFT = `Hi team,

we just finished the offline launch build for DropPress Studio and it works really good without needing any backend servers.  There is is a few small grammar issues here, and we can click polish or auto-fix spelling to make this note much clearer for customers.

Thank you for testing everything locally on your device!`;

/**
 * Generates a real 2.2-second stereo WAV audio file locally in memory (zero network requests).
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  // Warm C-major chord chime (C4, E4, G4) with smooth fade-in/fade-out
  const freqs = [261.63, 329.63, 392.0];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.08) * Math.max(0, 1 - t / durationSec);
    let sample = 0;
    for (const f of freqs) {
      sample += Math.sin(2 * Math.PI * f * t);
    }
    const val = Math.max(-1, Math.min(1, (sample / freqs.length) * 0.45 * env));
    view.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }

  return new File([buffer], 'sample-voice-chime.wav', { type: 'audio/wav' });
}

/**
 * Generates a real playable 1.4-second 720p WebM video sample locally via Canvas + MediaRecorder.
 */
export async function createSampleVideoFile(): Promise<File> {
  const width = 640;
  const height = 360;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:640px;height:360px;pointer-events:none;opacity:0.01;z-index:-1;';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const drawFrame = (progress: number) => {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#090D16');
    bg.addColorStop(1, '#0E7490');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const x = 90 + progress * (width - 180);
    const y = height / 2 + Math.sin(progress * Math.PI * 2) * 42;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('DropPress Sample Clip', 32, 54);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 16px monospace';
    ctx.fillText(`Frame ${(progress * 100).toFixed(0)}% · 100% offline`, 32, 82);
  };

  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('MediaRecorder unavailable in this browser.');
  }

  document.body?.appendChild(canvas);

  const recordOnce = async (options?: MediaRecorderOptions): Promise<Blob> => {
    const stream = canvas.captureStream(25);
    const videoTrack = stream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;
    const recorder = options ? new MediaRecorder(stream, options) : new MediaRecorder(stream);
    const chunks: BlobPart[] = [];

    return await new Promise<Blob>((resolve, reject) => {
      const start = performance.now();
      const durationMs = 1000;
      let stopped = false;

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
          // ignore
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

      drawFrame(0);
      recorder.start(100);
      videoTrack?.requestFrame?.();

      const intervalId = window.setInterval(() => {
        const elapsed = performance.now() - start;
        const p = Math.min(1, elapsed / durationMs);
        drawFrame(p);
        videoTrack?.requestFrame?.();
        if (elapsed >= durationMs) {
          finishStop();
        }
      }, 40);
    });
  };

  try {
    const mimeTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mimeType = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m));
    let blob = await recordOnce(mimeType ? { mimeType, videoBitsPerSecond: 1_000_000 } : undefined);
    if (blob.size === 0) {
      blob = await recordOnce(undefined);
    }
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    return new File([blob], `sample-clip.${ext}`, { type: blob.type || 'video/webm' });
  } finally {
    canvas.remove();
  }
}

