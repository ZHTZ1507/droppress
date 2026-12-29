import { Columns2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buildSideBySideDiff } from '../lib/diffEngine';
import { fmt, type SupportedLocale } from '../lib/i18n';
import { STUDIO_PRO_LOCALES } from '../lib/studioProLocales';
import type { VaultRecord } from '../lib/vaultModel';

interface DiffViewerModalProps {
  isOpen: boolean;
  entries: VaultRecord[];
  initialLeftId?: string | null;
  initialRightId?: string | null;
  locale: SupportedLocale;
  onClose: () => void;
}

export function DiffViewerModal({
  isOpen,
  entries,
  initialLeftId,
  initialRightId,
  locale,
  onClose,
}: DiffViewerModalProps) {
  const sp = STUDIO_PRO_LOCALES[locale];
  const textEntries = useMemo(
    () => entries.filter((e) => e.kind === 'text' || e.kind === 'code'),
    [entries]
  );

  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');
  const [leftText, setLeftText] = useState('');
  const [rightText, setRightText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const defLeft = initialLeftId || textEntries[1]?.id || textEntries[0]?.id || '';
    const defRight = initialRightId || textEntries[0]?.id || '';
    setLeftId(defLeft);
    setRightId(defRight);
  }, [isOpen, initialLeftId, initialRightId, textEntries]);

  useEffect(() => {
    if (!isOpen) return;
    const leftEntry = textEntries.find((e) => e.id === leftId);
    if (leftEntry) {
      void leftEntry.blob.text().then(setLeftText).catch(() => setLeftText(''));
    } else {
      setLeftText('');
    }
  }, [isOpen, leftId, textEntries]);

  useEffect(() => {
    if (!isOpen) return;
    const rightEntry = textEntries.find((e) => e.id === rightId);
    if (rightEntry) {
      void rightEntry.blob.text().then(setRightText).catch(() => setRightText(''));
    } else {
      setRightText('');
    }
  }, [isOpen, rightId, textEntries]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const diff = useMemo(() => buildSideBySideDiff(leftText, rightText), [leftText, rightText]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diff-modal-title"
      onClick={onClose}
    >
      <div
        className="dp-popover flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Columns2 className="h-4 w-4" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <h2 id="diff-modal-title" className="font-display text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {sp.diffModalTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 font-mono-num text-[11px]">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-400">
              {fmt(sp.diffAdded, { n: diff.addedCount })}
            </span>
            <span className="rounded bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-400">
              {fmt(sp.diffRemoved, { n: diff.removedCount })}
            </span>
            <span className="rounded bg-white/10 px-2 py-0.5 opacity-80">
              {fmt(sp.diffUnchanged, { n: diff.unchangedCount })}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Diff Viewer"
              className="dp-hover-row ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {textEntries.length < 2 ? (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            {sp.diffNoTextFiles}
          </div>
        ) : (
          <>
            <div
              className="grid shrink-0 grid-cols-2 gap-3 border-b px-4 py-2.5 text-[12px]"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <label className="flex items-center gap-2">
                <span className="shrink-0 opacity-70">{sp.diffSelectLeft}:</span>
                <select
                  value={leftId}
                  onChange={(e) => setLeftId(e.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-lg border px-2 font-mono-num text-[11.5px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {textEntries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2">
                <span className="shrink-0 opacity-70">{sp.diffSelectRight}:</span>
                <select
                  value={rightId}
                  onChange={(e) => setRightId(e.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-lg border px-2 font-mono-num text-[11.5px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {textEntries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-auto font-mono-num text-[12px] leading-relaxed" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              {diff.rows.map((row, idx) => {
                const leftCls =
                  row.kind === 'remove' || row.kind === 'modify'
                    ? 'bg-rose-500/15 text-rose-200'
                    : 'text-[var(--text-secondary)]';
                const rightCls =
                  row.kind === 'add' || row.kind === 'modify'
                    ? 'bg-emerald-500/15 text-emerald-200'
                    : 'text-[var(--text-secondary)]';
                return (
                  <div key={idx} className="grid grid-cols-2 border-b border-white/[0.04]">
                    <div className={`flex min-w-0 gap-2 px-2.5 py-0.5 ${leftCls}`}>
                      <span className="w-7 shrink-0 select-none text-right opacity-45">
                        {row.leftNum ?? ''}
                      </span>
                      <span className="whitespace-pre-wrap break-all">{row.leftText || ' '}</span>
                    </div>
                    <div className={`flex min-w-0 gap-2 border-l border-white/[0.06] px-2.5 py-0.5 ${rightCls}`}>
                      <span className="w-7 shrink-0 select-none text-right opacity-45">
                        {row.rightNum ?? ''}
                      </span>
                      <span className="whitespace-pre-wrap break-all">{row.rightText || ' '}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
