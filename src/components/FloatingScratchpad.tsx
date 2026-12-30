import { Calculator, Check, Copy, GripHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { SupportedLocale } from '../lib/i18n';
import { getPowerCopy } from '../lib/powerLocales';
import { evaluateScratchpadLines } from '../lib/quickMath';
import { loadScratchpadNote, saveScratchpadNote } from '../lib/retentionStats';

interface FloatingScratchpadProps {
  isOpen: boolean;
  locale: SupportedLocale;
  onClose: () => void;
}

export function FloatingScratchpad({ isOpen, locale, onClose }: FloatingScratchpadProps) {
  const pw = getPowerCopy(locale);
  const [note, setNote] = useState(() => loadScratchpadNote());
  const [copiedLine, setCopiedLine] = useState<number | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      const id = window.setTimeout(() => textareaRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [isOpen]);

  useEffect(() => {
    saveScratchpadNote(note);
  }, [note]);

  const evaluations = useMemo(() => evaluateScratchpadLines(note), [note]);

  if (!isOpen) return null;

  const handleHeaderPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleHeaderPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    const dx = e.clientX - st.sx;
    const dy = e.clientY - st.sy;
    setOffset({
      x: Math.max(-420, Math.min(80, st.ox + dx)),
      y: Math.max(-360, Math.min(40, st.oy + dy)),
    });
  };

  const handleHeaderPointerUp = () => {
    dragRef.current = null;
  };

  const handleCopyValue = async (lineNumber: number, valueStr: string) => {
    try {
      await navigator.clipboard.writeText(valueStr);
      setCopiedLine(lineNumber);
      window.setTimeout(() => setCopiedLine(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      role="dialog"
      aria-label={pw.scratchpadTitle}
      data-testid="floating-scratchpad"
      style={{
        borderColor: 'var(--accent-border)',
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className="dp-popover fixed bottom-16 right-3 z-50 flex w-[min(370px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-2xl sm:right-5 lg:bottom-12"
    >
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        className="flex cursor-grab items-center justify-between gap-2 border-b px-3.5 py-2.5 active:cursor-grabbing"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-elevated)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 opacity-45" aria-hidden="true" />
          <Calculator className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="truncate font-display text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {pw.scratchpadTitle}
            </h2>
            <p className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              {pw.scratchpadSubtitle}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {note && (
            <button
              type="button"
              onClick={() => setNote('')}
              aria-label={pw.clearNotes}
              title={pw.clearNotes}
              className="dp-hover-row inline-flex h-7 w-7 items-center justify-center rounded-lg hover:text-[#F87171]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scratchpad"
            className="dp-hover-row inline-flex h-7 w-7 items-center justify-center rounded-lg"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="space-y-2.5 p-3">
        <textarea
          ref={textareaRef}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={4}
          placeholder={pw.scratchpadPlaceholder}
          aria-label={pw.scratchpadTitle}
          className="font-mono-num w-full resize-y rounded-xl border p-2.5 text-[12.5px] leading-relaxed focus:outline-none"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
          }}
        />

        <div
          className="rounded-xl border p-2.5"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-canvas)',
          }}
        >
          <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            <span>{pw.liveResults}</span>
            {evaluations.length > 0 && <span className="font-mono-num">{evaluations.length}</span>}
          </div>

          {evaluations.length === 0 ? (
            <p className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
              {pw.noMathYet}
            </p>
          ) : (
            <ul className="max-h-28 space-y-1 overflow-y-auto">
              {evaluations.map((item) => (
                <li
                  key={`${item.lineNumber}-${item.expression}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[12px]"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div className="min-w-0 truncate font-mono-num">
                    <span className="mr-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      L{item.lineNumber}
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>{item.expression} = </span>
                    <strong data-testid="scratchpad-answer" className="text-[#4ADE80]">
                      {item.formatted}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyValue(item.lineNumber, item.formatted)}
                    className="dp-surface-btn inline-flex h-6 shrink-0 items-center gap-1 rounded border px-1.5 text-[10.5px] font-medium"
                  >
                    {copiedLine === item.lineNumber ? (
                      <Check className="h-3 w-3 text-[#4ADE80]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{pw.copyAnswer}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
