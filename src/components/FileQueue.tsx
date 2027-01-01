import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Columns2,
  Copy,
  Download,
  FileImage,
  FileText,
  Film,
  FolderArchive,
  GripVertical,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { copyTextSafely } from '../lib/appLinks';
import { getEngineCopy } from '../lib/batchPool';
import { computeSavings, formatBytes, formatDuration } from '../lib/format';
import { getKindDisplayLabel, type SupportedLocale, type Translations } from '../lib/i18n';
import {
  copyBlobToClipboard,
  formatSavingsHeadline,
  generateSavingsCardBlob,
} from '../lib/shareCard';
import type { ToolModule } from '../lib/smartRouter';
import type { DropItem } from '../lib/types';
import { triggerDownload } from '../lib/zipExporter';
import { ProgressRing } from './ProgressRing';
import { SendToMenu } from './SendToMenu';

interface FileQueueProps {
  items: DropItem[];
  isPro: boolean;
  selectedId: string | null;
  locale?: SupportedLocale;
  t: Translations;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (fromIdx: number, toIdx: number) => void;
  onAddMore: () => void;
  onClearAll: () => void;
  onDownloadItem: (item: DropItem) => void;
  onCompareItem: (item: DropItem) => void;
  onRequestProForReorder: () => void;
  onOpenStudio?: (tool: 'photo' | 'design' | 'pdf') => void;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onNotify?: (tone: 'info' | 'success' | 'error', message: string) => void;
  batchProgress?: { current: number; total: number } | null;
  onExportZip?: () => void;
}

