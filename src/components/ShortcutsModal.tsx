import { Keyboard, X } from 'lucide-react';
import type { SupportedLocale, Translations } from '../lib/i18n';
import { POLISH_LOCALES } from '../lib/polishLocales';

interface ShortcutsModalProps {
  isOpen: boolean;
  isMac: boolean;
  locale: SupportedLocale;
  t: Translations;
  onClose: () => void;
}

export function ShortcutsModal({ isOpen, isMac, locale, t, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;
  const p = POLISH_LOCALES[locale];
  const mod = isMac ? '⌘' : 'Ctrl';

  const rows = [
    { keys: `${mod} + V`, desc: t.shortcutPaste },
    { keys: `${mod} + K`, desc: p.shortcutCommand },
    { keys: `${mod} + Enter`, desc: t.shortcutProcess },
    { keys: 'O', desc: t.shortcutOpen },
    { keys: 'P', desc: t.shortcutPro },
    { keys: 'Esc', desc: t.shortcutEsc },
    { keys: '?', desc: p.shortcutCheatSheet },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      onClick={onClose}
    >
      <div
        className="dp-popover w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
        style={{ borderColor: 'var(--border-hairline)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <h2
              id="shortcuts-title"
              className="font-display text-[16px] font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {t.shortcutsTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.dismissMessage}
            className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-md"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="px-5 py-1.5">
          {rows.map((row, idx) => (
            <li
              key={row.keys}
              className="flex items-center justify-between gap-4 py-2.5 text-[13px]"
              style={{
                borderTop: idx === 0 ? 'none' : '1px solid var(--border-hairline)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>{row.desc}</span>
              <kbd
                className="font-mono-num shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11.5px] font-medium"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                }}
              >
                {row.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <div
          className="border-t px-5 py-2.5 text-center text-[11px]"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-muted)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          {p.shortcutsFooterHint}
        </div>
      </div>
    </div>
  );
}
