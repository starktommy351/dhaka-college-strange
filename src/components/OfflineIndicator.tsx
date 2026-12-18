import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Language } from '../types/app';
import { tCopy } from '../lib/i18n';

interface OfflineIndicatorProps {
  lang: Language;
  reconnecting?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang, reconnecting = false }) => {
  const isOnline = useOnlineStatus();
  const t = tCopy(lang);

  if (isOnline && !reconnecting) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 z-50 -translate-x-1/2 max-w-[92vw] inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/95 dark:bg-amber-950/95 px-4 py-2 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-sm"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span className="truncate">{!isOnline ? t.offlineBanner : t.reconnectingBanner}</span>
    </div>
  );
};
