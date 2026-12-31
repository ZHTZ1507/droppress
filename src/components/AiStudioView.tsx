import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import {
  formatTranscriptSrt,
  formatTranscriptTxt,
  suggestToolActions,
  type ToolActionChip,
  type TranscriptSegment,
} from '../lib/aiHubHelpers';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import { copyTextSafely } from '../lib/appLinks';
import { getAudioContextCtor, supportsMediaRecorder } from '../lib/browserCompat';
import type { SupportedLocale } from '../lib/i18nTypes';
import {
  streamLocalChatReply,
  unloadChatModel,
  type ChatTurn,
  type LocalChatModelId,
} from '../lib/localChatAi';
import {
  speakWithSystemVoice,
  stopSystemVoice,
  synthesizeNeuralSpeech,
  unloadTtsModel,
  type TtsVoicePresetId,
} from '../lib/localTtsAi';
import {
  decodeAudioFileTo16kHzMono,
  transcribeSamplesWithWhisper,
  unloadWhisperModel,
} from '../lib/localWhisperAi';
import type { ToolModule } from '../lib/smartRouter';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import { triggerDownload } from '../lib/zipExporter';
import { WaveformPlayer } from './WaveformPlayer';

interface AiStudioViewProps {
  locale: SupportedLocale;
  initialSubTab?: 'chat' | 'tts' | 'stt';
  activeToolContext?: string;
  onNavigateTool: (tool: ToolModule) => void;
  onSendTranscriptToText?: (text: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<unknown>;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

interface UiChatMessage extends ChatTurn {
  id: string;
  chips?: ToolActionChip[];
}

type AiSubTab = 'chat' | 'tts' | 'stt';

export function AiStudioView({
  locale,
  initialSubTab = 'chat',
  activeToolContext = 'AI Studio',
  onNavigateTool,
  onSendTranscriptToText,
  onSaveToVault,
  onNotify,
}: AiStudioViewProps) {
  const c = AI_HUB_LOCALES[locale];
  const [subTab, setSubTab] = useState<AiSubTab>(initialSubTab);

  // --- Chat Assistant State ---
  const [chatModel, setChatModel] = useState<LocalChatModelId>('HuggingFaceTB/SmolLM2-360M-Instruct');
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatProgress, setChatProgress] = useState<{ pct: number; label: string } | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // --- TTS State ---
  const [ttsMode, setTtsMode] = useState<'neural' | 'system'>('neural');
  const [ttsVoice, setTtsVoice] = useState<TtsVoicePresetId>('narrator');
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [ttsPitch, setTtsPitch] = useState(1.0);
  const [ttsText, setTtsText] = useState(
    'Welcome to DropPress. Every image, video, PDF, and local AI tool runs privately inside your browser.'
  );
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsProgress, setTtsProgress] = useState<{ pct: number; label: string } | null>(null);
  const [ttsWav, setTtsWav] = useState<{ blob: Blob; filename: string; saved: boolean } | null>(null);
  const [systemSpeaking, setSystemSpeaking] = useState(false);

