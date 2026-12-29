import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { SupportedLocale } from '../lib/i18nTypes';
import { UX_LOCALES } from '../lib/uxLocales';

interface AdvancedAccordionProps {
  locale: SupportedLocale;
  defaultOpen?: boolean;
  label?: string;
  children: ReactNode;
}

export function AdvancedAccordion({
  locale,
  defaultOpen = false,
  label,
  children,
}: AdvancedAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const u = UX_LOCALES[locale];

  return (
    <div
      className="rounded-xl border transition-colors"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] font-medium transition-colors hover:opacity-90"
        style={{ color: 'var(--text-primary)' }}
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--accent-text)' }}
            aria-hidden="true"
          />
          <span>{label || u.advancedOptions}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="space-y-4 border-t px-4 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
