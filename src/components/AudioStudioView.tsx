import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileAudio,
  ListChecks,
  Mic,
  MicOff,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getAudioContextCtor } from '../lib/browserCompat';
import { TRANSLATIONS, fmt, type SupportedLocale } from '../lib/i18n';
import { createSampleAudioFile } from '../lib/sampleFiles';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { summarizeMeetingTranscript } from '../lib/textEngine';
import { UX_LOCALES } from '../lib/uxLocales';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { triggerDownload } from '../lib/zipExporter';
import { ToolStepHeader } from './ToolStepHeader';

interface AudioStudioViewProps {
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_MEETING =
  'Weekly product engineering standup. We confirmed 100% client-side execution keeps latency below 40ms across mobile devices. Action item: Maya will send the updated design tokens before Friday. Team must review the accessibility checklist before beta launch. Need to schedule a final QA walkthrough with engineering next Monday.';

export function AudioStudioView({ locale = 'en', initialFile, onNotify, onSaveToVault }: AudioStudioViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const t = TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [audioFile, setAudioFile] = useState<{ name: string; url: string } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState(SAMPLE_MEETING);
  const [copied, setCopied] = useState(false);

  const summary = useMemo(() => summarizeMeetingTranscript(transcript), [transcript]);

  useEffect(() => {
    if (!initialFile) return;
    setAudioFile((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return { name: initialFile.file.name, url: URL.createObjectURL(initialFile.file) };
    });
  }, [initialFile]);

  const handleTrySampleAudio = async () => {
    try {
      const sample = await createSampleAudioFile();
      setAudioFile((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { name: sample.name, url: URL.createObjectURL(sample) };
      });
      setTranscript(SAMPLE_MEETING);
      onNotify('success', fmt(s.audioToastLoaded, { name: sample.name }));
    } catch {
      setTranscript(SAMPLE_MEETING);
    }
  };

  const handleResetAudio = () => {
    if (isRecording) stopRecording();
    setAudioFile((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setTranscript('');
  };

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (audioFile?.url) URL.revokeObjectURL(audioFile.url);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      void audioCtxRef.current?.close();
    };
  }, [audioFile?.url]);

