import React, { useState } from 'react';
import type { DailyStats, Language } from '../../types/app';
import { tCopy } from '../../lib/i18n';

interface SevenDayChartProps {
  data: DailyStats[];
  lang: Language;
}

export const SevenDayChart: React.FC<SevenDayChartProps> = ({ data, lang }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const t = tCopy(lang);

  const maxVal = Math.max(
    4,
    ...data.map((d) => Math.max(d.totalChats, d.totalMessages)),
  );

  const width = 640;
  const height = 210;
  const padX = 28;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / Math.max(data.length, 1);

  return (
    <div className="rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-[#0E171C] dark:text-[#F1F5F7]">
          {t.adminChartTitle}
        </h2>
        <div className="flex items-center gap-4 text-xs text-[#52646F] dark:text-[#8EA3AF]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#047857] dark:bg-[#10B981]" aria-hidden="true" />
            {t.adminChartChats}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#3B82F6] dark:bg-[#60A5FA]" aria-hidden="true" />
            {t.adminChartMessages}
          </span>
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[360px]"
          role="img"
          aria-label={t.adminChartTitle}
        >
          {[0, 0.5, 1].map((step) => {
            const y = padTop + plotH * (1 - step);
            return (
              <g key={step}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-[#D9E2E7] dark:text-[#213038]"
                  strokeWidth="1"
                  strokeDasharray={step === 0 ? undefined : '3 4'}
                />
                <text
                  x={padX - 6}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#677A85] dark:fill-[#7D94A1] text-[10px] tabular-nums"
                >
                  {Math.round(maxVal * step)}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const cx = padX + groupW * i + groupW / 2;
            const barW = Math.min(20, groupW * 0.28);
            const chatH = Math.max(2, (d.totalChats / maxVal) * plotH);
            const msgH = Math.max(2, (d.totalMessages / maxVal) * plotH);
            const shortLabel = d.date.slice(5);
            const isHover = hoverIdx === i;

            return (
              <g
                key={d.date}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                {isHover && (
                  <rect
                    x={padX + groupW * i + 4}
                    y={padTop - 6}
                    width={groupW - 8}
                    height={plotH + 10}
                    rx="8"
                    className="fill-[#EDF2F4] dark:fill-[#17232A]"
                  />
                )}
                <rect
                  x={cx - barW - 2}
                  y={padTop + plotH - chatH}
                  width={barW}
                  height={chatH}
                  rx="4"
                  className="fill-[#047857] dark:fill-[#10B981] transition-opacity"
                />
                <rect
                  x={cx + 2}
                  y={padTop + plotH - msgH}
                  width={barW}
                  height={msgH}
                  rx="4"
                  className="fill-[#3B82F6] dark:fill-[#60A5FA] transition-opacity"
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#52646F] dark:fill-[#8EA3AF] text-[10px] tabular-nums"
                >
                  {shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {hoverIdx !== null && data[hoverIdx] && (
        <div className="mt-2 text-xs tabular-nums text-[#52646F] dark:text-[#8EA3AF]">
          {data[hoverIdx].date} · {t.adminChartChats}:{' '}
          <strong className="text-[#0E171C] dark:text-[#F1F5F7]">{data[hoverIdx].totalChats}</strong> ·{' '}
          {t.adminChartMessages}:{' '}
          <strong className="text-[#0E171C] dark:text-[#F1F5F7]">{data[hoverIdx].totalMessages}</strong>
        </div>
      )}
    </div>
  );
};
