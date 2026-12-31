import { Bot, Loader2, Send, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { suggestToolActions, type ToolActionChip } from '../lib/aiHubHelpers';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import type { SupportedLocale } from '../lib/i18nTypes';
import {
  streamLocalChatReply,
  unloadChatModel,
  type ChatTurn,
} from '../lib/localChatAi';
import type { ToolModule } from '../lib/smartRouter';

interface FloatingAiCopilotProps {
  isOpen: boolean;
  hideToggle?: boolean;
  locale: SupportedLocale;
  activeToolTitle: string;
  onToggle: () => void;
  onNavigateTool: (tool: ToolModule) => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

interface CopilotMessage extends ChatTurn {
  id: string;
  chips?: ToolActionChip[];
}

export function FloatingAiCopilot({
  isOpen,
  hideToggle = false,
  locale,
  activeToolTitle,
  onToggle,
  onNavigateTool,
  onNotify,
}: FloatingAiCopilotProps) {
  const c = AI_HUB_LOCALES[locale];
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  const handleSend = async (promptOverride?: string) => {
    const prompt = (promptOverride ?? input).trim();
    if (!prompt || busy) return;
    setInput('');
    const chips = suggestToolActions(prompt, c.openToolPrefix);
    const assistantId = `cp-a-${Date.now()}`;
    const history: ChatTurn[] = [
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: prompt },
    ];
    setMessages((prev) => [
      ...prev,
      { id: `cp-u-${Date.now()}`, role: 'user', content: prompt },
      { id: assistantId, role: 'assistant', content: '', chips },
    ]);
    setBusy(true);
    setProgress({ pct: 5, label: c.chatDownloading });

    try {
      const reply = await streamLocalChatReply(history, {
        modelId: 'HuggingFaceTB/SmolLM2-360M-Instruct',
        activeToolContext: activeToolTitle,
        onProgress: (pct, label) => setProgress({ pct, label }),
        onToken: (partial) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: partial } : m))
          );
        },
      });
      const nextChips = chips.length > 0 ? chips : suggestToolActions(reply, c.openToolPrefix);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: reply || c.chatEmptyHint, chips: nextChips }
            : m
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local model unavailable right now.';
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: msg, chips } : m))
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <>
      {/* Floating bottom-right toggle button (hidden on AI Studio view to avoid overlapping controls) */}
      {!hideToggle && (
        <button
          type="button"
          data-testid="ai-copilot-toggle"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-label={c.copilotBtn}
          className="dp-accent-btn fixed bottom-20 right-4 z-40 inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold shadow-2xl transition-transform hover:scale-105 lg:bottom-[50px]"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{c.copilotBtn}</span>
        </button>
      )}

      {isOpen && (
        <aside
          role="dialog"
          data-testid="ai-copilot-drawer"
          aria-label={c.copilotTitle}
          className="dp-popover fixed bottom-[132px] right-4 z-50 flex h-[430px] w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border shadow-2xl lg:bottom-[98px]"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[13.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {c.copilotTitle}
                </h2>
                <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {c.copilotSubtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title={c.unloadModel}
                aria-label={c.unloadModel}
                onClick={() => {
                  void unloadChatModel().then(() => onNotify('info', c.unloadedToast));
                }}
                className="dp-hover-row inline-flex h-7 w-7 items-center justify-center rounded-lg"
              >
                <Trash2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onToggle}
                aria-label="Close Copilot"
                className="dp-hover-row inline-flex h-7 w-7 items-center justify-center rounded-lg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {progress && (
            <div className="border-b px-3.5 py-2" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center justify-between text-[11px] text-cyan-300">
                <span className="truncate">{progress.label}</span>
                <span className="font-mono-num ml-2">{progress.pct}%</span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-cyan-400" style={{ width: `${progress.pct}%` }} />
              </div>
            </div>
          )}

          <div ref={listRef} className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-3">
            {messages.length === 0 ? (
              <div className="my-auto space-y-2.5 text-center">
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  {c.chatEmptyHint}
                </p>
                <div className="flex flex-col gap-1.5">
                  {c.chatQuickPrompts.slice(0, 3).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleSend(q)}
                      className="dp-surface-btn rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col gap-1 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3 py-2 text-[12px] leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-cyan-500/20 text-cyan-50'
                        : 'border border-white/10 bg-slate-900/90 text-slate-100'
                    }`}
                  >
                    {m.content || (
                      <span className="inline-flex items-center gap-1.5 text-slate-400">
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        {c.chatThinking}
                      </span>
                    )}
                  </div>
                  {m.chips && m.chips.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {m.chips.map((chip) => (
                        <button
                          key={`${m.id}-${chip.tool}`}
                          type="button"
                          onClick={() => {
                            onNavigateTool(chip.tool);
                            onToggle();
                          }}
                          className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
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
              void handleSend();
            }}
            className="flex items-center gap-1.5 border-t p-2.5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={c.chatPlaceholder}
              aria-label={c.chatPlaceholder}
              className="h-9 flex-1 rounded-lg border px-2.5 text-[12px] focus:border-cyan-400 focus:outline-none"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={c.chatSend}
              className="dp-accent-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-45"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
