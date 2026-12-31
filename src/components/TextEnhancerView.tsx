import { AlertTriangle, BookOpen, Check, Copy, ImagePlus, Loader2, Lock, Sparkles, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import type { LocalTextAiMode } from '../lib/neuralTextAi';
import type { OcrEngineMode } from '../lib/ocrEngine';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { fmt, getDetectedLangDisplay, type SupportedLocale, type Translations } from '../lib/i18n';
import { SAMPLE_TEXT_DRAFT } from '../lib/sampleFiles';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import {
  analyzeText,
  analyzeWritingQuality,
  cleanWhitespace,
  convertCase,
  detectTextLanguage,
  enhanceTextLocally,
  regexReplace,
  type EnhanceMode,
  type TextCaseMode,
} from '../lib/textEngine';
import { UX_LOCALES } from '../lib/uxLocales';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { AdvancedAccordion } from './AdvancedAccordion';
import { ToolStepHeader } from './ToolStepHeader';

interface TextEnhancerViewProps {
  isPro: boolean;
  locale?: SupportedLocale;
  initialFile?: { file: File; token: number } | null;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
}

export function TextEnhancerView({
  isPro,
  locale = 'en',
  initialFile,
  t,
  onOpenProModal,
  onNotify,
  onSaveToVault,
}: TextEnhancerViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const aiCopy = AI_HUB_LOCALES[locale];
  const [text, setText] = useState(
    'hey guys,  just wanted to share teh launch update!\n\nin order to hit our deadline, we basically removed all server costs and moved everything locally. The local architecture was built by the the team so users trust it immediately.'
  );
  const [findPattern, setFindPattern] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [copied, setCopied] = useState(false);
  const [ocrEngine, setOcrEngine] = useState<OcrEngineMode>('tesseract');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiProgress, setAiProgress] = useState<{ pct: number; label: string } | null>(null);
  const ocrInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialFile) return;
    void initialFile.file.text().then((content) => setText(content)).catch(() => {});
  }, [initialFile]);

  // Free lazily loaded TrOCR / Flan-T5-small tensors when leaving Text Studio
  useEffect(() => {
    return () => {
      void import('../lib/ocrEngine').then((m) => m.disposeTrOcrPipeline()).catch(() => {});
      void import('../lib/neuralTextAi').then((m) => m.disposeTextAiPipeline()).catch(() => {});
    };
  }, []);

  const handleRunScreenshotOcr = useCallback(
    async (imageBlob: Blob, labelName = 'screenshot') => {
      if (aiBusy) return;
      setAiBusy(true);
      setAiProgress({
        pct: 5,
        label: ocrEngine === 'trocr' ? aiCopy.textAiCaching : aiCopy.ocrButton,
      });
      try {
        const ocr = await import('../lib/ocrEngine');
        const extracted =
          ocrEngine === 'trocr'
            ? await ocr.extractTextWithTrOcr(imageBlob, (p, status) =>
                setAiProgress({ pct: Math.round(p * 100), label: status })
              )
            : await ocr.extractTextFromImageFile(imageBlob, (p, status) =>
                setAiProgress({ pct: Math.round(p * 100), label: status })
              );
        if (!extracted) {
          onNotify('info', `No readable text detected in ${labelName}.`);
          return;
        }
        setText((prev) => (prev.trim() ? `${prev.trim()}\n\n${extracted}` : extracted));
        onNotify('success', `Extracted text from ${labelName} locally!`);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Screenshot OCR failed.');
      } finally {
        setAiProgress(null);
        setAiBusy(false);
      }
    },
    [aiBusy, ocrEngine, onNotify]
  );

  const handleEditorPaste = useCallback(
    (e: ClipboardEvent<HTMLTextAreaElement>) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;
      const blob = imgItem.getAsFile();
      if (!blob) return;
      e.preventDefault();
      void handleRunScreenshotOcr(blob, blob.name || 'pasted screenshot');
    },
    [handleRunScreenshotOcr]
  );

  const handleRunLocalAiRewrite = useCallback(
    async (mode: LocalTextAiMode) => {
      if (aiBusy) return;
      if (!text.trim()) {
        onNotify('info', 'Enter or paste text first.');
        return;
      }
      setAiBusy(true);
      setAiProgress({ pct: 5, label: aiCopy.textAiCaching });
      try {
        const { runLocalAiTextRewrite } = await import('../lib/neuralTextAi');
        const out = await runLocalAiTextRewrite(text, mode, (pct, label) =>
          setAiProgress({ pct, label })
        );
        if (out) {
          const originalBytes = new Blob([text]).size;
          setText(out);
          onNotify(
            'success',
            mode === 'summarize'
              ? aiCopy.textAiSummaryDone
              : aiCopy.textAiPolishDone
          );
          if (onSaveToVault) {
            const blob = new Blob([out], { type: 'text/plain;charset=utf-8' });
            void onSaveToVault({
              file: blob,
              name: `ai-${mode}.txt`,
              role: 'enhanced',
              toolUsed: t.navText,
              originalSize: originalBytes,
            });
          }
        }
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Local AI rewrite failed.');
      } finally {
        setAiProgress(null);
        setAiBusy(false);
      }
    },
    [aiBusy, onNotify, onSaveToVault, t.navText, text]
  );

  const stats = useMemo(() => analyzeText(text), [text]);
  const detected = useMemo(() => detectTextLanguage(text), [text]);
  const quality = useMemo(() => analyzeWritingQuality(text), [text]);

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
      casual: s.txtCasualTone,
      summarize: t.enhanceSummarize,
      bullets: t.enhanceBullets,
    };
    onNotify('success', fmt(t.textEnhancedToast, { mode: modeLabels[mode] }));
    if (onSaveToVault) {
      const blob = new Blob([next], { type: 'text/plain;charset=utf-8' });
      void onSaveToVault({
        file: blob,
        name: `enhanced-${mode}.txt`,
        role: 'enhanced',
        toolUsed: t.navText,
        originalSize: new Blob([text]).size,
      });
    }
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
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <ToolStepHeader
          title={t.textTitle}
          subtitle={u.textSimpleHint}
          locale={locale}
          activeStep={text.trim() ? 2 : 1}
          onTrySample={() => setText(SAMPLE_TEXT_DRAFT)}
          onReset={() => {
            setText('');
            setFindPattern('');
            setReplaceText('');
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            ref={ocrInputRef}
            type="file"
            accept="image/*,.png,.jpg,.jpeg,.webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleRunScreenshotOcr(f, f.name);
              e.target.value = '';
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => ocrInputRef.current?.click()}
              className="dp-surface-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.12] px-3 text-[12.5px] font-medium disabled:opacity-50 sm:min-h-[36px]"
            >
              {aiBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              )}
              {aiCopy.ocrButton}
            </button>
            <select
              aria-label={aiCopy.ocrEngineLabel}
              value={ocrEngine}
              disabled={aiBusy}
              onChange={(e) => setOcrEngine(e.target.value as OcrEngineMode)}
              className="h-9 rounded-md border border-white/[0.12] bg-[#171B22] px-2 text-[11.5px] text-[#CBD2DC]"
            >
              <option value="tesseract">{aiCopy.ocrFastOpt}</option>
              <option value="trocr">{aiCopy.ocrAiOpt}</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] hover:border-white/[0.24] sm:min-h-[36px]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? t.copied : t.copy}
          </button>
        </div>

        {aiProgress && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-cyan-400/35 bg-[#0F172A]/90 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-cyan-200">
              <span className="flex min-w-0 items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                <span className="truncate">{aiProgress.label}</span>
              </span>
              <span className="font-mono-num shrink-0">{aiProgress.pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-cyan-400 transition-all duration-150"
                style={{ width: `${aiProgress.pct}%` }}
              />
            </div>
          </div>
        )}

        {/* Unboxed inline live metrics + Flesch Readability */}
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
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <BookOpen className="h-3.5 w-3.5 text-[#60A5FA]" />
            {s.txtReadability}: <strong className="font-mono-num text-[#EEF0F4]">{quality.fleschEase}/100</strong>{' '}
            <span>({fmt(s.txtGrade, { g: quality.gradeLevel })})</span>
          </span>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={handleEditorPaste}
          rows={9}
          placeholder={`${t.textPlaceholder} ${aiCopy.ocrHintSuffix}`}
          className="w-full resize-y rounded-xl border border-white/[0.1] bg-[#12151A] p-4 text-[14.5px] leading-relaxed text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
        />

        {/* Real-time Spelling, Grammar & Passive Voice Panel */}
        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#EEF0F4]">
              <AlertTriangle className="h-4 w-4 text-[#FBBF24]" />
              <span>
                {s.txtGrammarTitle} ({quality.diagnostics.length} {s.txtFlagsSuffix} ·{' '}
                {quality.levelLabel})
              </span>
            </div>
            {quality.diagnostics.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setText(enhanceTextLocally(text, 'polish'));
                  onNotify('success', s.txtAutoFixToast);
                }}
                className="dp-accent-btn h-7 rounded-md px-3 text-[11.5px] font-semibold"
              >
                {s.txtAutoFixBtn}
              </button>
            )}
          </div>
          {quality.diagnostics.length === 0 ? (
            <p className="text-[12px] text-[#4ADE80]">
              {s.txtCleanDraft}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {quality.diagnostics.slice(0, 6).map((d, i) => (
                <div
                  key={`${d.excerpt}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0B0D10] px-3 py-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <span className="mr-1.5 font-mono-num text-[10.5px] uppercase text-[#FBBF24]">
                      [{d.kind}]
                    </span>
                    <strong className="text-[#EEF0F4]">"{d.excerpt}"</strong>
                    <p className="truncate text-[11px] text-[#8B95A7]">{d.suggestion}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Primary Tone & Polish Actions */}
        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-[#EEF0F4]">
              <Sparkles className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
              {t.enhanceText}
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
                ['casual', s.txtCasualTone],
                ['summarize', t.enhanceSummarize],
                ['bullets', t.enhanceBullets],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => applyEnhance(mode)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] transition-colors hover:border-[#3B82F6]/50 hover:bg-[#3B82F6]/10 sm:min-h-[36px]"
              >
                {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#93C5FD]">
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              {aiCopy.textAiLabel}
            </span>
            <button
              type="button"
              disabled={aiBusy || !text.trim()}
              onClick={() => void handleRunLocalAiRewrite('summarize')}
              className="dp-accent-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3.5 text-[12px] font-semibold disabled:opacity-45 sm:min-h-[34px]"
            >
              {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
              {aiCopy.textAiSummarize}
            </button>
            <button
              type="button"
              disabled={aiBusy || !text.trim()}
              onClick={() => void handleRunLocalAiRewrite('polish')}
              className="dp-surface-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-cyan-400/35 px-3.5 text-[12px] font-semibold text-[#E0F2FE] disabled:opacity-45 sm:min-h-[34px]"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
              {aiCopy.textAiPolish}
            </button>
          </div>
        </div>

        {/* Advanced Text Case & Regex Find/Replace */}
        <AdvancedAccordion locale={locale}>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3">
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

            <div className="space-y-3">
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
                  className="h-9 shrink-0 rounded-md border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4] hover:border-white/[0.24]"
                >
                  {t.apply}
                </button>
              </div>
            </div>
          </div>
        </AdvancedAccordion>
      </div>
    </main>
  );
}
