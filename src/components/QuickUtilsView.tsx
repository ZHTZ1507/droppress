import {
  Check,
  Copy,
  Download,
  KeyRound,
  Link2,
  Lock,
  QrCode,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import {
  generateStrongPassword,
  generateUuidV4,
  md5Hex,
  sha256Hex,
} from '../lib/hashUtils';
import { fmt, type SupportedLocale, type Translations } from '../lib/i18n';
import {
  encodeShortLinkToken,
  loadShortLinks,
  normalizeTargetUrl,
  randomBase62,
  saveShortLinks,
  type ShortLinkRecord,
} from '../lib/linkCodec';
import { STUDIO_TRANSLATIONS } from '../lib/studioI18n';
import { UX_LOCALES } from '../lib/uxLocales';
import { triggerDownload } from '../lib/zipExporter';
import { AdvancedAccordion } from './AdvancedAccordion';

interface QuickUtilsViewProps {
  isPro: boolean;
  locale?: SupportedLocale;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'success' | 'info' | 'error', message: string) => void;
}

type UtilTab = 'qr' | 'links' | 'password' | 'hash';

export function QuickUtilsView({ isPro, locale = 'en', t, onOpenProModal, onNotify }: QuickUtilsViewProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const u = UX_LOCALES[locale];
  const [tab, setTab] = useState<UtilTab>('qr');

  // QR state
  const [qrText, setQrText] = useState('https://droppress.app');
  const [qrFg, setQrFg] = useState('#0B0D10');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrLogoDataUrl, setQrLogoDataUrl] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<string>('');
  const [csvBatch, setCsvBatch] = useState('name,url\nhome,https://example.com\ndocs,https://example.com/docs');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Compact Short Links state
  const [linkTarget, setLinkTarget] = useState('https://example.com/release-notes');
  const [linkLabel, setLinkLabel] = useState('Launch Notes');
  const [shortLinks, setShortLinks] = useState<ShortLinkRecord[]>(() => loadShortLinks());
  const [activeLinkQr, setActiveLinkQr] = useState<string>('');

  // Password / UUID state
  const [pwLen, setPwLen] = useState(20);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwLower, setPwLower] = useState(true);
  const [pwDigits, setPwDigits] = useState(true);
  const [pwSymbols, setPwSymbols] = useState(true);
  const [password, setPassword] = useState(() =>
    generateStrongPassword({ length: 20, upper: true, lower: true, digits: true, symbols: true })
  );
  const [uuid, setUuid] = useState(() => generateUuidV4());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Checksum state
  const [hashFile, setHashFile] = useState<File | null>(null);
  const [sha256, setSha256] = useState('');
  const [md5, setMd5] = useState('');
  const [expectedHash, setExpectedHash] = useState('');

  // Render live QR preview (with optional Pro logo overlay)
  useEffect(() => {
    let active = true;
    const render = async () => {
      try {
        const val = qrText.trim() || 'https://droppress.app';
        const dataUrl = await QRCode.toDataURL(val, {
          width: 320,
          margin: 2,
          color: { dark: qrFg, light: qrBg },
          errorCorrectionLevel: qrLogoDataUrl ? 'H' : 'M',
        });
        if (!active) return;
        if (!qrLogoDataUrl || !isPro) {
          setQrPreview(dataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 320;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const qrImg = new Image();
        qrImg.src = dataUrl;
        await new Promise((r) => (qrImg.onload = r));
        ctx.drawImage(qrImg, 0, 0, 320, 320);

        const logo = new Image();
        logo.src = qrLogoDataUrl;
        await new Promise((r) => (logo.onload = r));
        ctx.fillStyle = qrBg;
        ctx.fillRect(124, 124, 72, 72);
        ctx.drawImage(logo, 130, 130, 60, 60);
        if (active) setQrPreview(canvas.toDataURL('image/png'));
      } catch {
        // ignore invalid transient input
      }
    };
    render();
    return () => {
      active = false;
    };
  }, [isPro, qrBg, qrFg, qrLogoDataUrl, qrText]);

  // Keep latest short link QR preview synced
  useEffect(() => {
    const latest = shortLinks[0];
    if (!latest) {
      setActiveLinkQr('');
      return;
    }
    const fullUrl = `${window.location.origin}${window.location.pathname}#r=${latest.hashToken}`;
    void QRCode.toDataURL(fullUrl, { width: 220, margin: 2 }).then(setActiveLinkQr).catch(() => {});
  }, [shortLinks]);

  const handleCreateShortLink = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = normalizeTargetUrl(linkTarget);
    if (!safeUrl) {
      onNotify('error', s.utilInvalidUrl);
      return;
    }
    const id = randomBase62(6);
    const createdAt = Date.now();
    const hashToken = encodeShortLinkToken({
      id,
      url: safeUrl,
      label: linkLabel.trim() || undefined,
      createdAt,
    });
    const next: ShortLinkRecord[] = [
      { id, url: safeUrl, label: linkLabel.trim() || undefined, createdAt, hashToken, clicks: 0 },
      ...shortLinks,
    ];
    setShortLinks(next);
    saveShortLinks(next);
    onNotify('success', s.utilCreatedLink);
  };

  const downloadQrSvg = async () => {
    const svg = await QRCode.toString(qrText.trim() || 'https://droppress.app', {
      type: 'svg',
      margin: 2,
      color: { dark: qrFg, light: qrBg },
    });
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'droppress-qr.svg');
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleBatchQrZip = async () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    const lines = csvBatch.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 1) return;
    const startIdx = lines[0].toLowerCase().includes('url') ? 1 : 0;
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    let count = 0;
    for (let i = startIdx; i < lines.length; i++) {
      const [rawName, rawUrl] = lines[i].split(',');
      const value = (rawUrl || rawName || '').trim();
      if (!value) continue;
      const safeName = (rawName || `qr-${i}`).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const dataUrl = await QRCode.toDataURL(value, {
        width: 480,
        margin: 2,
        color: { dark: qrFg, light: qrBg },
      });
      const base64 = dataUrl.split(',')[1];
      zip.file(`${safeName || `qr-${i}`}.png`, base64, { base64: true });
      count++;
    }
    if (count === 0) {
      onNotify('error', t.qrNoValidRows);
      return;
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `droppress-qr-batch-${count}.zip`);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    onNotify('success', fmt(t.qrBatchGeneratedToast, { n: count }));
  };

  const handleHashFile = async (file: File) => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    setHashFile(file);
    const buffer = await file.arrayBuffer();
    const [s256, m5] = await Promise.all([sha256Hex(buffer), Promise.resolve(md5Hex(buffer))]);
    setSha256(s256);
    setMd5(m5);
    onNotify('success', fmt(t.hashComputedToast, { name: file.name }));
  };

  const copyValue = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1400);
  };

  const expectedClean = expectedHash.trim().toLowerCase();
  const hashMatches =
    Boolean(expectedClean) &&
    (expectedClean === sha256.toLowerCase() || expectedClean === md5.toLowerCase());

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-transparent p-4 pb-20 sm:p-7 lg:pb-8">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#EEF0F4]">
              {t.utilsTitle}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#98A2B3]">{u.utilsSimpleHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyToolLinkButton tool="utils" compact onNotify={onNotify} />
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12151A] p-1">
            {(
              [
                ['qr', t.qrGenerator],
                ['links', s.utilShortLinksTab],
                ['password', t.passwordGen],
                ['hash', t.hashVerifier],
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
        </div>

        {/* QR CODE TAB */}
        {tab === 'qr' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div>
                <label htmlFor="qr-text" className="mb-1.5 block text-[12px] font-medium text-[#98A2B3]">
                  {t.qrUrlOrText}
                </label>
                <input
                  id="qr-text"
                  type="text"
                  value={qrText}
                  onChange={(e) => setQrText(e.target.value)}
                  className="h-10 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13.5px] text-[#EEF0F4]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#CBD2DC]">
                <label className="flex items-center gap-2">
                  {t.qrForeground}
                  <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} className="h-7 w-10 rounded bg-transparent" />
                </label>
                <label className="flex items-center gap-2">
                  {t.qrBackground}
                  <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} className="h-7 w-10 rounded bg-transparent" />
                </label>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp,.heic"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setQrLogoDataUrl(String(reader.result));
                    reader.readAsDataURL(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => (isPro ? logoInputRef.current?.click() : onOpenProModal())}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] text-[#CBD2DC]"
                >
                  {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" />}
                  {t.qrAddLogo}
                </button>
              </div>

              <AdvancedAccordion locale={locale}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-[#EEF0F4]">{t.batchQr}</span>
                    {!isPro && <Lock className="h-3 w-3 text-[#7D8798]" />}
                  </div>
                  <textarea
                    rows={4}
                    value={csvBatch}
                    onChange={(e) => setCsvBatch(e.target.value)}
                    className="font-mono-num w-full rounded-md border border-white/[0.1] bg-[#0B0D10] p-3 text-[12px] text-[#CBD2DC]"
                  />
                  <button
                    type="button"
                    onClick={handleBatchQrZip}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/12 px-4 text-[12.5px] font-medium text-[#93C5FD] sm:min-h-[36px]"
                  >
                    {!isPro && <Lock className="h-3 w-3" />}
                    {t.qrExportCsvZip}
                  </button>
                </div>
              </AdvancedAccordion>
            </div>

            <div className="flex flex-col items-center gap-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <div className="flex h-60 w-60 items-center justify-center rounded-xl border border-white/[0.1] bg-white p-3">
                {qrPreview ? (
                  <img src={qrPreview} alt="Generated QR code" className="h-full w-full object-contain" />
                ) : (
                  <QrCode className="h-12 w-12 text-slate-400" />
                )}
              </div>
              <div className="flex w-full gap-2">
                <button
                  type="button"
                  onClick={() => qrPreview && triggerDownload(qrPreview, 'droppress-qr.png')}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] text-[12.5px] font-semibold text-white hover:bg-[#60A5FA] sm:min-h-[38px]"
                >
                  <Download className="h-3.5 w-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={downloadQrSvg}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#171B22] text-[12.5px] font-medium text-[#EEF0F4] sm:min-h-[38px]"
                >
                  <Download className="h-3.5 w-3.5" /> SVG
                </button>
              </div>
            </div>
          </div>
        )}

        {/* COMPACT SHORT LINKS + LOCAL CLICK COUNTER TAB */}
        {tab === 'links' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_300px]">
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <form onSubmit={handleCreateShortLink} className="space-y-3">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[#EEF0F4]">
                  <Link2 className="h-4 w-4 text-[#60A5FA]" /> {s.utilLinkEncoderTitle}
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.5fr_1fr_auto]">
                  <input
                    type="text"
                    placeholder={s.utilTargetUrlPh}
                    value={linkTarget}
                    onChange={(e) => setLinkTarget(e.target.value)}
                    className="h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4]"
                  />
                  <input
                    type="text"
                    placeholder={s.utilLabelPh}
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    className="h-9 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[12.5px] text-[#EEF0F4]"
                  />
                  <button
                    type="submit"
                    className="dp-accent-btn h-9 rounded-md px-4 text-[12.5px] font-semibold"
                  >
                    {s.utilEncodeBtn}
                  </button>
                </div>
              </form>

              <div className="space-y-2 border-t border-white/[0.07] pt-3">
                <div className="text-[12px] font-medium text-[#98A2B3]">
                  {fmt(s.utilSavedLinks, { n: shortLinks.length })}
                </div>
                {shortLinks.length === 0 ? (
                  <p className="text-[12.5px] text-[#7D8798]">
                    {s.utilEmptyLinks}
                  </p>
                ) : (
                  shortLinks.map((row) => {
                    const compactUrl = `${window.location.origin}${window.location.pathname}#r=${row.hashToken}`;
                    return (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0B0D10] p-3 text-[12px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#EEF0F4]">
                              {row.label || row.id}
                            </span>
                            <span className="font-mono-num text-[11px] text-[#4ADE80]">
                              {fmt(s.utilLocalClicks, { n: row.clicks })}
                            </span>
                          </div>
                          <p className="truncate font-mono-num text-[11px] text-[#8B95A7]">{row.url}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyValue(row.id, compactUrl)}
                            className="dp-surface-btn inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px]"
                          >
                            {copiedId === row.id ? <Check className="h-3 w-3 text-[#4ADE80]" /> : <Copy className="h-3 w-3" />}
                            {copiedId === row.id ? t.copied : s.utilCopyHash}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              window.location.hash = `#r=${row.hashToken}`;
                            }}
                            className="dp-surface-btn h-7 rounded border px-2 text-[11px] text-[#93C5FD]"
                          >
                            {s.utilTestResolve}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = shortLinks.filter((x) => x.id !== row.id);
                              setShortLinks(next);
                              saveShortLinks(next);
                            }}
                            aria-label={s.utilDeleteLinkAria}
                            className="p-1 text-[#7D8798] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.08] bg-[#12151A] p-5 text-center">
              <div className="text-[12.5px] font-semibold text-[#EEF0F4]">{s.utilLatestQr}</div>
              <div className="flex h-48 w-48 items-center justify-center rounded-xl bg-white p-2">
                {activeLinkQr ? (
                  <img src={activeLinkQr} alt={s.utilLatestQr} className="h-full w-full object-contain" />
                ) : (
                  <QrCode className="h-10 w-10 text-slate-400" />
                )}
              </div>
              <p className="text-[11.5px] text-[#8B95A7]">
                {s.utilQrHint}
              </p>
            </div>
          </div>
        )}

        {/* PASSWORD & UUID TAB */}
        {tab === 'password' && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[#EEF0F4]">
                <KeyRound className="h-4 w-4 text-[#60A5FA]" />
                {t.pwStrongTitle}
              </h2>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={password}
                  aria-label={t.pwStrongTitle}
                  className="font-mono-num h-10 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4]"
                />
                <button
                  type="button"
                  onClick={() => copyValue('pw', password)}
                  aria-label={t.copy}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/[0.12] bg-[#171B22] text-[#EEF0F4]"
                >
                  {copiedId === 'pw' ? <Check className="h-4 w-4 text-[#4ADE80]" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[12px] text-[#98A2B3]">
                  <span>{t.pwLength}</span>
                  <span className="font-mono-num text-[#EEF0F4]">{pwLen}</span>
                </div>
                <input type="range" min={8} max={64} value={pwLen} onChange={(e) => setPwLen(Number(e.target.value))} className="dp-slider" />
              </div>
              <div className="flex flex-wrap gap-3 text-[12px] text-[#CBD2DC]">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={pwUpper} onChange={(e) => setPwUpper(e.target.checked)} className="accent-[#3B82F6]" /> A-Z</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={pwLower} onChange={(e) => setPwLower(e.target.checked)} className="accent-[#3B82F6]" /> a-z</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={pwDigits} onChange={(e) => setPwDigits(e.target.checked)} className="accent-[#3B82F6]" /> 0-9</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={pwSymbols} onChange={(e) => setPwSymbols(e.target.checked)} className="accent-[#3B82F6]" /> {t.pwSymbols}</label>
              </div>
              <button
                type="button"
                onClick={() =>
                  setPassword(
                    generateStrongPassword({
                      length: pwLen,
                      upper: pwUpper,
                      lower: pwLower,
                      digits: pwDigits,
                      symbols: pwSymbols,
                    })
                  )
                }
                className="h-9 w-full rounded-md bg-[#3B82F6] text-[13px] font-semibold text-white hover:bg-[#60A5FA]"
              >
                {t.pwGenerateBtn}
              </button>
            </div>

            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
              <h2 className="text-[14px] font-semibold text-[#EEF0F4]">UUID v4</h2>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={uuid}
                  aria-label="UUID v4"
                  className="font-mono-num h-10 flex-1 rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[13px] text-[#EEF0F4]"
                />
                <button
                  type="button"
                  onClick={() => copyValue('uuid', uuid)}
                  aria-label={t.copy}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/[0.12] bg-[#171B22] text-[#EEF0F4]"
                >
                  {copiedId === 'uuid' ? <Check className="h-4 w-4 text-[#4ADE80]" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setUuid(generateUuidV4())}
                className="h-9 w-full rounded-md border border-white/[0.12] bg-[#171B22] text-[13px] font-medium text-[#EEF0F4] hover:border-white/[0.24]"
              >
                {t.uuidGenerateBtn}
              </button>
            </div>
          </div>
        )}

        {/* CHECKSUM VERIFIER TAB (PRO) */}
        {tab === 'hash' && (
          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#12151A] p-5">
            {!isPro && (
              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0B0D10] px-4 py-3 text-[13px] text-[#98A2B3]">
                <span className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#60A5FA]" />
                  {t.hashProNotice}
                </span>
                <button type="button" onClick={onOpenProModal} className="font-semibold text-[#60A5FA]">
                  {t.unlockPro}
                </button>
              </div>
            )}
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.13] bg-[#0B0D10] py-10 text-center hover:border-white/[0.25]">
              <ShieldCheck className="mb-2 h-6 w-6 text-[#60A5FA]" />
              <span className="text-[13.5px] font-medium text-[#EEF0F4]">
                {hashFile ? hashFile.name : t.hashChooseFile}
              </span>
              <input
                type="file"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleHashFile(f);
                  e.target.value = '';
                }}
              />
            </label>
            {sha256 && (
              <div className="space-y-3 text-[12px]">
                <div>
                  <div className="text-[#8B95A7]">SHA-256</div>
                  <div className="font-mono-num mt-0.5 break-all rounded bg-[#0B0D10] p-2.5 text-[#EEF0F4]">{sha256}</div>
                </div>
                <div>
                  <div className="text-[#8B95A7]">MD5</div>
                  <div className="font-mono-num mt-0.5 break-all rounded bg-[#0B0D10] p-2.5 text-[#CBD2DC]">{md5}</div>
                </div>
                <div>
                  <label htmlFor="expected-hash" className="text-[#8B95A7]">{t.hashCompareLabel}</label>
                  <input
                    id="expected-hash"
                    type="text"
                    value={expectedHash}
                    onChange={(e) => setExpectedHash(e.target.value)}
                    placeholder={t.hashComparePlaceholder}
                    className="font-mono-num mt-1 h-9 w-full rounded-md border border-white/[0.1] bg-[#0B0D10] px-3 text-[#EEF0F4]"
                  />
                  {expectedClean && (
                    <p className={`mt-1.5 font-medium ${hashMatches ? 'text-[#4ADE80]' : 'text-[#F87171]'}`}>
                      {hashMatches ? t.hashMatchOk : t.hashMatchFail}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
