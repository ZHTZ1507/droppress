import { Check, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import type { SupportedLocale } from '../lib/i18nTypes';
import { UX_LOCALES } from '../lib/uxLocales';
import { ConfettiBurst } from './ConfettiBurst';
import { CopyToolLinkButton } from './CopyToolLinkButton';

interface ToolStepHeaderProps {
  title: string;
  subtitle?: string;
  locale: SupportedLocale;
  /** 1 = Add File, 2 = Customize, 3 = Save & Download */
  activeStep: 1 | 2 | 3;
  onTrySample?: () => void;
  sampleDisabled?: boolean;
  onReset?: () => void;
  savedBanner?: string | null;
}

export function ToolStepHeader({
  title,
  subtitle,
  locale,
  activeStep,
  onTrySample,
  sampleDisabled,
  onReset,
  savedBanner,
}: ToolStepHeaderProps) {
  const u = UX_LOCALES[locale];
  const steps: { num: 1 | 2 | 3; label: string }[] = [
    { num: 1, label: u.step1Add },
    { num: 2, label: u.step2Customize },
    { num: 3, label: u.step3Save },
  ];

  return (
    <div className="space-y-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1
            className="font-display text-[20px] font-semibold tracking-tight sm:text-[22px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyToolLinkButton />
          {onTrySample && (
            <button
              type="button"
              disabled={sampleDisabled}
              onClick={onTrySample}
              className="dp-surface-btn inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 text-[12.5px] font-medium transition-all disabled:opacity-50 sm:min-h-[36px]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
              <span>{u.trySample}</span>
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="dp-surface-btn inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 text-[12.5px] font-medium transition-all sm:min-h-[36px]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{u.startOver}</span>
            </button>
          )}
        </div>
      </div>

      {/* 3-Step Visual Progress Bar */}
      <ol
        aria-label="Progress steps"
        className="grid grid-cols-3 gap-1.5 rounded-xl border p-1.5"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-elevated)',
        }}
      >
        {steps.map((step) => {
          const isDone = activeStep > step.num;
          const isCurrent = activeStep === step.num;
          return (
            <li
              key={step.num}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-center text-[11.5px] font-medium transition-colors sm:text-[12px] ${
                isCurrent ? 'dp-accent-soft-row font-semibold' : ''
              }`}
              style={
                !isCurrent
                  ? {
                      color: isDone ? 'var(--text-primary)' : 'var(--text-muted)',
                    }
                  : undefined
              }
            >
              {isDone ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" aria-hidden="true" />
              ) : null}
              <span className="truncate">{step.label}</span>
            </li>
          );
        })}
      </ol>

      {savedBanner && (
        <div
          role="status"
          aria-live="polite"
          className="relative flex items-center gap-2 overflow-visible rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/12 px-4 py-2.5 text-[13px] font-medium text-[#4ADE80]"
        >
          <ConfettiBurst triggerKey={savedBanner} />
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-mono-num">{savedBanner}</span>
        </div>
      )}
    </div>
  );
}
