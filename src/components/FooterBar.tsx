import { Download, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Translations } from '../lib/i18n';
import { IS_PUBLIC_BETA } from '../lib/licenseConfig';

interface FooterBarProps {
  t: Translations;
  onOpenPresets?: () => void;
  onOpenProModal: () => void;
  onOpenShortcuts: () => void;
}

export function FooterBar({ t, onOpenPresets, onOpenProModal, onOpenShortcuts }: FooterBarProps) {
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

  return (
    <>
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

        <div className="flex flex-wrap items-center gap-4">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="inline-flex items-center gap-1.5 font-medium text-[#60A5FA] transition-colors hover:text-[#93C5FD]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.installApp}
            </button>
          )}
          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="inline-flex items-center gap-1.5 font-medium text-[#60A5FA] transition-colors hover:text-[#93C5FD]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.installApp}
            </button>
          )}
          {onOpenPresets && (
            <button
              type="button"
              onClick={onOpenPresets}
              className="transition-colors hover:text-[#CBD2DC]"
            >
              {t.navPresets}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="transition-colors hover:text-[#CBD2DC]"
          >
            {t.navShortcuts}
          </button>
          <button
            type="button"
            onClick={onOpenProModal}
            className="transition-colors hover:text-[#CBD2DC]"
          >
            {IS_PUBLIC_BETA ? t.betaFooterLink : t.freeVsPro}
          </button>
        </div>
      </footer>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#12151A] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-semibold text-[#EEF0F4]">
                {t.installTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t.dismissMessage}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] hover:text-[#EEF0F4]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-[#98A2B3]">
              {t.installIosStep1}{' '}
              <strong className="text-[#EEF0F4]">{t.installIosShare}</strong>{' '}
              {t.installIosStep2}{' '}
              <strong className="text-[#EEF0F4]">{t.installIosHome}</strong>{' '}
              {t.installIosStep3}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
