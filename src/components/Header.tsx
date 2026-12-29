import { ChevronDown, FolderLock, Globe, Search } from 'lucide-react';
import {
  LOCALE_META,
  type LocalePreference,
  type SupportedLocale,
  type Translations,
} from '../lib/i18n';
import type { ThemeId } from '../lib/themes';
import { VAULT_LOCALES } from '../lib/vaultLocales';
import { ThemeSwitcher } from './ThemeSwitcher';

interface HeaderProps {
  activeToolTitle: string;
  vaultCount: number;
  themeId: ThemeId;
  localePref: LocalePreference;
  resolvedLocale: SupportedLocale;
  isMac: boolean;
  t: Translations;
  onSelectTheme: (id: ThemeId) => void;
  onChangeLocale: (pref: LocalePreference) => void;
  onResetToDropzone: () => void;
  onOpenCommandPalette: () => void;
  onOpenVault: () => void;
}

export function Header({
  activeToolTitle,
  vaultCount,
  themeId,
  localePref,
  resolvedLocale,
  isMac,
  t,
  onSelectTheme,
  onChangeLocale,
  onResetToDropzone,
  onOpenCommandPalette,
  onOpenVault,
}: HeaderProps) {
  const v = VAULT_LOCALES[resolvedLocale];

  return (
    <header className="dp-header relative z-30 flex h-12 w-full shrink-0 items-center justify-between gap-2 border-b px-3 backdrop-blur-xl sm:gap-4 sm:px-4">
      {/* Zone 1: Brand + Active Tool Title */}
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onResetToDropzone}
          className="font-display flex h-9 shrink-0 items-center whitespace-nowrap text-[15.5px] font-bold tracking-tight transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ color: 'var(--text-primary)' }}
        >
          DropPress
        </button>

        <span className="hidden opacity-35 sm:inline" aria-hidden="true">
          /
        </span>
        <span
          className="hidden max-w-[220px] truncate text-[12.5px] font-medium sm:inline"
          style={{ color: 'var(--text-secondary)' }}
        >
          {activeToolTitle}
        </span>
      </div>

      {/* Zone 2: Quick Search Bar (Ctrl+K) */}
      <div className="hidden flex-1 justify-center md:flex">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={t.cmdOpenPalette}
          className="dp-surface-btn inline-flex h-8 w-full max-w-[300px] items-center justify-between gap-2 rounded-lg border px-2.5 text-[12px] transition-all"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.cmdOpenPalette}</span>
          </span>
          <kbd
            className="font-mono-num shrink-0 rounded border px-1.5 py-0.5 text-[10px]"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-muted)',
            }}
          >
            {isMac ? '⌘K' : 'Ctrl+K'}
          </kbd>
        </button>
      </div>

      {/* Zone 3: Theme Switcher + Language Selector + My Vault */}
      <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={t.cmdOpenPalette}
          className="dp-surface-btn inline-flex h-8 w-8 items-center justify-center rounded-lg border md:hidden"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <ThemeSwitcher themeId={themeId} locale={resolvedLocale} onSelectTheme={onSelectTheme} />

        {/* Language switcher dropdown */}
        <div className="relative flex items-center">
          <Globe
            className="pointer-events-none absolute left-2 h-3.5 w-3.5 opacity-65 sm:left-2.5"
            aria-hidden="true"
          />
          <select
            aria-label={t.ariaLanguage}
            value={localePref}
            onChange={(e) => onChangeLocale(e.target.value as LocalePreference)}
            className="h-8 max-w-[96px] appearance-none truncate rounded-lg border pl-7 pr-6 text-[12px] font-medium transition-colors focus:outline-none sm:max-w-none sm:pr-7"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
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
            className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 opacity-65 sm:right-2"
            aria-hidden="true"
          />
        </div>

        {/* My Vault (In-App File Explorer) Toggle */}
        <button
          type="button"
          onClick={onOpenVault}
          className="dp-accent-btn inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold transition-all sm:px-3"
        >
          <FolderLock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{v.myVault}</span>
          <span
            data-testid="vault-count-badge"
            className="font-mono-num inline-flex min-w-[18px] items-center justify-center rounded px-1 text-[10.5px] font-bold"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.24)',
              color: 'inherit',
            }}
          >
            {vaultCount}
          </span>
        </button>
      </div>
    </header>
  );
}
