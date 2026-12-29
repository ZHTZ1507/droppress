import {
  Calculator,
  CheckSquare,
  Code2,
  FileText,
  Film,
  Grid,
  Home,
  Image as ImageIcon,
  KanbanSquare,
  Layers,
  Mic,
  PenTool,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { SupportedLocale, Translations } from '../lib/i18nTypes';
import type { ToolModule } from '../lib/smartRouter';
import { UX_LOCALES } from '../lib/uxLocales';

export type { ToolModule };

interface SidebarProps {
  activeTool: ToolModule;
  locale: SupportedLocale;
  t: Translations;
  onSelectTool: (tool: ToolModule) => void;
}

export function Sidebar({ activeTool, locale, t, onSelectTool }: SidebarProps) {
  const u = UX_LOCALES[locale];

  const desktopNavItems: { id: ToolModule; label: string; icon: typeof ImageIcon }[] = [
    { id: 'media', label: u.mobileHome, icon: Home },
    { id: 'video', label: t.navVideo, icon: Film },
    { id: 'pdf', label: t.navPdf, icon: FileText },
    { id: 'photo', label: t.navPhoto, icon: Layers },
    { id: 'design', label: t.navDesign, icon: PenTool },
    { id: 'audio', label: t.navAudio, icon: Mic },
    { id: 'text', label: t.navText, icon: Sparkles },
    { id: 'workspace', label: t.navWorkspace, icon: KanbanSquare },
    { id: 'math', label: t.navMath, icon: Calculator },
    { id: 'forms', label: t.navForms, icon: CheckSquare },
    { id: 'code', label: t.navCode, icon: Code2 },
    { id: 'utils', label: t.navUtils, icon: Wrench },
    { id: 'all-tools', label: u.mobileAll, icon: Grid },
  ];

  const mobileNavItems: { id: ToolModule; label: string; icon: typeof Home }[] = [
    { id: 'media', label: u.mobileHome, icon: Home },
    { id: 'video', label: u.mobileVideo, icon: Film },
    { id: 'pdf', label: u.mobilePdf, icon: FileText },
    { id: 'photo', label: u.mobileStudio, icon: Layers },
    { id: 'all-tools', label: u.mobileAll, icon: Grid },
  ];

  return (
    <>
      {/* Slim 64px Desktop Left Icon Rail with accessible hover/focus tooltips */}
      <nav
        aria-label={t.ariaUtilityTools}
        className="dp-sidebar relative z-20 hidden w-16 shrink-0 flex-col items-center justify-between gap-1 border-r py-2.5 backdrop-blur-xl lg:flex"
      >
        <div className="flex w-full flex-col items-center gap-1 overflow-y-auto px-2">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTool === item.id;
            return (
              <div key={item.id} className="group relative flex w-full justify-center">
                <button
                  type="button"
                  onClick={() => onSelectTool(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    active ? 'dp-accent-soft-row' : 'dp-hover-row'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-2 block h-4 w-[3px] rounded-r-full"
                      style={{
                        backgroundColor: 'var(--accent)',
                        boxShadow: '0 0 10px var(--accent)',
                      }}
                    />
                  )}
                  <Icon
                    className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110"
                    style={active ? { color: 'var(--accent-text)' } : undefined}
                    aria-hidden="true"
                  />
                </button>

                {/* Crisp floating hover/focus tooltip */}
                <span
                  role="tooltip"
                  className="dp-popover pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11.5px] font-medium opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Mobile Fixed Bottom Navigation Bar (5 clean 44px+ touch tabs, h-14) */}
      <nav
        aria-label={`${t.ariaUtilityTools} · ${u.mobileAll}`}
        className="dp-header fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t px-1 backdrop-blur-xl lg:hidden"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTool(item.id)}
              aria-current={active ? 'page' : undefined}
              className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10.5px] font-medium transition-colors"
              style={{
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
