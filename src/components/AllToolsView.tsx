import {
  ArrowRight,
  Bot,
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
  Star,
  Wrench,
} from 'lucide-react';
import type { SupportedLocale, Translations } from '../lib/i18nTypes';
import { AI_HUB_LOCALES } from '../lib/aiHubLocales';
import { CopyToolLinkButton } from './CopyToolLinkButton';
import { getPowerCopy } from '../lib/powerLocales';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';
import { UX_LOCALES } from '../lib/uxLocales';

interface AllToolsViewProps {
  locale: SupportedLocale;
  t: Translations;
  pinnedTools?: ToolModule[];
  onTogglePinTool?: (tool: ToolModule) => void;
  onSelectTool: (tool: ToolModule) => void;
}

export function AllToolsView({
  locale,
  t,
  pinnedTools = [],
  onTogglePinTool,
  onSelectTool,
}: AllToolsViewProps) {
  const u = UX_LOCALES[locale];
  const pw = getPowerCopy(locale);
  const aiCopy = AI_HUB_LOCALES[locale];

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
    { id: 'ai-studio', title: aiCopy.navTitle, desc: aiCopy.allToolsDesc, icon: Bot },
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
        <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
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
          <CopyToolLinkButton tool="all-tools" compact />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((item) => {
            const Icon = item.icon;
            const isPinned = pinnedTools.includes(item.id);
            return (
              <div
                key={item.id}
                className="dp-glass-card group relative flex min-h-[84px] items-start gap-3.5 rounded-2xl border p-4 text-left backdrop-blur-xl hover:scale-[1.008]"
              >
                <button
                  type="button"
                  onClick={() => onSelectTool(item.id)}
                  className="flex min-w-0 flex-1 items-start gap-3.5 text-left"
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
                  <div className="min-w-0 flex-1 pr-6">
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
                {onTogglePinTool && (
                  <button
                    type="button"
                    onClick={() => onTogglePinTool(item.id)}
                    aria-label={isPinned ? pw.unpinTool : pw.pinTool}
                    title={isPinned ? pw.unpinTool : pw.pinTool}
                    className="absolute right-3 top-3 rounded-md p-1 transition-opacity hover:opacity-100"
                    style={{
                      opacity: isPinned ? 1 : 0.4,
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
      </div>
    </main>
  );
}
