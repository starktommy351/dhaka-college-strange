import React from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { Language } from '../types/app';
import { tCopy } from '../lib/i18n';

export type LegalDocType = 'privacy' | 'terms' | 'safety' | null;

interface LegalModalProps {
  docType: LegalDocType;
  lang: Language;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ docType, lang, onClose }) => {
  if (!docType) return null;
  const t = tCopy(lang);
  const title =
    docType === 'privacy' ? t.privacy : docType === 'terms' ? t.terms : t.safety;
  const paragraphs =
    docType === 'privacy' ? t.privacyBody : docType === 'terms' ? t.termsBody : t.safetyBody;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-6 shadow-2xl max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D9E2E7] dark:bg-[#213038] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#047857] dark:text-[#10B981] shrink-0" aria-hidden="true" />
            <h2 id="legal-modal-title" className="font-display text-xl font-bold text-[#0E171C] dark:text-[#F1F5F7]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#52646F] dark:text-[#8EA3AF] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3.5 text-sm leading-relaxed text-[#354650] dark:text-[#C5D3DB]">
          {paragraphs.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        <p className="mt-5 pt-4 border-t border-[#D9E2E7] dark:border-[#213038] text-xs text-[#52646F] dark:text-[#8EA3AF]">
          {t.disclaimerShort}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#031F16] text-sm font-semibold hover:bg-[#065F46] dark:hover:bg-[#059669] transition-colors cursor-pointer"
        >
          {t.close}
        </button>
      </div>
    </div>
  );
};
