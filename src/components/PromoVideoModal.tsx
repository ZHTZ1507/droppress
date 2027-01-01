import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Subtitles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { synthesizeNeuralSpeech, type TtsVoicePresetId } from '../lib/localTtsAi';
import {
  decodeCustomVoiceFile,
  startPromoAudioScore,
  type PromoAudioHandle,
} from '../lib/promoAudioEngine';
import { renderBrowserShowcaseFrame } from '../lib/promoBrowserCanvas';
import {
  NARRATION_VOICE_PRESETS,
  SHORTS_NARRATION_BEATS,
  buildShortsStageWindows,
  computeTotalDurationForClips,
  resolveScheduledCaption,
  resolveShortsStage,
  scheduleNarrationBeats,
  type SynthesizedBeatClip,
} from '../lib/promoNarration';
import {
  PROMO_BITRATE_BPS,
  PROMO_HEIGHT,
  PROMO_WIDTH,
  formatClock,
  pickPromoRecorderMime,
} from '../lib/promoTimeline';

interface PromoVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify?: (tone: 'success' | 'info' | 'error', message: string) => void;
}

type ShortsPreset = 'short-30' | 'demo-60' | 'extended-150';

const SHORTS_PRESETS: readonly { id: ShortsPreset; label: string; baseSec: number; badge: string }[] = [
  { id: 'short-30', label: '0:30 Shorts', baseSec: 30, badge: 'BEST SYNC' },
  { id: 'demo-60', label: '1:00 Demo', baseSec: 60, badge: 'BALANCED' },
  { id: 'extended-150', label: '2:30 Extended', baseSec: 150, badge: 'FULL CUT' },
];

