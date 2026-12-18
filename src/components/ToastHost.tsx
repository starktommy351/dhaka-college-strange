import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../types/app';

interface ToastHostProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastHost: React.FC<ToastHostProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4 sm:bottom-6"
    >
      {toasts.map((item) => {
        const Icon =
          item.kind === 'success'
            ? CheckCircle2
            : item.kind === 'error' || item.kind === 'warning'
              ? AlertCircle
              : Info;
        const tone =
          item.kind === 'success'
            ? 'border-emerald-500/30 text-emerald-900 dark:text-emerald-200 bg-emerald-50/95 dark:bg-[#0D211B]/95'
            : item.kind === 'error'
              ? 'border-rose-500/30 text-rose-900 dark:text-rose-200 bg-rose-50/95 dark:bg-[#261117]/95'
              : item.kind === 'warning'
                ? 'border-amber-500/30 text-amber-900 dark:text-amber-200 bg-amber-50/95 dark:bg-[#251A09]/95'
                : 'border-[#D9E2E7] dark:border-[#213038] text-[#0E171C] dark:text-[#F1F5F7] bg-white/95 dark:bg-[#111A1F]/95';

        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto animate-toast-in flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg backdrop-blur-md ${tone}`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
