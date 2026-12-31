import {
  Bot,
  Box,
  FileText,
  Film,
  Grid,
  Home,
  Layers,
  PenTool,
} from 'lucide-react';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import type { SupportedLocale, Translations } from '../lib/i18nTypes';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { UX_LOCALES } from '../lib/uxLocales';

export type { ToolModule };

interface SidebarProps {
  activeTool: ToolModule;
  locale: SupportedLocale;
  t: Translations;
  onSelectTool: (tool: ToolModule) => void;
}

const CORE_MODULE_IDS: ReadonlySet<ToolModule> = new Set([
  'media',
  'video',
  'pdf',
  'photo',
  'design',
  'studio3d',
  'ai-studio',
  'all-tools',
]);

export function Sidebar({ activeTool, locale, t, onSelectTool }: SidebarProps) {
  const u = UX_LOCALES[locale];
  const s3d = STUDIO3D_LOCALES[locale];
  const aiCopy = AI_HUB_LOCALES[locale];

  // Clean, spacious core navigation rail (secondary tools live under All Tools & Ctrl+K)
  const desktopNavItems: { id: ToolModule; label: string; icon: typeof Home }[] = [
    { id: 'media', label: u.mobileHome, icon: Home },
    { id: 'video', label: t.navVideo, icon: Film },
    { id: 'pdf', label: t.navPdf, icon: FileText },
    { id: 'photo', label: t.navPhoto, icon: Layers },
    { id: 'design', label: t.navDesign, icon: PenTool },
    { id: 'studio3d', label: s3d.navTitle, icon: Box },
    { id: 'ai-studio', label: aiCopy.navTitle, icon: Bot },
    { id: 'all-tools', label: u.mobileAll, icon: Grid },
  ];

  // Scrollable mobile bottom bar with >=48px touch targets covering every core studio
  const mobileNavItems: { id: ToolModule; label: string; icon: typeof Home }[] = [
    { id: 'media', label: u.mobileHome, icon: Home },
    { id: 'video', label: u.mobileVideo, icon: Film },
    { id: 'pdf', label: u.mobilePdf, icon: FileText },
    { id: 'photo', label: u.mobileStudio, icon: Layers },
    { id: 'studio3d', label: s3d.navShort, icon: Box },
    { id: 'ai-studio', label: aiCopy.navShort, icon: Bot },
    { id: 'design', label: t.navDesign.split(' ')[0] || 'Design', icon: PenTool },
    { id: 'all-tools', label: u.mobileAll, icon: Grid },
  ];

  const isNavActive = (itemId: ToolModule) => {
    if (activeTool === itemId) return true;
    if (itemId === 'all-tools' && !CORE_MODULE_IDS.has(activeTool)) return true;
    return false;
  };

  return (
    <>
      {/* Slim 64px Desktop Left Icon Rail — 6 well-spaced core icons */}
      <nav
        aria-label={t.ariaUtilityTools}
        className="dp-sidebar relative z-20 hidden w-16 shrink-0 flex-col items-center justify-start gap-2 border-r py-4 backdrop-blur-xl lg:flex"
      >
        <div className="flex w-full flex-col items-center gap-2.5 px-2">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <div key={item.id} className="group relative flex w-full justify-center">
                <button
                  type="button"
                  onClick={() => onSelectTool(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    active ? 'dp-accent-soft-row' : 'dp-hover-row'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-2 block h-5 w-[3px] rounded-r-full"
                      style={{
                        backgroundColor: 'var(--accent)',
                        boxShadow: '0 0 12px var(--accent)',
                      }}
                    />
                  )}
                  <Icon
                    className="h-[19px] w-[19px] shrink-0 transition-transform duration-150 group-hover:scale-110"
                    style={active ? { color: 'var(--accent-text)' } : undefined}
                    aria-hidden="true"
                  />
                </button>

                {/* Instant floating hover/focus label */}
                <span
                  role="tooltip"
                  className="dp-popover pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[12px] font-medium opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Mobile Scrollable Fixed Bottom Navigation Bar (48px+ touch targets + iOS safe-area inset) */}
      <nav
        aria-label={`${t.ariaUtilityTools} · ${u.mobileAll}`}
        className="dp-header pb-safe fixed inset-x-0 bottom-0 z-30 flex items-center gap-1 overflow-x-auto border-t px-1.5 pt-1 backdrop-blur-xl lg:hidden"
        style={{ WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTool(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`touch-manipulation flex min-h-[48px] min-w-[60px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[10.5px] font-medium transition-colors ${
                active ? 'dp-accent-soft-row' : ''
              }`}
              style={{
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="max-w-[72px] truncate whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
