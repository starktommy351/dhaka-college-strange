import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  LogOut,
  RefreshCw,
  Send,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getSoundEnabled, setSoundEnabled } from '../lib/sound';
import type {
  AppSettings,
  ChatMessage,
  ChatSlot,
  Language,
  LiveCounters,
} from '../types/app';
import { SCHEMA_LIMITS } from '../types/app';
import { tCopy } from '../lib/i18n';

interface ChatViewProps {
  lang: Language;
  mySlot: ChatSlot;
  messages: ChatMessage[];
  partnerTyping: boolean;
  ended: boolean;
  endedByPartner: boolean;
  counters: LiveCounters;
  settings: AppSettings;
  reportSubmitted: boolean;
  onSend: (text: string) => void;
  onTypingChange: (typing: boolean) => void;
  onNextStranger: () => void;
  onLeave: () => void;
  onOpenReport: () => void;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ChatView: React.FC<ChatViewProps> = ({
  lang,
  mySlot,
  messages,
  partnerTyping,
  ended,
  endedByPartner,
  counters,
  settings,
  reportSubmitted,
  onSend,
  onTypingChange,
  onNextStranger,
  onLeave,
  onOpenReport,
}) => {
  const [draft, setDraft] = useState('');
  const [soundOn, setSoundOn] = useState<boolean>(() => getSoundEnabled());
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isNearBottomRef = useRef(true);
  const t = tCopy(lang);
  const maxLen = Math.min(settings.maxMessageLength || 500, SCHEMA_LIMITS.messageMaxLength);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !isNearBottomRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, partnerTyping, ended]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value.slice(0, maxLen);
    setDraft(val);

    // Resize textarea cleanly up to ~120px
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;

