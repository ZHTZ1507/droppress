import { Check, Link2 } from 'lucide-react';
import { useState } from 'react';
import { copyTextSafely } from '../lib/appLinks';
import type { SupportedLocale } from '../lib/i18n';
import { buildToolShareUrl } from '../lib/toolDeepLink';

interface CopyToolLinkButtonProps {
  /** Optional canonical ?tool= slug or ToolModule id; defaults to current window URL. */
  tool?: string;
  compact?: boolean;
  locale?: SupportedLocale;
  onNotify?: (tone: 'success' | 'info' | 'error', message: string) => void;
  className?: string;
}

const LINK_COPY: Record<
  SupportedLocale,
  { copy: string; copied: string; toast: string; title: string; failed: string }
> = {
  en: {
    copy: 'Copy Direct Link',
    copied: 'Copied!',
    toast: 'Link copied!',
    title: 'Copy direct link to this tool',
    failed: 'Clipboard unavailable.',
  },
  tl: {
    copy: 'Kopyahin ang Link',
    copied: 'Nakopya!',
    toast: 'Nakopya ang link!',
    title: 'Kopyahin ang direktang link sa tool na ito',
    failed: 'Hindi magamit ang clipboard.',
  },
  zh: {
    copy: '复制直达链接',
    copied: '已复制！',
    toast: '链接已复制！',
    title: '复制此工具的直达链接',
    failed: '无法访问剪贴板。',
  },
  es: {
    copy: 'Copiar Enlace',
    copied: '¡Copiado!',
    toast: '¡Enlace copiado!',
    title: 'Copiar enlace directo a esta herramienta',
    failed: 'Portapapeles no disponible.',
  },
  ja: {
    copy: 'リンクをコピー',
    copied: 'コピー済み',
    toast: 'リンクをコピーしました',
    title: 'このツールの直リンクをコピー',
    failed: 'クリップボードを使用できません。',
  },
  ko: {
    copy: '직접 링크 복사',
    copied: '복사됨!',
    toast: '링크를 복사했습니다!',
    title: '이 도구의 직접 링크 복사',
    failed: '클립보드를 사용할 수 없습니다.',
  },
  fr: {
    copy: 'Copier le lien',
    copied: 'Copié !',
    toast: 'Lien copié !',
    title: 'Copier le lien direct vers cet outil',
    failed: 'Presse-papiers indisponible.',
  },
  de: {
    copy: 'Direktlink kopieren',
    copied: 'Kopiert!',
    toast: 'Link kopiert!',
    title: 'Direktlink zu diesem Tool kopieren',
    failed: 'Zwischenablage nicht verfügbar.',
  },
};

function resolveActiveLocale(prop?: SupportedLocale): SupportedLocale {
  if (prop && prop in LINK_COPY) return prop;
  if (typeof document !== 'undefined') {
    const lang = document.documentElement.lang?.slice(0, 2).toLowerCase() as SupportedLocale;
    if (lang in LINK_COPY) return lang;
  }
  return 'en';
}

export function CopyToolLinkButton({
  tool,
  compact = false,
  locale,
  onNotify,
  className = '',
}: CopyToolLinkButtonProps) {
  const [copied, setCopied] = useState(false);
  const copy = LINK_COPY[resolveActiveLocale(locale)];

  const handleCopy = async () => {
    const url = buildToolShareUrl(tool);
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopied(true);
      if (onNotify) {
        onNotify('success', copy.toast);
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('droppress:toast', {
            detail: { tone: 'success', message: copy.toast },
          })
        );
      }
      window.setTimeout(() => setCopied(false), 1800);
    } else if (onNotify) {
      onNotify('error', copy.failed);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title={copy.title}
      aria-label={copy.copy}
      className={`dp-surface-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border text-[12px] font-medium transition-all ${
        compact
          ? 'min-h-[32px] px-2.5 text-[11.5px]'
          : 'min-h-[44px] px-3 sm:min-h-[36px] sm:text-[12.5px]'
      } ${className}`}
      style={
        copied
          ? {
              borderColor: 'rgba(34, 197, 94, 0.45)',
              color: '#4ADE80',
            }
          : {
              color: 'var(--text-secondary)',
            }
      }
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" aria-hidden="true" />
      ) : (
        <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{copied ? copy.copied : copy.copy}</span>
    </button>
  );
}
