import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Flag,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { tCopy } from '../../lib/i18n';
import {
  DEFAULT_APP_SETTINGS,
  SCHEMA_LIMITS,
  type AppSettings,
  type BanSeverity,
  type DailyStats,
  type Language,
  type LiveCounters,
  type ReportReason,
  type ReportStatus,
} from '../../types/app';
import { SevenDayChart } from './SevenDayChart';

interface AdminPanelProps {
  lang: Language;
  counters: LiveCounters;
  settings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  onBackToApp: () => void;
  onToast: (kind: 'success' | 'error' | 'info' | 'warning', message: string) => void;
}

type AdminTab = 'overview' | 'reports' | 'bans' | 'settings';

interface ApiReport {
  id: string;
  roomId: string;
  reportedBrowserId: string;
  reason: ReportReason;
  details: string;
  messages: Array<{ slot: 'a' | 'b'; text: string; ts: number }>;
  messageCount: number;
  status: ReportStatus;
  adminNote: string;
  createdAtMs: number;
}

interface ApiBan {
  browserId: string;
  reason: string;
  severity: BanSeverity;
  active: boolean;
  reportCount: number;
  expiresAtMs: number | null;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  lang,
  counters,
  settings,
  onSettingsUpdated,
  onBackToApp,
  onToast,
}) => {
  const t = tCopy(lang);
  // Session token held strictly in memory (never stored in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [liveStats, setLiveStats] = useState<DailyStats[]>([]);
  const [queueLength, setQueueLength] = useState(0);
  const [liveCounters, setLiveCounters] = useState({
    online: counters.online,
    chatting: counters.chatting,
    waiting: counters.waiting,
  });

  useEffect(() => {
    setLiveCounters({
      online: counters.online,
      chatting: counters.chatting,
      waiting: counters.waiting,
    });
    setQueueLength(counters.waiting);
  }, [counters.online, counters.chatting, counters.waiting]);
  const [reports, setReports] = useState<ApiReport[]>([]);
  const [reportFilter, setReportFilter] = useState<'open' | 'all'>('open');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [modNote, setModNote] = useState('');
  const [bans, setBans] = useState<ApiBan[]>([]);
  const [manualBanId, setManualBanId] = useState('');
  const [manualBanReason, setManualBanReason] = useState('');
  const [manualBanSeverity, setManualBanSeverity] = useState<BanSeverity>('temp_24h');

  const [formSettings, setFormSettings] = useState<AppSettings>(settings);
  const [bannedWordsText, setBannedWordsText] = useState((settings.bannedWords || []).join('\n'));
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    void fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d: { needsSetup?: boolean }) => {
        setNeedsSetup(Boolean(d.needsSetup));
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const authHeaders = useCallback(
    (): HeadersInit => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token],
  );

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = await res.json();
      setLiveCounters(data.counters ?? { online: 0, chatting: 0, waiting: 0 });
      setQueueLength(Number(data.queueLength ?? 0));
      setLiveStats(Array.isArray(data.stats) ? data.stats : []);
      setReports(Array.isArray(data.reports) ? data.reports : []);
      setBans(Array.isArray(data.bans) ? data.bans : []);
      if (data.settings) {
        const merged = { ...DEFAULT_APP_SETTINGS, ...data.settings };
        setFormSettings(merged);
        setBannedWordsText((merged.bannedWords || []).join('\n'));
      }
    } catch {
      onToast('error', 'Failed to refresh dashboard.');
    } finally {
      setLoadingData(false);
    }
  }, [token, authHeaders, onToast]);

  useEffect(() => {
    if (token) void loadDashboard();
  }, [token, loadDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (needsSetup && passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setSubmittingAuth(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setNeedsSetup(false);
      setPasscode('');
      setConfirmPasscode('');
      setToken(data.token);
    } catch {
      setAuthError('Network error.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
    setToken(null);
  };

  const applyReportAction = async (
    report: ApiReport,
    status: ReportStatus,
    banSeverity?: BanSeverity,
  ) => {
    const res = await fetch(`/api/admin/reports/${report.id}/action`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ status, banSeverity, adminNote: modNote.trim().slice(0, 300) }),
    });
    if (res.ok) {
      setModNote('');
      onToast('success', 'Action saved.');
      void loadDashboard();
    } else {
      onToast('error', 'Could not apply action.');
    }
  };

  const handleManualBan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/bans', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        browserId: manualBanId.trim(),
        reason: manualBanReason.trim(),
        severity: manualBanSeverity,
      }),
    });
    if (res.ok) {
      setManualBanId('');
      setManualBanReason('');
      onToast('success', 'Restriction added.');
      void loadDashboard();
    } else {
      onToast('warning', 'Invalid ID or input.');
    }
  };

  const handleUnban = async (browserId: string) => {
    const res = await fetch(`/api/admin/bans/${encodeURIComponent(browserId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      onToast('success', 'Restriction lifted.');
      void loadDashboard();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const bannedWords = bannedWordsText
        .split(/[\n,]+/)
        .map((w) => w.trim().slice(0, SCHEMA_LIMITS.bannedWordMaxLength))
        .filter(Boolean)
        .slice(0, SCHEMA_LIMITS.maxBannedWords);
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ ...formSettings, bannedWords }),
      });
      if (res.ok) {
        const data = await res.json();
        const next = { ...DEFAULT_APP_SETTINGS, ...data.settings };
        onSettingsUpdated(next);
        onToast('success', t.adminSettingsSaved);
      } else {
        onToast('error', 'Failed to save settings.');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const todayStats = liveStats[liveStats.length - 1] ?? { date: '', totalChats: 0, totalMessages: 0, totalReports: 0 };

  const filteredReports = useMemo(
    () => (reportFilter === 'open' ? reports.filter((r) => r.status === 'open') : reports),
    [reports, reportFilter],
  );
  const selectedReport = reports.find((r) => r.id === selectedReportId) ?? filteredReports[0] ?? null;

  if (checking) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F6F8F9] dark:bg-[#090F12] text-sm text-[#52646F] dark:text-[#8EA3AF]">
        Loading...
      </div>
    );
  }

  if (!token) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F6F8F9] dark:bg-[#090F12] px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-7 shadow-sm">
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#52646F] dark:text-[#8EA3AF] hover:text-[#0E171C] dark:hover:text-[#F1F5F7] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.adminBackApp}</span>
          </button>

          <div className="mt-5 flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[#047857] dark:text-[#10B981]" />
            <h1 className="font-display text-2xl font-bold text-[#0E171C] dark:text-[#F1F5F7]">
              {needsSetup ? 'Set Admin Passcode' : t.adminSignInTitle}
            </h1>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#52646F] dark:text-[#8EA3AF]">
            {needsSetup
              ? 'First-time setup: choose a moderation passcode (minimum 6 characters). No email or Firebase setup needed.'
              : 'Enter your moderation passcode to review reported chats and live settings.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#354650] dark:text-[#C5D3DB]">
                Passcode
              </label>
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                required
                minLength={needsSetup ? 6 : 1}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3.5 text-sm text-[#0E171C] dark:text-[#F1F5F7] focus:outline-none focus:ring-2 focus:ring-[#10B981]/50"
              />
            </div>

            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-[#354650] dark:text-[#C5D3DB]">
                  Confirm Passcode
                </label>
                <input
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  required
                  minLength={6}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3.5 text-sm text-[#0E171C] dark:text-[#F1F5F7] focus:outline-none focus:ring-2 focus:ring-[#10B981]/50"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full min-h-[46px] rounded-xl bg-[#047857] dark:bg-[#10B981] text-sm font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
            >
              {submittingAuth ? '...' : needsSetup ? 'Save & Open Console' : t.adminLoginBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F6F8F9] dark:bg-[#090F12]">
      <header className="sticky top-0 z-30 border-b border-[#D9E2E7] dark:border-[#213038] bg-white/90 dark:bg-[#0E161B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToApp}
              aria-label={t.adminBackApp}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D9E2E7] dark:border-[#213038] text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <h1 className="truncate font-display text-lg font-bold text-[#0E171C] dark:text-[#F1F5F7]">
              {t.adminTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={loadingData}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#D9E2E7] dark:border-[#213038] text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
              aria-label="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D9E2E7] dark:border-[#213038] px-3 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.adminLogout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-[#EDF2F4] dark:bg-[#111A1F] p-1"
          role="tablist"
        >
          {(
            [
              ['overview', t.adminTabs.overview, BarChart3],
              ['reports', `${t.adminTabs.reports} (${reports.filter((r) => r.status === 'open').length})`, Flag],
              ['bans', t.adminTabs.bans, Ban],
              ['settings', t.adminTabs.settings, Settings],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-[#17232A] text-[#0E171C] dark:text-[#F1F5F7] shadow-xs'
                  : 'text-[#52646F] dark:text-[#8EA3AF] hover:text-[#0E171C] dark:hover:text-[#F1F5F7]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              {[
                { label: t.adminKpiOnline, value: liveCounters.online },
                { label: t.adminKpiActiveChats, value: Math.floor(liveCounters.chatting / 2) },
                { label: t.adminKpiQueue, value: queueLength },
                { label: t.adminKpiChatsToday, value: todayStats.totalChats },
                { label: t.adminKpiMsgsToday, value: todayStats.totalMessages },
              ].map((kpi, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-5"
                >
                  <p className="text-xs text-[#52646F] dark:text-[#8EA3AF]">{kpi.label}</p>
                  <p className="mt-2 font-display text-3xl font-bold tabular-nums text-[#0E171C] dark:text-[#F1F5F7]">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>
            <SevenDayChart data={liveStats} lang={lang} />
            <p className="text-xs text-[#52646F] dark:text-[#8EA3AF]">{t.adminReportPrivacyNote}</p>
          </div>
        )}

        {tab === 'reports' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#52646F] dark:text-[#8EA3AF]">{t.adminReportPrivacyNote}</p>
              <div className="inline-flex rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#EDF2F4] dark:bg-[#111A1F] p-1">
                <button
                  type="button"
                  onClick={() => setReportFilter('open')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium cursor-pointer ${
                    reportFilter === 'open'
                      ? 'bg-white dark:bg-[#17232A] text-[#0E171C] dark:text-[#F1F5F7]'
                      : 'text-[#52646F] dark:text-[#8EA3AF]'
                  }`}
                >
                  {t.adminFilterOpen}
                </button>
                <button
                  type="button"
                  onClick={() => setReportFilter('all')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium cursor-pointer ${
                    reportFilter === 'all'
                      ? 'bg-white dark:bg-[#17232A] text-[#0E171C] dark:text-[#F1F5F7]'
                      : 'text-[#52646F] dark:text-[#8EA3AF]'
                  }`}
                >
                  {t.adminFilterAll}
                </button>
              </div>
            </div>

            {filteredReports.length === 0 ? (
              <div className="rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-10 text-center text-sm text-[#52646F] dark:text-[#8EA3AF]">
                {t.adminNoReports}
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-5 rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] divide-y divide-[#D9E2E7] dark:divide-[#213038] overflow-hidden">
                  {filteredReports.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedReportId(r.id)}
                      className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        selectedReport?.id === r.id
                          ? 'bg-[#EDF2F4] dark:bg-[#17232A]'
                          : 'hover:bg-[#F6F8F9] dark:hover:bg-[#141F26]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-[#52646F] dark:text-[#8EA3AF]">
                        <span className="font-semibold text-[#0E171C] dark:text-[#F1F5F7]">
                          {t.reasons[r.reason]}
                        </span>
                        <span className="capitalize">{r.status}</span>
                      </div>
                      <div className="mt-1 text-xs text-[#52646F] dark:text-[#8EA3AF] tabular-nums">
                        {r.messageCount} msgs
                      </div>
                    </button>
                  ))}
                </div>

                {selectedReport && (
                  <div className="lg:col-span-7 rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D9E2E7] dark:border-[#213038] pb-3">
                      <h3 className="font-display text-lg font-bold text-[#0E171C] dark:text-[#F1F5F7]">
                        {t.reasons[selectedReport.reason]}
                      </h3>
                      <span className="text-xs font-medium capitalize text-[#52646F] dark:text-[#8EA3AF]">
                        {selectedReport.status}
                      </span>
                    </div>

                    {selectedReport.details && (
                      <p className="text-sm text-[#354650] dark:text-[#C5D3DB]">“{selectedReport.details}”</p>
                    )}

                    <div className="max-h-72 overflow-y-auto space-y-2 rounded-xl bg-[#F6F8F9] dark:bg-[#090F12] p-3.5">
                      {selectedReport.messages.length === 0 ? (
                        <p className="text-xs text-[#52646F] dark:text-[#8EA3AF]">
                          No messages were captured in this report.
                        </p>
                      ) : (
                        selectedReport.messages.map((m, i) => (
                          <div key={i} className="text-xs leading-relaxed text-[#0E171C] dark:text-[#E2ECF1]">
                            <span className="font-semibold text-[#52646F] dark:text-[#8EA3AF]">
                              Slot {m.slot.toUpperCase()}:{' '}
                            </span>
                            <span className="break-words">{m.text}</span>
                          </div>
                        ))
                      )}
                    </div>

                    <input
                      type="text"
                      value={modNote}
                      onChange={(e) => setModNote(e.target.value.slice(0, 300))}
                      placeholder={t.adminNoteLabel}
                      className="w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void applyReportAction(selectedReport, 'dismissed')}
                        className="min-h-[40px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] px-3.5 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7] cursor-pointer"
                      >
                        {t.adminDismiss}
                      </button>
                      <button
                        type="button"
                        onClick={() => void applyReportAction(selectedReport, 'warned', 'warning')}
                        className="min-h-[40px] rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-3.5 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                      >
                        {t.adminWarn}
                      </button>
                      <button
                        type="button"
                        onClick={() => void applyReportAction(selectedReport, 'banned', 'temp_1h')}
                        className="min-h-[40px] rounded-xl bg-rose-600/90 px-3.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        {t.adminBan1h}
                      </button>
                      <button
                        type="button"
                        onClick={() => void applyReportAction(selectedReport, 'banned', 'temp_24h')}
                        className="min-h-[40px] rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        {t.adminBan24h}
                      </button>
                      <button
                        type="button"
                        onClick={() => void applyReportAction(selectedReport, 'banned', 'permanent')}
                        className="min-h-[40px] rounded-xl bg-rose-800 px-3.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        {t.adminBanPerm}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'bans' && (
          <div className="space-y-5">
            <form
              onSubmit={handleManualBan}
              className="rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-5 grid gap-3 sm:grid-cols-12 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Session ID</label>
                <input
                  type="text"
                  value={manualBanId}
                  onChange={(e) => setManualBanId(e.target.value)}
                  required
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm font-mono text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Reason</label>
                <input
                  type="text"
                  value={manualBanReason}
                  onChange={(e) => setManualBanReason(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Duration</label>
                <select
                  value={manualBanSeverity}
                  onChange={(e) => setManualBanSeverity(e.target.value as BanSeverity)}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-2.5 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
                >
                  <option value="temp_1h">1h</option>
                  <option value="temp_24h">24h</option>
                  <option value="permanent">Permanent</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  Restrict
                </button>
              </div>
            </form>

            <div className="rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] overflow-x-auto">
              {bans.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#52646F] dark:text-[#8EA3AF]">{t.adminNoBans}</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D9E2E7] dark:border-[#213038] text-[#52646F] dark:text-[#8EA3AF]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Session ID</th>
                      <th className="px-4 py-3 font-medium">Severity</th>
                      <th className="px-4 py-3 font-medium">Reason</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D9E2E7] dark:divide-[#213038]">
                    {bans.map((b) => (
                      <tr key={b.browserId}>
                        <td className="px-4 py-3 font-mono text-[#0E171C] dark:text-[#F1F5F7]">
                          {b.browserId.slice(0, 14)}…
                        </td>
                        <td className="px-4 py-3 text-[#354650] dark:text-[#C5D3DB]">{b.severity}</td>
                        <td className="px-4 py-3 text-[#52646F] dark:text-[#8EA3AF] max-w-xs truncate">
                          {b.reason}
                        </td>
                        <td className="px-4 py-3 text-[#0E171C] dark:text-[#F1F5F7]">
                          {b.active ? 'Active' : 'Lifted'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {b.active && (
                            <button
                              type="button"
                              onClick={() => void handleUnban(b.browserId)}
                              className="min-h-[34px] rounded-lg border border-[#D9E2E7] dark:border-[#213038] px-3 text-xs font-medium text-[#0E171C] dark:text-[#F1F5F7] cursor-pointer"
                            >
                              {t.adminUnban}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-6 space-y-6"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  ['maintenanceMode', 'Maintenance mode'],
                  ['linkFilterEnabled', 'Block links / URLs'],
                  ['phoneFilterEnabled', 'Block phone numbers'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#D9E2E7] dark:border-[#213038] px-4 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(formSettings[field])}
                    onChange={(e) => setFormSettings((s) => ({ ...s, [field]: e.target.checked }))}
                    className="h-5 w-5 accent-[#047857] dark:accent-[#10B981]"
                  />
                </label>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Cooldown (ms)</label>
                <input
                  type="number"
                  min={250}
                  max={10000}
                  value={formSettings.messageCooldownMs}
                  onChange={(e) => setFormSettings((s) => ({ ...s, messageCooldownMs: Number(e.target.value) }))}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm tabular-nums text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Max msg length</label>
                <input
                  type="number"
                  min={50}
                  max={500}
                  value={formSettings.maxMessageLength}
                  onChange={(e) => setFormSettings((s) => ({ ...s, maxMessageLength: Number(e.target.value) }))}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm tabular-nums text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Max matches / min</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={formSettings.maxMatchesPerMinute}
                  onChange={(e) => setFormSettings((s) => ({ ...s, maxMatchesPerMinute: Number(e.target.value) }))}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm tabular-nums text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">Auto-ban threshold</label>
                <input
                  type="number"
                  min={2}
                  max={25}
                  value={formSettings.autoBanThreshold}
                  onChange={(e) => setFormSettings((s) => ({ ...s, autoBanThreshold: Number(e.target.value) }))}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm tabular-nums text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">
                  Announcement banner (English)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.announcementMaxLength}
                  value={formSettings.announcementEn}
                  onChange={(e) => setFormSettings((s) => ({ ...s, announcementEn: e.target.value }))}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">
                  Announcement banner (বাংলা)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.announcementMaxLength}
                  value={formSettings.announcementBn}
                  onChange={(e) => setFormSettings((s) => ({ ...s, announcementBn: e.target.value }))}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-3 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52646F] dark:text-[#8EA3AF]">
                Banned words (English, Bangla, Banglish)
              </label>
              <textarea
                rows={5}
                value={bannedWordsText}
                onChange={(e) => setBannedWordsText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] p-3 text-sm text-[#0E171C] dark:text-[#F1F5F7]"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[46px] rounded-xl bg-[#047857] dark:bg-[#10B981] px-6 text-sm font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] disabled:opacity-60 cursor-pointer"
            >
              {savingSettings ? '...' : t.adminSaveSettings}
            </button>
          </form>
        )}
      </main>
    </div>
  );
};

export default AdminPanel;
