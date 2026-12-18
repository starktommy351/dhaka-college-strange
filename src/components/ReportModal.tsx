import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { Language, ReportReason } from '../types/app';
import { SCHEMA_LIMITS } from '../types/app';
import { REPORT_REASONS, tCopy } from '../lib/i18n';

interface ReportModalProps {
  open: boolean;
  lang: Language;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (reason: ReportReason, details: string) => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  lang,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const t = tCopy(lang);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(reason, details.trim().slice(0, SCHEMA_LIMITS.reportDetailsMaxLength));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D9E2E7] dark:bg-[#213038] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            <h2 id="report-modal-title" className="font-display text-xl font-bold text-[#0E171C] dark:text-[#F1F5F7]">
              {t.reportTitle}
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

        <p className="mt-2.5 text-xs leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">
          {t.reportDisclaimer}
        </p>

        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">{t.reportTitle}</legend>
          {REPORT_REASONS.map((r) => (
            <label
              key={r}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl border px-3.5 py-2 text-sm cursor-pointer transition-colors ${
                reason === r
                  ? 'border-rose-500/60 bg-rose-50 dark:bg-rose-950/35 text-[#0E171C] dark:text-[#F1F5F7]'
                  : 'border-[#D9E2E7] dark:border-[#213038] text-[#354650] dark:text-[#C5D3DB] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A]'
              }`}
            >
              <input
                type="radio"
                name="reportReason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="h-4 w-4 accent-rose-600"
              />
              <span>{t.reasons[r]}</span>
            </label>
          ))}
        </fieldset>

        <div className="mt-4">
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value.slice(0, SCHEMA_LIMITS.reportDetailsMaxLength))}
            placeholder={t.reportDetailsPlaceholder}
            rows={2}
            className="w-full rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3.5 py-2.5 text-sm text-[#0E171C] dark:text-[#F1F5F7] placeholder:text-[#748793] focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          />
          <div className="mt-1 text-right text-[11px] tabular-nums text-[#52646F] dark:text-[#8EA3AF]">
            {details.length}/{SCHEMA_LIMITS.reportDetailsMaxLength}
          </div>
        </div>

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] text-sm font-medium text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? '...' : t.submitReport}
          </button>
        </div>
      </form>
    </div>
  );
};
