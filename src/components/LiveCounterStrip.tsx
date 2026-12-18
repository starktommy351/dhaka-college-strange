import React from 'react';
import type { Language, LiveCounters } from '../types/app';
import { tCopy } from '../lib/i18n';

interface LiveCounterStripProps {
  counters: LiveCounters;
  lang: Language;
  compact?: boolean;
}

export const LiveCounterStrip: React.FC<LiveCounterStripProps> = ({
  counters,
  lang,
  compact = false,
}) => {
  const t = tCopy(lang);

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#52646F] dark:text-[#8EA3AF] ${
        compact ? 'text-xs' : 'text-sm'
      }`}
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-2 font-medium text-[#0E171C] dark:text-[#F1F5F7]">
        <span
          className={`h-2 w-2 rounded-full shrink-0 ${
            counters.connected ? 'bg-[#10B981]' : 'bg-amber-500'
          }`}
          aria-hidden="true"
        />
        <span key={`on-${counters.online}`} className="tabular-nums animate-counter-bump inline-block">
          {counters.online}
        </span>{' '}
        <span className="font-normal text-[#52646F] dark:text-[#8EA3AF]">{t.onlineNow}</span>
      </span>

      <span aria-hidden="true" className="opacity-45">
        ·
      </span>

      <span>
        <span
          key={`ch-${counters.chatting}`}
          className="tabular-nums font-medium text-[#0E171C] dark:text-[#F1F5F7] animate-counter-bump inline-block"
        >
          {counters.chatting}
        </span>{' '}
        {t.chatting}
      </span>

      <span aria-hidden="true" className="opacity-45">
        ·
      </span>

      <span>
        <span
          key={`wa-${counters.waiting}`}
          className="tabular-nums font-medium text-[#0E171C] dark:text-[#F1F5F7] animate-counter-bump inline-block"
        >
          {counters.waiting}
        </span>{' '}
        {t.waiting}
      </span>
    </div>
  );
};
