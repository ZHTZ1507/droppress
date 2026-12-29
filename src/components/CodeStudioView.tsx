import { Check, Copy, Lock, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  autoRepairCss,
  autoRepairHtml,
  autoRepairJson,
  computeLineDiff,
  csvToJson,
  decodeJwtPayload,
  formatCode,
  jsonToCsv,
  jsonToTypeScript,
  jsonToYaml,
  minifyCode,
  yamlToJson,
  type CodeLanguage,
} from '../lib/codeEngine';
import { fmt, type SupportedLocale, type Translations } from '../lib/i18n';
import { BROKEN_JSON_SAMPLE } from '../lib/sampleFiles';
import { UX_LOCALES } from '../lib/uxLocales';
import type { SaveVaultFileInput } from '../lib/vaultDb';
import type { VaultRecord } from '../lib/vaultModel';
import { ToolStepHeader } from './ToolStepHeader';

interface CodeStudioViewProps {
  isPro: boolean;
  locale?: SupportedLocale;
  initialSnippet?: { code: string; token: number } | null;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
  onSaveToVault?: (input: SaveVaultFileInput) => Promise<VaultRecord | void>;
}

type CodeTab = 'format' | 'encode' | 'convert' | 'diff';

export function CodeStudioView({
  isPro,
  locale = 'en',
  initialSnippet,
  t,
  onOpenProModal,
  onNotify,
  onSaveToVault,
}: CodeStudioViewProps) {
  const u = UX_LOCALES[locale];
  const [tab, setTab] = useState<CodeTab>('format');
  const [lang, setLang] = useState<CodeLanguage>('json');
  const [input, setInput] = useState(
    `{\n  // broken sample to test Auto-fix or Format\n  name: 'DropPress',\n  offline: true,\n  price: 15,\n}`
  );
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState<{ valid: boolean; message: string } | null>(null);
  const [diffBefore, setDiffBefore] = useState('const plan = "free";\nconst batch = false;\n');
  const [diffAfter, setDiffAfter] = useState('const plan = "pro";\nconst batch = true;\nconst zip = true;\n');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!initialSnippet) return;
    setTab('format');
    setLang('json');
    setInput(initialSnippet.code);
    setOutput('');
    setStatus(null);
  }, [initialSnippet]);

  const diffChunks = useMemo(() => computeLineDiff(diffBefore, diffAfter), [diffBefore, diffAfter]);

  const handleFormat = () => {
    const res = formatCode(input, lang);
    setOutput(res.output);
    setStatus({ valid: res.valid, message: res.message });
  };

  const handleMinify = () => {
    const res = minifyCode(input, lang);
    setOutput(res.output);
    setStatus({ valid: res.valid, message: res.message });
  };

  const handleAutoFix = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    try {
      let fixed = input;
      if (lang === 'json') fixed = autoRepairJson(input);
      else if (lang === 'css') fixed = autoRepairCss(input);
      else if (lang === 'html' || lang === 'xml') fixed = autoRepairHtml(input);
      else fixed = formatCode(input, lang).output;
      setOutput(fixed);
      setStatus({ valid: true, message: fmt(t.codeAutoRepaired, { lang: lang.toUpperCase() }) });
      onNotify('success', fmt(t.codeRepairedToast, { lang: lang.toUpperCase() }));
      if (onSaveToVault) {
        const blob = new Blob([fixed], { type: 'text/plain;charset=utf-8' });
        void onSaveToVault({
          file: blob,
          name: `repaired.${lang}`,
          role: 'enhanced',
          toolUsed: t.navCode,
          originalSize: new Blob([input]).size,
        });
      }
    } catch (err) {
      setStatus({ valid: false, message: err instanceof Error ? err.message : t.codeRepairFailed });
    }
  };

  const runEncoder = (kind: 'b64-enc' | 'b64-dec' | 'url-enc' | 'url-dec' | 'jwt') => {
    try {
      let out = '';
      if (kind === 'b64-enc') out = btoa(unescape(encodeURIComponent(input)));
      if (kind === 'b64-dec') out = decodeURIComponent(escape(atob(input.trim())));
      if (kind === 'url-enc') out = encodeURIComponent(input);
      if (kind === 'url-dec') out = decodeURIComponent(input);
      if (kind === 'jwt') out = decodeJwtPayload(input);
      setOutput(out);
      setStatus({ valid: true, message: t.codeSuccess });
    } catch (err) {
      setStatus({ valid: false, message: err instanceof Error ? err.message : t.codeDecodeErr });
    }
  };

  const runConverter = (kind: 'j2y' | 'y2j' | 'j2c' | 'c2j' | 'j2ts') => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    try {
      let out = '';
      if (kind === 'j2y') out = jsonToYaml(input);
      if (kind === 'y2j') out = yamlToJson(input);
      if (kind === 'j2c') out = jsonToCsv(input);
      if (kind === 'c2j') out = csvToJson(input);
      if (kind === 'j2ts') out = jsonToTypeScript(input);
      setOutput(out);
      setStatus({ valid: true, message: t.codeConvertedLocally });
    } catch (err) {
      setStatus({ valid: false, message: err instanceof Error ? err.message : t.codeConvertFailed });
    }
  };

  const copyOut = async () => {
    await navigator.clipboard.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <ToolStepHeader
          title={t.codeTitle}
          subtitle={u.codeSimpleHint}
          locale={locale}
          activeStep={output ? 3 : input.trim() ? 2 : 1}
          onTrySample={() => {
            setTab('format');
            setLang('json');
            setInput(BROKEN_JSON_SAMPLE);
            setOutput('');
            setStatus(null);
          }}
          onReset={() => {
            setInput('');
            setOutput('');
            setStatus(null);
          }}
        />

        <div className="flex items-center justify-end">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12151A] p-1">
            {(
              [
                ['format', t.codeFormatTab],
                ['encode', t.codeEncodeTab],
                ['convert', t.converter],
                ['diff', t.diffChecker],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`min-h-[44px] whitespace-nowrap rounded-md px-3 text-[12px] font-medium transition-colors sm:min-h-[32px] ${
                  tab === id ? 'bg-[#1D222B] text-[#EEF0F4]' : 'text-[#8B95A7] hover:text-[#CBD2DC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'diff' ? (
          <div className="space-y-4">
            {!isPro && (
              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#12151A] px-4 py-3 text-[13px] text-[#98A2B3]">
                <span className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                  {t.codeDiffProNotice}
                </span>
                <button
                  type="button"
                  onClick={onOpenProModal}
                  className="font-semibold text-[#60A5FA] hover:text-[#93C5FD]"
                >
                  {t.unlockPro}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <textarea
                value={diffBefore}
                onChange={(e) => setDiffBefore(e.target.value)}
                rows={7}
                aria-label={t.codeOrigSnippet}
                className="font-mono-num w-full rounded-xl border border-white/[0.1] bg-[#12151A] p-3 text-[12.5px] text-[#EEF0F4]"
              />
              <textarea
                value={diffAfter}
                onChange={(e) => setDiffAfter(e.target.value)}
                rows={7}
                aria-label={t.codeModSnippet}
                className="font-mono-num w-full rounded-xl border border-white/[0.1] bg-[#12151A] p-3 text-[12.5px] text-[#EEF0F4]"
              />
            </div>
            {isPro && (
              <pre className="font-mono-num overflow-x-auto rounded-xl border border-white/[0.08] bg-[#12151A] p-4 text-[12.5px] leading-relaxed">
                {diffChunks.map((part, idx) => (
                  <span
                    key={idx}
                    className={
                      part.added
                        ? 'block bg-[#22C55E]/15 text-[#86EFAC]'
                        : part.removed
                          ? 'block bg-[#EF4444]/15 text-[#FCA5A5]'
                          : 'block text-[#98A2B3]'
                    }
                  >
                    {part.value}
                  </span>
                ))}
              </pre>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              {tab === 'format' && (
                <>
                  <select
                    value={lang}
                    onChange={(e) => setLang(e.target.value as CodeLanguage)}
                    aria-label="Code language"
                    className="h-9 rounded-md border border-white/[0.12] bg-[#12151A] px-3 text-[12.5px] font-medium text-[#EEF0F4]"
                  >
                    <option value="json">JSON</option>
                    <option value="xml">XML</option>
                    <option value="sql">SQL</option>
                    <option value="html">HTML</option>
                    <option value="css">CSS</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleFormat}
                    className="h-9 rounded-md bg-[#3B82F6] px-4 text-[12.5px] font-semibold text-white hover:bg-[#60A5FA]"
                  >
                    {t.formatCode}
                  </button>
                  <button
                    type="button"
                    onClick={handleMinify}
                    className="h-9 rounded-md border border-white/[0.12] bg-[#171B22] px-3.5 text-[12.5px] font-medium text-[#EEF0F4]"
                  >
                    {t.minifyCode}
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoFix}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/12 px-3.5 text-[12.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20"
                  >
                    {isPro ? <Wand2 className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {t.autoFixCode}
                  </button>
                </>
              )}

              {tab === 'encode' && (
                <>
                  <button type="button" onClick={() => runEncoder('b64-enc')} className="h-9 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] text-[#EEF0F4]">{t.codeBase64Enc}</button>
                  <button type="button" onClick={() => runEncoder('b64-dec')} className="h-9 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] text-[#EEF0F4]">{t.codeBase64Dec}</button>
                  <button type="button" onClick={() => runEncoder('url-enc')} className="h-9 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] text-[#EEF0F4]">{t.codeUrlEnc}</button>
                  <button type="button" onClick={() => runEncoder('url-dec')} className="h-9 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] text-[#EEF0F4]">{t.codeUrlDec}</button>
                  <button type="button" onClick={() => runEncoder('jwt')} className="h-9 rounded-md bg-[#3B82F6] px-3.5 text-[12px] font-semibold text-white">{t.codeDecodeJwt}</button>
                </>
              )}

              {tab === 'convert' && (
                <>
                  {(
                    [
                      ['j2y', 'JSON → YAML'],
                      ['y2j', 'YAML → JSON'],
                      ['j2c', 'JSON → CSV'],
                      ['c2j', 'CSV → JSON'],
                      ['j2ts', 'JSON → TypeScript'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => runConverter(id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] font-medium text-[#EEF0F4] hover:border-[#3B82F6]/50"
                    >
                      {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" aria-hidden="true" />}
                      {label}
                    </button>
                  ))}
                </>
              )}

              {status && (
                <span
                  className={`ml-auto text-[12px] font-medium ${
                    status.valid ? 'text-[#4ADE80]' : 'text-[#F87171]'
                  }`}
                >
                  {status.message}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={13}
                aria-label="Code input"
                className="font-mono-num w-full rounded-xl border border-white/[0.1] bg-[#12151A] p-4 text-[12.5px] leading-relaxed text-[#EEF0F4] focus:border-[#3B82F6] focus:outline-none"
              />
              <div className="relative">
                <textarea
                  readOnly
                  value={output}
                  rows={13}
                  aria-label="Code output"
                  placeholder={t.codeOutputPlaceholder}
                  className="font-mono-num w-full rounded-xl border border-white/[0.08] bg-[#0E1116] p-4 text-[12.5px] leading-relaxed text-[#CBD2DC] placeholder-[#5B6474] focus:outline-none"
                />
                {output && (
                  <button
                    type="button"
                    onClick={copyOut}
                    className="absolute right-3 top-3 inline-flex h-7 items-center gap-1 rounded border border-white/[0.12] bg-[#171B22] px-2.5 text-[11.5px] text-[#EEF0F4]"
                  >
                    {copied ? <Check className="h-3 w-3 text-[#4ADE80]" /> : <Copy className="h-3 w-3" />}
                    {copied ? t.copied : t.copy}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
