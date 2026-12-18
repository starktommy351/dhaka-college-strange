import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Language, LiveCounters } from '../types/app';
import { tCopy } from '../lib/i18n';
import { BrandMark } from './BrandMark';
import { LiveCounterStrip } from './LiveCounterStrip';

interface SearchingViewProps {
  lang: Language;
  counters: LiveCounters;
  onCancel: () => void;
}

export const SearchingView: React.FC<SearchingViewProps> = ({ lang, counters, onCancel }) => {
  const [elapsed, setElapsed] = useState(0);
  const t = tCopy(lang);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F6F8F9] dark:bg-[#090F12] px-6 text-center">
      <div className="relative flex h-36 w-36 items-center justify-center" aria-hidden="true">
        <span className="animate-radar-ring absolute inset-0 rounded-full border border-[#047857]/35 dark:border-[#10B981]/40" />
        <span
          className="animate-radar-ring absolute inset-3 rounded-full border border-[#047857]/25 dark:border-[#10B981]/30"
          style={{ animationDelay: '700ms' }}
        />
        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] shadow-sm">
          <BrandMark className="h-9 w-9" />
        </div>
      </div>

      <h1 className="mt-8 font-display text-2xl font-bold tracking-tight text-[#0E171C] dark:text-[#F1F5F7] sm:text-3xl">
        {t.searchingTitle}
      </h1>
      <p className="mt-2 max-w-md text-sm text-[#52646F] dark:text-[#8EA3AF]">{t.searchingSub}</p>

      <div className="mt-4 font-mono text-sm tabular-nums text-[#047857] dark:text-[#10B981]">
        {mm}:{ss}
      </div>

      <div className="mt-5">
        <LiveCounterStrip counters={counters} lang={lang} compact />
      </div>

      {elapsed >= 30 && (
        <div className="mt-7 max-w-md animate-msg-in rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-5 py-4 text-left text-xs leading-relaxed text-[#354650] dark:text-[#C5D3DB]">
          <span className="font-semibold text-[#047857] dark:text-[#10B981]">{t.waitTipLabel}: </span>
          {t.waitTip30}
        </div>
      )}

      <button
        type="button"
        onClick={onCancel}
        className="mt-9 inline-flex min-h-[48px] min-w-[160px] items-center justify-center gap-2 rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-6 text-sm font-semibold text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
        <span>{t.cancel}</span>
      </button>
    </div>
  );
};
