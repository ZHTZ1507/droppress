import { ChevronDown, Globe, ShieldCheck } from 'lucide-react';
import {
  LOCALE_META,
  type LocalePreference,
  type SupportedLocale,
  type Translations,
} from '../lib/i18n';
import type { VerifiedLicense } from '../lib/types';

interface HeaderProps {
  license: VerifiedLicense | null;
  localePref: LocalePreference;
  resolvedLocale: SupportedLocale;
  t: Translations;
  onChangeLocale: (pref: LocalePreference) => void;
  onResetToDropzone: () => void;
  onOpenPresets: () => void;
  onOpenShortcuts: () => void;
  onOpenProModal: () => void;
}

export function Header({
  license,
  localePref,
  resolvedLocale,
  t,
  onChangeLocale,
  onResetToDropzone,
  onOpenPresets,
  onOpenShortcuts,
  onOpenProModal,
}: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#0B0D10] px-4 sm:gap-8 sm:px-6">
      <button
        type="button"
        onClick={onResetToDropzone}
        className="font-display whitespace-nowrap shrink-0 text-[17px] font-bold tracking-tight text-[#EEF0F4] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
      >
        DropPress
      </button>

      <nav
        aria-label={t.ariaPrimaryNav}
        className="hidden items-center gap-6 text-[13px] font-medium text-[#98A2B3] md:flex"
      >
        <button
          type="button"
          onClick={onOpenPresets}
          className="whitespace-nowrap shrink-0 transition-colors hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
        >
          {t.navPresets}
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="whitespace-nowrap shrink-0 transition-colors hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
        >
          {t.navShortcuts}
        </button>
      </nav>

      <div className="flex shrink-0 items-center gap-2.5">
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
            className="h-8 appearance-none rounded-md border border-white/[0.1] bg-[#12151A] pl-7 pr-7 text-[12px] font-medium text-[#CBD2DC] transition-colors hover:border-white/[0.2] hover:text-[#EEF0F4] focus:border-[#3B82F6] focus:outline-none"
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
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 text-[12px] font-semibold text-[#4ADE80] transition-colors hover:bg-[#22C55E]/18 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t.proActive}
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenProModal}
            className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-white/[0.14] bg-[#171B22] px-3 text-[12px] font-semibold text-[#EEF0F4] transition-colors hover:border-white/[0.25] hover:bg-[#1D222B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            {t.unlockPro}
          </button>
        )}
      </div>
    </header>
  );
}