    if (!ended) {
      onTypingChange(val.trim().length > 0);
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 2200);
    }
  };

  const triggerSend = () => {
    if (ended) return;
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
    onTypingChange(false);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.focus();
    }
    isNearBottomRef.current = true;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerSend();
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-[#F6F8F9] dark:bg-[#090F12]">
      {/* Sticky messenger header */}
      <header className="shrink-0 border-b border-[#D9E2E7] dark:border-[#213038] bg-white/95 dark:bg-[#0E161B]/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2 sm:px-5">
          {/* Stranger identity */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF2F4] dark:bg-[#17232A] text-[#047857] dark:text-[#10B981]">
              <UserRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-display text-base font-bold text-[#0E171C] dark:text-[#F1F5F7]">
                  {t.stranger}
                </h1>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#52646F] dark:text-[#8EA3AF] whitespace-nowrap">
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    ended ? 'bg-rose-500' : 'bg-[#10B981]'
                  }`}
                  aria-hidden="true"
                />
                <span>{ended ? t.statusDisconnected : t.statusConnected}</span>
                <span aria-hidden="true" className="opacity-40 hidden sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline tabular-nums">
                  {counters.online} {t.onlineNow}
                </span>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                setSoundEnabled(next);
              }}
              aria-label={soundOn ? 'Mute message sound' : 'Unmute message sound'}
              title={soundOn ? 'Mute sound' : 'Unmute sound'}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] text-[#52646F] dark:text-[#8EA3AF] hover:text-[#0E171C] dark:hover:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors cursor-pointer"
            >
              {soundOn ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={onOpenReport}
              disabled={reportSubmitted}
              aria-label={t.report}
              title={t.report}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Flag className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">{t.report}</span>
            </button>

            <button
              type="button"
              onClick={onNextStranger}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#047857] dark:bg-[#10B981] px-3 text-xs font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.nextStranger}</span>
              <span className="sm:hidden">{lang === 'bn' ? 'পরবর্তী' : 'Next'}</span>
            </button>

            <button
              type="button"
              onClick={onLeave}
              aria-label={t.leave}
              title={t.leave}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-2.5 text-xs font-medium text-[#52646F] dark:text-[#8EA3AF] hover:text-[#0E171C] dark:hover:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">{t.leave}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable conversation stream */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto chat-scroll"
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col px-4 py-5 sm:px-6">
          {messages.length === 0 && !ended && (
            <div className="my-auto text-center py-12">
              <p className="font-display text-xl font-bold text-[#0E171C] dark:text-[#F1F5F7]">
                {t.emptyChatTitle}
              </p>
              <p className="mt-1.5 text-sm text-[#52646F] dark:text-[#8EA3AF]">
                {t.emptyChatSub}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                {(lang === 'bn'
                  ? ['সালাম! কোন শহর থেকে বলছেন?', 'চা না কফি?', 'আজ রাতটা কেমন কাটছে?']
                  : ['Hey! Which city are you from?', 'Cha or coffee?', 'Night owl too?']
                ).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSend(prompt)}
                    className="min-h-[40px] rounded-xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-3.5 text-xs font-medium text-[#0E171C] dark:text-[#E2ECF1] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {messages.map((msg) => {
              const isMine = msg.slot === mySlot;
              return (
                <div
                  key={msg.clientMsgId}
                  className={`animate-msg-in flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                      isMine
                        ? 'rounded-br-md bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#031F16] font-normal'
                        : 'rounded-bl-md border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] text-[#0E171C] dark:text-[#F1F5F7]'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="mt-1 px-1 text-[11px] tabular-nums text-[#677A85] dark:text-[#7D94A1]">
                    {isMine ? t.you : t.stranger} · {formatTime(msg.ts)}
                  </span>
                </div>
              );
            })}

            {partnerTyping && !ended && (
              <div className="flex items-center gap-2 py-1 text-xs text-[#52646F] dark:text-[#8EA3AF]" aria-live="polite">
                <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] px-3.5 py-2.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8EA3AF] animate-float-dot" />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#8EA3AF] animate-float-dot"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#8EA3AF] animate-float-dot"
                    style={{ animationDelay: '300ms' }}
                  />
                </div>
                <span>{t.statusTyping}</span>
              </div>
            )}
          </div>

          {ended && (
            <div className="mt-6 animate-msg-in rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-white dark:bg-[#111A1F] p-5 text-center">
              <p className="font-display text-lg font-bold text-[#0E171C] dark:text-[#F1F5F7]">
                {endedByPartner ? t.strangerDisconnected : t.youLeft}
              </p>
              <p className="mt-1 text-xs text-[#52646F] dark:text-[#8EA3AF]">{t.ephemeralCleared}</p>
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={onNextStranger}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#047857] dark:bg-[#10B981] px-6 text-sm font-semibold text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>{t.findNewStranger}</span>
                </button>
                <button
                  type="button"
                  onClick={onLeave}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#D9E2E7] dark:border-[#213038] px-6 text-sm font-medium text-[#0E171C] dark:text-[#F1F5F7] hover:bg-[#EDF2F4] dark:hover:bg-[#17232A] cursor-pointer"
                >
                  {t.goBackHome}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky composer pinned above mobile keyboard */}
      <footer className="shrink-0 border-t border-[#D9E2E7] dark:border-[#213038] bg-white/95 dark:bg-[#0E161B]/95 backdrop-blur-md pb-safe">
        <div className="mx-auto max-w-3xl px-3 py-2.5 sm:px-5">
          <div className="flex items-end gap-2">
            <div className="relative flex-1">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                disabled={ended}
                rows={1}
                placeholder={t.inputPlaceholder}
                aria-label={t.inputPlaceholder}
                className="block w-full resize-none rounded-2xl border border-[#D9E2E7] dark:border-[#213038] bg-[#F6F8F9] dark:bg-[#090F12] px-4 py-3 text-[15px] leading-snug text-[#0E171C] dark:text-[#F1F5F7] placeholder:text-[#748793] focus:outline-none focus:ring-2 focus:ring-[#10B981]/50 disabled:opacity-50"
              />
              {draft.length > maxLen * 0.7 && (
                <span className="absolute right-3 bottom-1.5 text-[10px] tabular-nums text-[#677A85] dark:text-[#7D94A1]">
                  {draft.length}/{maxLen}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={triggerSend}
              disabled={ended || !draft.trim()}
              aria-label={t.send}
              className="inline-flex h-[46px] min-w-[46px] sm:px-4 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#031F16] hover:bg-[#065F46] dark:hover:bg-[#059669] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline text-sm font-semibold">{t.send}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
