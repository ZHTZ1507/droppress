import { calculateTwoPassBitrate } from './bitrateMath';
import { swapExtension } from './format';
import { encodeAnimatedGif, type GifFrameInput } from './gifEncoder';
import type { ProcessedOutput, VideoSettings } from './types';

function pickSupportedVideoMime(includeAudio: boolean, preferHardware = true): string {
  const candidates = includeAudio
    ? preferHardware
      ? [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ]
      : [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/webm',
        ]
    : preferHardware
      ? ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4', 'video/webm'];

  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore unsupported query error on older mobile browsers
    }
  }
  return '';
}

/**
 * Probes browser WebCodecs VideoEncoder hardware acceleration availability.
 */
export async function probeHardwareVideoAccel(): Promise<boolean> {
  try {
    const g = globalThis as typeof globalThis & {
      VideoEncoder?: {
        isConfigSupported: (cfg: Record<string, unknown>) => Promise<{ supported?: boolean }>;
      };
    };
    if (!g.VideoEncoder?.isConfigSupported) return false;
    const res = await g.VideoEncoder.isConfigSupported({
      codec: 'avc1.42E01E',
      width: 1280,
      height: 720,
      bitrate: 2_000_000,
      framerate: 30,
      hardwareAcceleration: 'prefer-hardware',
    });
    return Boolean(res?.supported);
  } catch {
    return false;
  }
}

