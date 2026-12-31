import {
  Bot,
  Box,
  Calculator,
  CheckSquare,
  Code2,
  CornerDownLeft,
  Crown,
  FileText,
  Film,
  FolderOpen,
  Grid,
  Image as ImageIcon,
  KanbanSquare,
  Keyboard,
  Layers,
  Mic,
  Palette,
  PenTool,
  Plane,
  Play,
  Search,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  StickyNote,
  Volume2,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getPresetDisplay, type SupportedLocale, type Translations } from '../lib/i18n';
import { IS_PUBLIC_BETA } from '../lib/licenseConfig';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { getPowerCopy } from '../lib/powerLocales';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { STUDIO_TRANSLATIONS, getLocalizedThemeDisplay } from '../lib/studioI18n';
import { THEMES, type ThemeId } from '../lib/themes';
import type { Preset } from '../lib/types';
import { UX_LOCALES } from '../lib/uxLocales';
import type { ToolModule } from './Sidebar';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  desc?: string;
  icon: typeof ImageIcon;
  badge?: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  isMac: boolean;
  isPro: boolean;
  themeId: ThemeId;
  locale: SupportedLocale;
  presets: Preset[];
  t: Translations;
  onClose: () => void;
  onSelectTheme: (id: ThemeId) => void;
  onSelectTool: (tool: ToolModule) => void;
  onSelectPreset: (preset: Preset) => void;
  onOpenPicker: () => void;
  onOpenTour: () => void;
  onToggleStripExif: () => void;
  onOpenPresets: () => void;
  onOpenShortcuts: () => void;
  onOpenProModal: () => void;
  onOpenPrivacy?: () => void;
  onToggleScratchpad?: () => void;
  onToggleAirplaneMode?: () => void;
  onToggleSound?: () => void;
  airplaneMode?: boolean;
  soundEnabled?: boolean;
}

