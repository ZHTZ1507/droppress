import {
  Check,
  Code2,
  Columns2,
  Download,
  Eye,
  FileArchive,
  FileText,
  Film,
  FolderArchive,
  HardDrive,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Music,
  Pencil,
  Search,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { copyTextSafely } from '../lib/appLinks';
import { supportsClipboardWrite } from '../lib/browserCompat';
import { formatBytes } from '../lib/format';
import { fmt, type SupportedLocale } from '../lib/i18n';
import { getPowerCopy } from '../lib/powerLocales';
import type { ToolModule } from '../lib/smartRouter';
import { exportVaultAsZip } from '../lib/vaultDb';
import { VAULT_LOCALES } from '../lib/vaultLocales';
import {
  computeVaultStats,
  filterVaultRecords,
  findCounterpartEntry,
  type VaultEntryKind,
  type VaultFilter,
  type VaultRecord,
} from '../lib/vaultModel';
import { previewBatchRename } from '../lib/vaultRename';
import { STUDIO_PRO_LOCALES } from '../lib/studioProLocales';
import { triggerDownload } from '../lib/zipExporter';
import { DiffViewerModal } from './DiffViewerModal';
import { SendToMenu } from './SendToMenu';
import { VaultLightboxModal } from './VaultLightboxModal';

interface VaultDrawerProps {
  isOpen: boolean;
  entries: VaultRecord[];
  locale: SupportedLocale;
  onClose: () => void;
  onRename: (id: string, nextName: string) => Promise<void>;
  onBatchRename?: (updates: { id: string; nextName: string }[]) => Promise<void>;
  onSendTo?: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onNotify: (tone: 'success' | 'info' | 'error', msg: string) => void;
}

function VaultThumbnail({ entry }: { entry: VaultRecord }) {
  const [thumbUrl, setThumbUrl] = useState<string>('');

  useEffect(() => {
    if (entry.kind !== 'image') {
      setThumbUrl('');
      return;
    }
    const url = URL.createObjectURL(entry.blob);
    setThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [entry.blob, entry.kind]);

  if (entry.kind === 'image' && thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt={entry.name}
        className="h-10 w-10 shrink-0 rounded-lg border object-cover"
        style={{ borderColor: 'var(--border-hairline)' }}
      />
    );
  }

  const icons: Record<VaultEntryKind, typeof FileText> = {
    image: ImageIcon,
    video: Film,
    pdf: FileText,
    audio: Music,
    text: FileText,
    code: Code2,
    archive: FileArchive,
  };
  const Icon = icons[entry.kind];

  return (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--accent-text)',
      }}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

