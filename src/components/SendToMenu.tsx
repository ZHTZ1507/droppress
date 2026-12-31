import {
  ArrowRight,
  Bot,
  Box,
  ChevronDown,
  Code2,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  PenTool,
  ScanText,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TRANSLATIONS, type SupportedLocale } from '../lib/i18n';
import { getPipelineTargets, type PipelineTarget } from '../lib/pipelineRouter';
import { getPowerCopy } from '../lib/powerLocales';
import type { ToolModule } from '../lib/smartRouter';
import { STUDIO3D_LOCALES } from '../lib/studio3dLocales';

interface SendToMenuProps {
  file: Blob | File;
  filename: string;
  mimeType?: string;
  excludeTool?: ToolModule;
  locale: SupportedLocale;
  compact?: boolean;
  onSendTo: (targetTool: ToolModule, payloadFile: File, action: 'route' | 'ocr-text') => void;
}

const TOOL_ICON: Record<ToolModule, typeof ImageIcon> = {
  media: ImageIcon,
  photo: Layers,
  design: PenTool,
  studio3d: Box,
  'ai-studio': Bot,
  pdf: FileText,
  video: Film,
  audio: Mic,
  text: Sparkles,
  code: Code2,
  math: Sparkles,
  forms: Sparkles,
  workspace: Sparkles,
  utils: Sparkles,
  'all-tools': Sparkles,
};

export function SendToMenu({
  file,
  filename,
  mimeType,
  excludeTool,
  locale,
  compact = false,
  onSendTo,
}: SendToMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const t = TRANSLATIONS[locale];
  const pw = getPowerCopy(locale);
  const s3d = STUDIO3D_LOCALES[locale];

  const resolvedMime = mimeType || file.type || 'application/octet-stream';
  const targets = useMemo(
    () => getPipelineTargets({ name: filename, mimeType: resolvedMime }, excludeTool),
    [excludeTool, filename, resolvedMime]
  );

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 220;
      const estimatedHeight = Math.min(300, targets.length * 36 + 38);
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const placeAbove = spaceBelow < estimatedHeight + 12 && spaceAbove > spaceBelow;
      const top = placeAbove
        ? Math.max(8, rect.top - estimatedHeight - 6)
        : Math.min(window.innerHeight - estimatedHeight - 8, rect.bottom + 6);
      const left = Math.max(
        12,
        Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth)
      );
      setMenuPos({ top, left, placeAbove });
    };

    updatePosition();

    const onPointerDown = (e: PointerEvent) => {
      const targetNode = e.target as Node;
      if (!rootRef.current?.contains(targetNode) && !menuRef.current?.contains(targetNode)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, targets.length]);

  if (targets.length === 0) return null;

  const getTargetLabel = (target: PipelineTarget): string => {
    if (target.action === 'ocr-text') return pw.ocrSendToText;
    const map: Partial<Record<ToolModule, string>> = {
      media: t.navMedia,
      photo: t.navPhoto,
      design: t.navDesign,
      studio3d: s3d.navTitle,
      pdf: t.navPdf,
      video: t.navVideo,
      audio: t.navAudio,
      text: t.navText,
      code: t.navCode,
    };
    return map[target.tool] || target.tool;
  };

  const handleSelect = (target: PipelineTarget) => {
    const payload =
      file instanceof File ? file : new File([file], filename, { type: resolvedMime });
    setOpen(false);
    onSendTo(target.tool, payload, target.action);
  };

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        title={pw.continueEditingIn}
        className={`dp-surface-btn inline-flex items-center gap-1 whitespace-nowrap rounded-lg border font-medium transition-colors ${
          compact ? 'h-8 px-2 text-[11.5px]' : 'min-h-[36px] px-2.5 text-[12px]'
        }`}
      >
        <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
        {!compact && <span>{pw.continueEditingIn}</span>}
        <ChevronDown className="h-3 w-3 opacity-65" aria-hidden="true" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="dp-popover fixed z-[120] min-w-[220px] rounded-xl border p-1.5 shadow-2xl"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              borderColor: 'var(--border-hairline)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-2.5 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--text-muted)' }}
            >
              {pw.continueEditingIn} →
            </div>
            {targets.map((target) => {
              const Icon = target.action === 'ocr-text' ? ScanText : TOOL_ICON[target.tool];
              return (
                <button
                  key={`${target.tool}-${target.action}`}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelect(target)}
                  className="dp-hover-row flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                  <span className="truncate">{getTargetLabel(target)}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
