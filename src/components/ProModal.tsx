import { AlertCircle, Check, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Translations } from '../lib/i18n';
import { verifyLicenseKey } from '../lib/license';
import type { VerifiedLicense } from '../lib/types';

interface ProModalProps {
  isOpen: boolean;
  license: VerifiedLicense | null;
  t: Translations;
  onClose: () => void;
  onActivate: (license: VerifiedLicense) => void;
  onDeactivate: () => void;
}

export function ProModal({ isOpen, license, t, onClose, onActivate, onDeactivate }: ProModalProps) {
  const [keyInput, setKeyInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justActivated, setJustActivated] = useState(false);

  if (!isOpen) return null;

  const features: { label: string; free: string; pro: string }[] = [
    { label: t.proFeatImg, free: t.proFeatImgFree, pro: t.proFeatImgPro },
    { label: t.proFeatZip, free: '—', pro: t.proFeatZipPro },
    { label: t.proFeatPdfMerge, free: t.proFeatPdfMergeFree, pro: t.proFeatPdfMergePro },
    { label: t.proFeatPdfSplit, free: t.proFeatPdfSplitFree, pro: t.proFeatPdfSplitPro },
    { label: t.proFeatVideo, free: t.proFeatVideoFree, pro: t.proFeatVideoPro },
    { label: t.proFeatExif, free: t.proFeatExifFree, pro: t.proFeatExifPro },
    { label: t.proFeatPresets, free: t.proFeatPresetsFree, pro: t.proFeatPresetsPro },
    { label: t.proFeatSuite, free: t.proFeatSuiteFree, pro: t.proFeatSuitePro },
  ];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setError(t.proEmptyKeyError);
      return;
    }

    setVerifying(true);
    try {
      const result = await verifyLicenseKey(trimmed);
      if (!result.ok || !result.license) {
        setError(result.error || t.proVerifyFailed);
        return;
      }
      setJustActivated(true);
      onActivate(result.license);
      setKeyInput('');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.12] bg-[#12151A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-white/[0.08] px-6 py-5">
          <div>
            <h2 id="pro-modal-title" className="font-display text-[20px] font-semibold text-[#EEF0F4]">
              {license ? t.proModalTitleActive : t.proModalTitleFree}
            </h2>
            <p className="mt-1 text-[13px] text-[#98A2B3]">
              {license ? t.proModalSubActive : t.proModalSubFree}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.dismissMessage}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#7D8798] transition-colors hover:bg-white/[0.06] hover:text-[#EEF0F4]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[78vh] space-y-6 overflow-y-auto px-6 py-5">
          {license ? (
            <div className="space-y-4 rounded-xl border border-[#22C55E]/25 bg-[#22C55E]/[0.06] p-4">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#4ADE80]">
                <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                {justActivated ? t.proVerifiedUnlocked : t.proSignatureValid}
              </div>
              <dl className="grid grid-cols-1 gap-2.5 text-[12.5px] sm:grid-cols-2">
                <div>
                  <dt className="text-[#7D8798]">{t.proEmailLabel}</dt>
                  <dd className="mt-0.5 font-mono-num text-[#EEF0F4]">{license.payload.email}</dd>
                </div>
                <div>
                  <dt className="text-[#7D8798]">{t.proOrderIdLabel}</dt>
                  <dd className="mt-0.5 font-mono-num text-[#EEF0F4]">{license.payload.orderId}</dd>
                </div>
                <div>
                  <dt className="text-[#7D8798]">{t.proIssuedDateLabel}</dt>
                  <dd className="mt-0.5 font-mono-num text-[#EEF0F4]">
                    {new Date(license.payload.iat * 1000).toLocaleDateString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7D8798]">{t.proVerificationLabel}</dt>
                  <dd className="mt-0.5 text-[#CBD2DC]">{t.proVerificationValue}</dd>
                </div>
              </dl>
              <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setJustActivated(false);
                    onDeactivate();
                  }}
                  className="text-[12px] font-medium text-[#98A2B3] hover:text-[#F87171]"
                >
                  {t.proRemoveLicense}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Clean Free vs Pro matrix */}
              <div className="overflow-hidden rounded-xl border border-white/[0.08]">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="border-b border-white/[0.08] bg-[#0B0D10]/80 text-[#98A2B3]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">{t.proColCapability}</th>
                      <th className="px-3 py-2.5 font-medium">{t.proColFree}</th>
                      <th className="px-3.5 py-2.5 font-medium text-[#93C5FD]">{t.proColPro}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {features.map((row) => (
                      <tr key={row.label} className="bg-[#12151A]">
                        <td className="px-3.5 py-2.5 text-[#EEF0F4]">{row.label}</td>
                        <td className="px-3 py-2.5 text-[#7D8798]">{row.free}</td>
                        <td className="px-3.5 py-2.5 font-medium text-[#CBD2DC]">
                          <span className="inline-flex items-center gap-1">
                            <Check className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
                            {row.pro}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Offline ECDSA license key unlock form */}
              <form onSubmit={handleSubmit} className="space-y-3">
                <label
                  htmlFor="license-key-input"
                  className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#EEF0F4]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
                  {t.proEnterKeyLabel}
                </label>
                <textarea
                  id="license-key-input"
                  rows={3}
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="DROP-PRO-eyJ2IjoxLCJ0aWVyIjoicHJvIi..."
                  className="font-mono-num w-full resize-none rounded-lg border border-white/[0.12] bg-[#0B0D10] p-3 text-[12px] leading-relaxed text-[#EEF0F4] placeholder-[#5B6474] focus:border-[#3B82F6] focus:outline-none"
                />

                {error && (
                  <p className="flex items-start gap-1.5 text-[12px] text-[#F87171]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[11.5px] text-[#7D8798]">
                    {t.proVerifyHint}
                  </span>
                  <button
                    type="submit"
                    disabled={verifying}
                    className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[#3B82F6] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#60A5FA] disabled:opacity-50"
                  >
                    {verifying ? t.proVerifying : t.proVerifyUnlockBtn}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
