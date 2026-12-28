import {
  Code2,
  FileText,
  Image as ImageIcon,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';

export type ToolModule = 'media' | 'pdf' | 'text' | 'code' | 'utils';

interface SidebarProps {
  activeTool: ToolModule;
  t: Translations;
  onSelectTool: (tool: ToolModule) => void;
}

export function Sidebar({ activeTool, t, onSelectTool }: SidebarProps) {
  const navItems: { id: ToolModule; label: string; icon: typeof ImageIcon }[] = [
    { id: 'media', label: t.navMedia, icon: ImageIcon },
    { id: 'pdf', label: t.navPdf, icon: FileText },
    { id: 'text', label: t.navText, icon: Sparkles },
    { id: 'code', label: t.navCode, icon: Code2 },
    { id: 'utils', label: t.navUtils, icon: Wrench },
  ];

  return (
    <nav
      aria-label={t.ariaUtilityTools}
      className="flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-white/[0.08] bg-[#0E1116] px-3 py-2 lg:w-52 lg:flex-col lg:border-r lg:border-b-0 lg:px-3 lg:py-4"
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
            className={`flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] lg:w-full ${
              active
                ? 'bg-[#171B22] text-[#EEF0F4]'
                : 'text-[#8B95A7] hover:bg-white/[0.04] hover:text-[#CBD2DC]'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${active ? 'text-[#60A5FA]' : 'text-[#6B7587]'}`}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
