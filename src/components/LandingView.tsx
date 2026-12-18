import React from 'react';
import { ArrowLeft, ArrowRight, Globe, Moon, ShieldAlert, Sun } from 'lucide-react';
import type {
  AppSettings,
  AppView,
  BanRecord,
  Language,
  LiveCounters,
  Theme,
} from '../types/app';
import { tCopy } from '../lib/i18n';
import { BrandMark } from './BrandMark';
import { LiveCounterStrip } from './LiveCounterStrip';
import { PWAInstallButton } from './PWAInstallButton';
import type { LegalDocType } from './LegalModal';

interface LandingViewProps {
  mode: Extract<AppView, 'landing' | 'home'>;
  lang: Language;
  theme: Theme;
  counters: LiveCounters;
  settings: AppSettings;
  acceptedAge: boolean;
  ageError: boolean;
  matchLang: 'any' | 'en' | 'bn';
  ban: BanRecord | null;
  authDisabled: boolean;
  isConnecting: boolean;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onChangeAge: (checked: boolean) => void;
  onChangeMatchLang: (pref: 'any' | 'en' | 'bn') => void;
  onFindStranger: () => void;
  onSwitchMode: (mode: 'landing' | 'home') => void;
  onOpenLegal: (doc: Exclude<LegalDocType, null>) => void;
  onOpenAdmin: () => void;
  onRetryAuth: () => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  mode,
  lang,
  theme,
  counters,
  settings,
  acceptedAge,
  ageError,
  matchLang,
  ban,
  authDisabled,
  isConnecting,
  onToggleLang,
  onToggleTheme,
  onChangeAge,
  onChangeMatchLang,
  onFindStranger,
  onSwitchMode,
  onOpenLegal,
  onOpenAdmin,
  onRetryAuth,
}) => {
  const t = tCopy(lang);
  const announcement =
    lang === 'bn'
      ? settings.announcementBn || settings.announcementEn
      : settings.announcementEn || settings.announcementBn;

  const isBanned = Boolean(ban && ban.active && ban.severity !== 'warning');
  const banExpiryText =
    ban?.severity === 'permanent'
      ? t.bannedPermanent
      : ban?.expiresAt?.toMillis
        ? `${t.bannedUntil} ${new Date(ban.expiresAt.toMillis()).toLocaleString()}`
        : t.bannedTitle;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F6F8F9] dark:bg-[#090F12]">
      {/* Compact single-row header */}
      <header className="w-full border-b border-[#D9E2E7] dark:border-[#213038] bg-white/80 dark:bg-[#090F12]/80 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2.5 sm:gap-4 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => onSwitchMode('landing')}
            className="inline-flex min-w-0 items-center gap-2 sm:gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-lg"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-sm sm:text-lg font-bold tracking-tight text-[#0E171C] dark:text-[#F1F5F7] truncate">
              {t.brand}
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-3 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Toggle language"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.languageToggle}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors shrink-0 cursor-pointer"
              aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Optional admin announcement banner */}
      {announcement && (
        <div className="border-b border-[#D9E2E7] dark:border-[#213038] bg-[#EDF2F4] dark:bg-[#111A1F]">
          <div className="mx-auto max-w-5xl px-4 py-2 text-center text-xs sm:text-sm text-[#0E171C] dark:text-[#D1DEE5] sm:px-6">
            {announcement}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-14">
        {mode === 'landing' ? (
          <div className="space-y-14 sm:space-y-16">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Primary focal column */}
              <section className="lg:col-span-7">
                <LiveCounterStrip counters={counters} lang={lang} />

                <h1
                  className="mt-5 font-display font-bold tracking-tight text-[#0E171C] dark:text-[#F1F5F7] leading-[1.08]"
                  style={{
                    fontSize: 'clamp(2.1rem, 4.8vw, 3.6rem)',
                    textWrap: 'balance',
                  }}
                >
                  {t.heroHeadline}
                </h1>

                <p className="mt-4 max-w-[56ch] text-base leading-relaxed text-[#52646F] dark:text-[#8EA3AF] sm:text-lg">
                  {t.heroSub}
                </p>

                {/* Auth disabled / Maintenance / Ban notices */}
                {authDisabled && (
                  <div className="mt-6 rounded-2xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-950 dark:text-amber-100">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-semibold">{t.authDisabledTitle}</p>
                        <p className="mt-1 text-xs leading-relaxed opacity-90">{t.authDisabledDesc}</p>
                        <button
                          type="button"
                          onClick={onRetryAuth}
                          className="mt-3 min-h-[38px] rounded-lg border border-amber-600/30 px-3 text-xs font-semibold hover:bg-amber-500/10 cursor-pointer"
                        >
                          {t.retryConnect}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {settings.maintenanceMode && (
                  <div className="mt-6 rounded-2xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-950 dark:text-amber-100">
                    <p className="font-semibold">{t.maintenanceTitle}</p>
                    <p className="mt-1 text-xs opacity-90">{t.maintenanceDesc}</p>
                  </div>
                )}

                {isBanned && (
                  <div className="mt-6 rounded-2xl border border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-950 dark:text-rose-100">
                    <p className="font-semibold">{t.bannedTitle}</p>
                    <p className="mt-1 text-xs opacity-90">{banExpiryText}</p>
                  </div>
                )}

                {/* Match Language segmented control */}
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">
                    {t.langPrefLabel}
                  </span>
                  <div
                    className="inline-flex items-center gap-1 rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#EDF2F4] dark:bg-[#111A1F] p-1"
                    role="group"
                    aria-label={t.langPrefLabel}
                  >
                    {(
                      [
                        ['any', t.langAny],
                        ['bn', t.langBn],
                        ['en', t.langEn],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onChangeMatchLang(val)}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          matchLang === val
                            ? 'bg-white dark:bg-[#17232A] text-[#0E171C] dark:text-[#F1F5F7] shadow-xs'
                            : 'text-[#52646F] dark:text-[#8EA3AF] hover:text-[#0E171C] dark:hover:text-[#F1F5F7]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 18+ and rules checkbox */}
                <div className="mt-6">
                  <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-[#354650] dark:text-[#C5D3DB]">
                    <input
                      type="checkbox"
                      checked={acceptedAge}
                      onChange={(e) => onChangeAge(e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#8EA3AF] accent-[#047857] dark:accent-[#10B981]"
                    />
                    <span className="leading-snug">{t.ageCheckLabel}</span>
                  </label>
                  {ageError && (
                    <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                      {t.ageCheckError}
                    </p>
                  )}
                </div>

                {/* Two primary flow buttons */}
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={onFindStranger}
                    disabled={settings.maintenanceMode || isBanned}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#047857] dark:bg-[#10B981] px-7 text-base font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all whitespace-nowrap cursor-pointer"
                  >
                    <span>{isConnecting ? t.connecting : t.findStranger}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onSwitchMode('home')}
                    className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-6 text-sm font-semibold text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {t.goBackHome}
                  </button>
                </div>
              </section>

              {/* Right panel: 100% live server status & steps (zero hardcoded chat data) */}
              <aside className="lg:col-span-5">
                <div className="rounded-3xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-6 sm:p-7">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">
                      {lang === 'bn' ? 'লাইভ অবস্থা' : 'Live right now'}
                    </p>
                    {counters.connected ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7]">
                        <span className="h-2 w-2 rounded-full bg-[#10B981]" aria-hidden="true" />
                        {t.statusConnected}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={onRetryAuth}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                        title={t.retryConnect}
                      >
                        <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                        {t.connecting}
                      </button>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-3 border-b border-[#D9E2E7] dark:border-[#213038] pb-6">
                    <div>
                      <p
                        key={`card-on-${counters.online}`}
                        className="font-display text-3xl font-bold tabular-nums text-[#0E171C] dark:text-[#F1F5F7] animate-counter-bump"
                      >
                        {counters.connected ? counters.online : '—'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#52646F] dark:text-[#8EA3AF]">{t.onlineNow}</p>
                    </div>
                    <div>
                      <p
                        key={`card-ch-${counters.chatting}`}
                        className="font-display text-3xl font-bold tabular-nums text-[#047857] dark:text-[#10B981] animate-counter-bump"
                      >
                        {counters.connected ? counters.chatting : '—'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#52646F] dark:text-[#8EA3AF]">{t.chatting}</p>
                    </div>
                    <div>
                      <p
                        key={`card-wa-${counters.waiting}`}
                        className="font-display text-3xl font-bold tabular-nums text-[#0E171C] dark:text-[#F1F5F7] animate-counter-bump"
                      >
                        {counters.connected ? counters.waiting : '—'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#52646F] dark:text-[#8EA3AF]">{t.waiting}</p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-4 text-left">
                    {t.howSteps.map((step, i) => (
                      <div key={i}>
                        <p className="text-sm font-semibold text-[#0E171C] dark:text-[#F1F5F7]">
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">
                          {step.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            </div>

            {/* Clean below-the-fold community & privacy rules strip */}
            <section className="border-t border-[#D9E2E7] dark:border-[#213038] pt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {t.rules.map((rule, idx) => (
                <div key={idx} className="space-y-1.5">
                  <h2 className="text-sm font-semibold text-[#0E171C] dark:text-[#F1F5F7]">
                    {rule.title}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">
                    {rule.body}
                  </p>
                </div>
              ))}
            </section>
          </div>
        ) : (
          /* Home instructions & community rules view */
          <section className="mx-auto w-full max-w-3xl">
            <button
              type="button"
              onClick={() => onSwitchMode('landing')}
              className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#52646F] dark:text-[#8EA3AF] hover:text-[#0E171C] dark:hover:text-[#F1F5F7] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t.brand}</span>
            </button>

            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#0E171C] dark:text-[#F1F5F7] sm:text-4xl">
              {t.homeTitle}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">
              {t.homeLead}
            </p>

            <div className="mt-8 grid gap-6 sm:grid-cols-2 border-t border-[#D9E2E7] dark:border-[#213038] pt-8">
              {t.rules.map((rule, idx) => (
                <div key={idx} className="space-y-1.5">
                  <h2 className="text-base font-semibold text-[#0E171C] dark:text-[#F1F5F7]">
                    {rule.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">
                    {rule.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 border-t border-[#D9E2E7] dark:border-[#213038] pt-8 grid gap-5 sm:grid-cols-3">
              {t.howSteps.map((step, idx) => (
                <div key={idx}>
                  <h3 className="text-sm font-semibold text-[#0E171C] dark:text-[#F1F5F7]">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">{step.body}</p>
                </div>
              ))}
            </div>

            {!acceptedAge && (
              <div className="mt-8">
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-[#354650] dark:text-[#C5D3DB]">
                  <input
                    type="checkbox"
                    checked={acceptedAge}
                    onChange={(e) => onChangeAge(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#8EA3AF] accent-[#047857] dark:accent-[#10B981]"
                  />
                  <span className="leading-snug">{t.ageCheckLabel}</span>
                </label>
                {ageError && (
                  <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                    {t.ageCheckError}
                  </p>
                )}
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onFindStranger}
                disabled={settings.maintenanceMode || isBanned}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#047857] dark:bg-[#10B981] px-7 text-base font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>{isConnecting ? t.connecting : t.findStranger}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <LiveCounterStrip counters={counters} lang={lang} compact />
            </div>
          </section>
        )}
      </main>

      {/* Quiet footer */}
      <footer className="border-t border-[#D9E2E7] dark:border-[#213038]">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-5 text-xs text-[#52646F] dark:text-[#8EA3AF] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{t.disclaimerShort}</p>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Footer links">
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-[#0E171C] dark:hover:text-[#F1F5F7] underline-offset-4 hover:underline cursor-pointer"
            >
              {t.privacy}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-[#0E171C] dark:hover:text-[#F1F5F7] underline-offset-4 hover:underline cursor-pointer"
            >
              {t.terms}
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('safety')}
              className="hover:text-[#0E171C] dark:hover:text-[#F1F5F7] underline-offset-4 hover:underline cursor-pointer"
            >
              {t.safety}
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="hover:text-[#0E171C] dark:hover:text-[#F1F5F7] underline-offset-4 hover:underline cursor-pointer"
            >
              {t.adminLink}
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
};
