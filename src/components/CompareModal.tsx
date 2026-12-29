import { Columns2, Download, Search, X } from 'lucide-react';
import { useState, type PointerEvent, type TouchEvent } from 'react';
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
  const [mode, setMode] = useState<'split' | 'loupe'>('split');
  const [loupeZoom, setLoupeZoom] = useState<250 | 400>(250);
  const [loupe, setLoupe] = useState<{ x: number; y: number; visible: boolean }>({
    x: 50,
    y: 50,
    visible: false,
  });

  if (!item || !item.output) return null;
  const savings = computeSavings(item.file.size, item.output.size);

  const updateCoords = (el: HTMLDivElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    if (mode === 'split') {
      setSplit(Math.round(x * 10) / 10);
    } else {
      setLoupe({ x, y, visible: true });
    }
  };

  const updateLoupe = (e: PointerEvent<HTMLDivElement>) => {
    updateCoords(e.currentTarget, e.clientX, e.clientY);
  };

  const handleTouch = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 0) return;
    updateCoords(e.currentTarget, e.touches[0].clientX, e.touches[0].clientY);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#101318]/95 shadow-[0_24px_80px_-16px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h2
              id="compare-title"
              className="truncate font-display text-[16px] font-semibold text-[#F5F7FA]"
            >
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
            {/* Split / 2.5× Loupe Mode Toggle */}
            <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#090B0F] p-0.5">
              <button
                type="button"
                onClick={() => setMode('split')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-medium transition-colors ${
                  mode === 'split'
                    ? 'bg-[#1A202B] text-[#F5F7FA]'
                    : 'text-[#7D8798] hover:text-[#CBD2DC]'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t.compareSplit}
              </button>
              <button
                type="button"
                onClick={() => setMode('loupe')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-medium transition-colors ${
                  mode === 'loupe'
                    ? 'bg-[#1A202B] text-[#F5F7FA]'
                    : 'text-[#7D8798] hover:text-[#CBD2DC]'
                }`}
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                {t.compareLoupe}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onDownload(item)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#4F92FF]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.saveOutput}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.dismissMessage}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#7D8798] transition-colors hover:bg-white/[0.08] hover:text-[#F5F7FA]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden bg-[#080A0D] p-4 sm:p-6">
          <div
            onPointerMove={mode === 'loupe' ? updateLoupe : (e) => e.buttons === 1 && updateLoupe(e)}
            onPointerDown={mode === 'split' ? updateLoupe : undefined}
            onPointerEnter={mode === 'loupe' ? updateLoupe : undefined}
            onPointerLeave={
              mode === 'loupe' ? () => setLoupe((l) => ({ ...l, visible: false })) : undefined
            }
            onTouchStart={handleTouch}
            onTouchMove={handleTouch}
            onTouchEnd={mode === 'loupe' ? () => setLoupe((l) => ({ ...l, visible: false })) : undefined}
            className={`relative flex max-h-[60vh] w-full max-w-3xl touch-none select-none items-center justify-center overflow-hidden rounded-xl border border-white/[0.1] bg-[#101318] ${
              mode === 'loupe' ? 'cursor-crosshair' : 'cursor-ew-resize'
            }`}
          >
            {/* Processed output underneath */}
            <img
              src={item.output.url}
              alt="Compressed output"
              className="block max-h-[60vh] w-full object-contain select-none"
            />

            {mode === 'split' ? (
              <>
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
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90 shadow-[0_0_12px_rgba(255,255,255,0.65)]"
                  style={{ left: `${split}%` }}
                />
              </>
            ) : (
              loupe.visible && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-40 w-40 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-[#60A5FA] shadow-[0_12px_36px_rgba(0,0,0,0.85)]"
                  style={{
                    left: `${loupe.x}%`,
                    top: `${loupe.y}%`,
                    backgroundImage: `url("${item.output.url}")`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: `${loupeZoom}%`,
                    backgroundPosition: `${loupe.x}% ${loupe.y}%`,
                  }}
                >
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-black/75 px-1.5 py-0.5 font-mono-num text-[9.5px] font-semibold text-[#93C5FD]">
                    {loupeZoom === 400 ? '4×' : '2.5×'}
                  </span>
                </div>
              )
            )}

            <span className="pointer-events-none absolute left-3 top-3 rounded-md border border-white/[0.1] bg-black/70 px-2 py-0.5 font-mono-num text-[11px] text-white backdrop-blur-sm">
              {t.compareOriginal} · {formatBytes(item.file.size)}
            </span>
            <span className="pointer-events-none absolute right-3 top-3 rounded-md border border-[#22C55E]/25 bg-black/70 px-2 py-0.5 font-mono-num text-[11px] text-[#4ADE80] backdrop-blur-sm">
              {t.compareOutput} · {formatBytes(item.output.size)}
            </span>
          </div>

          {mode === 'split' ? (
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
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <p className="text-[12px] text-[#8C96A6]">{t.compareLoupeHint}</p>
              <div className="flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#090B0F] p-0.5">
                <button
                  type="button"
                  onClick={() => setLoupeZoom(250)}
                  className={`h-6 rounded px-2 font-mono-num text-[11px] font-medium ${
                    loupeZoom === 250 ? 'bg-[#1D2430] text-[#93C5FD]' : 'text-[#7D8798]'
                  }`}
                >
                  2.5×
                </button>
                <button
                  type="button"
                  onClick={() => setLoupeZoom(400)}
                  className={`h-6 rounded px-2 font-mono-num text-[11px] font-medium ${
                    loupeZoom === 400 ? 'bg-[#1D2430] text-[#93C5FD]' : 'text-[#7D8798]'
                  }`}
                >
                  4×
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
