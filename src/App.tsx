import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { tCopy } from './lib/i18n';
import { generateSafeId, validateOutgoingMessage } from './lib/moderation';
import { playMessageChime } from './lib/sound';
import { StrangerSocketClient } from './lib/wsClient';
import { useTheme } from './hooks/useTheme';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { SearchingView } from './components/SearchingView';
import { ChatView } from './components/ChatView';
import { LegalModal, type LegalDocType } from './components/LegalModal';
import { ReportModal } from './components/ReportModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ToastHost } from './components/ToastHost';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type AppView,
  type BanRecord,
  type ChatMessage,
  type ChatSlot,
  type Language,
  type LiveCounters,
  type ReportReason,
  type RoutePath,
  type ToastItem,
} from './types/app';

const LazyAdminPanel = lazy(() => import('./components/admin/AdminPanel'));

function getInitialRoute(): RoutePath {
  return window.location.pathname.startsWith('/admin') ? '/admin' : '/';
}

function getInitialLang(): Language {
  try {
    const saved = localStorage.getItem('tsbd_lang');
    if (saved === 'bn' || saved === 'en') return saved;
  } catch {
    // Ignore storage failures
  }
  return 'en';
}

function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const [route, setRoute] = useState<RoutePath>(getInitialRoute);
  const [lang, setLang] = useState<Language>(getInitialLang);
  const [view, setView] = useState<AppView>('landing');
  const [acceptedAge, setAcceptedAge] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tsbd_age_ok') === '1';
    } catch {
      return false;
    }
  });
  const [ageError, setAgeError] = useState(false);
  const [matchLang, setMatchLang] = useState<'any' | 'en' | 'bn'>('any');

  const [isConnecting, setIsConnecting] = useState(true);
  const [ban, setBan] = useState<BanRecord | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [counters, setCounters] = useState<LiveCounters>({
    online: 0,
    chatting: 0,
    waiting: 0,
    connected: false,
    transport: 'rtdb',
  });

  // Active ephemeral room state
  const [mySlot, setMySlot] = useState<ChatSlot>('a');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [chatEnded, setChatEnded] = useState(false);
  const [endedByPartner, setEndedByPartner] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);

  // Modals & Toasts
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const socketRef = useRef<StrangerSocketClient | null>(null);
  const mySlotRef = useRef<ChatSlot>('a');
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const lastMsgSentAtRef = useRef<number>(0);
  const unreadCountRef = useRef<number>(0);
  const pendingFindLangRef = useRef<'any' | 'en' | 'bn' | null>(null);
  const matchLangRef = useRef<'any' | 'en' | 'bn'>(matchLang);
  matchLangRef.current = matchLang;

  const t = tCopy(lang);
  const tRef = useRef(t);
  tRef.current = t;

  const pushToast = useCallback((kind: ToastItem['kind'], message: string) => {
    const id = generateSafeId('t');
    setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const navigate = useCallback((nextRoute: RoutePath) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getInitialRoute());
    const onVisible = () => {
      if (!document.hidden) {
        unreadCountRef.current = 0;
        document.title = 'Dhaka College Strangers — Anonymous Stranger Chat';
      }
    };
    window.addEventListener('popstate', onPopState);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('tsbd_lang', lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  // Connect directly to the built-in real-time WebSocket server (zero setup required)
  useEffect(() => {
    const client = new StrangerSocketClient({
      onConnectionChange: (connected) => {
        setIsConnecting(!connected);
        setCounters((prev) => ({ ...prev, connected }));
        if (connected && pendingFindLangRef.current) {
          const queuedLang = pendingFindLangRef.current;
          pendingFindLangRef.current = null;
          client.find(queuedLang);
        }
      },
      onCounters: setCounters,
      onSettings: (partial) => {
        setSettings((prev) => ({ ...prev, ...partial }));
      },
      onSearching: () => {
        seenMsgIdsRef.current.clear();
        setMessages([]);
        setPartnerTyping(false);
        setChatEnded(false);
        setEndedByPartner(false);
        setReportSubmitted(false);
        setView('searching');
      },
      onMatched: (slot) => {
        mySlotRef.current = slot;
        setMySlot(slot);
        seenMsgIdsRef.current.clear();
        unreadCountRef.current = 0;
        document.title = 'Dhaka College Strangers — Anonymous Stranger Chat';
        setMessages([]);
        setPartnerTyping(false);
        setChatEnded(false);
        setEndedByPartner(false);
        setReportSubmitted(false);
        setView('chat');
      },
      onMessage: (msg) => {
        if (seenMsgIdsRef.current.has(msg.clientMsgId)) return;
        seenMsgIdsRef.current.add(msg.clientMsgId);
        setMessages((prev) => [...prev, msg]);

        if (msg.slot !== mySlotRef.current) {
          playMessageChime();
          if (document.hidden) {
            unreadCountRef.current += 1;
            document.title = `(${unreadCountRef.current}) New message — Dhaka College Strangers`;
          }
        }
      },
      onTyping: setPartnerTyping,
      onEnded: (byPartner) => {
        setChatEnded(true);
        setEndedByPartner(byPartner);
        setPartnerTyping(false);
      },
      onBanned: (notice) => {
        setBan({
          userId: 'current',
          reason: notice.reason,
          severity: notice.severity,
          active: true,
          reportCount: 0,
          createdBy: 'system',
          expiresAt: notice.expiresAtMs ? { toMillis: () => notice.expiresAtMs as number } : null,
        });
        setView('landing');
        pushToast('error', tRef.current.bannedTitle);
      },
      onNotice: (code) => {
        const curT = tRef.current;
        if (code === 'cooldown') pushToast('warning', curT.cooldownMsg);
        else if (code === 'match_limit') pushToast('warning', curT.matchLimitMsg);
        else if (code === 'link_blocked') pushToast('warning', curT.blockedLinkMsg);
        else if (code === 'phone_blocked') pushToast('warning', curT.blockedPhoneMsg);
        else if (code === 'profanity') pushToast('warning', curT.profanityMsg);
        else if (code === 'maintenance') pushToast('warning', curT.maintenanceTitle);
        else if (code === 'report_sent') {
          setReportSubmitted(true);
          setReportBusy(false);
          setReportOpen(false);
          pushToast('success', curT.reportSuccess);
        }
      },
    });
    socketRef.current = client;
    return () => {
      socketRef.current = null;
      client.dispose();
    };
  }, [pushToast]);

  const handleFindClick = () => {
    if (!acceptedAge) {
      setAgeError(true);
      pushToast('warning', t.ageCheckError);
      return;
    }
    setAgeError(false);
    try {
      localStorage.setItem('tsbd_age_ok', '1');
    } catch {
      // Ignore storage errors
    }
    if (settings.maintenanceMode) {
      pushToast('warning', t.maintenanceTitle);
      return;
    }
    if (ban && ban.active && ban.severity !== 'warning') {
      pushToast('error', t.bannedTitle);
      return;
    }
    const client = socketRef.current;
    if (!client) {
      pushToast('warning', t.connecting);
      return;
    }
    const sent = client.find(matchLang);
    if (!sent) {
      pendingFindLangRef.current = matchLang;
      setIsConnecting(true);
      pushToast('info', t.reconnectingBanner);
      client.reconnectNow();
    } else {
      pendingFindLangRef.current = null;
    }
  };

  const handleCancelSearch = () => {
    pendingFindLangRef.current = null;
    socketRef.current?.cancelSearch();
    setView('landing');
  };

  const handleSend = (rawText: string) => {
    if (chatEnded) return;
    const now = Date.now();
    if (now - lastMsgSentAtRef.current < settings.messageCooldownMs) {
      pushToast('warning', t.cooldownMsg);
      return;
    }

    const validation = validateOutgoingMessage(rawText, settings);
    if (!validation.ok) {
      const msg =
        validation.reason === 'link_blocked'
          ? t.blockedLinkMsg
          : validation.reason === 'phone_blocked'
            ? t.blockedPhoneMsg
            : validation.reason === 'profanity'
              ? t.profanityMsg
              : t.cooldownMsg;
      pushToast('warning', msg);
      return;
    }

    lastMsgSentAtRef.current = now;
    const clientMsgId = generateSafeId('m');
    socketRef.current?.sendMessage(validation.text, clientMsgId);
  };

  const handleTypingChange = (typing: boolean) => {
    socketRef.current?.setTyping(typing);
  };

  const handleNextStranger = () => {
    const client = socketRef.current;
    if (!client) return;
    if (!client.find(matchLangRef.current)) {
      pendingFindLangRef.current = matchLangRef.current;
      setIsConnecting(true);
      pushToast('info', t.reconnectingBanner);
      client.reconnectNow();
    }
  };

  const handleLeaveChat = () => {
    socketRef.current?.leave();
    setMessages([]);
    seenMsgIdsRef.current.clear();
    setView('home');
  };

  const handleSubmitReport = (reason: ReportReason, details: string) => {
    if (reportSubmitted) return;
    setReportBusy(true);
    const ok = socketRef.current?.report(reason, details);
    if (!ok) {
      setReportBusy(false);
      pushToast('error', t.reportFailed);
    }
  };

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'bn' : 'en'));

  return (
    <div className={lang === 'bn' ? 'lang-bn' : ''}>
      <OfflineIndicator lang={lang} reconnecting={!counters.connected && !isConnecting} />

      {route === '/admin' ? (
        <Suspense
          fallback={
            <div className="flex min-h-[100dvh] items-center justify-center bg-[#F6F8F9] dark:bg-[#090F12] text-sm text-[#52646F] dark:text-[#8EA3AF]">
              Loading console...
            </div>
          }
        >
          <LazyAdminPanel
            lang={lang}
            counters={counters}
            settings={settings}
            onSettingsUpdated={setSettings}
            onBackToApp={() => navigate('/')}
            onToast={pushToast}
          />
        </Suspense>
      ) : view === 'searching' ? (
        <SearchingView lang={lang} counters={counters} onCancel={handleCancelSearch} />
      ) : view === 'chat' ? (
        <ChatView
          lang={lang}
          mySlot={mySlot}
          messages={messages}
          partnerTyping={partnerTyping}
          ended={chatEnded}
          endedByPartner={endedByPartner}
          counters={counters}
          settings={settings}
          reportSubmitted={reportSubmitted}
          onSend={handleSend}
          onTypingChange={handleTypingChange}
          onNextStranger={handleNextStranger}
          onLeave={handleLeaveChat}
          onOpenReport={() => setReportOpen(true)}
        />
      ) : (
        <LandingView
          mode={view === 'home' ? 'home' : 'landing'}
          lang={lang}
          theme={theme}
          counters={counters}
          settings={settings}
          acceptedAge={acceptedAge}
          ageError={ageError}
          matchLang={matchLang}
          ban={ban}
          authDisabled={false}
          isConnecting={isConnecting}
          onToggleLang={toggleLang}
          onToggleTheme={toggleTheme}
          onChangeAge={(checked) => {
            setAcceptedAge(checked);
            if (checked) setAgeError(false);
          }}
          onChangeMatchLang={setMatchLang}
          onFindStranger={handleFindClick}
          onSwitchMode={(m) => setView(m)}
          onOpenLegal={(d) => setLegalDoc(d)}
          onOpenAdmin={() => navigate('/admin')}
          onRetryAuth={() => {
            setIsConnecting(true);
            socketRef.current?.reconnectNow();
          }}
        />
      )}

      <LegalModal docType={legalDoc} lang={lang} onClose={() => setLegalDoc(null)} />
      <ReportModal
        open={reportOpen}
        lang={lang}
        submitting={reportBusy}
        onClose={() => setReportOpen(false)}
        onSubmit={handleSubmitReport}
      />
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
