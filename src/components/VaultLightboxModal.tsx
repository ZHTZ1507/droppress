import {
  Check,
  Columns2,
  Copy,
  Download,
  FileText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useMemo, useState, type TouchEvent } from 'react';
import { formatBytes } from '../lib/format';
import { fmt, type SupportedLocale } from '../lib/i18n';
import type { ToolModule } from '../lib/smartRouter';
import { VAULT_LOCALES } from '../lib/vaultLocales';
import type { VaultRecord } from '../lib/vaultModel';
import { triggerDownload } from '../lib/zipExporter';
import { SendToMenu } from './SendToMenu';

interface VaultLightboxModalProps {
  entry: VaultRecord | null;
  counterpart: VaultRecord | null;
  locale: SupportedLocale;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onClose: () => void;
}

export function VaultLightboxModal({
  entry,
  counterpart,
  locale,
  onSendTo,
  onClose,
}: VaultLightboxModalProps) {
  const v = VAULT_LOCALES[locale];
  const [zoom, setZoom] = useState(100);
  const [splitMode, setSplitMode] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [textBody, setTextBody] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const objectUrl = useMemo(() => {
    if (!entry) return '';
    return URL.createObjectURL(entry.blob);
  }, [entry]);

  const counterpartUrl = useMemo(() => {
    if (!counterpart || counterpart.kind !== 'image') return '';
    return URL.createObjectURL(counterpart.blob);
  }, [counterpart]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    return () => {
      if (counterpartUrl) URL.revokeObjectURL(counterpartUrl);
    };
  }, [counterpartUrl]);

  useEffect(() => {
    setZoom(100);
    setCopied(false);
    setSplitMode(Boolean(counterpart && entry?.kind === 'image' && counterpart.kind === 'image'));
    if (entry && (entry.kind === 'text' || entry.kind === 'code')) {
      void entry.blob.text().then(setTextBody).catch(() => setTextBody(''));
    } else {
      setTextBody('');
    }
  }, [entry, counterpart]);

  useEffect(() => {
    if (!entry) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entry, onClose]);

  if (!entry) return null;

  const canCompareImages =
    entry.kind === 'image' && Boolean(counterpartUrl) && counterpart?.kind === 'image';
  const originalSrc =
    entry.role === 'original' ? objectUrl : counterpartUrl || objectUrl;
  const enhancedSrc =
    entry.role === 'enhanced' ? objectUrl : counterpartUrl || objectUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-lightbox-title"
      onClick={onClose}
    >
      <div
        className="dp-popover flex h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="min-w-0">
            <h2
              id="vault-lightbox-title"
              className="truncate font-display text-[15px] font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {entry.name}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-num text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
              <span>{entry.role === 'enhanced' ? v.vaultBadgeEnhanced : v.vaultBadgeOriginal}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(entry.size)}</span>
              {typeof entry.percentSaved === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#4ADE80]">
                    {fmt(v.vaultSavedPct, { pct: entry.percentSaved })}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{entry.toolUsed}</span>
              {entry.pageCount && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{fmt(v.lightboxPagesCount, { n: entry.pageCount })}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {entry.kind === 'image' && (
              <>
                {canCompareImages && (
                  <button
                    type="button"
                    onClick={() => setSplitMode((prev) => !prev)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-all ${
                      splitMode ? 'dp-accent-soft-row' : 'dp-surface-btn'
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {splitMode ? v.lightboxSingleView : v.lightboxBeforeAfter}
                  </button>
                )}
                {!splitMode && (
                  <div className="flex items-center gap-1 rounded-lg border px-1.5 py-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(50, z - 25))}
                      aria-label={`${v.lightboxZoom} -`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:opacity-75"
                    >
                      <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono-num min-w-[38px] text-center text-[11px]">
                      {zoom}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(250, z + 25))}
                      aria-label={`${v.lightboxZoom} +`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:opacity-75"
                    >
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </>
            )}

            {(entry.kind === 'text' || entry.kind === 'code') && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(textBody);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1800);
                }}
                className="dp-surface-btn inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copied ? v.lightboxCopied : v.lightboxCopyText}
              </button>
            )}

            {onSendTo && (
              <SendToMenu
                file={entry.blob}
                filename={entry.name}
                mimeType={entry.mimeType}
                locale={locale}
                onSendTo={(targetTool, payloadFile, action) => {
                  onClose();
                  onSendTo(targetTool, payloadFile, action);
                }}
              />
            )}

            <button
              type="button"
              onClick={() => triggerDownload(objectUrl, entry.name)}
              className="dp-accent-btn inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {v.vaultDownload}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={v.vaultCloseAria}
              className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div
          className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto p-4"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          {entry.kind === 'image' && splitMode && canCompareImages ? (
            <div className="flex w-full max-w-3xl flex-col items-center gap-3">
              <div
                onTouchStart={(e: TouchEvent<HTMLDivElement>) => {
                  if (e.touches.length === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (!rect.width) return;
                  setSplitPct(Math.max(2, Math.min(98, ((e.touches[0].clientX - rect.left) / rect.width) * 100)));
                }}
                onTouchMove={(e: TouchEvent<HTMLDivElement>) => {
                  if (e.touches.length === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (!rect.width) return;
                  setSplitPct(Math.max(2, Math.min(98, ((e.touches[0].clientX - rect.left) / rect.width) * 100)));
                }}
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (!rect.width) return;
                  setSplitPct(Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100)));
                }}
                onPointerMove={(e) => {
                  if (e.buttons !== 1) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (!rect.width) return;
                  setSplitPct(Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100)));
                }}
                className="dp-checkerboard relative flex h-[56vh] w-full cursor-ew-resize touch-none select-none items-center justify-center overflow-hidden rounded-xl border"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <img
                  src={enhancedSrc}
                  alt={v.lightboxEnhanced}
                  className="block max-h-full w-full object-contain select-none"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <img
                    src={originalSrc}
                    alt={v.lightboxOriginal}
                    className="block h-full w-full object-contain select-none"
                  />
                </div>
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
                  style={{ left: `${splitPct}%` }}
                />
                <span className="pointer-events-none absolute left-3 top-3 rounded bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white">
                  {v.lightboxOriginal}
                </span>
                <span className="pointer-events-none absolute right-3 top-3 rounded bg-black/75 px-2 py-0.5 text-[11px] font-medium text-[#4ADE80]">
                  {v.lightboxEnhanced}
                </span>
              </div>
              <div className="flex w-full max-w-md items-center gap-3 text-[12px]">
                <span style={{ color: 'var(--text-secondary)' }}>{v.lightboxOriginal}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  aria-label={v.lightboxBeforeAfter}
                  className="dp-slider"
                />
                <span style={{ color: 'var(--text-primary)' }}>{v.lightboxEnhanced}</span>
              </div>
            </div>
          ) : entry.kind === 'image' ? (
            <div className="dp-checkerboard flex max-h-full max-w-full items-center justify-center overflow-auto rounded-xl border p-2" style={{ borderColor: 'var(--border-hairline)' }}>
              <img
                src={objectUrl}
                alt={entry.name}
                style={{
                  transform: `scale(${zoom / 100})`,
                  transformOrigin: 'center center',
                  transition: 'transform 160ms ease',
                }}
                className="max-h-[66vh] max-w-full object-contain"
              />
            </div>
          ) : entry.kind === 'video' ? (
            <video
              src={objectUrl}
              controls
              playsInline
              className="max-h-[68vh] w-full max-w-3xl rounded-xl border bg-black object-contain"
              style={{ borderColor: 'var(--border-hairline)' }}
            />
          ) : entry.kind === 'audio' ? (
            <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border p-6" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}>
              <p className="text-[14px] font-semibold">{entry.name}</p>
              <audio src={objectUrl} controls className="w-full" />
            </div>
          ) : entry.kind === 'pdf' ? (
            <div className="flex h-full w-full flex-col gap-2">
              <iframe
                src={objectUrl}
                title={entry.name}
                className="h-full min-h-[58vh] w-full rounded-xl border bg-white"
                style={{ borderColor: 'var(--border-hairline)' }}
              />
            </div>
          ) : entry.kind === 'text' || entry.kind === 'code' ? (
            <pre
              className="font-mono-num h-full w-full overflow-auto whitespace-pre-wrap rounded-xl border p-4 text-[12.5px] leading-relaxed"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              {textBody}
            </pre>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <FileText className="h-10 w-10 opacity-60" aria-hidden="true" />
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                {v.lightboxNoPreview}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
