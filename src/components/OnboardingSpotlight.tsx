import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import type { SupportedLocale } from '../lib/i18n';
import { getPowerCopy } from '../lib/powerLocales';

interface OnboardingSpotlightProps {
  isOpen: boolean;
  locale: SupportedLocale;
  onDismiss: () => void;
}

export function OnboardingSpotlight({
  isOpen,
  locale,
  onDismiss,
}: OnboardingSpotlightProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const pw = getPowerCopy(locale);

  if (!isOpen) return null;

  const steps = pw.spotlightSteps;
  const current = steps[stepIndex] || steps[0];
  const isLast = stepIndex >= steps.length - 1;

  return (
    <aside
      role="dialog"
      aria-label={current.title}
      data-testid="onboarding-spotlight"
      className="dp-popover fixed bottom-16 left-3 right-3 z-40 mx-auto max-w-sm rounded-2xl border p-4 shadow-2xl backdrop-blur-2xl sm:left-auto sm:right-5 sm:mx-0 lg:bottom-12"
      style={{ borderColor: 'var(--accent-border)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
            style={{
              borderColor: 'var(--accent-border)',
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-text)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h3 className="font-display text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {current.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={pw.spotlightSkip}
          className="dp-hover-row inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2 text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {current.body}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {steps.map((_, idx) => (
            <span
              key={idx}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: idx === stepIndex ? '18px' : '6px',
                backgroundColor: idx === stepIndex ? 'var(--accent)' : 'var(--border-strong)',
              }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onDismiss}
            className="dp-hover-row inline-flex h-8 items-center rounded-lg px-2.5 text-[11.5px] font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            {pw.spotlightSkip}
          </button>

          {stepIndex > 0 && (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="dp-surface-btn inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-medium"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              {pw.spotlightBack}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (isLast) onDismiss();
              else setStepIndex((i) => Math.min(steps.length - 1, i + 1));
            }}
            className="dp-accent-btn inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11.5px] font-semibold"
          >
            <span>{isLast ? pw.spotlightDone : pw.spotlightNext}</span>
            {!isLast && <ArrowRight className="h-3 w-3" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