  // --- Whisper STT State ---
  const [sttBusy, setSttBusy] = useState(false);
  const [sttProgress, setSttProgress] = useState<{ pct: number; label: string } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [micLevels, setMicLevels] = useState<number[]>(() => Array(14).fill(0.14));
  const [sttSegments, setSttSegments] = useState<TranscriptSegment[]>([]);
  const [sttRawText, setSttRawText] = useState('');
  const [includeTimestamps, setIncludeTimestamps] = useState(true);
  const [sttCopied, setSttCopied] = useState(false);
  const [sttDragOver, setSttDragOver] = useState(false);
  const sttFileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafLevelRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, chatBusy]);

  useEffect(() => {
    return () => {
      stopSystemVoice();
      if (rafLevelRef.current) cancelAnimationFrame(rafLevelRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => {});
    };
  }, []);

  // ---------------- Chat Handlers ----------------
  const handleSendChat = useCallback(
    async (promptOverride?: string) => {
      const prompt = (promptOverride ?? chatInput).trim();
      if (!prompt || chatBusy) return;
      setChatInput('');
      const chips = suggestToolActions(prompt, c.openToolPrefix);
      const userMsg: UiChatMessage = { id: `u-${Date.now()}`, role: 'user', content: prompt };
      const assistantId = `a-${Date.now() + 1}`;
      const history: ChatTurn[] = [
        ...messages.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: prompt },
      ];
      setMessages((prev) => [
        ...prev,
        userMsg,
        { id: assistantId, role: 'assistant', content: '', chips },
      ]);
      setChatBusy(true);
      setChatProgress({ pct: 5, label: c.chatDownloading });

      try {
        const finalReply = await streamLocalChatReply(history, {
          modelId: chatModel,
          activeToolContext,
          onProgress: (pct, label) => setChatProgress({ pct, label }),
          onToken: (partial) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: partial } : m))
            );
          },
        });
        const mergedChips =
          chips.length > 0 ? chips : suggestToolActions(finalReply, c.openToolPrefix);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: finalReply || 'Ready — use the quick tool buttons below to jump straight in.',
                  chips: mergedChips,
                }
              : m
          )
        );
      } catch (err) {
        const fallbackNote =
          err instanceof Error
            ? `${err.message}`
            : 'Local model could not download right now.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: `${fallbackNote}${chips.length ? ' You can still jump directly to the matching local tool below.' : ''}`,
                  chips,
                }
              : m
          )
        );
        onNotify('error', fallbackNote);
      } finally {
        setChatBusy(false);
        setChatProgress(null);
      }
    },
    [activeToolContext, c.chatDownloading, c.openToolPrefix, chatBusy, chatInput, chatModel, messages, onNotify]
  );

  // ---------------- TTS Handlers ----------------
  const handleRunTts = useCallback(async () => {
    const clean = ttsText.trim();
    if (!clean) return;
    if (ttsMode === 'system') {
      if (systemSpeaking) {
        stopSystemVoice();
        setSystemSpeaking(false);
        return;
      }
      try {
        setSystemSpeaking(true);
        speakWithSystemVoice(clean, {
          voice: ttsVoice,
          speed: ttsSpeed,
          pitch: ttsPitch,
          onEnd: () => setSystemSpeaking(false),
        });
      } catch (err) {
        setSystemSpeaking(false);
        onNotify('error', err instanceof Error ? err.message : 'Speech failed.');
      }
      return;
    }

    if (ttsBusy) return;
    setTtsBusy(true);
    setTtsProgress({ pct: 5, label: c.ttsDownloading });
    try {
      const result = await synthesizeNeuralSpeech(clean, {
        voice: ttsVoice,
        speed: ttsSpeed,
        pitch: ttsPitch,
        onProgress: (pct, label) => setTtsProgress({ pct, label }),
      });
      const filename = `droppress-voice-${Date.now()}.wav`;
      let saved = false;
      if (onSaveToVault) {
        await onSaveToVault({
          file: result.wavBlob,
          name: filename,
          role: 'enhanced',
          toolUsed: c.navTitle,
        });
        saved = true;
      }
      setTtsWav({ blob: result.wavBlob, filename, saved });
      onNotify('success', `${filename} (${result.durationSec.toFixed(1)}s)`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Neural TTS failed.');
    } finally {
      setTtsBusy(false);
      setTtsProgress(null);
    }
  }, [c.navTitle, c.ttsDownloading, onNotify, onSaveToVault, systemSpeaking, ttsBusy, ttsMode, ttsPitch, ttsSpeed, ttsText, ttsVoice]);

  // ---------------- Whisper STT Handlers ----------------
  const runWhisperOnBlob = useCallback(
    async (file: File | Blob) => {
      if (sttBusy) return;
      setSttBusy(true);
      setSttProgress({ pct: 5, label: c.sttDownloading });
      try {
        const samples = await decodeAudioFileTo16kHzMono(file);
        const result = await transcribeSamplesWithWhisper(samples, {
          onProgress: (pct, label) => setSttProgress({ pct, label }),
        });
        setSttRawText(result.text);
        setSttSegments(result.segments);
        onNotify('success', `Whisper (${result.device === 'webgpu' ? 'WebGPU' : 'WASM'})`);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Transcription failed.');
      } finally {
        setSttBusy(false);
        setSttProgress(null);
      }
    },
    [c.sttDownloading, onNotify, sttBusy]
  );

  const handleToggleMicRecord = useCallback(async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      if (rafLevelRef.current) cancelAnimationFrame(rafLevelRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => {});
      setMicLevels(Array(14).fill(0.14));
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onNotify('error', c.sttMicDenied);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      if (!supportsMediaRecorder()) {
        stream.getTracks().forEach((t) => t.stop());
        onNotify('error', c.sttMicDenied);
        return;
      }

      const AudioCtx = getAudioContextCtor();
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const freq = new Uint8Array(analyser.frequencyBinCount);

        const updateBars = () => {
          analyser.getByteFrequencyData(freq);
          const bars = Array.from({ length: 14 }, (_, i) => {
            const val = freq[Math.min(freq.length - 1, i)] ?? 0;
            return Math.max(0.12, Math.min(1, val / 190));
          });
          setMicLevels(bars);
          rafLevelRef.current = requestAnimationFrame(updateBars);
        };
        rafLevelRef.current = requestAnimationFrame(updateBars);
      }

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const recordedBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (recordedBlob.size > 0) void runWhisperOnBlob(recordedBlob);
      };
      recorder.start();
      setIsRecording(true);
    } catch {
      onNotify('error', c.sttMicDenied);
    }
  }, [c.sttMicDenied, isRecording, onNotify, runWhisperOnBlob]);

  const displayedTranscript =
    sttSegments.length > 0
      ? formatTranscriptTxt(sttSegments, includeTimestamps)
      : sttRawText;

  const handleCopyTranscript = async () => {
    if (!displayedTranscript.trim()) return;
    const ok = await copyTextSafely(displayedTranscript);
    if (ok) {
      setSttCopied(true);
      window.setTimeout(() => setSttCopied(false), 1800);
    } else {
      onNotify('error', 'Clipboard unavailable.');
    }
  };

  const handleDownloadTranscript = (ext: 'txt' | 'srt') => {
    const content =
      ext === 'srt'
        ? formatTranscriptSrt(
            sttSegments.length > 0
              ? sttSegments
              : [{ text: sttRawText, start: 0, end: 4 }]
          )
        : displayedTranscript;
    if (!content.trim()) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `transcript-${Date.now()}.${ext}`);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleUnloadAll = async () => {
    await Promise.all([unloadChatModel(), unloadTtsModel(), unloadWhisperModel()]);
    onNotify('info', c.unloadedToast);
  };

  const handleSttDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setSttDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void runWhisperOnBlob(f);
  };

  return (
    <main className="pb-mobile-nav-safe flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-6 lg:overflow-hidden lg:pb-5">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 lg:min-h-0">
        {/* Header & Sub-tab Switcher */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b pb-3.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="min-w-0">
            <h1
              className="font-display flex items-center gap-2 text-[20px] font-bold tracking-tight sm:text-[22px]"
              style={{ color: 'var(--text-primary)' }}
            >
              <Bot className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              {c.navTitle}
            </h1>
            <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
              {c.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CopyToolLinkButton tool="ai-hub" compact onNotify={onNotify} />
            <button
              type="button"
              onClick={() => void handleUnloadAll()}
              className="dp-surface-btn inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 text-[11.5px] font-medium"
            >
              <Trash2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              {c.unloadModel}
            </button>
          </div>
        </div>

        {/* 3 Sub-Tabs */}
        <div
          role="tablist"
          className="grid grid-cols-3 gap-1.5 rounded-xl border p-1"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          {(
            [
              { id: 'chat', label: c.tabChat, icon: Sparkles },
              { id: 'tts', label: c.tabTts, icon: Volume2 },
              { id: 'stt', label: c.tabStt, icon: Mic },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`touch-manipulation flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1.5 text-center text-[10.5px] font-semibold leading-tight transition-colors sm:min-h-[40px] sm:flex-row sm:gap-2 sm:px-2 sm:text-[12.5px] ${
                  active ? 'dp-accent-soft-row' : 'dp-hover-row'
                }`}
                style={{
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="max-w-full whitespace-normal sm:truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* SUB-TAB 1: OFFLINE AI CHAT ASSISTANT */}
        {subTab === 'chat' && (
          <section
            className="flex min-h-[380px] flex-1 flex-col overflow-hidden rounded-2xl border lg:min-h-0"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <label className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                <span>{c.chatModelLabel}</span>
                <select
                  value={chatModel}
                  onChange={(e) => setChatModel(e.target.value as LocalChatModelId)}
                  className="h-8 rounded-lg border px-2 text-[11.5px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="HuggingFaceTB/SmolLM2-360M-Instruct">SmolLM2-360M (Fast)</option>
                  <option value="onnx-community/Qwen2.5-0.5B-Instruct">Qwen2.5-0.5B (Smart)</option>
                </select>
              </label>
              <span className="text-[11px] font-medium text-emerald-400">{c.modelReady}</span>
            </div>

            {chatProgress && (
              <div className="border-b px-4 py-2" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center justify-between gap-2 text-[11.5px] text-cyan-300">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                    <span className="truncate">{chatProgress.label}</span>
                  </span>
                  <span className="font-mono-num shrink-0">{chatProgress.pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-150"
                    style={{ width: `${chatProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <div
              ref={chatScrollRef}
              className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
            >
              {messages.length === 0 ? (
                <div className="my-auto flex flex-col items-center gap-4 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-400">
                    <Bot className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="max-w-md text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                    {c.chatEmptyHint}
                  </p>
                  <div className="grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
                    {c.chatQuickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => void handleSendChat(qp)}
                        className="dp-surface-btn flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-[12px] font-medium"
                      >
                        <span className="truncate">{qp}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1.5 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-cyan-500/20 text-cyan-50'
                          : 'border border-white/10 bg-slate-900/80 text-slate-100'
                      }`}
                    >
                      {msg.content || (
                        <span className="inline-flex items-center gap-1.5 text-slate-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          {c.chatThinking}
                        </span>
                      )}
                    </div>
                    {msg.chips && msg.chips.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.chips.map((chip) => (
                          <button
                            key={`${msg.id}-${chip.tool}`}
                            type="button"
                            onClick={() => onNavigateTool(chip.tool)}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11.5px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChat();
              }}
              className="flex items-center gap-2 border-t p-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={c.chatPlaceholder}
                aria-label={c.chatPlaceholder}
                className="min-h-[40px] flex-1 rounded-xl border px-3.5 text-[13px] focus:border-cyan-400 focus:outline-none"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={chatBusy || !chatInput.trim()}
                className="dp-accent-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold disabled:opacity-45"
              >
                {chatBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{c.chatSend}</span>
              </button>
            </form>
          </section>
        )}

        {/* SUB-TAB 2: NEURAL TTS VOICE STUDIO */}
        {subTab === 'tts' && (
          <section
            className="flex flex-col gap-4 overflow-y-auto rounded-2xl border p-4 sm:p-5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1 rounded-xl p-1" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                <button
                  type="button"
                  onClick={() => setTtsMode('neural')}
                  className={`min-h-[34px] rounded-lg px-3 text-[12px] font-semibold transition-colors ${
                    ttsMode === 'neural' ? 'dp-accent-soft-row' : 'dp-hover-row'
                  }`}
                >
                  {c.ttsModeNeural}
                </button>
                <button
                  type="button"
                  onClick={() => setTtsMode('system')}
                  className={`min-h-[34px] rounded-lg px-3 text-[12px] font-semibold transition-colors ${
                    ttsMode === 'system' ? 'dp-accent-soft-row' : 'dp-hover-row'
                  }`}
                >
                  {c.ttsModeSystem}
                </button>
              </div>
              {ttsMode === 'system' && (
                <p className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                  {c.ttsSystemHint}
                </p>
              )}
            </div>

            <textarea
              rows={5}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder={c.ttsPlaceholder}
              aria-label={c.ttsPlaceholder}
              className="w-full resize-y rounded-xl border p-3.5 text-[13.5px] leading-relaxed focus:border-cyan-400 focus:outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5 text-[12px]">
                <span style={{ color: 'var(--text-secondary)' }}>{c.ttsVoiceLabel}</span>
                <select
                  value={ttsVoice}
                  onChange={(e) => setTtsVoice(e.target.value as TtsVoicePresetId)}
                  className="h-9 w-full rounded-lg border px-2.5 text-[12.5px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="narrator">{c.ttsVoices.narrator}</option>
                  <option value="warm">{c.ttsVoices.warm}</option>
                  <option value="female">{c.ttsVoices.female}</option>
                  <option value="male">{c.ttsVoices.male}</option>
                </select>
              </label>

              <label className="space-y-1.5 text-[12px]">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>{c.ttsSpeed}</span>
                  <span className="font-mono-num">{ttsSpeed.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.1}
                  value={ttsSpeed}
                  onChange={(e) => setTtsSpeed(Number(e.target.value))}
                  className="dp-slider w-full"
                />
              </label>

              <label className="space-y-1.5 text-[12px]">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>{c.ttsPitch}</span>
                  <span className="font-mono-num">{ttsPitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.2}
                  step={0.05}
                  value={ttsPitch}
                  onChange={(e) => setTtsPitch(Number(e.target.value))}
                  className="dp-slider w-full"
                />
              </label>
            </div>

            {ttsProgress && (
              <div className="rounded-xl border border-cyan-400/35 bg-slate-950/80 px-4 py-2.5">
                <div className="flex items-center justify-between text-[12px] text-cyan-200">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    {ttsProgress.label}
                  </span>
                  <span className="font-mono-num">{ttsProgress.pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-150"
                    style={{ width: `${ttsProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={ttsBusy || !ttsText.trim()}
                onClick={() => void handleRunTts()}
                className="dp-accent-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-[13px] font-semibold disabled:opacity-45"
              >
                {ttsBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : systemSpeaking ? (
                  <Square className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                {ttsBusy
                  ? c.ttsGenerating
                  : systemSpeaking
                    ? c.sttRecordStop
                    : c.ttsGenerate}
              </button>
            </div>

            {ttsWav && (
              <WaveformPlayer
                wavBlob={ttsWav.blob}
                filename={ttsWav.filename}
                downloadLabel={c.ttsDownloadWav}
                vaultSavedLabel={ttsWav.saved ? c.ttsVaultSaved : undefined}
              />
            )}
          </section>
        )}

        {/* SUB-TAB 3: WHISPER SPEECH-TO-TEXT TRANSCRIBER */}
        {subTab === 'stt' && (
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setSttDragOver(true);
            }}
            onDragLeave={() => setSttDragOver(false)}
            onDrop={handleSttDrop}
            className={`flex flex-col gap-4 overflow-y-auto rounded-2xl border p-4 sm:p-5 ${
              sttDragOver ? 'border-cyan-400 bg-cyan-500/5' : ''
            }`}
            style={{
              borderColor: sttDragOver ? undefined : 'var(--border-hairline)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <input
              ref={sttFileInputRef}
              type="file"
              accept="audio/*,video/*,.mp3,.wav,.m4a,.ogg,.mp4,.webm"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void runWhisperOnBlob(f);
                e.target.value = '';
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sttBusy}
                  onClick={() => void handleToggleMicRecord()}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-colors ${
                    isRecording
                      ? 'bg-red-500/20 text-red-200 border border-red-400/50'
                      : 'dp-accent-btn'
                  }`}
                >
                  {isRecording ? (
                    <Square className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isRecording ? c.sttRecordStop : c.sttRecordStart}
                </button>

                <button
                  type="button"
                  disabled={sttBusy || isRecording}
                  onClick={() => sttFileInputRef.current?.click()}
                  className="dp-surface-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 text-[13px] font-medium disabled:opacity-45"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {c.sttUploadBtn}
                </button>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={includeTimestamps}
                  onChange={(e) => setIncludeTimestamps(e.target.checked)}
                />
                {c.sttTimestamps}
              </label>
            </div>

            {/* Live Animated Mic Level Bars */}
            <div
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4"
              style={{
                borderColor: isRecording ? 'rgba(248, 113, 113, 0.55)' : 'var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
              }}
            >
              <div className="flex h-10 items-end justify-center gap-1.5" aria-hidden="true">
                {micLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 rounded-full transition-all duration-75 ${
                      isRecording ? 'bg-red-400' : 'bg-cyan-400/35'
                    }`}
                    style={{ height: `${Math.max(18, Math.round(lvl * 100))}%` }}
                  />
                ))}
              </div>
              <p className="text-center text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                {isRecording ? c.sttListening : c.sttDropHint}
              </p>
            </div>

            {sttProgress && (
              <div className="rounded-xl border border-cyan-400/35 bg-slate-950/80 px-4 py-2.5">
                <div className="flex items-center justify-between text-[12px] text-cyan-200">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    {sttProgress.label}
                  </span>
                  <span className="font-mono-num">{sttProgress.pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-150"
                    style={{ width: `${sttProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <textarea
              rows={7}
              value={displayedTranscript}
              onChange={(e) => {
                setSttRawText(e.target.value);
                setSttSegments([]);
              }}
              placeholder={c.sttPlaceholder}
              aria-label={c.sttPlaceholder}
              className="w-full resize-y rounded-xl border p-3.5 font-mono-num text-[13px] leading-relaxed focus:border-cyan-400 focus:outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!displayedTranscript.trim()}
                  onClick={() => void handleCopyTranscript()}
                  className="dp-surface-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium disabled:opacity-40"
                >
                  {sttCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {sttCopied ? c.sttCopied : c.sttCopy}
                </button>
                <button
                  type="button"
                  disabled={!displayedTranscript.trim()}
                  onClick={() => handleDownloadTranscript('txt')}
                  className="dp-surface-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {c.sttDownloadTxt}
                </button>
                <button
                  type="button"
                  disabled={!displayedTranscript.trim()}
                  onClick={() => handleDownloadTranscript('srt')}
                  className="dp-surface-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {c.sttDownloadSrt}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!displayedTranscript.trim()}
                  onClick={() => {
                    setSubTab('chat');
                    setChatInput(`Summarize this transcript:\n${displayedTranscript.slice(0, 600)}`);
                  }}
                  className="dp-surface-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-cyan-400/35 px-3 text-[12px] font-medium text-cyan-300 disabled:opacity-40"
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  {c.sttSendToChat}
                </button>
                {onSendTranscriptToText && (
                  <button
                    type="button"
                    disabled={!displayedTranscript.trim()}
                    onClick={() => onSendTranscriptToText(displayedTranscript)}
                    className="dp-surface-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium disabled:opacity-40"
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {c.sttSendToText}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