  const drawIdleWave = () => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
  };

  useEffect(() => {
    if (!isRecording) drawIdleWave();
  }, [isRecording]);

  const stopRecording = () => {
    setIsRecording(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    void audioCtxRef.current?.close();
    audioCtxRef.current = null;
  };

  const startRecording = async () => {
    setSeconds(0);
    setIsRecording(true);

    // 1. Live Web Speech API dictation if supported by browser
    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition; webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition;

    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = navigator.language || 'en-US';
        rec.onresult = (ev) => {
          let collected = '';
          for (let i = 0; i < ev.results.length; i++) {
            collected += ev.results[i][0].transcript + ' ';
          }
          if (collected.trim()) setTranscript(collected.trim());
        };
        rec.onerror = () => {
          // Non-fatal; user still has waveform + editor
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        // ignore speech init failure
      }
    }

    // 2. Live Microphone Waveform via Web Audio API
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const AudioCtx = getAudioContextCtor();
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const renderWave = () => {
          const canvas = waveCanvasRef.current;
          if (!canvas) return;
          const cctx = canvas.getContext('2d');
          if (!cctx) return;
          analyser.getByteTimeDomainData(data);
          cctx.clearRect(0, 0, canvas.width, canvas.height);
          cctx.strokeStyle = '#38BDF8';
          cctx.lineWidth = 2.2;
          cctx.beginPath();
          const slice = canvas.width / data.length;
          for (let i = 0; i < data.length; i++) {
            const v = data[i] / 128.0;
            const y = (v * canvas.height) / 2;
            if (i === 0) cctx.moveTo(0, y);
            else cctx.lineTo(i * slice, y);
          }
          cctx.stroke();
          rafRef.current = requestAnimationFrame(renderWave);
        };
        renderWave();
      }
    } catch {
      onNotify('info', s.audioToastMicDenied);
      setIsRecording(false);
    }
  };

  const buildMarkdownNotes = () => {
    const lines = [
      '# Meeting Notes & Summary',
      '',
      '## Key Points',
      ...(summary.keyPoints.length ? summary.keyPoints.map((k) => `- ${k}`) : ['- (No key points yet)']),
      '',
      '## Action Items',
      ...(summary.actionItems.length
        ? summary.actionItems.map((a) => `- [ ] ${a}`)
        : ['- [ ] (No action items detected)']),
      '',
      '## Full Transcript',
      transcript.trim(),
    ];
    return lines.join('\n');
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (audioFile?.url) URL.revokeObjectURL(audioFile.url);
          setAudioFile({ name: f.name, url: URL.createObjectURL(f) });
          onNotify('success', fmt(s.audioToastLoaded, { name: f.name }));
          if (onSaveToVault) {
            void onSaveToVault({ file: f, name: f.name, role: 'original', toolUsed: t.navAudio });
          }
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5">
        <ToolStepHeader
          title={s.audioTitle}
          subtitle={u.audioSimpleHint}
          locale={locale}
          activeStep={transcript.trim() ? (audioFile ? 3 : 2) : 1}
          onTrySample={() => void handleTrySampleAudio()}
          onReset={handleResetAudio}
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="dp-surface-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 text-[12.5px] font-medium sm:min-h-[36px]"
          >
            <Upload className="h-3.5 w-3.5" /> {s.audioLoadFile}
          </button>
          {isRecording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#EF4444] px-3.5 text-[12.5px] font-semibold text-white sm:min-h-[36px]"
            >
              <MicOff className="h-3.5 w-3.5" /> {s.audioStopMic} ({Math.floor(seconds / 60)}:
              {String(seconds % 60).padStart(2, '0')})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="dp-accent-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold sm:min-h-[36px]"
            >
              <Mic className="h-3.5 w-3.5" /> {s.audioStartMic}
            </button>
          )}
        </div>

        {/* Waveform & Audio Deck */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#98A2B3]">
                <span>{s.audioWaveMonitor}</span>
                <span className="font-mono-num text-[#60A5FA]">
                  {isRecording ? s.audioListening : s.audioReady}
                </span>
              </div>
              <canvas
                ref={waveCanvasRef}
                width={420}
                height={52}
                className="h-[52px] w-full rounded-lg border border-white/[0.07] bg-[#0B0D10]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
            {audioFile ? (
              <div className="w-full space-y-1.5">
                <div className="flex items-center gap-2 text-[12px] font-medium text-[#EEF0F4]">
                  <FileAudio className="h-4 w-4 text-[#60A5FA]" />
                  <span className="truncate">{audioFile.name}</span>
                </div>
                <audio src={audioFile.url} controls className="h-9 w-full" />
              </div>
            ) : (
              <div className="flex w-full items-center justify-between gap-3 text-[12.5px] text-[#8B95A7]">
                <span>{s.audioDropPrompt}</span>
                <button
                  type="button"
                  onClick={() => setTranscript(SAMPLE_MEETING)}
                  className="dp-surface-btn shrink-0 rounded-md border px-2.5 py-1 text-[11.5px]"
                >
                  {s.audioLoadSample}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Transcript + Summary Split */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
          <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#EEF0F4]">{s.audioTranscriptTitle}</span>
              <button
                type="button"
                onClick={() => setTranscript('')}
                className="text-[11.5px] text-[#8B95A7] hover:text-[#EEF0F4]"
              >
                {t.clear}
              </button>
            </div>
            <textarea
              rows={11}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={s.audioTranscriptPh}
              className="w-full resize-y rounded-lg border border-white/[0.09] bg-[#0B0D10] p-3.5 text-[13.5px] leading-relaxed text-[#EEF0F4] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
              <span className="flex items-center gap-2 text-[13.5px] font-semibold text-[#EEF0F4]">
                <Sparkles className="h-4 w-4 text-[#60A5FA]" /> {s.audioSummaryTitle}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(buildMarkdownNotes());
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1400);
                  }}
                  className="dp-surface-btn inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[11.5px]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? t.copied : s.audioCopyMd}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([buildMarkdownNotes()], { type: 'text/markdown' });
                    const url = URL.createObjectURL(blob);
                    triggerDownload(url, 'droppress-meeting-summary.md');
                    window.setTimeout(() => URL.revokeObjectURL(url), 6000);
                    if (onSaveToVault) {
                      void onSaveToVault({
                        file: blob,
                        name: 'droppress-meeting-summary.md',
                        role: 'enhanced',
                        toolUsed: t.navAudio,
                      });
                    }
                  }}
                  className="dp-accent-btn inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold"
                >
                  <Download className="h-3.5 w-3.5" /> {s.audioSaveMd}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#93C5FD]">
                <CheckCircle2 className="h-3.5 w-3.5" /> {fmt(s.audioKeyPoints, { n: summary.keyPoints.length })}
              </h3>
              <ul className="space-y-1.5 rounded-lg border border-white/[0.06] bg-[#0B0D10] p-3 text-[12.5px] text-[#CBD2DC]">
                {summary.keyPoints.length === 0 ? (
                  <li className="text-[#7D8798]">{s.audioKeyPointsEmpty}</li>
                ) : (
                  summary.keyPoints.map((kp, i) => <li key={i}>• {kp}</li>)
                )}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#4ADE80]">
                <ListChecks className="h-3.5 w-3.5" /> {fmt(s.audioActionItems, { n: summary.actionItems.length })}
              </h3>
              <ul className="space-y-1.5 rounded-lg border border-white/[0.06] bg-[#0B0D10] p-3 text-[12.5px] text-[#CBD2DC]">
                {summary.actionItems.length === 0 ? (
                  <li className="text-[#7D8798]">{s.audioActionItemsEmpty}</li>
                ) : (
                  summary.actionItems.map((act, i) => <li key={i}>☐ {act}</li>)
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