export function CommandPalette({
  isOpen,
  isMac,
  isPro,
  themeId,
  locale,
  presets,
  t,
  onClose,
  onSelectTheme,
  onSelectTool,
  onSelectPreset,
  onOpenPicker,
  onOpenTour,
  onToggleStripExif,
  onOpenPresets,
  onOpenShortcuts,
  onOpenProModal,
  onOpenPrivacy,
  onToggleScratchpad,
  onToggleAirplaneMode,
  onToggleSound,
  airplaneMode = false,
  soundEnabled = false,
}: CommandPaletteProps) {
  const s = STUDIO_TRANSLATIONS[locale];
  const pw = getPowerCopy(locale);
  const aiCopy = AI_HUB_LOCALES[locale];
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      const id = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [isOpen]);

  const commands = useMemo<CommandItem[]>(() => {
    const modes: CommandItem[] = [
      { id: 'mode-media', group: t.cmdGroupModes, label: t.navMedia, icon: ImageIcon, action: () => onSelectTool('media') },
      { id: 'mode-photo', group: t.cmdGroupModes, label: t.navPhoto, icon: Layers, action: () => onSelectTool('photo') },
      { id: 'mode-video', group: t.cmdGroupModes, label: t.navVideo, icon: Film, action: () => onSelectTool('video') },
      { id: 'mode-design', group: t.cmdGroupModes, label: t.navDesign, icon: PenTool, action: () => onSelectTool('design') },
      { id: 'mode-studio3d', group: t.cmdGroupModes, label: STUDIO3D_LOCALES[locale].navTitle, desc: STUDIO3D_LOCALES[locale].allToolsDesc, icon: Box, action: () => onSelectTool('studio3d') },
      { id: 'mode-ai-studio', group: t.cmdGroupModes, label: aiCopy.navTitle, desc: aiCopy.allToolsDesc, icon: Bot, action: () => onSelectTool('ai-studio') },
      { id: 'mode-workspace', group: t.cmdGroupModes, label: t.navWorkspace, icon: KanbanSquare, action: () => onSelectTool('workspace') },
      { id: 'mode-audio', group: t.cmdGroupModes, label: t.navAudio, icon: Mic, action: () => onSelectTool('audio') },
      { id: 'mode-text', group: t.cmdGroupModes, label: t.navText, icon: Sparkles, action: () => onSelectTool('text') },
      { id: 'mode-math', group: t.cmdGroupModes, label: t.navMath, icon: Calculator, action: () => onSelectTool('math') },
      { id: 'mode-forms', group: t.cmdGroupModes, label: t.navForms, icon: CheckSquare, action: () => onSelectTool('forms') },
      { id: 'mode-pdf', group: t.cmdGroupModes, label: t.navPdf, icon: FileText, action: () => onSelectTool('pdf') },
      { id: 'mode-code', group: t.cmdGroupModes, label: t.navCode, icon: Code2, action: () => onSelectTool('code') },
      { id: 'mode-utils', group: t.cmdGroupModes, label: t.navUtils, icon: Wrench, action: () => onSelectTool('utils') },
      { id: 'mode-all-tools', group: t.cmdGroupModes, label: UX_LOCALES[locale].allToolsTitle, icon: Grid, action: () => onSelectTool('all-tools') },
    ];

    const presetItems: CommandItem[] = presets.map((preset) => {
      const display = getPresetDisplay(preset, t);
      return {
        id: `preset-${preset.id}`,
        group: t.cmdGroupPresets,
        label: display.name,
        desc: display.description,
        icon: Sliders,
        badge: preset.isProOnly && !isPro ? t.proBadge : undefined,
        action: () => onSelectPreset(preset),
      };
    });

    const themeItems: CommandItem[] = THEMES.map((theme) => {
      const display = getLocalizedThemeDisplay(theme.id, s);
      return {
        id: `theme-${theme.id}`,
        group: s.themeGroup,
        label: display.name,
        desc: display.subtitle,
        icon: Palette,
        badge: theme.id === themeId ? s.themeActive : undefined,
        action: () => onSelectTheme(theme.id),
      };
    });

    const quick: CommandItem[] = [
      {
        id: 'act-tour',
        group: t.cmdGroupActions,
        label: s.tourTitle,
        icon: Play,
        action: onOpenTour,
      },
      {
        id: 'act-open',
        group: t.cmdGroupActions,
        label: t.cmdActionFiles,
        icon: FolderOpen,
        badge: 'O',
        action: onOpenPicker,
      },
      {
        id: 'act-exif',
        group: t.cmdGroupActions,
        label: t.cmdActionExif,
        icon: Shield,
        badge: !isPro ? t.proBadge : undefined,
        action: onToggleStripExif,
      },
      {
        id: 'act-presets',
        group: t.cmdGroupActions,
        label: t.cmdActionPresets,
        icon: Sliders,
        action: onOpenPresets,
      },
      {
        id: 'act-shortcuts',
        group: t.cmdGroupActions,
        label: t.cmdActionShortcuts,
        icon: Keyboard,
        action: onOpenShortcuts,
      },
      {
        id: 'act-pro',
        group: t.cmdGroupActions,
        label: IS_PUBLIC_BETA ? t.betaModalTitle : t.cmdActionPro,
        icon: IS_PUBLIC_BETA ? Sparkles : Crown,
        badge: 'P',
        action: onOpenProModal,
      },
      ...(onToggleScratchpad
        ? [
            {
              id: 'act-scratchpad',
              group: t.cmdGroupActions,
              label: pw.scratchpadTitle,
              desc: pw.scratchpadSubtitle,
              icon: StickyNote,
              badge: 'Alt+N',
              action: onToggleScratchpad,
            } satisfies CommandItem,
          ]
        : []),
      ...(onToggleAirplaneMode
        ? [
            {
              id: 'act-airplane',
              group: t.cmdGroupActions,
              label: airplaneMode ? pw.airplaneActive : pw.testAirplane,
              desc: pw.trustOffline,
              icon: Plane,
              action: onToggleAirplaneMode,
            } satisfies CommandItem,
          ]
        : []),
      ...(onToggleSound
        ? [
            {
              id: 'act-sound',
              group: t.cmdGroupActions,
              label: soundEnabled ? pw.soundOff : pw.soundOn,
              icon: Volume2,
              action: onToggleSound,
            } satisfies CommandItem,
          ]
        : []),
      ...(onOpenPrivacy
        ? [
            {
              id: 'act-privacy',
              group: t.cmdGroupActions,
              label: aiCopy.privacyPolicy,
              desc: aiCopy.cmdPrivacyDesc,
              icon: ShieldCheck,
              action: onOpenPrivacy,
            } satisfies CommandItem,
          ]
        : []),
    ];

    return [...modes, ...themeItems, ...presetItems, ...quick];
  }, [
    aiCopy,
    airplaneMode,
    isPro,
    locale,
    onOpenPicker,
    onOpenPresets,
    onOpenPrivacy,
    onOpenProModal,
    onOpenShortcuts,
    onOpenTour,
    onSelectPreset,
    onSelectTheme,
    onSelectTool,
    onToggleAirplaneMode,
    onToggleScratchpad,
    onToggleSound,
    onToggleStripExif,
    presets,
    pw,
    s,
    soundEnabled,
    t,
    themeId,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.desc && item.desc.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const grouped = filtered.reduce<Record<string, { item: CommandItem; index: number }[]>>(
    (acc, item, index) => {
      if (!acc[item.group]) acc[item.group] = [];
      acc[item.group].push({ item, index });
      return acc;
    },
    {}
  );

  const runItem = (item: CommandItem) => {
    onClose();
    item.action();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t.cmdOpenPalette}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0F1218]/95 shadow-[0_28px_90px_-16px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.03)_inset] backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) =>
              filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
            );
          } else if (e.key === 'Enter' && filtered[activeIndex]) {
            e.preventDefault();
            runItem(filtered[activeIndex]);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#7D8798]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.cmdPlaceholder}
            aria-label={t.cmdPlaceholder}
            className="w-full bg-transparent text-[14px] text-[#F5F7FA] placeholder-[#667085] focus:outline-none"
          />
          <kbd className="hidden shrink-0 rounded border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 font-mono-num text-[10px] text-[#98A2B3] sm:inline">
            Esc
          </kbd>
        </div>

        {/* Filtered Command List */}
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-[#7D8798]">{t.cmdEmpty}</p>
          ) : (
            Object.entries(grouped).map(([group, entries]) => (
              <div key={group} className="mb-2 last:mb-0">
                <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#667085]">
                  {group}
                </div>
                {entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => runItem(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                        active
                          ? 'bg-[#3B82F6]/18 text-[#F5F7FA]'
                          : 'text-[#CBD2DC] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            active
                              ? 'border-[#60A5FA]/35 bg-[#3B82F6]/20 text-[#93C5FD]'
                              : 'border-white/[0.07] bg-white/[0.03] text-[#8C96A6]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium">{item.label}</p>
                          {item.desc && (
                            <p className="truncate text-[11px] text-[#7D8798]">{item.desc}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.badge && (
                          <span className="rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-[#98A2B3]">
                            {item.badge}
                          </span>
                        )}
                        {active && (
                          <CornerDownLeft className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-white/[0.07] bg-[#0B0D11]/80 px-4 py-2 text-[11px] text-[#667085]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-white/[0.1] bg-white/[0.04] px-1 font-mono-num text-[10px] text-[#98A2B3]">
                ↑↓
              </kbd>
              {t.cmdNavHint}
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-white/[0.1] bg-white/[0.04] px-1 font-mono-num text-[10px] text-[#98A2B3]">
                ↵
              </kbd>
              {t.cmdSelectHint}
            </span>
          </div>
          <span className="font-mono-num text-[#7D8798]">{isMac ? '⌘K' : 'Ctrl+K'}</span>
        </div>
      </div>
    </div>
  );
}
