import {
  AlertCircle,
  ArrowRight,
  Bug,
  Check,
  ChevronDown,
  Crown,
  ExternalLink,
  FileStack,
  FolderArchive,
  Gauge,
  KeyRound,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DROPPRESS_ISSUES_URL,
  DROPPRESS_SHARE_URL,
  copyTextSafely,
} from '../lib/appLinks';
import type { SupportedLocale, Translations } from '../lib/i18n';
import { activateLicenseKey, MAX_DEVICES_PER_LICENSE } from '../lib/license';
import { IS_PUBLIC_BETA } from '../lib/licenseConfig';
import { POLISH_LOCALES } from '../lib/polishLocales';
import type { VerifiedLicense } from '../lib/types';

// Paste your Gumroad or Lemon Squeezy checkout links below.
export const LIFETIME_CHECKOUT_URL = 'https://your-store.lemonsqueezy.com/checkout/droppress-lifetime';
export const MONTHLY_CHECKOUT_URL = 'https://your-store.lemonsqueezy.com/checkout/droppress-monthly';
export const BETA_FEEDBACK_URL = DROPPRESS_ISSUES_URL;

type PlanId = 'lifetime' | 'monthly';

interface ProModalProps {
  isOpen: boolean;
  license: VerifiedLicense | null;
  locale: SupportedLocale;
  t: Translations;
  onClose: () => void;
  onActivate: (license: VerifiedLicense) => void;
  onDeactivate: () => void;
  onOpenPrivacy?: () => void;
  onOpenPromoStudio?: () => void;
  onNotify?: (tone: 'success' | 'info' | 'error', message: string) => void;
}

