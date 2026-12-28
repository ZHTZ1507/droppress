import {
  Code2,
  Compass,
  FileText,
  Film,
  Image as ImageIcon,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';

export type ToolModule = 'media' | 'video' | 'pdf' | 'text' | 'code' | 'utils' | 'toolbox';

interface SidebarProps {
  activeTool: ToolModule;
  t: Translations;
  onSelectTool: (tool: ToolModule) => void;
}

export function Sidebar({ activeTool, t, onSelectTool }: SidebarProps) {
  const navItems: { id: ToolModule; label: string; icon: typeof ImageIcon }[] = [
    { id: 'media', label: t.navMedia, icon: ImageIcon },
    { id: 'video', label: t.navVideo, icon: Film },
    { id: 'pdf', label: t.navPdf, icon: FileText },
    { id: 'text', label: t.navText, icon: Sparkles },
    { id: 'code', label: t.navCode, icon: Code2 },
    { id: 'utils', label: t.navUtils, icon: Wrench },
    { id: 'toolbox', label: t.navToolbox, icon: Compass },
  ];

  return (
    <nav
      aria-label={t.ariaUtilityTools}
      className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-white/[0.07] bg-[#0B0E13]/80 px-3 py-2 backdrop-blur-xl lg:w-[216px] lg:flex-col lg:border-r lg:border-b-0 lg:px-3 lg:py-4"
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
            className={`group relative flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[13px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] lg:w-full ${
              active
                ? 'border border-white/[0.1] bg-[#151A23] text-[#F5F7FA] shadow-[0_4px_16px_-6px_rgba(0,0,0,0.7)]'
                : 'border border-transparent text-[#8B95A7] hover:bg-white/[0.04] hover:text-[#CBD2DC]'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="hidden h-4 w-[2.5px] rounded-full bg-[#3B82F6] shadow-[0_0_10px_#3B82F6] lg:absolute lg:left-0 lg:block"
              />
            )}
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active ? 'text-[#60A5FA]' : 'text-[#6B7587] group-hover:text-[#98A2B3]'
              }`}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
