import { X } from 'lucide-react';
import type { Translations } from '../lib/i18n';

interface ShortcutsModalProps {
  isOpen: boolean;
  isMac: boolean;
  t: Translations;
  onClose: () => void;
}

export function ShortcutsModal({ isOpen, isMac, t, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;
  const mod = isMac ? '⌘' : 'Ctrl';

  const rows = [
    { keys: `${mod} + V`, desc: t.shortcutPaste },
    { keys: `${mod} + Enter`, desc: t.shortcutProcess },
    { keys: 'O', desc: t.shortcutOpen },
    { keys: 'P', desc: t.shortcutPro },
    { keys: 'Esc', desc: t.shortcutEsc },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#12151A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <h2 id="shortcuts-title" className="font-display text-[17px] font-semibold text-[#EEF0F4]">
            {t.shortcutsTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.dismissMessage}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] hover:bg-white/[0.06] hover:text-[#EEF0F4]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <ul className="divide-y divide-white/[0.06] px-6 py-2">
          {rows.map((row) => (
            <li key={row.keys} className="flex items-center justify-between gap-4 py-3.5 text-[13px]">
              <span className="text-[#98A2B3]">{row.desc}</span>
              <kbd className="font-mono-num shrink-0 whitespace-nowrap rounded-md border border-white/[0.12] bg-[#0B0D10] px-2.5 py-1 text-[11.5px] font-medium text-[#EEF0F4]">
                {row.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