export async function probeVideoMetadata(
  file: File
): Promise<{ width?: number; height?: number; duration?: number }> {
  const url = URL.createObjectURL(file);
  try {
    const meta = await new Promise<{ width?: number; height?: number; duration?: number }>(
      (resolve, reject) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        const timer = window.setTimeout(() => {
          reject(new Error('Metadata probe timed out'));
        }, 5000);
        video.onloadedmetadata = () => {
          window.clearTimeout(timer);
          resolve({
            width: video.videoWidth || undefined,
            height: video.videoHeight || undefined,
            duration: Number.isFinite(video.duration) ? video.duration : undefined,
          });
        };
        video.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('Unsupported video codec in this browser'));
        };
        video.src = url;
      }
    );
    return meta;
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function shrinkVideoFile(
  file: File,
  settings: VideoSettings,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<ProcessedOutput> {
  const started = performance.now();

  if (file.size > 600 * 1024 * 1024) {
    throw new Error(
      'File exceeds 600 MB browser memory limit. Trim the clip locally first to avoid tab crashes.'
    );
  }

  const fallbackToGif = async (reason: string): Promise<ProcessedOutput> => {
    const gifOut = await convertVideoToAnimatedGif(file, {
      startSec: settings.trimStart,
      endSec: settings.trimEnd,
      fps: Math.min(8, Math.max(4, settings.fps || 8)),
      maxWidth: settings.maxHeight ? Math.min(480, Math.round(settings.maxHeight * 0.75)) : 360,
      onProgress,
    });
    return {
      ...gifOut,
      note: `${gifOut.note} Used local frame/GIF fallback because ${reason}.`,
      durationMs: Math.round(performance.now() - started),
    };
  };

  const probeCanvas = document.createElement('canvas');
  const canCaptureCanvas = typeof probeCanvas.captureStream === 'function';
  if (typeof MediaRecorder === 'undefined' || !canCaptureCanvas) {
    return fallbackToGif(
      typeof MediaRecorder === 'undefined'
        ? 'MediaRecorder is unavailable on this browser'
        : 'canvas video stream capture is unavailable on this browser'
    );
  }
  if (!pickSupportedVideoMime(false, settings.preferHardwareAccel ?? true) && !pickSupportedVideoMime(true, settings.preferHardwareAccel ?? true)) {
    return fallbackToGif('no supported native video recording codec was reported by this browser');
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = settings.muteAudio;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = url;

  let rafId = 0;
  let recorder: MediaRecorder | null = null;
  let combinedStream: MediaStream | null = null;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    try {
      video.pause();
    } catch {
      // ignore
    }
    if (combinedStream) {
      combinedStream.getTracks().forEach((t) => t.stop());
    }
    URL.revokeObjectURL(url);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () =>
        reject(
          new Error(
            `This browser cannot decode "${file.name}". Common codecs like MP4 (H.264) and WebM (VP8/VP9) work best.`
          )
        );
    });

    if (signal?.aborted) throw new Error('Compression canceled.');

    const fullDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
    const clipStart = Math.max(0, Math.min(settings.trimStart ?? 0, Math.max(0, fullDuration - 0.5)));
    const rawClipEnd =
      typeof settings.trimEnd === 'number' && settings.trimEnd > clipStart
        ? Math.min(settings.trimEnd, fullDuration)
        : fullDuration;
    const duration = Math.max(0.5, rawClipEnd - clipStart);

    const plan = calculateTwoPassBitrate({
      targetSizeMb: settings.targetSizeMb,
      durationSeconds: duration,
      sourceWidth: video.videoWidth || 1280,
      sourceHeight: video.videoHeight || 720,
      sourceSizeBytes: file.size,
      audioKbps: settings.audioKbps,
      muteAudio: settings.muteAudio,
      maxHeight: settings.maxHeight,
      fps: settings.fps,
    });

    const canvas = document.createElement('canvas');
    canvas.width = plan.outputWidth;
    canvas.height = plan.outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize canvas frame encoder.');

    const canvasStream = canvas.captureStream(plan.recommendedFps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    let hasAudioTrack = false;
    if (!settings.muteAudio) {
      try {
        const capFn =
          (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream })
            .captureStream ||
          (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
        if (typeof capFn === 'function') {
          const mediaStream = capFn.call(video);
          const audioTracks = mediaStream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
            hasAudioTrack = true;
          }
        }
      } catch {
        hasAudioTrack = false;
      }
    }

    combinedStream = new MediaStream(tracks);
    const preferHw = settings.preferHardwareAccel ?? true;
    const mimeType = pickSupportedVideoMime(hasAudioTrack, preferHw);
    if (!mimeType) {
      cleanup();
      return fallbackToGif('no compatible native audio+video codec is available on this browser');
    }

    const chunks: BlobPart[] = [];
    recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: plan.videoKbps * 1000,
      audioBitsPerSecond: hasAudioTrack ? plan.audioKbps * 1000 : undefined,
    });

    const donePromise = new Promise<Blob>((resolve, reject) => {
      if (!recorder) return reject(new Error('Recorder not initialized'));
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => reject(new Error('Browser video encoder encountered an error.'));
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
      };
    });

    const onAbort = () => {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    video.currentTime = clipStart;
    if (clipStart > 0.05) {
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        window.setTimeout(resolve, 600);
      });
    }

    recorder.start(250);

    video.volume = hasAudioTrack ? 0.01 : 0;
    await video.play().catch(() => {
      throw new Error('Browser blocked media playback during encoding. Click Shrink again.');
    });

    const filterParts: string[] = [];
    if (typeof settings.brightness === 'number' && settings.brightness !== 100) {
      filterParts.push(`brightness(${settings.brightness}%)`);
    }
    if (typeof settings.contrast === 'number' && settings.contrast !== 100) {
      filterParts.push(`contrast(${settings.contrast}%)`);
    }
    if (typeof settings.saturation === 'number' && settings.saturation !== 100) {
      filterParts.push(`saturate(${settings.saturation}%)`);
    }
    if (typeof settings.grayscale === 'number' && settings.grayscale > 0) {
      filterParts.push(`grayscale(${settings.grayscale}%)`);
    }
    const canvasFilter = filterParts.length > 0 ? filterParts.join(' ') : 'none';
    const caption = (settings.captionText || '').trim();
    const captionPos = settings.captionPosition === 'top' ? 'top' : 'bottom';

    let finishTrim: (() => void) | null = null;
    const drawLoop = () => {
      if (signal?.aborted) return;
      if (video.ended || video.paused) return;
      if (video.currentTime >= rawClipEnd - 0.04) {
        video.pause();
        finishTrim?.();
        return;
      }
      ctx.save();
      ctx.filter = canvasFilter;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      if (caption) {
        const fontSize = Math.max(16, Math.round(canvas.height * 0.042));
        ctx.save();
        ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const metrics = ctx.measureText(caption);
        const padX = 18;
        const boxW = Math.min(canvas.width - 24, metrics.width + padX * 2);
        const boxH = fontSize + 18;
        const y = captionPos === 'top' ? 28 + boxH / 2 : canvas.height - 28 - boxH / 2;
        ctx.fillStyle = 'rgba(7, 10, 15, 0.78)';
        ctx.beginPath();
        ctx.roundRect((canvas.width - boxW) / 2, y - boxH / 2, boxW, boxH, 8);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(caption, canvas.width / 2, y, canvas.width - 48);
        ctx.restore();
      }

      const elapsed = Math.max(0, video.currentTime - clipStart);
      const pct = Math.min(96, Math.round((elapsed / duration) * 96));
      onProgress?.(pct);
      rafId = requestAnimationFrame(drawLoop);
    };
    drawLoop();

    await new Promise<void>((resolve) => {
      finishTrim = resolve;
      video.onended = () => resolve();
      if (signal) {
        signal.addEventListener('abort', () => resolve(), { once: true });
      }
    });

    if (signal?.aborted) {
      throw new Error('Compression canceled.');
    }

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const finalBlob = await donePromise;
    onProgress?.(100);

    const outMime = mimeType.split(';')[0];
    const ext = outMime === 'video/mp4' ? 'mp4' : 'webm';
    return {
      blob: finalBlob,
      url: URL.createObjectURL(finalBlob),
      filename: swapExtension(file.name, ext, `-${settings.targetSizeMb}mb`),
      mimeType: outMime,
      size: finalBlob.size,
      width: plan.outputWidth,
      height: plan.outputHeight,
      note: `${plan.videoKbps.toLocaleString()} kbps · ${plan.outputWidth}×${plan.outputHeight} @ ${plan.recommendedFps} fps · ${preferHw ? 'GPU-preferred' : 'VP8/VP9'}${hasAudioTrack ? '' : ' (silent)'}`,
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    cleanup();
  }
}

