import { Bug, Check, Share2, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DROPPRESS_ISSUES_URL,
  DROPPRESS_SHARE_URL,
  copyTextSafely,
} from '../lib/appLinks';
import type { SupportedLocale, Translations } from '../lib/i18n';
import { IS_PUBLIC_BETA } from '../lib/licenseConfig';
import { POLISH_LOCALES } from '../lib/polishLocales';

interface FooterBarProps {
  locale: SupportedLocale;
  t: Translations;
  onOpenPresets?: () => void;
  onOpenProModal: () => void;
  onOpenShortcuts: () => void;
  onOpenPrivacy: () => void;
  onNotify?: (tone: 'success' | 'info' | 'error', message: string) => void;
}

export function FooterBar({
  locale,
  t,
  onOpenPresets,
  onOpenProModal,
  onOpenShortcuts,
  onOpenPrivacy,
  onNotify,
}: FooterBarProps) {
  const p = POLISH_LOCALES[locale];
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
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
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const handleShareClick = async () => {
    const ok = await copyTextSafely(DROPPRESS_SHARE_URL);
    if (ok) {
      setCopied(true);
      onNotify?.('success', p.shareLinkToast);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2200);
    } else {
      onNotify?.('error', DROPPRESS_SHARE_URL);
    }
  };

  return (
    <footer className="dp-footer hidden h-9 shrink-0 items-center justify-between gap-3 border-t px-5 text-[11.5px] backdrop-blur-xl sm:px-6 lg:flex">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span>{t.localOnly}</span>
        {!isOnline && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#FBBF24]">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              {t.offlineReady}
            </span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3.5">
        <button
          type="button"
          onClick={() => void handleShareClick()}
          className="inline-flex items-center gap-1.5 font-medium transition-opacity hover:opacity-100"
          style={{ color: copied ? '#4ADE80' : 'var(--accent-text)' }}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copied ? p.shareLinkCopied : p.shareLinkBtn}</span>
        </button>

        <a
          href={DROPPRESS_ISSUES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 transition-colors hover:opacity-100"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Bug className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{p.reportBugBtn}</span>
        </a>

        <span className="opacity-25" aria-hidden="true">
          |
        </span>

        {onOpenPresets && (
          <button
            type="button"
            onClick={onOpenPresets}
            className="transition-opacity hover:opacity-100"
            style={{ color: 'var(--text-secondary)' }}
          >
            {t.navPresets}
          </button>
        )}
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="transition-opacity hover:opacity-100"
          style={{ color: 'var(--text-secondary)' }}
        >
          {t.navShortcuts}
        </button>
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="transition-opacity hover:opacity-100"
          style={{ color: 'var(--text-secondary)' }}
        >
          Privacy Policy
        </button>
        <button
          type="button"
          onClick={onOpenProModal}
          className="transition-opacity hover:opacity-100"
          style={{ color: 'var(--text-secondary)' }}
        >
          {IS_PUBLIC_BETA ? t.betaFooterLink : t.freeVsPro}
        </button>
      </div>
    </footer>
  );
}