export function FileQueue({
  items,
  isPro,
  selectedId,
  locale = 'en',
  t,
  onSelect,
  onRemove,
  onMove,
  onAddMore,
  onClearAll,
  onDownloadItem,
  onCompareItem,
  onRequestProForReorder,
  onOpenStudio,
  onSendTo,
  onNotify,
  batchProgress = null,
  onExportZip,
}: FileQueueProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const engineCopy = getEngineCopy(locale);

  const completed = items.filter((item) => item.status === 'done' && item.output);
  const totalOrigCompleted = completed.reduce((acc, item) => acc + item.file.size, 0);
  const totalOutCompleted = completed.reduce((acc, item) => acc + (item.output?.size || 0), 0);
  const totalQueueSize = items.reduce((acc, item) => acc + item.file.size, 0);
  const overallSavings =
    completed.length > 0 ? computeSavings(totalOrigCompleted, totalOutCompleted) : null;

  const canReorder = items.length > 1;

  const handleReorderAttempt = (from: number, to: number) => {
    if (from === to) return;
    if (!isPro && items.filter((i) => i.kind === 'pdf').length > 3) {
      onRequestProForReorder();
      return;
    }
    onMove(from, to);
  };

  return (
    <section
      aria-label={t.fileMany}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B0D10]"
    >
      {/* Queue header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
          <h1 className="font-display font-semibold text-[#EEF0F4]">
            {items.length} {items.length === 1 ? t.fileOne : t.fileMany}
          </h1>
          <span className="text-[#4E5666]" aria-hidden="true">·</span>
          <span className="font-mono-num text-[#98A2B3]">{formatBytes(totalQueueSize)} {t.totalSize}</span>
          {overallSavings && (
            <>
              <span className="text-[#4E5666]" aria-hidden="true">·</span>
              <span
                className={`font-mono-num font-medium ${
                  overallSavings.isSmaller ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                }`}
              >
                {overallSavings.label}
              </span>
            </>
          )}
          {batchProgress && batchProgress.total > 0 && (
            <>
              <span className="text-[#4E5666]" aria-hidden="true">·</span>
              <span className="font-mono-num font-medium text-[#93C5FD]">
                {engineCopy.processingOf(batchProgress.current, batchProgress.total)}
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {completed.length >= 3 && onExportZip && (
            <button
              type="button"
              onClick={onExportZip}
              className="dp-accent-btn inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[12px] font-semibold transition-colors"
            >
              <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
              {engineCopy.downloadAllZip(completed.length)}
            </button>
          )}
          <button
            type="button"
            onClick={onAddMore}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.12] bg-[#171B22] px-3 text-[12px] font-medium text-[#EEF0F4] transition-colors hover:border-white/[0.24] hover:bg-[#1D222B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t.addFiles}
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#EEF0F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t.clear}
          </button>
        </div>
      </div>

      {/* Scrollable queue rows */}
      <div className="flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4">
        <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#12151A]">
          {items.map((item, idx) => {
            const savings = item.output ? computeSavings(item.file.size, item.output.size) : null;
            const isSelected = selectedId === item.id;
            const isDropTarget = overIdx === idx && dragIdx !== null && dragIdx !== idx;
            const canCompare =
              item.kind === 'image' && Boolean(item.output?.url) && item.output?.mimeType.startsWith('image/');

            return (
              <li
                key={item.id}
                draggable={canReorder}
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => {
                  if (dragIdx === null) return;
                  e.preventDefault();
                  setOverIdx(idx);
                }}
                onDragLeave={() => {
                  if (overIdx === idx) setOverIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null) {
                    handleReorderAttempt(dragIdx, idx);
                  }
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                className={`group relative flex flex-col gap-3 px-3.5 py-3 transition-colors sm:flex-row sm:items-center sm:gap-3.5 sm:px-4 ${
                  isSelected ? 'bg-[#171B22]' : 'hover:bg-[#161A21]'
                } ${isDropTarget ? 'ring-1 ring-inset ring-[#3B82F6]' : ''}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {/* Drag handle + thumbnail */}
                  {canReorder && (
                    <span
                      className="hidden cursor-grab text-[#4E5666] transition-colors group-hover:text-[#98A2B3] sm:inline-flex"
                      aria-hidden="true"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    aria-label={`Select ${item.file.name}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0D10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
                  >
                    {(item.kind === 'image' || item.kind === 'gif') && item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-full w-full object-cover"
                      />
                    ) : item.kind === 'pdf' ? (
                      <FileText className="h-5 w-5 text-[#60A5FA]" aria-hidden="true" />
                    ) : item.kind === 'video' ? (
                      <Film className="h-5 w-5 text-[#93C5FD]" aria-hidden="true" />
                    ) : item.kind === 'image' ? (
                      <FileImage className="h-5 w-5 text-[#CBD2DC]" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-[#F87171]" aria-hidden="true" />
                    )}
                  </button>

                  {/* File info & unboxed inline metadata */}
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      className="block max-w-full truncate text-left text-[13.5px] font-medium text-[#EEF0F4] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
                    >
                      {item.file.name}
                    </button>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#7D8798]">
                      <span>{getKindDisplayLabel(item.kind, t)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{formatBytes(item.file.size)}</span>
                      {item.mediaInfo.width && item.mediaInfo.height && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {item.mediaInfo.width}×{item.mediaInfo.height}
                          </span>
                        </>
                      )}
                      {item.mediaInfo.duration !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {formatDuration(item.mediaInfo.duration)}
                          </span>
                        </>
                      )}
                      {item.mediaInfo.pageCount !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {item.mediaInfo.pageCount}{' '}
                            {item.mediaInfo.pageCount === 1 ? t.pageOne : t.pageMany}
                          </span>
                        </>
                      )}
                      {item.mediaInfo.metadata?.hasMetadata && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#FBBF24]">
                            {item.mediaInfo.metadata.segments.join(', ')} {t.detectedSuffix}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Progress bar while processing */}
                    {item.status === 'processing' && (
                      <div className="mt-2 flex items-center gap-2.5">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full bg-[#3B82F6] transition-all duration-150"
                            style={{ width: `${Math.max(8, item.progress)}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[11px] text-[#93C5FD]">
                          {item.progress}%
                        </span>
                      </div>
                    )}

                    {/* Output savings summary */}
                    {savings && item.status === 'done' && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                        <span
                          className={`font-mono-num font-medium ${
                            savings.isSmaller ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                          }`}
                        >
                          {savings.label}
                        </span>
                        {item.output?.note && (
                          <>
                            <span className="text-[#4E5666]" aria-hidden="true">·</span>
                            <span className="text-[#98A2B3]">{item.output.note}</span>
                          </>
                        )}
                      </div>
                    )}

                    {/* Error state */}
                    {item.status === 'error' && item.error && (
                      <p className="mt-1 flex items-center gap-1.5 text-[12px] text-[#F87171]">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.error}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Row actions */}
                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  {canReorder && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorderAttempt(idx, idx - 1)}
                        aria-label={`Move ${item.file.name} up`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] transition-colors hover:bg-white/[0.06] hover:text-[#EEF0F4] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => handleReorderAttempt(idx, idx + 1)}
                        aria-label={`Move ${item.file.name} down`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] transition-colors hover:bg-white/[0.06] hover:text-[#EEF0F4] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {item.status === 'processing' && (
                    <ProgressRing progress={item.progress} size={32} />
                  )}

                  {canCompare && (
                    <button
                      type="button"
                      onClick={() => onCompareItem(item)}
                      aria-label={`Compare before and after for ${item.file.name}`}
                      className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/[0.1] bg-[#0B0D10] px-2.5 text-[12px] font-medium text-[#CBD2DC] transition-colors hover:border-white/[0.2] hover:text-[#EEF0F4]"
                    >
                      <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.compare}
                    </button>
                  )}

                  {item.output && item.status === 'done' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!item.output) return;
                          const headline = formatSavingsHeadline(item.file.size, item.output.size);
                          const mode = await copyBlobToClipboard(
                            item.output.blob,
                            `${item.output.filename} · ${headline.shareText}`
                          );
                          onNotify?.(
                            mode === 'failed' ? 'error' : 'success',
                            mode === 'image'
                              ? 'Copied image to clipboard.'
                              : mode === 'text'
                                ? 'Copied file summary to clipboard.'
                                : 'Clipboard access blocked by browser.'
                          );
                        }}
                        title="Copy to Clipboard"
                        aria-label={`Copy ${item.output.filename} to clipboard`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#0B0D10] text-[#CBD2DC] transition-colors hover:border-white/[0.24] hover:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!item.output) return;
                          try {
                            const card = await generateSavingsCardBlob({
                              filename: item.output.filename,
                              originalBytes: item.file.size,
                              outputBytes: item.output.size,
                            });
                            const cardUrl = URL.createObjectURL(card);
                            triggerDownload(cardUrl, `droppress-savings-${Date.now()}.png`);
                            window.setTimeout(() => URL.revokeObjectURL(cardUrl), 8000);
                            const { shareText } = formatSavingsHeadline(
                              item.file.size,
                              item.output.size
                            );
                            await copyTextSafely(shareText);
                            onNotify?.('success', 'Saved 1200×630 Share Card & copied stats!');
                          } catch {
                            onNotify?.('error', 'Could not generate Share Savings Card.');
                          }
                        }}
                        title="Share Savings Card"
                        aria-label={`Share savings card for ${item.output.filename}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#0B0D10] text-[#CBD2DC] transition-colors hover:border-[#06B6D4]/50 hover:text-[#67E8F9]"
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {onSendTo && (
                        <SendToMenu
                          file={item.output.blob}
                          filename={item.output.filename}
                          mimeType={item.output.mimeType}
                          excludeTool="media"
                          locale={locale}
                          onSendTo={onSendTo}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onDownloadItem(item)}
                        aria-label={`${t.save} ${item.output.filename}`}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#3B82F6]/15 px-3 text-[12px] font-semibold text-[#93C5FD] transition-colors hover:bg-[#3B82F6]/25 hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.save}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remove ${item.file.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] transition-colors hover:bg-white/[0.06] hover:text-[#F87171]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        {completed.length > 0 && onOpenStudio && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10141B]/90 px-4 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7D8798]">
              {t.nextStepsLabel}:
            </span>
            <button
              type="button"
              onClick={() => onOpenStudio('photo')}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#161B24] px-2.5 text-[11.5px] font-medium text-[#EEF0F4] transition-colors hover:border-[#3B82F6]/45 hover:text-white"
            >
              {t.navPhoto}
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio('design')}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#161B24] px-2.5 text-[11.5px] font-medium text-[#EEF0F4] transition-colors hover:border-[#3B82F6]/45 hover:text-white"
            >
              {t.navDesign}
            </button>
            {completed.some((c) => c.kind === 'pdf') && (
              <button
                type="button"
                onClick={() => onOpenStudio('pdf')}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#161B24] px-2.5 text-[11.5px] font-medium text-[#EEF0F4] transition-colors hover:border-[#3B82F6]/45 hover:text-white"
              >
                {t.navPdf}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
