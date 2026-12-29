import { Check, Palette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SupportedLocale } from '../lib/i18n';
import { STUDIO_TRANSLATIONS, getLocalizedThemeDisplay } from '../lib/studioI18n';
import { THEMES, getThemeMeta, type ThemeId } from '../lib/themes';

interface ThemeSwitcherProps {
  themeId: ThemeId;
  locale: SupportedLocale;
  onSelectTheme: (id: ThemeId) => void;
}

export function ThemeSwitcher({ themeId, locale, onSelectTheme }: ThemeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const current = getThemeMeta(themeId);
  const s = STUDIO_TRANSLATIONS[locale];
  const currentDisplay = getLocalizedThemeDisplay(current.id, s);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${s.themeAriaPrefix}: ${currentDisplay.name}`}
        className="dp-surface-btn inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span
          aria-hidden="true"
          className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
          style={{
            background: `linear-gradient(135deg, ${current.swatchPrimary}, ${current.swatchSecondary})`,
            boxShadow: `0 0 10px ${current.swatchPrimary}`,
          }}
        />
        <span className="hidden xl:inline">{currentDisplay.name}</span>
        <Palette className="h-3.5 w-3.5 opacity-70 xl:hidden" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={s.themeChooseAria}
          className="dp-popover absolute right-0 top-10 z-50 w-60 overflow-hidden rounded-2xl border p-1.5 shadow-2xl backdrop-blur-2xl"
        >
          <div className="px-2.5 pb-1.5 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] opacity-60">
            {s.themeHeading}
          </div>
          {THEMES.map((theme) => {
            const active = theme.id === themeId;
            const display = getLocalizedThemeDisplay(theme.id, s);
            return (
              <button
                key={theme.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onSelectTheme(theme.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all ${
                  active ? 'dp-accent-soft-row' : 'dp-hover-row'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/15"
                    style={{ backgroundColor: theme.canvasBg }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${theme.swatchPrimary}, ${theme.swatchSecondary})`,
                        boxShadow: `0 0 8px ${theme.swatchPrimary}`,
                      }}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold leading-tight">
                      {display.name}
                    </p>
                    <p className="truncate text-[10.5px] opacity-65">{display.subtitle}</p>
                  </div>
                </div>
                {active && (
                  <Check
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--accent-text)' }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