export function PromoVideoModal({ isOpen, onClose, onNotify }: PromoVideoModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const previewRafRef = useRef<number | null>(null);
  const recordRafRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const playStartRef = useRef<number>(0);
  const currentSecRef = useRef<number>(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioHandleRef = useRef<PromoAudioHandle | null>(null);
  const recordingCancelRef = useRef<boolean>(false);
  const lastStageIdxRef = useRef<number>(-1);

  const [presetId, setPresetId] = useState<ShortsPreset>('short-30');
  const [targetFps, setTargetFps] = useState<30 | 60>(60);
  const [voicePreset, setVoicePreset] = useState<TtsVoicePresetId>('warm');
  const [includeMusic, setIncludeMusic] = useState<boolean>(true);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);

  // Real baked voiceover state (Neural AI PCM clips OR custom uploaded audio file)
  const [neuralClips, setNeuralClips] = useState<SynthesizedBeatClip[]>([]);
  const [clipsVoiceKey, setClipsVoiceKey] = useState<string>('');
  const [customVoice, setCustomVoice] = useState<{ name: string; buffer: AudioBuffer } | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthStatus, setSynthStatus] = useState<string>('');
  const [synthPct, setSynthPct] = useState<number>(0);

  const [currentSec, setCurrentSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [capturedBytes, setCapturedBytes] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastExportInfo, setLastExportInfo] = useState<{ name: string; sizeMb: string; hasVoice: boolean } | null>(null);

  const activePreset = useMemo(
    () => SHORTS_PRESETS.find((p) => p.id === presetId) ?? SHORTS_PRESETS[0],
    [presetId]
  );

  const hasReadyNeuralVoice = neuralClips.length === SHORTS_NARRATION_BEATS.length && clipsVoiceKey === voicePreset;
  const totalDurationSec = useMemo(() => {
    if (customVoice) return Math.max(activePreset.baseSec, Math.ceil(customVoice.buffer.duration + 1));
    if (hasReadyNeuralVoice) return computeTotalDurationForClips(neuralClips, activePreset.baseSec);
    return activePreset.baseSec;
  }, [activePreset.baseSec, customVoice, hasReadyNeuralVoice, neuralClips]);

  const schedule = useMemo(
    () => scheduleNarrationBeats(hasReadyNeuralVoice ? neuralClips : [], totalDurationSec),
    [hasReadyNeuralVoice, neuralClips, totalDurationSec]
  );

  const supportedVideoMime = useMemo(() => {
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null;
    return pickPromoRecorderMime(
      typeof MediaRecorder.isTypeSupported === 'function' ? (m) => MediaRecorder.isTypeSupported(m) : undefined,
      false
    );
  }, []);

  const supportedAvMime = useMemo(() => {
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null;
    return pickPromoRecorderMime(
      typeof MediaRecorder.isTypeSupported === 'function' ? (m) => MediaRecorder.isTypeSupported(m) : undefined,
      true
    );
  }, []);

  const canRecord =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  const paintAt = useCallback(
    (sec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderBrowserShowcaseFrame(ctx, sec, totalDurationSec, schedule, { showCaptions });
    },
    [schedule, showCaptions, totalDurationSec]
  );

  const stopPreviewRaf = useCallback(() => {
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
  }, []);

  const stopRecordLoops = useCallback(() => {
    if (recordRafRef.current !== null) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (audioHandleRef.current) {
      audioHandleRef.current.stop();
      audioHandleRef.current = null;
    }
  }, []);

  const cancelActiveRecording = useCallback(() => {
    recordingCancelRef.current = true;
    stopRecordLoops();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop race.
      }
    }
    recorderRef.current = null;
    setIsRecording(false);
    setRecordProgress(0);
    setRecordElapsedSec(0);
    setCapturedBytes(0);
  }, [stopRecordLoops]);

  useEffect(() => {
    if (!isOpen) {
      stopPreviewRaf();
      cancelActiveRecording();
      return;
    }
    setStatusError(null);
    setLastExportInfo(null);
    currentSecRef.current = 0;
    setCurrentSec(0);
    setIsPlaying(true);
    paintAt(0);
  }, [isOpen, paintAt, stopPreviewRaf, cancelActiveRecording]);

  useEffect(() => {
    if (!isOpen || !isPlaying || isRecording) {
      stopPreviewRaf();
      return;
    }
    playStartRef.current = performance.now() - currentSecRef.current * 1000;
    let lastUi = 0;
    const tick = (now: number) => {
      const elapsed = ((now - playStartRef.current) / 1000) % totalDurationSec;
      currentSecRef.current = elapsed;
      paintAt(elapsed);
      if (now - lastUi > 60) {
        setCurrentSec(elapsed);
        lastUi = now;
      }
      previewRafRef.current = requestAnimationFrame(tick);
    };
    previewRafRef.current = requestAnimationFrame(tick);
    return stopPreviewRaf;
  }, [isOpen, isPlaying, isRecording, paintAt, stopPreviewRaf, totalDurationSec]);

  const generateAllNeuralVoiceClips = useCallback(async (): Promise<SynthesizedBeatClip[] | null> => {
    if (hasReadyNeuralVoice) return neuralClips;
    setIsSynthesizing(true);
    setStatusError(null);
    setSynthPct(4);
    setSynthStatus('Loading Neural Voice engine (local, cached offline)…');

    const built: SynthesizedBeatClip[] = [];
    try {
      for (let i = 0; i < SHORTS_NARRATION_BEATS.length; i++) {
        const beat = SHORTS_NARRATION_BEATS[i];
        setSynthStatus(`Generating natural voice ${i + 1} / ${SHORTS_NARRATION_BEATS.length}…`);
        const res = await synthesizeNeuralSpeech(beat.spokenText, {
          voice: voicePreset,
          speed: 1.06,
          pitch: 1.0,
          onProgress: (pct, label) => {
            const overall = Math.round(((i + pct / 100) / SHORTS_NARRATION_BEATS.length) * 100);
            setSynthPct(Math.max(4, Math.min(99, overall)));
            if (i === 0 && pct < 90) setSynthStatus(label);
          },
        });
        built.push({
          beatId: beat.id,
          samples: res.samples,
          sampleRate: res.sampleRate,
          durationSec: res.durationSec,
        });
      }
      setNeuralClips(built);
      setClipsVoiceKey(voicePreset);
      setCustomVoice(null);
      setSynthPct(100);
      setSynthStatus('Neural voice ready — baked right into your .webm export!');
      onNotify?.('success', 'Natural AI voiceover ready to bake into video');
      return built;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not synthesize local neural voice.';
      setStatusError(
        `Neural voice download failed (${msg}). You can also upload your own .mp3/.wav voiceover, or export with music & captions.`
      );
      return null;
    } finally {
      setIsSynthesizing(false);
    }
  }, [hasReadyNeuralVoice, neuralClips, onNotify, voicePreset]);

  const handleUploadCustomVoice = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError(null);
    try {
      const buffer = await decodeCustomVoiceFile(file);
      setCustomVoice({ name: file.name, buffer });
      onNotify?.('success', `Loaded voiceover: ${file.name} (${formatClock(buffer.duration)})`);
    } catch {
      setStatusError('Could not decode that audio file. Please pick an MP3, WAV, or M4A recording.');
    }
  };

  const handleRenderAndDownload = async (bakeNeuralVoiceIfMissing: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas || !canRecord) {
      setStatusError('WebM canvas recording requires Chrome, Edge, or Firefox on desktop.');
      return;
    }

    stopPreviewRaf();
    stopRecordLoops();
    setStatusError(null);
    setLastExportInfo(null);
    setIsPlaying(false);

    // Step 1: Ensure real spoken voice audio buffers exist before recording starts
    let activeClips: SynthesizedBeatClip[] = hasReadyNeuralVoice ? neuralClips : [];
    if (!customVoice && activeClips.length === 0 && bakeNeuralVoiceIfMissing) {
      const generated = await generateAllNeuralVoiceClips();
      if (generated) activeClips = generated;
    }

    const activeDurationSec = customVoice
      ? Math.max(activePreset.baseSec, Math.ceil(customVoice.buffer.duration + 1))
      : activeClips.length > 0
        ? computeTotalDurationForClips(activeClips, activePreset.baseSec)
        : activePreset.baseSec;
    const activeSchedule = scheduleNarrationBeats(activeClips, activeDurationSec);
    const hasBakedVoice = Boolean(customVoice) || activeClips.length > 0;
    const filename = `droppress-${presetId}-voice.webm`;

    setIsRecording(true);
    setRecordProgress(0);
    setRecordElapsedSec(0);
    setCapturedBytes(0);
    recordingCancelRef.current = false;
    lastStageIdxRef.current = -1;

    let canvasStream: MediaStream;
    try {
      canvasStream = canvas.captureStream(targetFps);
    } catch {
      setIsRecording(false);
      setStatusError('Could not capture canvas stream.');
      return;
    }

    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    let useAudioTrack = false;
    if ((includeMusic || hasBakedVoice) && supportedAvMime) {
      const audio = startPromoAudioScore(true);
      if (audio.track) {
        audioHandleRef.current = audio;
        tracks.push(audio.track);
        useAudioTrack = true;

        // Bake REAL human-sounding voice buffers directly into the MediaRecorder audio track!
        if (customVoice) {
          audio.scheduleCustomAudioBuffer(customVoice.buffer, 0.12);
        } else if (activeClips.length > 0) {
          audio.scheduleVoiceClips(activeClips, activeSchedule);
        }
      } else {
        audio.stop();
      }
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = (useAudioTrack ? supportedAvMime : supportedVideoMime) ?? undefined;

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: PROMO_BITRATE_BPS,
      });
    } catch {
      stopRecordLoops();
      canvasStream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
      setStatusError('MediaRecorder initialization failed.');
      return;
    }

    recorderRef.current = recorder;
    const chunks: BlobPart[] = [];
    let totalBytes = 0;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
        totalBytes += ev.data.size;
        setCapturedBytes(totalBytes);
      }
    };

    recorder.onstop = () => {
      stopRecordLoops();
      combinedStream.getTracks().forEach((t) => t.stop());
      recorderRef.current = null;
      if (recordingCancelRef.current) {
        setIsRecording(false);
        return;
      }
      if (chunks.length === 0) {
        setIsRecording(false);
        setStatusError('No frames captured. Keep this tab open and retry.');
        return;
      }
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const mb = (blob.size / (1024 * 1024)).toFixed(1);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      setIsRecording(false);
      setRecordProgress(100);
      setLastExportInfo({ name: filename, sizeMb: `${mb} MB`, hasVoice: hasBakedVoice });
      onNotify?.('success', `Saved ${filename} (${mb} MB)`);
    };

    const drawFrame = (sec: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderBrowserShowcaseFrame(ctx, sec, activeDurationSec, activeSchedule, { showCaptions });
      }
    };

    drawFrame(0);
    currentSecRef.current = 0;
    setCurrentSec(0);
    recorder.start(250);

    const recordStart = performance.now();
    let lastUi = 0;
    let finished = false;

    const advance = (now: number) => {
      if (recordingCancelRef.current || finished) return;
      const elapsedSec = Math.min(activeDurationSec, (now - recordStart) / 1000);
      currentSecRef.current = elapsedSec;
      drawFrame(elapsedSec);

      const { stageIndex } = resolveShortsStage(elapsedSec, activeDurationSec, activeSchedule);
      if (stageIndex !== lastStageIdxRef.current) {
        lastStageIdxRef.current = stageIndex;
        if (includeMusic) audioHandleRef.current?.triggerSceneCue(stageIndex);
      }

      if (now - lastUi > 80 || elapsedSec >= activeDurationSec) {
        lastUi = now;
        setCurrentSec(elapsedSec);
        setRecordElapsedSec(elapsedSec);
        setRecordProgress(Math.min(99, Math.max(1, Math.round((elapsedSec / activeDurationSec) * 100))));
      }

      if (elapsedSec >= activeDurationSec) {
        finished = true;
        stopRecordLoops();
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            setIsRecording(false);
          }
        }
      }
    };

    const rafStep = (now: number) => {
      if (recordingCancelRef.current || finished) return;
      advance(now);
      if (!finished && !recordingCancelRef.current) {
        recordRafRef.current = requestAnimationFrame(rafStep);
      }
    };
    recordRafRef.current = requestAnimationFrame(rafStep);
    recordTimerRef.current = window.setInterval(() => {
      if (!recordingCancelRef.current && !finished) advance(performance.now());
    }, 250);
  };

  if (!isOpen) return null;

  const stageWindows = buildShortsStageWindows(totalDurationSec, schedule);
  const { stageIndex } = resolveShortsStage(currentSec, totalDurationSec, schedule);
  const stageLabels = [
    '1. Ad Spam Hook',
    '2. Real Home UI',
    '3. Video 10MB',
    '4. BG Eraser',
    '5. 3D Studio',
    '6. PDF Merger',
    '7. Airplane Proof',
    '8. Beta CTA',
  ];
  const activeCap = resolveScheduledCaption(currentSec, schedule);
  const capturedMb = (capturedBytes / (1024 * 1024)).toFixed(1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-studio-title"
      onClick={() => {
        if (!isRecording && !isSynthesizing) onClose();
      }}
    >
      <div
        className="relative flex max-h-[95vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-[24px] border border-cyan-400/25 bg-[#0A0E19] shadow-[0_30px_100px_-16px_rgba(0,0,0,0.92)]"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={uploadInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleUploadCustomVoice}
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/30 to-indigo-500/30 text-cyan-300 ring-1 ring-cyan-400/35">
              <Film className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="promo-studio-title" className="font-display text-[15.5px] font-bold text-slate-100">
                Shorts Promo Studio (Real DropPress UI + Baked Voice)
              </h2>
              <p className="text-[11px] font-medium text-slate-400">
                1080×1920 (9:16) · {formatClock(totalDurationSec)} · Real neural voice & lo-fi audio baked into .webm
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRecording || isSynthesizing}
            onClick={onClose}
            aria-label="Close Promo Video Studio"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Grid */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-[auto_1fr] md:p-6">
          {/* Live 9:16 Website Showcase Canvas */}
          <div className="flex flex-col items-center justify-center gap-2">
            <div className="relative overflow-hidden rounded-[22px] border border-cyan-400/25 bg-[#050811] shadow-[0_24px_65px_rgba(6,182,212,0.18)]">
              <canvas
                ref={canvasRef}
                width={PROMO_WIDTH}
                height={PROMO_HEIGHT}
                className="block h-[420px] w-[236px] sm:h-[528px] sm:w-[297px]"
              />
              {isRecording && (
                <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-red-600/95 px-2.5 py-1 text-[10px] font-bold uppercase text-white">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                  REC {recordProgress}%
                </div>
              )}
            </div>
            {activeCap && (
              <p className="max-w-[297px] truncate text-center text-[11px] font-medium text-cyan-200/85">
                “{activeCap.item.beat.captionText}”
              </p>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex flex-col justify-between gap-3.5">
            <div className="space-y-3">
              {/* Scrubber */}
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-bold uppercase tracking-wider text-cyan-400">
                    {stageLabels[stageIndex]}
                  </span>
                  <span className="font-mono-num text-slate-300">
                    {formatClock(currentSec)} / {formatClock(totalDurationSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={totalDurationSec}
                  step={0.1}
                  value={currentSec}
                  disabled={isRecording}
                  onChange={(e) => {
                    const sec = Number(e.target.value);
                    currentSecRef.current = sec;
                    setCurrentSec(sec);
                    playStartRef.current = performance.now() - sec * 1000;
                    paintAt(sec);
                  }}
                  className="mt-2.5 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
                />
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => setIsPlaying((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.1] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-white/[0.16] disabled:opacity-40"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {isPlaying ? 'Pause' : 'Play'}
                  </button>
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => {
                      currentSecRef.current = 0;
                      setCurrentSec(0);
                      playStartRef.current = performance.now();
                      paintAt(0);
                      setIsPlaying(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] px-3 py-1.5 text-[12px] font-medium text-slate-300 hover:bg-white/[0.06]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restart
                  </button>
                </div>
              </div>

              {/* Jump to Real Website Beats */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {stageLabels.map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    disabled={isRecording}
                    onClick={() => {
                      const sec = stageWindows[idx].startSec + 0.12;
                      currentSecRef.current = sec;
                      setCurrentSec(sec);
                      playStartRef.current = performance.now() - sec * 1000;
                      paintAt(sec);
                    }}
                    className={`truncate rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-all ${
                      idx === stageIndex
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/[0.08] bg-white/[0.02] text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Baked Human Voice Panel */}
              <div className="space-y-2.5 rounded-2xl border border-indigo-400/30 bg-indigo-500/[0.08] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12.5px] font-bold text-indigo-200">
                    <Mic className="h-4 w-4 text-indigo-300" />
                    <span>Real Spoken Voice (Baked into .webm)</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      customVoice || hasReadyNeuralVoice
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {customVoice
                      ? `Custom: ${customVoice.name}`
                      : hasReadyNeuralVoice
                        ? 'Neural Voice Ready ✓'
                        : 'Auto-builds on Export'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Neural voice style"
                    disabled={isRecording || isSynthesizing}
                    value={voicePreset}
                    onChange={(e) => setVoicePreset(e.target.value as TtsVoicePresetId)}
                    className="h-8.5 flex-1 rounded-lg border border-white/[0.14] bg-[#070B16] px-2.5 py-1.5 text-[12px] font-medium text-slate-200"
                  >
                    {NARRATION_VOICE_PRESETS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} (Local Neural AI)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isRecording || isSynthesizing}
                    onClick={() => void generateAllNeuralVoiceClips()}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    {isSynthesizing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {isSynthesizing ? `${synthPct}%` : hasReadyNeuralVoice ? 'Voice Ready' : 'Generate Voice'}
                  </button>
                  <button
                    type="button"
                    disabled={isRecording || isSynthesizing}
                    onClick={() => uploadInputRef.current?.click()}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-white/[0.18] bg-white/[0.06] px-3 py-1.5 text-[11.5px] font-semibold text-slate-200 hover:bg-white/[0.12] disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload MP3/WAV
                  </button>
                </div>

                {isSynthesizing && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-indigo-200">{synthStatus}</p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-400 transition-[width]"
                        style={{ width: `${synthPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Export Settings */}
            <div className="space-y-2.5 rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/[0.08] to-indigo-500/[0.08] p-3.5">
              <div className="grid grid-cols-3 gap-1.5">
                {SHORTS_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setPresetId(p.id)}
                    className={`rounded-xl border px-2 py-1.5 text-center transition-all ${
                      presetId === p.id
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                        : 'border-white/[0.1] bg-black/25 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="block font-mono-num text-[10px] font-bold text-cyan-300">
                      {p.badge}
                    </span>
                    <span className="block text-[10.5px] font-semibold">{p.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {([60, 30] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setTargetFps(fps)}
                    className={`rounded-lg border px-2 py-1 font-mono-num font-semibold ${
                      targetFps === fps
                        ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/[0.1] text-slate-400'
                    }`}
                  >
                    {fps} FPS
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setIncludeMusic((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold ${
                    includeMusic
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/[0.1] text-slate-400'
                  }`}
                >
                  {includeMusic ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  Music & SFX {includeMusic ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setShowCaptions((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold ${
                    showCaptions
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                      : 'border-white/[0.1] text-slate-400'
                  }`}
                >
                  <Subtitles className="h-3.5 w-3.5" />
                  Captions {showCaptions ? 'On' : 'Off'}
                </button>
              </div>

              {isRecording && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11.5px] font-semibold text-cyan-200">
                    <span>
                      Rendering {formatClock(recordElapsedSec)} / {formatClock(totalDurationSec)}
                      {capturedBytes > 0 ? ` · ${capturedMb} MB` : ''}
                    </span>
                    <span className="font-mono-num">{recordProgress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900/90">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500 transition-[width]"
                      style={{ width: `${recordProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {statusError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 p-2 text-[11.5px] text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{statusError}</span>
                </div>
              )}

              {lastExportInfo && !isRecording && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2 text-[11.5px] font-medium text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    Saved <strong>{lastExportInfo.name}</strong> ({lastExportInfo.sizeMb}) ·{' '}
                    {lastExportInfo.hasVoice ? 'Real Voice + Music Baked In ✓' : 'Music + Captions'}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRecording || isSynthesizing || !canRecord}
                  onClick={() => void handleRenderAndDownload(true)}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 px-4 text-[13px] font-bold text-white shadow-[0_8px_28px_-6px_rgba(6,182,212,0.5)] hover:brightness-110 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    {isSynthesizing
                      ? `Preparing AI Voice (${synthPct}%)…`
                      : isRecording
                        ? `Rendering ${recordProgress}%…`
                        : customVoice || hasReadyNeuralVoice
                          ? `Render & Download with Baked Voice (.webm)`
                          : `Generate Voice & Render Video (.webm)`}
                  </span>
                </button>
                {isRecording && (
                  <button
                    type="button"
                    onClick={cancelActiveRecording}
                    aria-label="Cancel recording"
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 text-[12.5px] font-semibold text-red-200"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
