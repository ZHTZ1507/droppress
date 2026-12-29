import { ChevronDown, Globe, Play, Search, ShieldCheck, Sparkles } from 'lucide-react';
import {
  LOCALE_META,
  type LocalePreference,
  type SupportedLocale,
  type Translations,
} from '../lib/i18n';
import { IS_PUBLIC_BETA } from '../lib/licenseConfig';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import type { ThemeId } from '../lib/themes';
import type { VerifiedLicense } from '../lib/types';
import { ThemeSwitcher } from './ThemeSwitcher';

interface HeaderProps {
  license: VerifiedLicense | null;
  themeId: ThemeId;
  localePref: LocalePreference;
  resolvedLocale: SupportedLocale;
  isMac: boolean;
  t: Translations;
  onSelectTheme: (id: ThemeId) => void;
  onChangeLocale: (pref: LocalePreference) => void;
  onResetToDropzone: () => void;
  onOpenCommandPalette: () => void;
  onOpenTour: () => void;
  onOpenPresets: () => void;
  onOpenShortcuts: () => void;
  onOpenProModal: () => void;
}

export function Header({
  license,
  themeId,
  localePref,
  resolvedLocale,
  isMac,
  t,
  onSelectTheme,
  onChangeLocale,
  onResetToDropzone,
  onOpenCommandPalette,
  onOpenTour,
  onOpenPresets,
  onOpenShortcuts,
  onOpenProModal,
}: HeaderProps) {
  const s = STUDIO_TRANSLATIONS[resolvedLocale];
  return (
    <header className="dp-header relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 backdrop-blur-xl sm:gap-5 sm:px-6">
      <div className="flex items-center gap-6">
        <button
          type="button"
          onClick={onResetToDropzone}
          className="font-display shrink-0 whitespace-nowrap text-[17px] font-bold tracking-tight text-[#F5F7FA] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
        >
          DropPress
        </button>

        <nav
          aria-label={t.ariaPrimaryNav}
          className="hidden items-center gap-5 text-[13px] font-medium text-[#98A2B3] md:flex"
        >
          <button
            type="button"
            onClick={onOpenPresets}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F7FA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
          >
            {t.navPresets}
          </button>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="shrink-0 whitespace-nowrap transition-colors hover:text-[#F5F7FA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
          >
            {t.navShortcuts}
          </button>
          <button
            type="button"
            onClick={onOpenTour}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4"
            style={{ color: 'var(--accent-text)' }}
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>{s.quickTourBtn}</span>
          </button>
        </nav>
      </div>

      {/* Center / Right Command Trigger + Theme + Language + Pro */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2">
        <ThemeSwitcher themeId={themeId} locale={resolvedLocale} onSelectTheme={onSelectTheme} />
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={t.cmdOpenPalette}
          className="hidden h-8 items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 text-[12px] text-[#8C96A6] transition-all hover:border-white/[0.2] hover:bg-white/[0.06] hover:text-[#EEF0F4] sm:inline-flex"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">{t.cmdOpenPalette}</span>
          <kbd className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono-num text-[10px] text-[#98A2B3]">
            {isMac ? '⌘K' : 'Ctrl+K'}
          </kbd>
        </button>

        {/* Language switcher dropdown */}
        <div className="relative flex items-center">
          <Globe
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#7D8798]"
            aria-hidden="true"
          />
          <select
            aria-label={t.ariaLanguage}
            value={localePref}
            onChange={(e) => onChangeLocale(e.target.value as LocalePreference)}
            className="h-8 appearance-none rounded-lg border border-white/[0.1] bg-[#10141B] pl-7 pr-7 text-[12px] font-medium text-[#CBD2DC] transition-colors hover:border-white/[0.2] hover:text-[#F5F7FA] focus:border-[#3B82F6] focus:outline-none"
          >
            <option value="auto">
              {t.langAuto} ({resolvedLocale.toUpperCase()})
            </option>
            {(Object.keys(LOCALE_META) as SupportedLocale[]).map((code) => (
              <option key={code} value={code}>
                {LOCALE_META[code].nativeLabel}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#7D8798]"
            aria-hidden="true"
          />
        </div>

        {license ? (
          <button
            type="button"
            onClick={onOpenProModal}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 text-[12px] font-semibold text-[#4ADE80] transition-colors hover:bg-[#22C55E]/18 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t.proActive}
          </button>
        ) : IS_PUBLIC_BETA ? (
          <button
            type="button"
            onClick={onOpenProModal}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#22C55E]/30 bg-[#22C55E]/[0.1] px-3 text-[12px] font-semibold text-[#86EFAC] shadow-[0_1px_0_rgba(255,255,255,0.04)_inset] transition-all hover:border-[#22C55E]/50 hover:bg-[#22C55E]/[0.16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
            <span className="hidden sm:inline">{t.betaPill}</span>
            <span className="sm:hidden">{t.betaBadge}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenProModal}
            className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border border-white/[0.14] bg-[#151A23] px-3 text-[12px] font-semibold text-[#F5F7FA] shadow-[0_1px_0_rgba(255,255,255,0.06)_inset] transition-all hover:border-[#3B82F6]/50 hover:bg-[#1B222E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            {t.unlockPro}
          </button>
        )}
      </div>
    </header>
  );
}
