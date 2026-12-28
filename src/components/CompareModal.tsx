import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { computeSavings, formatBytes } from '../lib/format';
import type { Translations } from '../lib/i18n';
import type { DropItem } from '../lib/types';

interface CompareModalProps {
  item: DropItem | null;
  t: Translations;
  onClose: () => void;
  onDownload: (item: DropItem) => void;
}

export function CompareModal({ item, t, onClose, onDownload }: CompareModalProps) {
  const [split, setSplit] = useState(50);

  if (!item || !item.output) return null;
  const savings = computeSavings(item.file.size, item.output.size);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#12151A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h2 id="compare-title" className="truncate font-display text-[16px] font-semibold text-[#EEF0F4]">
              {item.file.name}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#98A2B3]">
              <span className="font-mono-num">{savings.label}</span>
              {item.output.width && item.output.height && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {item.output.width}×{item.output.height}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onDownload(item)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#3B82F6] px-3 text-[12px] font-semibold text-white hover:bg-[#60A5FA]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.saveOutput}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.dismissMessage}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] hover:bg-white/[0.06] hover:text-[#EEF0F4]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden bg-[#0B0D10] p-4 sm:p-6">
          <div className="relative flex max-h-[60vh] w-full max-w-3xl items-center justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-[#12151A]">
            {/* Processed output underneath */}
            <img
              src={item.output.url}
              alt="Compressed output"
              className="block max-h-[60vh] w-full object-contain select-none"
            />
            {/* Original clipped overlay */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            >
              <img
                src={item.previewUrl}
                alt="Original input"
                className="block h-full w-full object-contain select-none"
              />
            </div>
            {/* Split divider line */}
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90"
              style={{ left: `${split}%` }}
            />
            <span className="pointer-events-none absolute left-3 top-3 rounded bg-black/70 px-2 py-0.5 font-mono-num text-[11px] text-white">
              {t.compareOriginal} · {formatBytes(item.file.size)}
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded bg-black/70 px-2 py-0.5 font-mono-num text-[11px] text-[#4ADE80]">
              {t.compareOutput} · {formatBytes(item.output.size)}
            </span>
          </div>

          <div className="flex w-full max-w-md items-center gap-3">
            <span className="text-[12px] text-[#7D8798]">{t.compareOriginal}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={split}
              onChange={(e) => setSplit(Number(e.target.value))}
              aria-label={t.compare}
              className="dp-slider"
            />
            <span className="text-[12px] text-[#98A2B3]">{t.compareOutput}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
