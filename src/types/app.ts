export type Language = 'en' | 'bn';
export type Theme = 'dark' | 'light';
export type AppView = 'landing' | 'home' | 'searching' | 'chat';
export type RoutePath = '/' | '/admin';
export type PresenceState = 'online' | 'waiting' | 'chatting';
export type ChatSlot = 'a' | 'b';

export type ReportReason =
  | 'harassment'
  | 'nudity'
  | 'spam'
  | 'scam'
  | 'underage'
  | 'other';

export type ReportStatus = 'open' | 'dismissed' | 'warned' | 'banned';
export type BanSeverity = 'warning' | 'temp_1h' | 'temp_24h' | 'permanent';

export interface LiveCounters {
  online: number;
  chatting: number;
  waiting: number;
  connected: boolean;
  transport: 'rtdb' | 'firestore';
}

export interface ChatMessage {
  id: string;
  clientMsgId: string;
  slot: ChatSlot;
  text: string;
  ts: number;
  pending?: boolean;
}

export interface ActiveMatch {
  roomId: string;
  slot: ChatSlot;
  partnerId: string; // Kept strictly in memory for abuse reporting; never displayed or logged.
}

export interface BanRecord {
  userId: string;
  reason: string;
  severity: BanSeverity;
  active: boolean;
  reportCount: number;
  createdBy: string;
  createdAt?: unknown;
  expiresAt?: { toMillis: () => number } | null;
}

export interface AppSettings {
  maintenanceMode: boolean;
  linkFilterEnabled: boolean;
  phoneFilterEnabled: boolean;
  requirePhoneOtp: boolean;
  messageCooldownMs: number;
  maxMessageLength: number;
  maxMatchesPerMinute: number;
  autoBanThreshold: number;
  bannedWords: string[];
  announcementEn: string;
  announcementBn: string;
  updatedAt?: unknown;
}

export interface DailyStats {
  date: string;
  totalChats: number;
  totalMessages: number;
  totalReports: number;
}

export interface ReportMessageSnapshot {
  slot: ChatSlot;
  text: string;
  ts: number;
}

export interface ReportRecord {
  id: string;
  roomId: string;
  reporterId: string;
  reportedId: string;
  reason: ReportReason;
  details: string;
  messages: ReportMessageSnapshot[];
  messageCount: number;
  status: ReportStatus;
  adminNote: string;
  createdAt?: { toMillis: () => number } | null;
}

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

// Validation constants synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  messageMinLength: 1,
  messageMaxLength: 500,
  reportDetailsMaxLength: 300,
  reportMaxMessages: 50,
  adminNoteMaxLength: 300,
  announcementMaxLength: 240,
  maxBannedWords: 200,
  bannedWordMaxLength: 64,
} as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  maintenanceMode: false,
  linkFilterEnabled: true,
  phoneFilterEnabled: true,
  requirePhoneOtp: false,
  messageCooldownMs: 1000,
  maxMessageLength: 500,
  maxMatchesPerMinute: 6,
  autoBanThreshold: 3,
  bannedWords: [
    // English
    'idiot',
    'bastard',
    'bitch',
    'fuck',
    'fucking',
    'sex',
    'nude',
    'nudes',
    'dick',
    'pussy',
    'whore',
    'slut',
    // Banglish
    'magi',
    'khanki',
    'chudi',
    'choda',
    'bokachoda',
    'boka choda',
    'madarchod',
    'baal',
    'bal',
    'shala',
    'harami',
    'gandu',
    'kutta',
    'suor',
    // Bangla
    'মাগি',
    'খানকি',
    'চুদি',
    'বোকাচোদা',
    'মাদারচোদ',
    'হারামি',
    'কুত্তা',
    'শুয়োর',
    'শালা',
  ],
  announcementEn: '',
  announcementBn: '',
};
