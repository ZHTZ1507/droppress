import { Check, Link2 } from 'lucide-react';
import { useState } from 'react';
import { copyTextSafely } from '../lib/appLinks';
import { buildToolShareUrl } from '../lib/toolDeepLink';

interface CopyToolLinkButtonProps {
  /** Optional canonical ?tool= slug or ToolModule id; defaults to current window URL. */
  tool?: string;
  compact?: boolean;
  onNotify?: (tone: 'success' | 'info' | 'error', message: string) => void;
  className?: string;
}

export function CopyToolLinkButton({
  tool,
  compact = false,
  onNotify,
  className = '',
}: CopyToolLinkButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const url = buildToolShareUrl(tool);
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopied(true);
      if (onNotify) {
        onNotify('success', 'Link copied!');
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('droppress:toast', {
            detail: { tone: 'success', message: 'Link copied!' },
          })
        );
      }
      window.setTimeout(() => setCopied(false), 1800);
    } else if (onNotify) {
      onNotify('error', 'Clipboard unavailable.');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      title="Copy direct link to this tool"
      aria-label="Copy Direct Link"
      className={`dp-surface-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border text-[12px] font-medium transition-all ${
        compact ? 'min-h-[32px] px-2.5 text-[11.5px]' : 'min-h-[44px] px-3 sm:min-h-[36px] sm:text-[12.5px]'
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
      <span>{copied ? 'Copied!' : 'Copy Direct Link'}</span>
    </button>
  );
}
