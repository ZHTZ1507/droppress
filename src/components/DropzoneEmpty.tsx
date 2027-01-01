import {
  ArrowRight,
  Bot,
  Box,
  Calculator,
  CheckSquare,
  Code2,
  Eraser,
  FileText,
  FileUp,
  Film,
  Grid,
  History,
  Image as ImageIcon,
  KanbanSquare,
  Layers,
  Mic,
  Palette,
  PenTool,
  Plane,
  Sparkles,
  Star,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { formatBytes } from '../lib/format';
import type { SupportedLocale, Translations } from '../lib/i18nTypes';
import { getPowerCopy } from '../lib/powerLocales';
import type { RetentionStats } from '../lib/retentionStats';
import { getLocalizedRecipes } from '../lib/recipeLocales';
import type { QuickRecipe } from '../lib/shareCard';
import type { ToolModule } from '../lib/smartRouter';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { UX_LOCALES } from '../lib/uxLocales';
import type { VaultRecord } from '../lib/vaultModel';
import { HeroShowcase } from './HeroShowcase';

export type QuickStartTask = 'video' | 'bg' | 'photos' | 'pdf' | 'studio' | 'all-tools';

interface DropzoneEmptyProps {
  isDragActive: boolean;
  isMac: boolean;
  locale: SupportedLocale;
  t: Translations;
  loadingSample?: 'photo' | 'video' | 'pdf' | null;
  airplaneMode: boolean;
  retentionStats: RetentionStats;
  pinnedTools: ToolModule[];
  latestVaultEntry: VaultRecord | null;
  onToggleAirplaneMode: () => void;
  onTogglePinTool: (tool: ToolModule) => void;
  onSelectPinnedTool: (tool: ToolModule) => void;
  onResumeVaultEntry: (entry: VaultRecord) => void;
  onOpenPicker: () => void;
  onQuickStart: (task: QuickStartTask) => void;
  onRunRecipe?: (id: QuickRecipe['id']) => void;
  onTrySamplePhoto: () => void;
  onTrySampleVideo: () => void;
  onTrySamplePdf: () => void;
}

export function DropzoneEmpty({
  isDragActive,
  isMac,
  locale,
  t,
  loadingSample = null,
  airplaneMode,
  retentionStats,
  pinnedTools,
  latestVaultEntry,
  onToggleAirplaneMode,
  onTogglePinTool,
  onSelectPinnedTool,
  onResumeVaultEntry,
  onOpenPicker,
  onQuickStart,
  onRunRecipe,
  onTrySamplePhoto,
  onTrySampleVideo,
  onTrySamplePdf,
}: DropzoneEmptyProps) {
  const modKey = isMac ? '⌘' : 'Ctrl';
  const u = UX_LOCALES[locale];
  const pw = getPowerCopy(locale);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const isOfflineOrAirplane = !isOnline || airplaneMode;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
    el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
  };

  const quickCards: {
    id: QuickStartTask;
    pinTool?: ToolModule;
    title: string;
    desc: string;
    icon: typeof Film;
    tint: string;
  }[] = [
    { id: 'video', pinTool: 'video', title: u.cardVideoTitle, desc: u.cardVideoDesc, icon: Film, tint: 'rgba(96, 165, 250, 0.16)' },
    { id: 'bg', pinTool: 'media', title: u.cardBgTitle, desc: u.cardBgDesc, icon: Eraser, tint: 'var(--accent-soft)' },
    { id: 'photos', pinTool: 'photo', title: u.cardPhotosTitle, desc: u.cardPhotosDesc, icon: ImageIcon, tint: 'rgba(56, 189, 248, 0.16)' },
    { id: 'pdf', pinTool: 'pdf', title: u.cardPdfTitle, desc: u.cardPdfDesc, icon: FileText, tint: 'rgba(74, 222, 128, 0.16)' },
    { id: 'studio', pinTool: 'design', title: u.cardStudioTitle, desc: u.cardStudioDesc, icon: Palette, tint: 'rgba(192, 132, 252, 0.16)' },
    { id: 'all-tools', title: u.cardAllTitle, desc: u.cardAllDesc, icon: Grid, tint: 'rgba(251, 191, 36, 0.16)' },
  ];

  const pinnedMeta: Record<ToolModule, { label: string; icon: typeof Film }> = {
    media: { label: t.navMedia, icon: ImageIcon },
    photo: { label: t.navPhoto, icon: Layers },
    video: { label: t.navVideo, icon: Film },
    design: { label: t.navDesign, icon: PenTool },
    studio3d: { label: STUDIO3D_LOCALES[locale].navTitle, icon: Box },
    'ai-studio': { label: AI_HUB_LOCALES[locale].navTitle, icon: Bot },
    workspace: { label: t.navWorkspace, icon: KanbanSquare },
    audio: { label: t.navAudio, icon: Mic },
    text: { label: t.navText, icon: Sparkles },
    math: { label: t.navMath, icon: Calculator },
    forms: { label: t.navForms, icon: CheckSquare },
    pdf: { label: t.navPdf, icon: FileText },
    code: { label: t.navCode, icon: Code2 },
    utils: { label: t.navUtils, icon: Wrench },
    'all-tools': { label: u.allToolsTitle, icon: Grid },
  };

  return (
    <main className="pb-mobile-nav-safe relative z-10 flex min-h-0 flex-1 flex-col px-3.5 py-4 sm:px-6 lg:overflow-y-auto lg:py-5">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 lg:grid-cols-[1.22fr_0.78fr] lg:items-start">
        {/* Left Column: Trust/Retention Strip + Pinned Tools + Resume Card + Dropzone + Top 6 */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Mobile Trust Pill + Personal Savings Counter */}
          {(retentionStats.filesProcessed > 0 || true) && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium md:hidden"
                style={{
                  borderColor: isOfflineOrAirplane
                    ? 'rgba(251, 191, 36, 0.35)'
                    : 'rgba(74, 222, 128, 0.3)',
                  backgroundColor: isOfflineOrAirplane
                    ? 'rgba(251, 191, 36, 0.08)'
                    : 'rgba(34, 197, 94, 0.08)',
                  color: isOfflineOrAirplane ? '#FDE68A' : '#86EFAC',
                }}
              >
                {isOfflineOrAirplane ? (
                  <WifiOff className="h-3 w-3 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                ) : (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#4ADE80]" aria-hidden="true" />
                )}
                <span>{isOfflineOrAirplane ? pw.trustOffline : pw.trustLocal}</span>
                <button
                  type="button"
                  onClick={onToggleAirplaneMode}
                  className="ml-1 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    borderColor: airplaneMode ? 'rgba(251, 191, 36, 0.5)' : 'var(--border-hairline)',
                    color: airplaneMode ? '#FEF08A' : 'var(--text-secondary)',
                  }}
                >
                  <Plane className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>{airplaneMode ? pw.airplaneActive : pw.testAirplane}</span>
                </button>
              </div>

              {retentionStats.filesProcessed > 0 && (
                <div
                  data-testid="home-savings-pill"
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium"
                  style={{
                    borderColor: 'rgba(74, 222, 128, 0.28)',
                    backgroundColor: 'rgba(34, 197, 94, 0.08)',
                    color: '#86EFAC',
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
                  <span>
                    {pw.savedStats(
                      formatBytes(retentionStats.bytesSaved),
                      retentionStats.filesProcessed
                    )}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Pinned Favorite Tools Strip */}
          {pinnedTools.length > 0 && (
            <div
              data-testid="pinned-tools-bar"
              className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <span
                className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: 'var(--text-muted)' }}
              >
                <Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" aria-hidden="true" />
                {pw.pinnedTools}
              </span>
              {pinnedTools.map((toolId) => {
                const meta = pinnedMeta[toolId] || { label: toolId, icon: Sparkles };
                const PIcon = meta.icon;
                return (
                  <div
                    key={toolId}
                    className="inline-flex items-center rounded-lg border"
                    style={{
                      borderColor: 'var(--accent-border)',
                      backgroundColor: 'var(--accent-soft)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPinnedTool(toolId)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-semibold"
                      style={{ color: 'var(--accent-text)' }}
                    >
                      <PIcon className="h-3 w-3" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePinTool(toolId)}
                      aria-label={`${pw.unpinTool}: ${meta.label}`}
                      title={pw.unpinTool}
                      className="px-1.5 py-1 text-[10px] opacity-65 hover:opacity-100"
                      style={{ color: 'var(--accent-text)' }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Resume Last File Quick Card */}
          {latestVaultEntry && (
            <div
              data-testid="resume-last-file-card"
              className="dp-glass-card flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 backdrop-blur-xl"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                  style={{
                    borderColor: 'var(--accent-border)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <History className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[10.5px] font-semibold uppercase tracking-wide"
                      style={{ color: 'var(--accent-text)' }}
                    >
                      {pw.resumeLastFile}
                    </span>
                    <span
                      className="rounded border px-1.5 py-0.5 text-[9.5px] font-medium"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {latestVaultEntry.toolUsed}
                    </span>
                  </div>
                  <p
                    className="truncate text-[12.5px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {latestVaultEntry.name}{' '}
                    <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                      ({formatBytes(latestVaultEntry.size)})
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="resume-last-file-btn"
                onClick={() => onResumeVaultEntry(latestVaultEntry)}
                className="dp-accent-btn inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold"
              >
                <span>{pw.openInStudio}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Calm Welcome Dropzone — no vertical overflow clipping */}
          <div
            ref={cardRef}
            onPointerMove={handlePointerMove}
            className={`dp-dropzone-card relative flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-5 text-center backdrop-blur-xl sm:px-8 sm:py-6 ${
              isDragActive ? 'dp-dropzone-card-active scale-[1.005]' : ''
            }`}
          >
            <div aria-hidden="true" className="dp-spotlight-glow" />

            {/* Drag Ripple Waves */}
            {isDragActive && (
              <>
                <span
                  aria-hidden="true"
                  className="dp-drag-wave pointer-events-none absolute h-28 w-28 rounded-full border-2"
                  style={{ borderColor: 'var(--accent)' }}
                />
                <span
                  aria-hidden="true"
                  className="dp-drag-wave-delay pointer-events-none absolute h-28 w-28 rounded-full border"
                  style={{ borderColor: 'var(--accent-text)' }}
                />
              </>
            )}

            <div
              className="relative mb-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all"
              style={
                isDragActive
                  ? {
                      borderColor: 'var(--accent-border)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-text)',
                      boxShadow: '0 0 28px -6px var(--accent-glow)',
                    }
                  : {
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--accent-text)',
                    }
              }
            >
              <FileUp className="h-5 w-5 shrink-0" aria-hidden="true" />
            </div>

            <h1 className="dp-gradient-hero font-display relative max-w-xl text-balance text-2xl font-bold leading-[1.18] tracking-tight lg:text-3xl">
              {isDragActive ? u.homeHeroActive : u.homeHeroTitle}
            </h1>

            <p
              className="relative mt-2 max-w-lg text-[13.5px] leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {u.homeHeroSub}
            </p>

            <div className="relative mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenPicker}
                className="dp-accent-btn touch-manipulation inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl px-5 text-[13.5px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{u.homeDropAction}</span>
              </button>
            </div>

            <p
              className="relative mt-3.5 flex flex-col flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11.5px] leading-normal sm:flex-row"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>
                <kbd className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {modKey}+V
                </kbd>{' '}
                {t.pasteHint}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span>{u.homeOrPickTask}</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span>{t.privacyLine}</span>
            </p>
          </div>

          {/* Top 6 Most Popular Quick-Start Cards — spacious 2-col layout with Pin toggle */}
          <section aria-labelledby="popular-tasks-heading" className="shrink-0">
            <h2
              id="popular-tasks-heading"
              className="mb-2.5 text-[12.5px] font-semibold tracking-tight"
              style={{ color: 'var(--text-secondary)' }}
            >
              {u.popularTasksHeading}
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {quickCards.map((card) => {
                const Icon = card.icon;
                const isPinned = card.pinTool ? pinnedTools.includes(card.pinTool) : false;
                return (
                  <div
                    key={card.id}
                    className="dp-glass-card group relative flex min-h-[72px] items-start gap-3.5 rounded-xl border p-3.5 text-left backdrop-blur-xl transition-transform hover:scale-[1.008]"
                  >
                    <button
                      type="button"
                      onClick={() => onQuickStart(card.id)}
                      className="touch-manipulation flex min-w-0 flex-1 items-start gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 group-hover:scale-105"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: card.tint,
                          color: 'var(--accent-text)',
                        }}
                      >
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1 pr-6">
                        <div
                          className="text-[13.5px] font-semibold leading-snug"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {card.title}
                        </div>
                        <p
                          className="mt-0.5 text-[11.5px] leading-snug"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {card.desc}
                        </p>
                      </div>
                    </button>

                    {card.pinTool && (
                      <button
                        type="button"
                        onClick={() => onTogglePinTool(card.pinTool!)}
                        aria-label={isPinned ? pw.unpinTool : pw.pinTool}
                        title={isPinned ? pw.unpinTool : pw.pinTool}
                        className="absolute right-2.5 top-2.5 rounded-md p-1 transition-opacity hover:opacity-100"
                        style={{
                          opacity: isPinned ? 1 : 0.45,
                          color: isPinned ? '#FBBF24' : 'var(--text-muted)',
                        }}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${isPinned ? 'fill-[#FBBF24]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {onRunRecipe && (() => {
            const recipeBundle = getLocalizedRecipes(locale);
            return (
              <section aria-labelledby="quick-recipes-heading" className="shrink-0">
                <div className="mb-2 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                  <h2
                    id="quick-recipes-heading"
                    className="text-[12px] font-semibold tracking-tight"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {recipeBundle.heading}
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {recipeBundle.recipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => onRunRecipe(recipe.id)}
                      className="dp-glass-card touch-manipulation flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-all hover:scale-[1.008] focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className="text-[12px] font-semibold leading-tight"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {recipe.title}
                        </span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-text)',
                          }}
                        >
                          {recipe.badge}
                        </span>
                      </div>
                      <span
                        className="mt-0.5 text-[10.5px] leading-snug"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {recipe.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })()}
        </div>

        {/* Right Column: High-Craft Studio Previews & 1-Click Sample Launchers */}
        <HeroShowcase
          locale={locale}
          loadingSample={loadingSample}
          onOpenBgTool={() => onQuickStart('bg')}
          onOpenVideoTool={() => onQuickStart('video')}
          onTrySamplePhoto={onTrySamplePhoto}
          onTrySampleVideo={onTrySampleVideo}
          onTrySamplePdf={onTrySamplePdf}
        />
      </div>
    </main>
  );
}