export async function extractVideoPosterFrame(file: File): Promise<ProcessedOutput> {
  const started = performance.now();
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode frame from video.'));
    });

    if (video.duration > 1) {
      video.currentTime = Math.min(1, video.duration * 0.15);
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
        window.setTimeout(resolve, 600);
      });
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize canvas.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) throw new Error('Snapshot export failed.');
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: swapExtension(file.name, 'png', '-frame'),
      mimeType: 'image/png',
      size: blob.size,
      width: canvas.width,
      height: canvas.height,
      note: 'Captured crisp keyframe as PNG.',
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Converts a trimmed video clip into a real looping animated GIF89a completely offline.
 */
export async function convertVideoToAnimatedGif(
  file: File,
  options: {
    startSec?: number;
    endSec?: number;
    fps?: number;
    maxWidth?: number;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<ProcessedOutput> {
  const started = performance.now();
  const url = URL.createObjectURL(file);
  const fps = Math.max(4, Math.min(12, options.fps ?? 8));
  const maxWidth = Math.max(160, Math.min(480, options.maxWidth ?? 360));

  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode video for GIF export.'));
    });

    const fullDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
    const start = Math.max(0, Math.min(options.startSec ?? 0, Math.max(0, fullDur - 0.4)));
    const end = Math.min(fullDur, options.endSec && options.endSec > start ? options.endSec : Math.min(fullDur, start + 4));
    const span = Math.max(0.4, Math.min(8, end - start));

    const aspect = (video.videoHeight || 720) / Math.max(1, video.videoWidth || 1280);
    const outW = Math.min(maxWidth, video.videoWidth || 360);
    const outH = Math.max(1, Math.round(outW * aspect));
    const totalFrames = Math.max(2, Math.min(40, Math.round(span * fps)));
    const delayMs = Math.round(1000 / fps);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Unable to initialize canvas for GIF export.');

    const frames: GifFrameInput[] = [];
    for (let i = 0; i < totalFrames; i++) {
      const targetTime = start + (i / Math.max(1, totalFrames - 1)) * span;
      video.currentTime = targetTime;
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 450);
        video.onseeked = () => {
          window.clearTimeout(timer);
          resolve();
        };
      });
      ctx.drawImage(video, 0, 0, outW, outH);
      const data = ctx.getImageData(0, 0, outW, outH);
      frames.push({
        rgba: new Uint8ClampedArray(data.data),
        width: outW,
        height: outH,
        delayMs,
      });
      options.onProgress?.(Math.min(85, Math.round(((i + 1) / totalFrames) * 80)));
    }

    options.onProgress?.(92);
    const gifBytes = encodeAnimatedGif(frames);
    const blob = new Blob([new Uint8Array(gifBytes)], { type: 'image/gif' });
    options.onProgress?.(100);

    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: swapExtension(file.name, 'gif', '-clip'),
      mimeType: 'image/gif',
      size: blob.size,
      width: outW,
      height: outH,
      note: `Encoded ${frames.length}-frame animated GIF (${outW}×${outH} @ ${fps} fps) 100% locally.`,
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
