import {
  ChevronDown,
  Download,
  FolderLock,
  Globe,
  Plane,
  Search,
  StickyNote,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  LOCALE_META,
  type LocalePreference,
  type SupportedLocale,
  type Translations,
} from '../lib/i18n';
import { POLISH_LOCALES } from '../lib/polishLocales';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { getPowerCopy } from '../lib/powerLocales';
import type { ThemeId } from '../lib/themes';
import { VAULT_LOCALES } from '../lib/vaultLocales';
import { DropPressLogo } from './DropPressLogo';
import { ThemeSwitcher } from './ThemeSwitcher';

interface HeaderProps {
  activeToolTitle: string;
  vaultCount: number;
  themeId: ThemeId;
  localePref: LocalePreference;
  resolvedLocale: SupportedLocale;
  isMac: boolean;
  t: Translations;
  airplaneMode: boolean;
  soundEnabled: boolean;
  scratchpadOpen: boolean;
  onToggleAirplaneMode: () => void;
  onToggleSound: () => void;
  onToggleScratchpad: () => void;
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
  airplaneMode,
  soundEnabled,
  scratchpadOpen,
  onToggleAirplaneMode,
  onToggleSound,
  onToggleScratchpad,
  onSelectTheme,
  onChangeLocale,
  onResetToDropzone,
  onOpenCommandPalette,
  onOpenVault,
}: HeaderProps) {
  const v = VAULT_LOCALES[resolvedLocale];
  const p = POLISH_LOCALES[resolvedLocale];
  const pw = getPowerCopy(resolvedLocale);
  const aiCopy = AI_HUB_LOCALES[resolvedLocale];
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showInstallBtn = !isInstalled && (isInstallable || isIOS);
  const isOfflineOrAirplane = !isOnline || airplaneMode;

  return (
    <>
      <header className="dp-header pt-safe relative z-30 flex min-h-12 w-full shrink-0 items-center justify-between gap-1.5 border-b px-2.5 backdrop-blur-xl sm:gap-2.5 sm:px-4">
        {/* Zone 1: Luminous Prism Logo + Metallic Wordmark + Active Tool Title */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onResetToDropzone}
            className="dp-logo-trigger touch-manipulation flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg pr-1 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <DropPressLogo size={24} />
            <span className="dp-wordmark font-display hidden text-[15px] font-bold tracking-tight min-[375px]:inline sm:text-[16px]">
              DropPress
            </span>
          </button>

          <span className="hidden opacity-35 sm:inline" aria-hidden="true">
            /
          </span>
          <span
            className="hidden max-w-[160px] truncate text-[12.5px] font-medium xl:max-w-[200px] sm:inline"
            style={{ color: 'var(--text-secondary)' }}
          >
            {activeToolTitle}
          </span>
        </div>

        {/* Zone 2: Live Offline Trust Pill + Quick Search Bar (Ctrl+K) */}
        <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 md:flex">
          <div
            data-testid="header-trust-pill"
            className="inline-flex h-7 max-w-full shrink items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors"
            style={{
              borderColor: isOfflineOrAirplane
                ? 'rgba(251, 191, 36, 0.35)'
                : 'rgba(74, 222, 128, 0.28)',
              backgroundColor: isOfflineOrAirplane
                ? 'rgba(251, 191, 36, 0.09)'
                : 'rgba(34, 197, 94, 0.08)',
              color: isOfflineOrAirplane ? '#FDE68A' : '#86EFAC',
            }}
          >
            {isOfflineOrAirplane ? (
              <WifiOff className="h-3 w-3 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#4ADE80] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#4ADE80]" />
              </span>
            )}
            <span className="hidden truncate xl:inline">
              {isOfflineOrAirplane ? pw.trustOffline : pw.trustLocal}
            </span>
            <span className="truncate xl:hidden">
              {isOfflineOrAirplane ? aiCopy.headerOfflineShort : aiCopy.headerZeroBytesShort}
            </span>
            <button
              type="button"
              data-testid="airplane-mode-toggle"
              onClick={onToggleAirplaneMode}
              aria-pressed={airplaneMode}
              title={airplaneMode ? pw.airplaneActive : pw.testAirplane}
              className="ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold transition-colors"
              style={{
                borderColor: airplaneMode
                  ? 'rgba(251, 191, 36, 0.5)'
                  : 'var(--border-hairline)',
                backgroundColor: airplaneMode
                  ? 'rgba(251, 191, 36, 0.22)'
                  : 'rgba(255, 255, 255, 0.06)',
                color: airplaneMode ? '#FEF08A' : 'var(--text-secondary)',
              }}
            >
              <Plane className="h-2.5 w-2.5" aria-hidden="true" />
              <span className="hidden 2xl:inline">
                {airplaneMode ? pw.airplaneActive : pw.testAirplane}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={t.cmdOpenPalette}
            className="dp-surface-btn inline-flex h-8 w-full max-w-[230px] items-center justify-between gap-2 rounded-lg border px-2.5 text-[12px] transition-all"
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

        {/* Zone 3: Search (mobile) + Scratchpad + Sound + Install + Theme + Language + My Vault */}
        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={t.cmdOpenPalette}
            className="dp-surface-btn touch-manipulation inline-flex h-9 w-9 items-center justify-center rounded-lg border md:hidden"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="scratchpad-toggle"
            onClick={onToggleScratchpad}
            aria-pressed={scratchpadOpen}
            aria-label={pw.scratchpadBtn}
            title={pw.scratchpadBtn}
            className="dp-surface-btn touch-manipulation hidden h-8 shrink-0 items-center justify-center rounded-lg border transition-all sm:inline-flex sm:w-auto sm:gap-1.5 sm:px-2"
            style={
              scratchpadOpen
                ? {
                    borderColor: 'var(--accent-border)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }
                : { color: 'var(--text-secondary)' }
            }
          >
            <StickyNote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden text-[11.5px] font-medium xl:inline">Alt+N</span>
          </button>

          <button
            type="button"
            data-testid="sound-toggle"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? pw.soundOn : pw.soundOff}
            title={soundEnabled ? pw.soundOn : pw.soundOff}
            className="dp-surface-btn touch-manipulation inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-all sm:h-8 sm:w-8"
            style={
              soundEnabled
                ? {
                    borderColor: 'var(--accent-border)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }
                : { color: 'var(--text-muted)' }
            }
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showInstallBtn && (
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  void install();
                } else {
                  setShowIOSGuide(true);
                }
              }}
              aria-label={p.installAppBtn}
              title={p.installAppBtn}
              className="dp-surface-btn touch-manipulation inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-[12px] font-medium transition-all sm:h-8 sm:px-2.5"
              style={{
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-text)',
                backgroundColor: 'var(--accent-soft)',
              }}
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">{p.installAppBtn}</span>
            </button>
          )}

          <ThemeSwitcher themeId={themeId} locale={resolvedLocale} onSelectTheme={onSelectTheme} />

          {/* Language switcher — icon button with native overlay picker on mobile, full select on sm+ */}
          <div
            className="dp-surface-btn relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border sm:h-8 sm:w-auto sm:border-0 sm:bg-transparent"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <Globe
              className="pointer-events-none h-3.5 w-3.5 opacity-80 sm:absolute sm:left-2.5 sm:opacity-65"
              aria-hidden="true"
            />
            <select
              aria-label={t.ariaLanguage}
              value={localePref}
              onChange={(e) => onChangeLocale(e.target.value as LocalePreference)}
              className="touch-manipulation absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-lg border opacity-0 focus:outline-none sm:static sm:h-8 sm:w-auto sm:max-w-[172px] sm:pl-7 sm:pr-7 sm:text-[12px] sm:font-medium sm:opacity-100"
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
              className="pointer-events-none absolute right-2 hidden h-3.5 w-3.5 opacity-65 sm:block"
              aria-hidden="true"
            />
          </div>

          {/* My Vault (In-App File Explorer) Toggle */}
          <button
            type="button"
            onClick={onOpenVault}
            aria-label={v.myVault}
            className="dp-accent-btn touch-manipulation inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[12px] font-semibold transition-all sm:h-8 sm:gap-1.5 sm:px-3"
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

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="dp-popover w-full max-w-sm rounded-2xl border p-6 shadow-2xl"
            style={{ borderColor: 'var(--border-hairline)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t.installTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t.dismissMessage}
                className="dp-hover-row touch-manipulation inline-flex h-10 w-10 items-center justify-center rounded-md"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t.installIosStep1}{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{t.installIosShare}</strong>{' '}
              {t.installIosStep2}{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{t.installIosHome}</strong>{' '}
              {t.installIosStep3}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
