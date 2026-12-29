import {
  Check,
  Code2,
  CreditCard,
  Database,
  ExternalLink,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { DROPPRESS_REPO_URL } from '../lib/appLinks';

interface PrivacyModalProps {
  isOpen: boolean;
  vaultCount: number;
  onClose: () => void;
  onClearAllLocalData: () => Promise<void>;
}

export function PrivacyModal({
  isOpen,
  vaultCount,
  onClose,
  onClearAllLocalData,
}: PrivacyModalProps) {
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);

  if (!isOpen) return null;

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearAllLocalData();
      setCleared(true);
      window.setTimeout(() => setCleared(false), 2600);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      onClick={onClose}
    >
      <div
        className="dp-popover relative w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl"
        style={{ borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              style={{
                borderColor: 'var(--accent-border)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-text)',
              }}
            >
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="privacy-modal-title"
                className="font-display text-[17px] font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Privacy Policy
              </h2>
              <p className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                Local-first by design · Zero cloud uploads
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="dp-hover-row touch-manipulation inline-flex h-9 w-9 items-center justify-center rounded-lg"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto px-5 py-5 text-[13px] leading-relaxed">
          <section
            className="rounded-xl border p-3.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <h3 className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />
              1. 100% Client-Side Zero-Upload Processing
            </h3>
            <p className="mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              Every image, video, PDF, audio clip, 3D model, and document you drop into DropPress is
              processed entirely inside your browser using local Web APIs (Canvas, WebGL, Web Workers,
              and WebAssembly). Your files are never uploaded to any DropPress server.
            </p>
          </section>

          <section
            className="rounded-xl border p-3.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Database className="h-4 w-4" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                2. Local Device Storage (IndexedDB &amp; localStorage)
              </h3>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClear()}
                className="touch-manipulation inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3 text-[11.5px] font-semibold text-[#FCA5A5] transition-colors hover:bg-red-500/20 disabled:opacity-50"
              >
                {cleared ? (
                  <Check className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {cleared ? 'Local Data Cleared' : 'Clear All Local Data'}
              </button>
            </div>
            <p className="mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              Your In-App Vault saves copies locally in your browser&apos;s{' '}
              <strong style={{ color: 'var(--text-primary)' }}>IndexedDB</strong> ({vaultCount}{' '}
              item{vaultCount === 1 ? '' : 's'} currently stored). UI preferences such as theme,
              language, and custom presets stay strictly in{' '}
              <strong style={{ color: 'var(--text-primary)' }}>localStorage</strong>. You can wipe
              everything in one click above.
            </p>
          </section>

          <section
            className="rounded-xl border p-3.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <h3 className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
              <CreditCard className="h-4 w-4 text-[#A5B4FC]" aria-hidden="true" />
              3. Optional Analytics &amp; Merchant of Record Payments
            </h3>
            <p className="mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              DropPress does not run third-party ad trackers or invasive cookies. If privacy-first,
              cookieless aggregate traffic analytics are enabled on the public deployment, they never
              inspect file names or contents. Optional paid Pro checkouts (when enabled outside Public
              Beta) are handled externally by a Merchant of Record (e.g., Lemon Squeezy / Gumroad);
              DropPress verifies offline licenses locally using an ECDSA P-256 public key.
            </p>
          </section>

          <section
            className="rounded-xl border p-3.5"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <h3 className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Code2 className="h-4 w-4 text-[#67E8F9]" aria-hidden="true" />
              4. Open-Source Inspection
            </h3>
            <p className="mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              You can audit the full source code, build pipeline, and security assumptions anytime on
              GitHub:
            </p>
            <a
              href={DROPPRESS_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 font-mono-num text-[12.5px] font-semibold hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              {DROPPRESS_REPO_URL}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </section>
        </div>

        <div
          className="flex items-center justify-end border-t px-5 py-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="dp-accent-btn touch-manipulation inline-flex min-h-[38px] items-center rounded-xl px-5 text-[13px] font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
