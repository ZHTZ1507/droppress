import { Check, Download, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { formatClockTimestamp } from '../lib/aiHubHelpers';
import { triggerDownload } from '../lib/zipExporter';

interface WaveformPlayerProps {
  wavBlob: Blob;
  filename: string;
  downloadLabel: string;
  vaultSavedLabel?: string;
}

export function WaveformPlayer({
  wavBlob,
  filename,
  downloadLabel,
  vaultSavedLabel,
}: WaveformPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const peaksRef = useRef<number[]>([]);
  const [url, setUrl] = useState('');
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(wavBlob);
    setUrl(objectUrl);
    setPlaying(false);
    setCurrentTime(0);

    let cancelled = false;
    (async () => {
      try {
        const buf = await wavBlob.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        await ctx.close().catch(() => {});
        if (cancelled) return;
        setDuration(decoded.duration || 0);
        const data = decoded.getChannelData(0);
        const bars = 68;
        const step = Math.max(1, Math.floor(data.length / bars));
        const peaks: number[] = [];
        for (let i = 0; i < bars; i++) {
          let max = 0;
          const start = i * step;
          const end = Math.min(data.length, start + step);
          for (let j = start; j < end; j++) {
            const abs = Math.abs(data[j]);
            if (abs > max) max = abs;
          }
          peaks.push(Math.max(0.08, Math.min(1, max)));
        }
        peaksRef.current = peaks;
        drawWaveform(0);
      } catch {
        peaksRef.current = Array.from({ length: 68 }, (_, i) => 0.2 + 0.5 * Math.abs(Math.sin(i * 0.45)));
        drawWaveform(0);
      }
    })();

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wavBlob]);

  const drawWaveform = (progressRatio: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(180, canvas.clientWidth || 320);
    const height = Math.max(48, canvas.clientHeight || 56);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const peaks = peaksRef.current;
    if (!peaks.length) return;
    const gap = 2.5;
    const barW = Math.max(2, (width - gap * (peaks.length - 1)) / peaks.length);
    const midY = height / 2;

    for (let i = 0; i < peaks.length; i++) {
      const x = i * (barW + gap);
      const barH = Math.max(4, peaks[i] * (height - 10));
      const played = i / peaks.length <= progressRatio;
      ctx.fillStyle = played ? '#22D3EE' : 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, midY - barH / 2, barW, barH, 2);
      } else {
        ctx.rect(x, midY - barH / 2, barW, barH);
      }
      ctx.fill();
    }
  };

  useEffect(() => {
    const ratio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
    drawWaveform(ratio);
  }, [currentTime, duration]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const handleScrub = (e: MouseEvent<HTMLCanvasElement>) => {
    const audio = audioRef.current;
    const canvas = canvasRef.current;
    if (!audio || !canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const handleDownload = () => {
    if (!url) return;
    triggerDownload(url, filename);
  };

  return (
    <div
      className="rounded-xl border p-3.5"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-canvas)',
      }}
    >
      <audio
        ref={audioRef}
        src={url}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        className="hidden"
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'Pause audio' : 'Play audio'}
          className="dp-accent-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        >
          {playing ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <canvas
            ref={canvasRef}
            onClick={handleScrub}
            data-testid="waveform-canvas"
            className="h-14 w-full cursor-pointer"
          />
          <div className="mt-0.5 flex items-center justify-between font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>{formatClockTimestamp(currentTime)}</span>
            <span>{formatClockTimestamp(duration)}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        {vaultSavedLabel ? (
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#4ADE80]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {vaultSavedLabel}
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={handleDownload}
          className="dp-surface-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          {downloadLabel}
        </button>
      </div>
    </div>
  );
}
