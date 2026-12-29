import {
  Calculator,
  CheckSquare,
  Code2,
  FileText,
  Film,
  Image as ImageIcon,
  KanbanSquare,
  Layers,
  Mic,
  PenTool,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';

export type ToolModule =
  | 'media'
  | 'photo'
  | 'video'
  | 'design'
  | 'workspace'
  | 'audio'
  | 'text'
  | 'math'
  | 'forms'
  | 'pdf'
  | 'code'
  | 'utils';

interface SidebarProps {
  activeTool: ToolModule;
  t: Translations;
  onSelectTool: (tool: ToolModule) => void;
}

export function Sidebar({ activeTool, t, onSelectTool }: SidebarProps) {
  const navItems: { id: ToolModule; label: string; icon: typeof ImageIcon }[] = [
    { id: 'media', label: t.navMedia, icon: ImageIcon },
    { id: 'photo', label: t.navPhoto, icon: Layers },
    { id: 'video', label: t.navVideo, icon: Film },
    { id: 'design', label: t.navDesign, icon: PenTool },
    { id: 'workspace', label: t.navWorkspace, icon: KanbanSquare },
    { id: 'audio', label: t.navAudio, icon: Mic },
    { id: 'text', label: t.navText, icon: Sparkles },
    { id: 'math', label: t.navMath, icon: Calculator },
    { id: 'forms', label: t.navForms, icon: CheckSquare },
    { id: 'pdf', label: t.navPdf, icon: FileText },
    { id: 'code', label: t.navCode, icon: Code2 },
    { id: 'utils', label: t.navUtils, icon: Wrench },
  ];

  return (
    <nav
      aria-label={t.ariaUtilityTools}
      className="dp-sidebar flex shrink-0 flex-row gap-1 overflow-x-auto border-b px-3 py-2 backdrop-blur-xl lg:w-[224px] lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-3 lg:py-4"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = activeTool === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTool(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[13px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 lg:w-full ${
              active ? 'dp-accent-soft-row' : 'dp-hover-row'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="hidden h-4 w-[2.5px] rounded-full lg:absolute lg:left-0 lg:block"
                style={{
                  backgroundColor: 'var(--accent)',
                  boxShadow: '0 0 12px var(--accent)',
                }}
              />
            )}
            <Icon
              className="h-4 w-4 shrink-0 transition-colors"
              style={active ? { color: 'var(--accent-text)' } : undefined}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
