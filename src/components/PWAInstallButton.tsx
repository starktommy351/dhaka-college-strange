import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/app';
import { tCopy } from '../lib/i18n';

interface PWAInstallButtonProps {
  lang: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOS, setShowIOS] = useState(false);
  const t = tCopy(lang);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-3 py-1.5 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        aria-label={t.installApp}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOS(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-3 py-1.5 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.installIOS}</span>
        </button>

        {showIOS && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="text-lg font-semibold text-[#0E171C] dark:text-[#F1F5F7]">
                  {t.iosTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOS(false)}
                  aria-label={t.close}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#52646F] dark:text-[#8EA3AF] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-sm text-[#52646F] dark:text-[#8EA3AF]">
                <li>1. {t.iosStep1}</li>
                <li>2. {t.iosStep2}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOS(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#031F16] text-sm font-semibold hover:bg-[#065F46] dark:hover:bg-[#059669] transition-colors cursor-pointer"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