export function VaultDrawer({
  isOpen,
  entries,
  locale,
  onClose,
  onRename,
  onBatchRename,
  onSendTo,
  onDelete,
  onClearAll,
  onNotify,
}: VaultDrawerProps) {
  const v = VAULT_LOCALES[locale];
  const sp = STUDIO_PRO_LOCALES[locale];
  const pw = getPowerCopy(locale);
  const [filter, setFilter] = useState<VaultFilter>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<VaultRecord | null>(null);
  const [diffOpen, setDiffOpen] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [renamePattern, setRenamePattern] = useState('asset-{001}');
  const [renamePrefix, setRenamePrefix] = useState('');
  const [renameSuffix, setRenameSuffix] = useState('');
  const [renameSlugify, setRenameSlugify] = useState(true);
  const [renameAppendDate, setRenameAppendDate] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);

  const stats = useMemo(() => computeVaultStats(entries), [entries]);
  const filtered = useMemo(
    () => filterVaultRecords(entries, filter, query),
    [entries, filter, query]
  );

  const renamePreviews = useMemo(
    () =>
      batchOpen
        ? previewBatchRename(filtered, {
            pattern: renamePattern,
            prefix: renamePrefix,
            suffix: renameSuffix,
            slugify: renameSlugify,
            appendDate: renameAppendDate,
          })
        : [],
    [batchOpen, filtered, renameAppendDate, renamePattern, renamePrefix, renameSlugify, renameSuffix]
  );

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      setEditingId(null);
      setBatchOpen(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || previewEntry) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, previewEntry]);

  if (!isOpen) return null;

  const filters: { id: VaultFilter; label: string }[] = [
    { id: 'all', label: v.vaultFilterAll },
    { id: 'enhanced', label: v.vaultFilterEnhanced },
    { id: 'originals', label: v.vaultFilterOriginals },
    { id: 'images', label: v.vaultFilterImages },
    { id: 'videos', label: v.vaultFilterVideos },
    { id: 'pdfs', label: v.vaultFilterPdfs },
  ];

  const storageFillPct = Math.min(100, Math.max(stats.totalBytes > 0 ? 4 : 0, Math.round((stats.totalBytes / (250 * 1024 * 1024)) * 100)));

  const handleBatchZip = async () => {
    const target = filtered.length > 0 ? filtered : entries;
    if (target.length === 0 || zipBusy) return;
    setZipBusy(true);
    try {
      const archive = await exportVaultAsZip(target);
      triggerDownload(archive.url, archive.filename);
      window.setTimeout(() => URL.revokeObjectURL(archive.url), 10000);
      onNotify('success', fmt(v.vaultZipToast, { n: target.length, name: archive.filename }));
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'ZIP failed');
    } finally {
      setZipBusy(false);
    }
  };

  const handleCommitRename = async (id: string) => {
    const next = draftName.trim();
    if (!next) {
      setEditingId(null);
      return;
    }
    await onRename(id, next);
    setEditingId(null);
    onNotify('success', fmt(v.vaultRenamedToast, { name: next }));
  };

  const handleDownloadSingle = (entry: VaultRecord) => {
    const url = URL.createObjectURL(entry.blob);
    triggerDownload(url, entry.name);
    window.setTimeout(() => URL.revokeObjectURL(url), 8000);
  };

  const handleCopyOrShare = async (entry: VaultRecord) => {
    try {
      const nav = navigator as Navigator & {
        share?: (data: { title?: string; files?: File[]; text?: string }) => Promise<void>;
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (typeof nav.share === 'function') {
        const shareFile = new File([entry.blob], entry.name, { type: entry.mimeType });
        if (!nav.canShare || nav.canShare({ files: [shareFile] })) {
          await nav.share({ title: entry.name, files: [shareFile] });
          onNotify('success', fmt(sp.vaultSharedToast, { name: entry.name }));
          return;
        }
      }
      if (entry.kind === 'text' || entry.kind === 'code') {
        const text = await entry.blob.text();
        await copyTextSafely(text);
      } else if (entry.kind === 'image' && supportsClipboardWrite()) {
        await navigator.clipboard.write([new ClipboardItem({ [entry.mimeType]: entry.blob })]);
      } else {
        await copyTextSafely(`${entry.name} (${formatBytes(entry.size)})`);
      }
      onNotify('success', fmt(sp.vaultCopiedToast, { name: entry.name }));
    } catch {
      handleDownloadSingle(entry);
    }
  };

  const counterpart = previewEntry ? findCounterpartEntry(previewEntry, entries) : null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-drawer-title"
        onClick={onClose}
      >
        <section
          onClick={(e) => e.stopPropagation()}
          className={`dp-popover dp-drawer-enter dp-h-viewport flex h-screen flex-col border-l shadow-2xl transition-[width] duration-200 ${
            expanded ? 'w-screen' : 'w-full max-w-[540px]'
          }`}
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {/* Header */}
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="min-w-0">
              <h2
                id="vault-drawer-title"
                className="truncate font-display text-[16px] font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {v.vaultTitle}
              </h2>
              <p className="truncate text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                {v.vaultSub}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="dp-surface-btn hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium sm:inline-flex"
              >
                {expanded ? (
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {expanded ? v.vaultCollapseDrawer : v.vaultExpandFull}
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

          {/* Storage Meter & Bulk Actions */}
          <div
            className="shrink-0 space-y-2.5 border-b px-4 py-3 sm:px-5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex items-center gap-1.5 font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                <HardDrive className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                <span>{fmt(v.vaultStorageBar, { size: formatBytes(stats.totalBytes) })}</span>
              </div>
              {stats.totalSavedBytes > 0 && (
                <span className="font-mono-num font-semibold text-[#4ADE80]">
                  {fmt(v.vaultSavedTotal, { saved: formatBytes(stats.totalSavedBytes) })}
                </span>
              )}
            </div>

            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--border-hairline)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${storageFillPct}%`,
                  background: 'linear-gradient(90deg, var(--accent), #22C55E)',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="relative min-w-[180px] flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-60"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={v.vaultSearchPh}
                  aria-label={v.vaultSearchPh}
                  className="h-8 w-full rounded-lg border pl-8 pr-3 text-[12px] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                {onBatchRename && (
                  <button
                    type="button"
                    data-testid="vault-batch-rename-toggle"
                    disabled={filtered.length === 0}
                    onClick={() => setBatchOpen((prev) => !prev)}
                    className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11.5px] font-medium disabled:opacity-40 ${
                      batchOpen ? 'dp-accent-soft-row' : 'dp-surface-btn'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {pw.batchRenameBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDiffOpen(true)}
                  className="dp-surface-btn inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11.5px] font-medium"
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {sp.vaultCompareDiff}
                </button>
                <button
                  type="button"
                  disabled={entries.length === 0 || zipBusy}
                  onClick={() => void handleBatchZip()}
                  className="dp-accent-btn inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[11.5px] font-semibold disabled:opacity-40"
                >
                  <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
                  {v.vaultDownloadZip}
                </button>

                {!confirmClear ? (
                  <button
                    type="button"
                    disabled={entries.length === 0}
                    onClick={() => setConfirmClear(true)}
                    className="dp-surface-btn inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-[11.5px] font-medium text-[#F87171] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {v.vaultClearAll}
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        void onClearAll().then(() => {
                          setConfirmClear(false);
                          onNotify('info', v.vaultClearedToast);
                        });
                      }}
                      className="inline-flex h-8 items-center whitespace-nowrap rounded-lg bg-[#EF4444] px-2.5 text-[11.5px] font-semibold text-white"
                    >
                      {fmt(v.vaultConfirmClear, { n: stats.totalCount })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="dp-surface-btn inline-flex h-8 items-center rounded-lg border px-2 text-[11.5px]"
                    >
                      {v.vaultCancel}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {batchOpen && onBatchRename && filtered.length > 0 && (
              <div
                data-testid="vault-batch-rename-panel"
                className="space-y-2 rounded-xl border p-3"
                style={{
                  borderColor: 'var(--accent-border)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {pw.batchRenameTitle}
                  </span>
                  <button
                    type="button"
                    data-testid="vault-batch-rename-apply"
                    disabled={batchBusy || renamePreviews.length === 0}
                    onClick={async () => {
                      if (!onBatchRename || renamePreviews.length === 0 || batchBusy) return;
                      setBatchBusy(true);
                      try {
                        await onBatchRename(
                          renamePreviews.map((pItem) => ({ id: pItem.id, nextName: pItem.nextName }))
                        );
                        setBatchOpen(false);
                        onNotify('success', `Renamed ${renamePreviews.length} files in My Vault.`);
                      } finally {
                        setBatchBusy(false);
                      }
                    }}
                    className="dp-accent-btn inline-flex h-7 items-center rounded-lg px-2.5 text-[11px] font-semibold disabled:opacity-45"
                  >
                    {pw.applyRename} ({renamePreviews.length})
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="space-y-0.5 text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                    <span>{pw.patternLabel}</span>
                    <input
                      type="text"
                      data-testid="batch-rename-pattern"
                      value={renamePattern}
                      onChange={(e) => setRenamePattern(e.target.value)}
                      placeholder="asset-{001}"
                      className="font-mono-num h-7 w-full rounded border px-2 text-[11.5px]"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </label>
                  <label className="space-y-0.5 text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                    <span>{pw.prefixLabel}</span>
                    <input
                      type="text"
                      value={renamePrefix}
                      onChange={(e) => setRenamePrefix(e.target.value)}
                      placeholder="web-"
                      className="font-mono-num h-7 w-full rounded border px-2 text-[11.5px]"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </label>
                  <label className="space-y-0.5 text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                    <span>{pw.suffixLabel}</span>
                    <input
                      type="text"
                      value={renameSuffix}
                      onChange={(e) => setRenameSuffix(e.target.value)}
                      placeholder="-final"
                      className="font-mono-num h-7 w-full rounded border px-2 text-[11.5px]"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={renameSlugify}
                      onChange={(e) => setRenameSlugify(e.target.checked)}
                    />
                    <span>{pw.slugifyLabel}</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={renameAppendDate}
                      onChange={(e) => setRenameAppendDate(e.target.checked)}
                    />
                    <span>{pw.appendDateLabel}</span>
                  </label>
                </div>

                <div
                  className="space-y-0.5 rounded-lg border px-2.5 py-1.5 font-mono-num text-[10.5px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-secondary)' }}>
                    {pw.previewLabel}
                  </div>
                  {renamePreviews.slice(0, 2).map((item) => (
                    <div key={item.id} className="truncate">
                      <span>{item.oldName}</span>
                      <span className="mx-1.5">→</span>
                      <span className="text-[#4ADE80]">{item.nextName}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1">
              {filters.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`h-7 whitespace-nowrap rounded-md px-2.5 text-[11.5px] font-medium transition-colors ${
                      active ? 'dp-accent-soft-row' : 'dp-hover-row'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* File List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {filtered.length === 0 ? (
              <div
                className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed px-6 text-center"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <HardDrive className="mb-3 h-7 w-7 opacity-60" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                <p className="font-display text-[14.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {v.vaultEmptyTitle}
                </p>
                <p className="mt-1 max-w-xs text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  {v.vaultEmptySub}
                </p>
              </div>
            ) : (
              <div className={`grid gap-2 ${expanded ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                {filtered.map((entry) => {
                  const isEditing = editingId === entry.id;
                  const timeStr = new Date(entry.createdAt).toLocaleTimeString(locale, {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border p-2.5 transition-colors hover:border-[var(--border-strong)]"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewEntry(entry)}
                          aria-label={`${v.vaultPreview} ${entry.name}`}
                          className="shrink-0 focus-visible:outline-2"
                        >
                          <VaultThumbnail entry={entry} />
                        </button>

                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleCommitRename(entry.id);
                              }}
                              className="flex items-center gap-1"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={draftName}
                                onChange={(e) => setDraftName(e.target.value)}
                                aria-label={v.vaultRename}
                                className="h-7 min-w-0 flex-1 rounded border px-2 text-[12px] focus:outline-none"
                                style={{
                                  borderColor: 'var(--accent-border)',
                                  backgroundColor: 'var(--bg-canvas)',
                                  color: 'var(--text-primary)',
                                }}
                              />
                              <button
                                type="submit"
                                aria-label={v.vaultSaveName}
                                className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#22C55E] text-[#052E16]"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPreviewEntry(entry)}
                              className="block max-w-full truncate text-left text-[13px] font-medium hover:underline"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {entry.name}
                            </button>
                          )}

                          <div
                            className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono-num text-[11px]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <span
                              style={{
                                color: entry.role === 'enhanced' ? '#4ADE80' : 'var(--accent-text)',
                                fontWeight: 600,
                              }}
                            >
                              {entry.role === 'enhanced' ? v.vaultBadgeEnhanced : v.vaultBadgeOriginal}
                            </span>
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
                            <span className="truncate">{entry.toolUsed}</span>
                            <span aria-hidden="true">·</span>
                            <span>{timeStr}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {onSendTo && (
                          <SendToMenu
                            file={entry.blob}
                            filename={entry.name}
                            mimeType={entry.mimeType}
                            locale={locale}
                            compact
                            onSendTo={(targetTool, payloadFile, action) => {
                              onClose();
                              onSendTo(targetTool, payloadFile, action);
                            }}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewEntry(entry)}
                          aria-label={`${v.vaultPreview} ${entry.name}`}
                          className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(entry.id);
                            setDraftName(entry.name);
                          }}
                          aria-label={`${v.vaultRename} ${entry.name}`}
                          className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyOrShare(entry)}
                          aria-label={`${sp.vaultCopyShare} ${entry.name}`}
                          title={sp.vaultCopyShare}
                          className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg"
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(entry)}
                          aria-label={`${v.vaultDownload} ${entry.name}`}
                          className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void onDelete(entry.id).then(() => {
                              onNotify('info', fmt(v.vaultDeletedToast, { name: entry.name }));
                            });
                          }}
                          aria-label={`${v.vaultDelete} ${entry.name}`}
                          className="dp-hover-row inline-flex h-8 w-8 items-center justify-center rounded-lg hover:text-[#F87171]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <VaultLightboxModal
        entry={previewEntry}
        counterpart={counterpart}
        locale={locale}
        onSendTo={
          onSendTo
            ? (targetTool, payloadFile, action) => {
                setPreviewEntry(null);
                onClose();
                onSendTo(targetTool, payloadFile, action);
              }
            : undefined
        }
        onClose={() => setPreviewEntry(null)}
      />

      <DiffViewerModal
        isOpen={diffOpen}
        entries={entries}
        locale={locale}
        onClose={() => setDiffOpen(false)}
      />
    </>
  );
}
