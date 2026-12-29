import { calculateTwoPassBitrate } from './bitrateMath';
import { swapExtension } from './format';
import type { ProcessedOutput, VideoSettings } from './types';

function pickSupportedVideoMime(includeAudio: boolean): string {
  const candidates = includeAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/webm',
      ]
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4', 'video/webm'];

  if (typeof MediaRecorder === 'undefined') return '';
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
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

  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Your browser does not support native MediaRecorder encoding. Try Chrome, Edge, or Firefox.'
    );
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
    const mimeType = pickSupportedVideoMime(hasAudioTrack);
    if (!mimeType) {
      throw new Error('No supported video recording codec found in this browser.');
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

    // Keep element quiet while still allowing audio track capture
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
      note: `${plan.videoKbps.toLocaleString()} kbps target · ${plan.outputWidth}×${plan.outputHeight} @ ${plan.recommendedFps} fps${hasAudioTrack ? '' : ' (silent video stream)'}`,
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
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.88)
    );
    if (!blob) throw new Error('Snapshot export failed.');
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: swapExtension(file.name, 'webp', '-frame'),
      mimeType: 'image/webp',
      size: blob.size,
      width: canvas.width,
      height: canvas.height,
      note: 'Captured crisp keyframe as WebP.',
      durationMs: Math.round(performance.now() - started),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