export function ProModal({
  isOpen,
  license,
  locale,
  t,
  onClose,
  onActivate,
  onDeactivate,
  onOpenPrivacy,
  onOpenPromoStudio,
  onNotify,
}: ProModalProps) {
  const p = POLISH_LOCALES[locale];
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('lifetime');
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justActivated, setJustActivated] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const keyFormRef = useRef<HTMLFormElement | null>(null);

  // Reset the expandable key panel when closing so returning visitors see the clean paywall first.
  useEffect(() => {
    if (!isOpen) {
      setShowKeyForm(false);
      setError(null);
    }
  }, [isOpen]);

  // Smoothly scroll the license activation form into view on shorter viewports when expanded.
  useEffect(() => {
    if (showKeyForm) {
      const id = window.setTimeout(() => {
        keyFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 260);
      return () => window.clearTimeout(id);
    }
  }, [showKeyForm]);

  if (!isOpen) return null;

  const benefits = [
    { icon: FolderArchive, title: t.paywallFeat1Title, desc: t.paywallFeat1Desc },
    { icon: ShieldCheck, title: t.paywallFeat2Title, desc: t.paywallFeat2Desc },
    { icon: Gauge, title: t.paywallFeat3Title, desc: t.paywallFeat3Desc },
    { icon: FileStack, title: t.paywallFeat4Title, desc: t.paywallFeat4Desc },
  ];

  const checkoutUrl =
    selectedPlan === 'lifetime' ? LIFETIME_CHECKOUT_URL : MONTHLY_CHECKOUT_URL;
  const ctaLabel =
    selectedPlan === 'lifetime' ? t.paywallCtaLifetime : t.paywallCtaMonthly;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setError(t.proEmptyKeyError);
      return;
    }

    setVerifying(true);
    try {
      const result = await activateLicenseKey(trimmed);
      if (!result.ok || !result.license) {
        setError(result.error || t.proVerifyFailed);
        return;
      }
      setJustActivated(true);
      onActivate(result.license);
      setKeyInput('');
      setShowKeyForm(false);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[490px] overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#101318] shadow-[0_24px_80px_-16px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle ambient top glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full blur-3xl ${
            IS_PUBLIC_BETA && !license ? 'bg-[#22C55E]/15' : 'bg-[#3B82F6]/20'
          }`}
        />

        {/* Minimalist Top Bar */}
        <div className="relative flex items-center justify-center px-6 pt-5 pb-1">
          {IS_PUBLIC_BETA && !license ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/[0.12] px-3 py-1 text-[11.5px] font-semibold tracking-wide text-[#86EFAC]">
              <Sparkles className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
              <span>{t.betaBadge}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#60A5FA]/30 bg-[#3B82F6]/[0.14] px-3 py-1 text-[11.5px] font-semibold tracking-wide text-[#93C5FD]">
              <Crown className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              <span>{t.proBadge}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.dismissMessage}
            className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#7D8798] transition-colors hover:bg-white/[0.08] hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative max-h-[90vh] overflow-y-auto px-6 pb-5 pt-2.5 sm:px-7">
          {license ? (
            <div className="space-y-5 pt-2">
              <div className="text-center">
                <h2
                  id="pro-modal-title"
                  className="font-display text-[23px] font-bold tracking-[-0.02em] text-[#EEF0F4]"
                >
                  {t.proModalTitleActive}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#98A2B3]">
                  {t.proModalSubActive}
                </p>
              </div>

              <div className="space-y-4 rounded-2xl border border-[#22C55E]/25 bg-[#22C55E]/[0.06] p-4">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#4ADE80]">
                  <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                  {justActivated ? t.proVerifiedUnlocked : t.proSignatureValid}
                </div>
                <dl className="grid grid-cols-1 gap-3 text-[12.5px] sm:grid-cols-2">
                  <div>
                    <dt className="text-[#7D8798]">{t.proEmailLabel}</dt>
                    <dd className="mt-0.5 truncate font-mono-num text-[#EEF0F4]">
                      {license.payload.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7D8798]">{t.proOrderIdLabel}</dt>
                    <dd className="mt-0.5 font-mono-num text-[#EEF0F4]">
                      {license.payload.orderId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7D8798]">{t.proIssuedDateLabel}</dt>
                    <dd className="mt-0.5 font-mono-num text-[#EEF0F4]">
                      {new Date(license.payload.iat * 1000).toLocaleDateString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7D8798]">{t.proVerificationLabel}</dt>
                    <dd className="mt-0.5 text-[#CBD2DC]">
                      {license.activation?.provider === 'lemonsqueezy'
                        ? t.proLemonCached
                        : t.proVerificationValue}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#7D8798]">{t.proDeviceUsageLabel}</dt>
                    <dd className="mt-0.5 font-mono-num text-[#4ADE80]">
                      {license.activation?.activationUsage ?? 1} /{' '}
                      {license.activation?.activationLimit ?? MAX_DEVICES_PER_LICENSE}
                    </dd>
                  </div>
                  {license.activation?.instanceName && (
                    <div>
                      <dt className="text-[#7D8798]">{t.proDeviceNameLabel}</dt>
                      <dd className="mt-0.5 truncate font-mono-num text-[11.5px] text-[#CBD2DC]">
                        {license.activation.instanceName}
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                  <span className="text-[11px] text-[#7D8798]">{t.proDeactivateHint}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setJustActivated(false);
                      onDeactivate();
                    }}
                    className="text-[12px] font-medium text-[#98A2B3] transition-colors hover:text-[#F87171]"
                  >
                    {t.proRemoveLicense}
                  </button>
                </div>
              </div>
            </div>
          ) : IS_PUBLIC_BETA ? (
            <div className="space-y-4">
              {/* Public Beta Hero */}
              <div className="px-1 text-center">
                <h2
                  id="pro-modal-title"
                  className="font-display text-[24px] font-bold leading-[1.16] tracking-[-0.025em] text-[#F5F7FA] sm:text-[26px]"
                >
                  {t.betaModalTitle}
                </h2>
                <p className="mx-auto mt-2.5 max-w-[395px] text-[13.5px] leading-relaxed text-[#98A2B3]">
                  {t.betaModalDesc}
                </p>
              </div>

              {/* Unlocked Pro Tools Summary */}
              <div className="rounded-2xl border border-[#22C55E]/20 bg-[#22C55E]/[0.04] p-3.5">
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86EFAC]">
                  {t.betaAllUnlocked}
                </p>
                <ul className="space-y-2.5">
                  {benefits.map(({ title, desc }) => (
                    <li key={title} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#22C55E]/15 text-[#4ADE80]">
                        <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold leading-snug text-[#EEF0F4]">
                          {title}
                        </p>
                        <p className="mt-0.5 text-[12px] leading-snug text-[#8C96A6]">
                          {desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Feedback / Issues & Share Link */}
              <div className="space-y-2.5 pt-0.5">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(DROPPRESS_SHARE_URL);
                      if (ok) {
                        setCopiedShare(true);
                        onNotify?.('success', p.shareLinkToast);
                        window.setTimeout(() => setCopiedShare(false), 2200);
                      }
                    }}
                    className="dp-accent-btn flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-[13px] font-semibold transition-all active:scale-[0.99]"
                  >
                    {copiedShare ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{copiedShare ? p.shareLinkCopied : p.shareLinkBtn}</span>
                  </button>
                  <a
                    href={BETA_FEEDBACK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/[0.14] bg-white/[0.06] px-3.5 text-[12.5px] font-semibold text-[#F5F7FA] transition-all hover:border-white/[0.25] hover:bg-white/[0.1] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ADE80]"
                  >
                    <Bug className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                    <span>{p.reportBugBtn}</span>
                    <ExternalLink
                      className="h-3 w-3 shrink-0 text-[#8C96A6] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </div>
                <p className="text-center text-[11px] font-medium tracking-[0.01em] text-[#7D8798]">
                  {t.betaTrustLine}
                  {onOpenPrivacy && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPrivacy();
                        }}
                        className="underline decoration-white/30 underline-offset-2 transition-colors hover:text-[#67E8F9]"
                      >
                        Privacy Policy
                      </button>
                    </>
                  )}
                  {onOpenPromoStudio && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPromoStudio();
                        }}
                        className="underline decoration-white/30 underline-offset-2 transition-colors hover:text-[#67E8F9]"
                      >
                        Create Promo Video
                      </button>
                    </>
                  )}
                </p>
              </div>

              {/* Expandable Early Supporter Offline License Key Activation */}
              <div className="border-t border-white/[0.08] pt-3.5">
                <button
                  type="button"
                  onClick={() => setShowKeyForm((prev) => !prev)}
                  aria-expanded={showKeyForm}
                  className="mx-auto flex items-center gap-1.5 text-[12px] font-medium text-[#98A2B3] transition-colors hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
                  <span>{t.betaSupporterToggle}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      showKeyForm ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                    showKeyForm ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <form ref={keyFormRef} onSubmit={handleSubmit} className="space-y-2 pt-3">
                      <label htmlFor="beta-license-key-input" className="sr-only">
                        {t.proEnterKeyLabel}
                      </label>
                      <textarea
                        id="beta-license-key-input"
                        rows={2}
                        tabIndex={showKeyForm ? 0 : -1}
                        value={keyInput}
                        onChange={(e) => {
                          setKeyInput(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="DROP-PRO-eyJ2IjoxLCJ0aWVyIjoicHJvIi..."
                        className="font-mono-num w-full resize-none rounded-xl border border-white/[0.12] bg-[#0B0D10] p-3 text-[12px] leading-relaxed text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#22C55E] focus:outline-none"
                      />

                      {error && (
                        <p className="flex items-start gap-1.5 text-[12px] text-[#F87171]">
                          <AlertCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{error}</span>
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] leading-snug text-[#7D8798]">
                          {t.proVerifyHint}
                        </span>
                        <button
                          type="submit"
                          disabled={verifying}
                          tabIndex={showKeyForm ? 0 : -1}
                          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#22C55E] px-4 text-[12.5px] font-semibold text-[#052E16] transition-colors hover:bg-[#4ADE80] disabled:opacity-50"
                        >
                          {verifying ? t.proVerifying : t.paywallActivateBtn}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Hero Headline & Subheadline */}
              <div className="px-1 text-center">
                <h2
                  id="pro-modal-title"
                  className="font-display text-[24px] font-bold leading-[1.16] tracking-[-0.025em] text-[#F5F7FA] sm:text-[26px]"
                >
                  {t.paywallHeadline}
                </h2>
                <p className="mx-auto mt-2 max-w-[380px] text-[13px] leading-relaxed text-[#98A2B3]">
                  {t.paywallSub}
                </p>
              </div>

              {/* 4-Item Icon Benefit Checklist */}
              <ul className="space-y-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
                {benefits.map(({ icon: Icon, title, desc }) => (
                  <li key={title} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#3B82F6]/20 bg-[#3B82F6]/[0.11] text-[#60A5FA]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-snug text-[#EEF0F4]">
                        {title}
                      </p>
                      <p className="mt-0.5 text-[12px] leading-snug text-[#8C96A6]">
                        {desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Selectable Plan Radio Cards */}
              <div
                role="radiogroup"
                aria-label={t.paywallAriaPlans}
                className="space-y-3 pt-1"
              >
                {/* Card 1: Lifetime Access (Highlighted Default) */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedPlan === 'lifetime'}
                  onClick={() => setSelectedPlan('lifetime')}
                  className={`relative flex w-full items-center justify-between gap-3 rounded-2xl border px-4 pb-3.5 pt-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] ${
                    selectedPlan === 'lifetime'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/[0.09] shadow-[0_0_28px_-8px_rgba(59,130,246,0.55)]'
                      : 'border-white/[0.11] bg-[#0B0D10]/70 hover:border-white/[0.22]'
                  }`}
                >
                  <span className="absolute -top-2.5 left-4 rounded-full bg-gradient-to-r from-[#3B82F6] to-[#6366F1] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.06em] text-white shadow-sm">
                    {t.paywallBestValue}
                  </span>

                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        selectedPlan === 'lifetime'
                          ? 'border-[#60A5FA] bg-[#3B82F6]/20'
                          : 'border-[#525B6B]'
                      }`}
                    >
                      {selectedPlan === 'lifetime' && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#F5F7FA]">
                        {t.paywallLifetimeTitle}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#98A2B3]">
                        {t.paywallLifetimeSub}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono-num text-[17px] font-bold leading-none text-[#F5F7FA]">
                      $15.00
                    </p>
                    <p className="mt-1 text-[10.5px] font-medium text-[#93C5FD]">
                      {t.paywallLifetimeUnit}
                    </p>
                  </div>
                </button>

                {/* Card 2: Monthly Pass */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedPlan === 'monthly'}
                  onClick={() => setSelectedPlan('monthly')}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] ${
                    selectedPlan === 'monthly'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/[0.09] shadow-[0_0_24px_-8px_rgba(59,130,246,0.45)]'
                      : 'border-white/[0.11] bg-[#0B0D10]/70 hover:border-white/[0.22]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        selectedPlan === 'monthly'
                          ? 'border-[#60A5FA] bg-[#3B82F6]/20'
                          : 'border-[#525B6B]'
                      }`}
                    >
                      {selectedPlan === 'monthly' && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#F5F7FA]">
                        {t.paywallMonthlyTitle}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#98A2B3]">
                        {t.paywallMonthlySub}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono-num text-[17px] font-bold leading-none text-[#EEF0F4]">
                      $4.99
                    </p>
                    <p className="mt-1 text-[10.5px] font-medium text-[#8C96A6]">
                      {t.paywallMonthlyUnit}
                    </p>
                  </div>
                </button>
              </div>

              {/* Primary Full-Width CTA */}
              <div className="space-y-2.5 pt-0.5">
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3B82F6] to-[#2563EB] px-5 text-[14.5px] font-semibold text-white shadow-[0_10px_30px_-10px_rgba(59,130,246,0.7)] transition-all hover:from-[#4F92FF] hover:to-[#3B82F6] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60A5FA]"
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </a>

                <p className="text-center text-[11px] font-medium tracking-[0.01em] text-[#7D8798]">
                  {t.paywallTrustLine}
                </p>
              </div>

              {/* Expandable Offline License Key Activation */}
              <div className="border-t border-white/[0.08] pt-3.5">
                <button
                  type="button"
                  onClick={() => setShowKeyForm((prev) => !prev)}
                  aria-expanded={showKeyForm}
                  className="mx-auto flex items-center gap-1.5 text-[12px] font-medium text-[#98A2B3] transition-colors hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                  <span>{t.paywallAlreadyPurchased}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      showKeyForm ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                    showKeyForm ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <form ref={keyFormRef} onSubmit={handleSubmit} className="space-y-2 pt-3">
                      <label htmlFor="license-key-input" className="sr-only">
                        {t.proEnterKeyLabel}
                      </label>
                      <textarea
                        id="license-key-input"
                        rows={2}
                        tabIndex={showKeyForm ? 0 : -1}
                        value={keyInput}
                        onChange={(e) => {
                          setKeyInput(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="DROP-PRO-eyJ2IjoxLCJ0aWVyIjoicHJvIi..."
                        className="font-mono-num w-full resize-none rounded-xl border border-white/[0.12] bg-[#0B0D10] p-3 text-[12px] leading-relaxed text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                      />

                      {error && (
                        <p className="flex items-start gap-1.5 text-[12px] text-[#F87171]">
                          <AlertCircle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{error}</span>
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] leading-snug text-[#7D8798]">
                          {t.proVerifyHint}
                        </span>
                        <button
                          type="submit"
                          disabled={verifying}
                          tabIndex={showKeyForm ? 0 : -1}
                          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#3B82F6] px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#60A5FA] disabled:opacity-50"
                        >
                          {verifying ? t.proVerifying : t.paywallActivateBtn}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
