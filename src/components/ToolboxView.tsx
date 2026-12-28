import {
  Download,
  ExternalLink,
  Layers,
  Lock,
  Pin,
  PinOff,
  Plus,
  Rocket,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { fmt, type Translations } from '../lib/i18n';
import {
  BUILTIN_TOOLS,
  FREE_PIN_LIMIT,
  TOOLBOX_CATEGORIES,
  filterToolboxItems,
  getFaviconUrl,
  getHostname,
  loadToolboxState,
  sanitizeToolUrl,
  saveToolboxState,
  validateImportedToolbox,
  type ToolboxCategoryId,
  type ToolboxFilter,
  type ToolboxItem,
  type ToolboxStorageState,
  type WorkspaceStack,
} from '../lib/toolboxData';

interface ToolboxViewProps {
  isPro: boolean;
  t: Translations;
  onOpenProModal: () => void;
  onNotify: (tone: 'info' | 'success' | 'error', message: string) => void;
}

function ToolFavicon({ item, size = 'md' }: { item: ToolboxItem; size?: 'sm' | 'md' }) {
  const [failed, setFailed] = useState(false);
  const faviconUrl = getFaviconUrl(item.url);
  const boxCls = size === 'sm' ? 'h-5 w-5 rounded-md text-[10px]' : 'h-9 w-9 rounded-xl text-[13px]';
  const imgCls = size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5';
  const monogram = item.name.slice(0, 1).toUpperCase();

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden border border-white/[0.1] bg-[#0B0E13] font-display font-bold ${boxCls}`}
      style={{ color: item.accent }}
    >
      {faviconUrl && !failed ? (
        <img
          src={faviconUrl}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className={`${imgCls} object-contain`}
        />
      ) : (
        monogram
      )}
    </span>
  );
}

export function ToolboxView({ isPro, t, onOpenProModal, onNotify }: ToolboxViewProps) {
  const [state, setState] = useState<ToolboxStorageState>(() => loadToolboxState());
  const [category, setCategory] = useState<ToolboxFilter>('all');
  const [query, setQuery] = useState('');
  const [lastLaunched, setLastLaunched] = useState<ToolboxItem[] | null>(null);

  // Add Custom Tool modal state
  const [showAddTool, setShowAddTool] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customTags, setCustomTags] = useState('');
  const [customCat, setCustomCat] = useState<ToolboxCategoryId>('files');
  const [customErr, setCustomErr] = useState<string | null>(null);

  // Create Stack modal state
  const [showAddStack, setShowAddStack] = useState(false);
  const [stackName, setStackName] = useState('');
  const [stackPickIds, setStackPickIds] = useState<string[]>(['canva', 'capcut']);

  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveToolboxState(state);
  }, [state]);

  const allTools = useMemo(
    () => [...state.customTools, ...BUILTIN_TOOLS],
    [state.customTools]
  );

  const toolMap = useMemo(() => {
    const map = new Map<string, ToolboxItem>();
    for (const item of allTools) map.set(item.id, item);
    return map;
  }, [allTools]);

  const pinnedTools = useMemo(
    () =>
      state.pinnedIds
        .map((id) => toolMap.get(id))
        .filter((item): item is ToolboxItem => Boolean(item)),
    [state.pinnedIds, toolMap]
  );

  const filteredTools = useMemo(
    () => filterToolboxItems(allTools, category, query),
    [allTools, category, query]
  );

  const catLabels: Record<ToolboxFilter, string> = {
    all: t.toolboxAllTab,
    files: t.toolboxCatFiles,
    design: t.toolboxCatDesign,
    docs: t.toolboxCatDocs,
    ai: t.toolboxCatAi,
    ops: t.toolboxCatOps,
    directories: t.toolboxCatDirectories,
  };

  const handleTogglePin = (id: string) => {
    const isPinned = state.pinnedIds.includes(id);
    if (isPinned) {
      setState((prev) => ({
        ...prev,
        pinnedIds: prev.pinnedIds.filter((itemId) => itemId !== id),
      }));
      return;
    }
    if (!isPro && state.pinnedIds.length >= FREE_PIN_LIMIT) {
      onNotify('info', t.toolboxPinLimitToast);
      onOpenProModal();
      return;
    }
    setState((prev) => ({ ...prev, pinnedIds: [...prev.pinnedIds, id] }));
  };

  const handleRemoveCustomTool = (id: string) => {
    setState((prev) => ({
      ...prev,
      customTools: prev.customTools.filter((item) => item.id !== id),
      pinnedIds: prev.pinnedIds.filter((itemId) => itemId !== id),
      stacks: prev.stacks.map((s) => ({
        ...s,
        toolIds: s.toolIds.filter((tid) => tid !== id),
      })),
    }));
  };

  const handleLaunchStack = (stack: WorkspaceStack) => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    const items = stack.toolIds
      .map((id) => toolMap.get(id))
      .filter((item): item is ToolboxItem => Boolean(item));
    if (items.length === 0) return;

    // Trigger anchor clicks instead of window.open so iframe sandboxes stay compliant
    for (const tool of items) {
      const a = document.createElement('a');
      a.href = tool.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
    setLastLaunched(items);
    onNotify('success', fmt(t.toolboxLaunchedToast, { name: stack.name, n: items.length }));
  };

  const handleDeleteStack = (id: string) => {
    setState((prev) => ({
      ...prev,
      stacks: prev.stacks.filter((s) => s.id !== id),
    }));
  };

  const handleAddCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCustomErr(null);
    const safeUrl = sanitizeToolUrl(customUrl);
    if (!customName.trim() || !safeUrl) {
      setCustomErr(t.toolboxInvalidUrl);
      return;
    }
    const created: ToolboxItem = {
      id: `custom-${Date.now().toString(36)}`,
      name: customName.trim().slice(0, 60),
      url: safeUrl,
      category: customCat,
      description: customDesc.trim().slice(0, 180) || getHostname(safeUrl),
      tags: customTags
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 6),
      accent: '#60A5FA',
      isCustom: true,
    };
    setState((prev) => ({
      ...prev,
      customTools: [created, ...prev.customTools],
      pinnedIds: prev.pinnedIds.includes(created.id)
        ? prev.pinnedIds
        : [created.id, ...prev.pinnedIds],
    }));
    setCustomName('');
    setCustomUrl('');
    setCustomDesc('');
    setCustomTags('');
    setShowAddTool(false);
    onNotify('success', fmt(t.toolboxCustomAddedToast, { name: created.name }));
  };

  const handleAddStackSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!stackName.trim() || stackPickIds.length === 0) return;
    const created: WorkspaceStack = {
      id: `stack-${Date.now().toString(36)}`,
      name: stackName.trim().slice(0, 50),
      toolIds: stackPickIds,
      isBuiltIn: false,
    };
    setState((prev) => ({ ...prev, stacks: [created, ...prev.stacks] }));
    setStackName('');
    setShowAddStack(false);
    onNotify('success', fmt(t.toolboxStackSavedToast, { name: created.name }));
  };

  const handleExportJson = () => {
    if (!isPro) {
      onOpenProModal();
      return;
    }
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'droppress-toolbox-backup.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    onNotify('success', t.toolboxExportedToast);
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const imported = validateImportedToolbox(text);
      setState(imported);
      onNotify(
        'success',
        fmt(t.toolboxImportedToast, {
          tools: imported.customTools.length,
          stacks: imported.stacks.length,
        })
      );
    } catch {
      onNotify('error', t.toolboxImportFailed);
    }
  };

  const previewUrl = sanitizeToolUrl(customUrl);

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8">
      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void handleImportFile(picked);
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Header + Pro Actions */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#F5F7FA]">
              {t.toolboxTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#98A2B3]">{t.toolboxSub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (isPro ? setShowAddTool(true) : onOpenProModal())}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#4F92FF]"
            >
              {isPro ? (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3 w-3" aria-hidden="true" />
              )}
              {t.toolboxAddCustom}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.11] bg-white/[0.03] px-2.5 text-[12px] font-medium text-[#CBD2DC] transition-colors hover:bg-white/[0.07] hover:text-[#F5F7FA]"
            >
              {!isPro && <Lock className="h-3 w-3 text-[#60A5FA]" aria-hidden="true" />}
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.toolboxExportJson}
            </button>
            <button
              type="button"
              onClick={() => (isPro ? importRef.current?.click() : onOpenProModal())}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.11] bg-white/[0.03] px-2.5 text-[12px] font-medium text-[#CBD2DC] transition-colors hover:bg-white/[0.07] hover:text-[#F5F7FA]"
            >
              {!isPro && <Lock className="h-3 w-3 text-[#60A5FA]" aria-hidden="true" />}
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {t.toolboxImportJson}
            </button>
          </div>
        </div>

        {/* Quick-Launch Pinned Dock */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0E1218]/90 p-4 backdrop-blur-xl">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#CBD2DC]">
              <Pin className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              <span>{t.toolboxPinnedHeading}</span>
            </div>
            {!isPro && (
              <span className="font-mono-num text-[11px] text-[#7D8798]">
                {fmt(t.toolboxPinLimitFree, { n: pinnedTools.length })}
              </span>
            )}
          </div>

          {pinnedTools.length === 0 ? (
            <p className="text-[12.5px] text-[#7D8798]">{t.toolboxNoPins}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pinnedTools.map((tool) => (
                <div
                  key={tool.id}
                  className="group flex items-center gap-1 rounded-xl border border-white/[0.09] bg-[#141922] pl-2 pr-1 transition-colors hover:border-[#3B82F6]/40"
                >
                  <a
                    href={tool.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-8 items-center gap-2 pr-1 text-[12.5px] font-medium text-[#EEF0F4] hover:text-white"
                  >
                    <ToolFavicon item={tool} size="sm" />
                    <span>{tool.name}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleTogglePin(tool.id)}
                    aria-label={`${t.toolboxUnpinAction}: ${tool.name}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#667085] hover:bg-white/[0.08] hover:text-[#F87171]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Workspace Stacks Row */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#CBD2DC]">
              <Layers className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              <span>{t.toolboxStacksHeading}</span>
            </div>
            <button
              type="button"
              onClick={() => (isPro ? setShowAddStack(true) : onOpenProModal())}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 text-[11.5px] font-medium text-[#93C5FD] transition-colors hover:bg-white/[0.07]"
            >
              {isPro ? (
                <Plus className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Lock className="h-3 w-3" aria-hidden="true" />
              )}
              {t.toolboxNewStack}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {state.stacks.map((stack) => {
              const stackTools = stack.toolIds
                .map((id) => toolMap.get(id))
                .filter((item): item is ToolboxItem => Boolean(item));
              return (
                <div
                  key={stack.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#10141B] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[13px] font-semibold text-[#F5F7FA]">
                        {stack.name}
                      </p>
                      {!stack.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => handleDeleteStack(stack.id)}
                          aria-label={`Delete ${stack.name}`}
                          className="text-[#667085] hover:text-[#F87171]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {stackTools.map((st) => (
                        <span
                          key={st.id}
                          className="inline-flex items-center gap-1 rounded-md border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[11px] text-[#98A2B3]"
                        >
                          {st.name.split(' ')[0]}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLaunchStack(stack)}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-3 text-[12px] font-semibold text-[#93C5FD] transition-colors hover:bg-[#3B82F6]/25 hover:text-white"
                  >
                    {isPro ? (
                      <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3" aria-hidden="true" />
                    )}
                    {t.toolboxLaunchStack}
                  </button>
                </div>
              );
            })}
          </div>

          {lastLaunched && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/[0.06] px-3.5 py-2 text-[12px] text-[#CBD2DC]">
              <span>{t.toolboxPopupHint}</span>
              {lastLaunched.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2 py-0.5 font-medium text-[#93C5FD] hover:bg-white/[0.14]"
                >
                  {item.name}
                  <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                </a>
              ))}
              <button
                type="button"
                onClick={() => setLastLaunched(null)}
                aria-label={t.dismissMessage}
                className="ml-auto text-[#7D8798] hover:text-[#F5F7FA]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>

        {/* Search + Category Tabs */}
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.toolboxSearchPlaceholder}
              aria-label={t.toolboxSearchPlaceholder}
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#0E1218] pl-10 pr-9 text-[13.5px] text-[#F5F7FA] placeholder-[#667085] focus:border-[#3B82F6] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t.clear}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#7D8798] hover:text-[#EEF0F4]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(['all', ...TOOLBOX_CATEGORIES] as ToolboxFilter[]).map((tab) => {
              const active = category === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCategory(tab)}
                  className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-3 text-[12px] font-medium transition-colors ${
                    active
                      ? 'border border-[#3B82F6]/40 bg-[#3B82F6]/16 text-[#F5F7FA]'
                      : 'border border-white/[0.07] bg-white/[0.02] text-[#8C96A6] hover:bg-white/[0.06] hover:text-[#CBD2DC]'
                  }`}
                >
                  {catLabels[tab]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Directory Grid */}
        {filteredTools.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] px-6 py-14 text-center text-[13px] text-[#7D8798]">
            {t.toolboxEmptySearch}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 pb-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTools.map((tool) => {
              const isPinned = state.pinnedIds.includes(tool.id);
              return (
                <article
                  key={tool.id}
                  className="group flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#10141B]/90 p-4 transition-all hover:border-white/[0.18] hover:bg-[#141922]"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ToolFavicon item={tool} />
                        <div className="min-w-0">
                          <h2 className="truncate text-[14px] font-semibold text-[#F5F7FA]">
                            {tool.name}
                          </h2>
                          <p className="truncate font-mono-num text-[11px] text-[#6E7A8D]">
                            {getHostname(tool.url)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(tool.id)}
                          aria-label={`${isPinned ? t.toolboxUnpinAction : t.toolboxPinAction}: ${tool.name}`}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                            isPinned
                              ? 'border-[#3B82F6]/40 bg-[#3B82F6]/16 text-[#60A5FA]'
                              : 'border-transparent text-[#667085] hover:bg-white/[0.07] hover:text-[#CBD2DC]'
                          }`}
                        >
                          {isPinned ? (
                            <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        {tool.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomTool(tool.id)}
                            aria-label={`Remove ${tool.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#667085] hover:bg-white/[0.07] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="line-clamp-2 text-[12.5px] leading-relaxed text-[#98A2B3]">
                      {tool.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                    <div className="flex min-w-0 flex-wrap gap-1">
                      {tool.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[10.5px] text-[#7D8798]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <a
                      href={tool.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-[11.5px] font-medium text-[#EEF0F4] transition-colors hover:border-[#3B82F6]/50 hover:bg-[#3B82F6]/18 hover:text-white"
                    >
                      {t.toolboxOpenTool}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Custom Tool Modal (Pro) */}
      {showAddTool && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAddTool(false)}
        >
          <form
            onSubmit={handleAddCustomSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.12] bg-[#10141B] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#F5F7FA]">
                {t.toolboxAddCustom}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddTool(false)}
                aria-label={t.dismissMessage}
                className="text-[#7D8798] hover:text-[#F5F7FA]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {previewUrl && (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B0E13] px-3 py-2 text-[12px] text-[#98A2B3]">
                <ToolFavicon
                  item={{
                    id: 'preview',
                    name: customName || 'T',
                    url: previewUrl,
                    category: customCat,
                    description: '',
                    tags: [],
                    accent: '#60A5FA',
                  }}
                  size="sm"
                />
                <span className="truncate font-mono-num">{getHostname(previewUrl)}</span>
              </div>
            )}

            <div className="space-y-3">
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t.toolboxCustomName}
                className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#0B0E13] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
              />
              <input
                type="text"
                required
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setCustomErr(null);
                }}
                placeholder={t.toolboxCustomUrl}
                className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#0B0E13] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
              />
              <input
                type="text"
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder={t.toolboxCustomDesc}
                className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#0B0E13] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label={t.toolboxCustomCategory}
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value as ToolboxCategoryId)}
                  className="h-9 rounded-lg border border-white/[0.12] bg-[#0B0E13] px-2.5 text-[12.5px] text-[#EEF0F4] focus:border-[#3B82F6] focus:outline-none"
                >
                  {TOOLBOX_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {catLabels[c]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={customTags}
                  onChange={(e) => setCustomTags(e.target.value)}
                  placeholder={t.toolboxCustomTags}
                  className="h-9 rounded-lg border border-white/[0.12] bg-[#0B0E13] px-3 text-[12.5px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>
              {customErr && <p className="text-[12px] text-[#F87171]">{customErr}</p>}
            </div>

            <button
              type="submit"
              className="h-10 w-full rounded-xl bg-[#3B82F6] text-[13px] font-semibold text-white hover:bg-[#4F92FF]"
            >
              {t.toolboxSaveTool}
            </button>
          </form>
        </div>
      )}

      {/* New Workspace Stack Modal (Pro) */}
      {showAddStack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAddStack(false)}
        >
          <form
            onSubmit={handleAddStackSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.12] bg-[#10141B] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#F5F7FA]">
                {t.toolboxNewStack}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddStack(false)}
                aria-label={t.dismissMessage}
                className="text-[#7D8798] hover:text-[#F5F7FA]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <input
              type="text"
              required
              value={stackName}
              onChange={(e) => setStackName(e.target.value)}
              placeholder={t.toolboxStackName}
              className="h-9 w-full rounded-lg border border-white/[0.12] bg-[#0B0E13] px-3 text-[13px] text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
            />

            <div className="space-y-1.5">
              <p className="text-[12px] text-[#98A2B3]">{t.toolboxStackPick}</p>
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#0B0E13] p-2">
                {allTools.map((tool) => {
                  const checked = stackPickIds.includes(tool.id);
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() =>
                        setStackPickIds((prev) =>
                          prev.includes(tool.id)
                            ? prev.filter((id) => id !== tool.id)
                            : [...prev, tool.id]
                        )
                      }
                      className={`truncate rounded-lg border px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                        checked
                          ? 'border-[#3B82F6]/50 bg-[#3B82F6]/18 text-[#EEF0F4]'
                          : 'border-white/[0.06] text-[#8C96A6] hover:bg-white/[0.04]'
                      }`}
                    >
                      {tool.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!stackName.trim() || stackPickIds.length === 0}
              className="h-10 w-full rounded-xl bg-[#3B82F6] text-[13px] font-semibold text-white hover:bg-[#4F92FF] disabled:opacity-45"
            >
              {t.toolboxSaveStack}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
