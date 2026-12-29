import {
  ArrowRight,
  Box,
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
import type { SupportedLocale, Translations } from '../lib/i18nTypes';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { UX_LOCALES } from '../lib/uxLocales';

interface AllToolsViewProps {
  locale: SupportedLocale;
  t: Translations;
  onSelectTool: (tool: ToolModule) => void;
}

export function AllToolsView({ locale, t, onSelectTool }: AllToolsViewProps) {
  const u = UX_LOCALES[locale];

  const tools: {
    id: ToolModule;
    title: string;
    desc: string;
    icon: typeof ImageIcon;
  }[] = [
    { id: 'video', title: u.cardVideoTitle, desc: u.cardVideoDesc, icon: Film },
    { id: 'media', title: u.cardPhotosTitle, desc: u.cardPhotosDesc, icon: ImageIcon },
    { id: 'pdf', title: u.cardPdfTitle, desc: u.cardPdfDesc, icon: FileText },
    { id: 'photo', title: t.navPhoto, desc: u.photoSimpleHint, icon: Layers },
    { id: 'design', title: t.navDesign, desc: u.cardStudioDesc, icon: PenTool },
    { id: 'studio3d', title: STUDIO3D_LOCALES[locale].navTitle, desc: STUDIO3D_LOCALES[locale].allToolsDesc, icon: Box },
    { id: 'audio', title: t.navAudio, desc: u.audioSimpleHint, icon: Mic },
    { id: 'text', title: t.navText, desc: u.textSimpleHint, icon: Sparkles },
    { id: 'workspace', title: t.navWorkspace, desc: u.cardAllDesc, icon: KanbanSquare },
    { id: 'math', title: t.navMath, desc: u.mathSimpleHint, icon: Calculator },
    { id: 'forms', title: t.navForms, desc: u.formSimpleHint, icon: CheckSquare },
    { id: 'code', title: t.navCode, desc: u.codeSimpleHint, icon: Code2 },
    { id: 'utils', title: t.navUtils, desc: u.utilsSimpleHint, icon: Wrench },
  ];

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 pb-20 sm:px-8 lg:pb-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <h1
            className="font-display text-[22px] font-semibold tracking-tight sm:text-[26px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {u.allToolsTitle}
          </h1>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--text-secondary)' }}>
            {u.allToolsSub}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTool(item.id)}
                className="dp-glass-card group flex min-h-[84px] items-start gap-3.5 rounded-2xl border p-4 text-left backdrop-blur-xl hover:scale-[1.008]"
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className="truncate text-[14.5px] font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.title}
                    </h2>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
                      style={{ color: 'var(--accent-text)' }}
                      aria-hidden="true"
                    />
                  </div>
                  <p
                    className="mt-1 line-clamp-2 text-[12.5px] leading-snug"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </main>
  );
}
