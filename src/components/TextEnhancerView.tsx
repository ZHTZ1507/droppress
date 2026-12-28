import { Check, Copy, Lock, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmt, getDetectedLangDisplay, type Translations } from '../lib/i18n';
import {
  analyzeText,
  cleanWhitespace,
  convertCase,
  detectTextLanguage,
  enhanceTextLocally,
  regexReplace,
  type EnhanceMode,
  type TextCaseMode,
} from '../lib/textEngine';

interface TextEnhancerViewProps {
  isPro: boolean;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

export function TextEnhancerView({ isPro, t, onOpenProModal, onNotify }: TextEnhancerViewProps) {
  const [text, setText] = useState(
    'hey guys,  just wanted to share the launch update!\n\nin order to hit our deadline, we basically removed all server costs and moved everything locally.  due to the fact that files never leave the browser, users trust it immediately.'
  );
  const [findPattern, setFindPattern] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => analyzeText(text), [text]);
  const detected = useMemo(() => detectTextLanguage(text), [text]);

  const applyCase = (mode: TextCaseMode) => {
    setText((prev) => convertCase(prev, mode));
  };

  const applyEnhance = (mode: EnhanceMode) => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    const next = enhanceTextLocally(text, mode);
    setText(next);
    const modeLabels: Record<EnhanceMode, string> = {
      polish: t.enhancePolish,
      concise: t.enhanceConcise,
      professional: t.enhanceProfessional,
      summarize: t.enhanceSummarize,
      bullets: t.enhanceBullets,
    };
    onNotify('success', fmt(t.textEnhancedToast, { mode: modeLabels[mode] }));
  };

  const handleRegexReplace = () => {
    if (!findPattern) return;
    try {
      const { result, count } = regexReplace(text, findPattern, replaceText);
      setText(result);
      onNotify('info', fmt(t.textReplacedToast, { n: count }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : t.textInvalidRegex);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#0B0D10] p-5 sm:p-7">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {t.textTitle}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#98A2B3]">{t.textSub}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] font-medium text-[#EEF0F4] hover:border-white/[0.24]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t.copied : t.copy}
            </button>
            <button
              type="button"
              onClick={() => setText('')}
              className="inline-flex h-8 items-center rounded-md px-2.5 text-[12px] text-[#8B95A7] hover:text-[#EEF0F4]"
            >
              {t.clear}
            </button>
          </div>
        </div>

        {/* Unboxed inline live metrics */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#98A2B3]">
          <span>
            {t.wordCount}: <strong className="font-mono-num text-[#EEF0F4]">{stats.words}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.charCount}: <strong className="font-mono-num text-[#EEF0F4]">{stats.characters}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.readTime}: <strong className="font-mono-num text-[#EEF0F4]">{stats.readingTimeLabel}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.detectedLang}: <strong className="text-[#93C5FD]">{getDetectedLangDisplay(detected, t)}</strong>
          </span>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          placeholder={t.textPlaceholder}
          className="w-full resize-y rounded-xl border border-white/[0.1] bg-[#12151A] p-4 text-[14.5px] leading-relaxed text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
        />

        {/* Free tools row */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
            <h2 className="text-[12.5px] font-medium text-[#EEF0F4]">{t.caseAndWhitespace}</h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['upper', 'UPPER'],
                  ['lower', 'lower'],
                  ['title', t.caseTitle],
                  ['sentence', t.caseSentence],
                  ['camel', 'camelCase'],
                  ['snake', 'snake_case'],
                  ['kebab', 'kebab-case'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => applyCase(mode)}
                  className="h-8 rounded-md border border-white/[0.09] bg-[#171B22] px-2.5 font-mono-num text-[11.5px] text-[#CBD2DC] hover:border-white/[0.22] hover:text-[#EEF0F4]"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setText((prev) => cleanWhitespace(prev));
                  onNotify('info', t.textCleanedToast);
                }}
                className="h-8 rounded-md border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-3 text-[12px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20"
              >
                {t.cleanWhitespace}
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
            <h2 className="text-[12.5px] font-medium text-[#EEF0F4]">{t.findAndReplace}</h2>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                placeholder={t.regexPatternPlaceholder}
                value={findPattern}
                onChange={(e) => setFindPattern(e.target.value)}
                className="font-mono-num h-9 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4] placeholder-[#5B6474]"
              />
              <input
                type="text"
                placeholder={t.replaceWithPlaceholder}
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                className="font-mono-num h-9 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4] placeholder-[#5B6474]"
              />
              <button
                type="button"
                onClick={handleRegexReplace}
                className="h-9 shrink-0 rounded-md bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] border border-white/[0.12] hover:border-white/[0.24]"
              >
                {t.apply}
              </button>
            </div>
          </div>
        </div>

        {/* Pro Offline Text Enhancer */}
        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#EEF0F4]">
              <Sparkles className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
              {t.enhanceText} {t.offlineNlpSuffix}
            </h2>
            {!isPro && (
              <button
                type="button"
                onClick={onOpenProModal}
                className="inline-flex items-center gap-1 text-[11.5px] text-[#98A2B3] hover:text-[#60A5FA]"
              >
                <Lock className="h-3 w-3" aria-hidden="true" />
                {t.proBadge}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['polish', t.enhancePolish],
                ['concise', t.enhanceConcise],
                ['professional', t.enhanceProfessional],
                ['summarize', t.enhanceSummarize],
                ['bullets', t.enhanceBullets],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => applyEnhance(mode)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] transition-colors hover:border-[#3B82F6]/50 hover:bg-[#3B82F6]/10"
              >
                {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
