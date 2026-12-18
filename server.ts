import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

type ChatSlot = 'a' | 'b';
type MatchLang = 'any' | 'en' | 'bn';
type ReportReason = 'harassment' | 'nudity' | 'spam' | 'scam' | 'underage' | 'other';
type ReportStatus = 'open' | 'dismissed' | 'warned' | 'banned';
type BanSeverity = 'warning' | 'temp_1h' | 'temp_24h' | 'permanent';

interface AppSettings {
  maintenanceMode: boolean;
  linkFilterEnabled: boolean;
  phoneFilterEnabled: boolean;
  messageCooldownMs: number;
  maxMessageLength: number;
  maxMatchesPerMinute: number;
  autoBanThreshold: number;
  bannedWords: string[];
  announcementEn: string;
  announcementBn: string;
}

interface StoredMessage {
  slot: ChatSlot;
  text: string;
  ts: number;
}

interface ActiveRoom {
  id: string;
  slotA: string; // clientId
  slotB: string; // clientId
  browserA: string;
  browserB: string;
  recentMessages: StoredMessage[]; // In-memory ring buffer (max 50), cleared immediately when room closes
  reported: boolean;
}

interface ClientSession {
  id: string;
  browserId: string;
  ws: WebSocket;
  state: 'online' | 'waiting' | 'chatting';
  langPref: MatchLang;
  roomId: string | null;
  slot: ChatSlot | null;
  lastMsgAt: number;
  matchTimestamps: number[];
  alive: boolean;
}

interface QueueEntry {
  clientId: string;
  browserId: string;
  lang: MatchLang;
  enqueuedAt: number;
}

interface ReportRecord {
  id: string;
  roomId: string;
  reporterBrowserId: string;
  reportedBrowserId: string;
  reason: ReportReason;
  details: string;
  messages: StoredMessage[];
  messageCount: number;
  status: ReportStatus;
  adminNote: string;
  createdAtMs: number;
}

interface BanRecord {
  browserId: string;
  reason: string;
  severity: BanSeverity;
  active: boolean;
  reportCount: number;
  createdAtMs: number;
  expiresAtMs: number | null;
}

interface DailyStats {
  date: string;
  totalChats: number;
  totalMessages: number;
  totalReports: number;
}

// ---------------------------------------------------------------------------
// In-Memory State (Zero external DB required, zero normal chat retention)
// ---------------------------------------------------------------------------
const settings: AppSettings = {
  maintenanceMode: false,
  linkFilterEnabled: true,
  phoneFilterEnabled: true,
  messageCooldownMs: 1000,
  maxMessageLength: 500,
  maxMatchesPerMinute: 8,
  autoBanThreshold: 3,
  bannedWords: [
    'idiot', 'bastard', 'bitch', 'fuck', 'fucking', 'nude', 'nudes', 'whore', 'slut',
    'magi', 'khanki', 'chudi', 'choda', 'bokachoda', 'madarchod', 'harami', 'gandu', 'suor',
    'মাগি', 'খানকি', 'চুদি', 'বোকাচোদা', 'মাদারচোদ', 'হারামি', 'শুয়োর',
  ],
  announcementEn: '',
  announcementBn: '',
};

const clients = new Map<string, ClientSession>();
const waitingQueue: QueueEntry[] = [];
const rooms = new Map<string, ActiveRoom>();
const blockedPairs = new Map<string, number>(); // pairHash -> expiryMs
const reports: ReportRecord[] = [];
const bans = new Map<string, BanRecord>();
const dailyStats = new Map<string, DailyStats>();

// Admin passcode state (env var takes precedence; otherwise one-time inline claim hashed via scrypt)
let claimedPasscodeSalt: string | null = null;
let claimedPasscodeHash: Buffer | null = null;
const adminTokens = new Map<string, number>(); // token -> expiryMs

const URL_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|bd|edu|gov|io|me|co|xyz|info|biz|tv|ly|gg|app|dev|site|shop|top|live|online)\b(?:\/\S*)?/i;
const BD_PHONE_REGEX = /(?:\+?88[\s\-.)]*)?0[\s\-.)]*1[\s\-.)]*[3-9](?:[\s\-.)]*\d){8}\b/;
const GENERIC_PHONE_REGEX = /(?:\+?\d[\s\-.)]*){10,14}/;
const VALID_REASONS = new Set<ReportReason>(['harassment', 'nudity', 'spam', 'scam', 'underage', 'other']);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

function todayKey(offsetDays = 0): string {
  const dt = new Date(Date.now() + offsetDays * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function bumpStat(field: 'totalChats' | 'totalMessages' | 'totalReports'): void {
  const key = todayKey();
  let row = dailyStats.get(key);
  if (!row) {
    row = { date: key, totalChats: 0, totalMessages: 0, totalReports: 0 };
    dailyStats.set(key, row);
  }
  row[field] += 1;
}

function getSevenDayStats(): DailyStats[] {
  const out: DailyStats[] = [];
  for (let i = -6; i <= 0; i++) {
    const key = todayKey(i);
    out.push(dailyStats.get(key) ?? { date: key, totalChats: 0, totalMessages: 0, totalReports: 0 });
  }
  return out;
}

function hashPair(a: string, b: string): string {
  const ordered = [a, b].sort().join('::');
  return crypto.createHash('sha256').update(ordered).digest('hex').slice(0, 24);
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function validateMessage(rawText: string): { ok: true; text: string } | { ok: false; code: string } {
  const maxLen = Math.max(50, Math.min(500, settings.maxMessageLength));
  const text = sanitizeText(rawText, maxLen + 20);
  if (!text || text.length > maxLen) return { ok: false, code: 'cooldown' };
  if (settings.linkFilterEnabled && URL_REGEX.test(text)) return { ok: false, code: 'link_blocked' };
  if (settings.phoneFilterEnabled && (BD_PHONE_REGEX.test(text) || GENERIC_PHONE_REGEX.test(text))) {
    return { ok: false, code: 'phone_blocked' };
  }
  const normalized = text.toLowerCase().replace(/\s+/g, ' ');
  for (const w of settings.bannedWords) {
    const word = w.trim().toLowerCase();
    if (!word || word.length < 2) continue;
    if (/[a-z0-9]/.test(word)) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(normalized)) {
        return { ok: false, code: 'profanity' };
      }
    } else if (normalized.includes(word)) {
      return { ok: false, code: 'profanity' };
    }
  }
  return { ok: true, text };
}

function getActiveBan(browserId: string): BanRecord | null {
  const b = bans.get(browserId);
  if (!b || !b.active || b.severity === 'warning') return null;
  if (b.severity === 'permanent') return b;
  if (b.expiresAtMs && b.expiresAtMs > Date.now()) return b;
  b.active = false;
  return null;
}

function getPublicSettings() {
  return {
    maintenanceMode: settings.maintenanceMode,
    linkFilterEnabled: settings.linkFilterEnabled,
    phoneFilterEnabled: settings.phoneFilterEnabled,
    messageCooldownMs: settings.messageCooldownMs,
    maxMessageLength: settings.maxMessageLength,
    maxMatchesPerMinute: settings.maxMatchesPerMinute,
    announcementEn: settings.announcementEn,
    announcementBn: settings.announcementBn,
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function computeCounters() {
  const byBrowser = new Map<string, 'online' | 'waiting' | 'chatting'>();
  for (const c of clients.values()) {
    const prev = byBrowser.get(c.browserId);
    if (!prev) {
      byBrowser.set(c.browserId, c.state);
    } else if (c.state === 'chatting' || (c.state === 'waiting' && prev === 'online')) {
      byBrowser.set(c.browserId, c.state);
    }
  }
  let online = 0;
  let chatting = 0;
  let waiting = 0;
  for (const st of byBrowser.values()) {
    online += 1;
    if (st === 'chatting') chatting += 1;
    else if (st === 'waiting') waiting += 1;
  }
  return { online, chatting, waiting };
}

let counterTimer: NodeJS.Timeout | null = null;
function scheduleBroadcastCounters(): void {
  if (counterTimer) return;
  counterTimer = setTimeout(() => {
    counterTimer = null;
    const payload = JSON.stringify({ type: 'counters', ...computeCounters() });
    for (const c of clients.values()) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(payload);
      }
    }
  }, 80);
}

function broadcastPublicSettings(): void {
  const payload = JSON.stringify({ type: 'settings', settings: getPublicSettings() });
  for (const c of clients.values()) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function removeFromQueue(clientId: string): void {
  for (let i = waitingQueue.length - 1; i >= 0; i--) {
    if (waitingQueue[i].clientId === clientId) {
      waitingQueue.splice(i, 1);
    }
  }
}

function endRoomForClient(client: ClientSession, notifyPartner: boolean): void {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  const mySlot = client.slot;
  client.roomId = null;
  client.slot = null;
  client.state = 'online';

  if (!room) return;
  const partnerId = mySlot === 'a' ? room.slotB : room.slotA;
  const partner = clients.get(partnerId);
  if (partner && partner.roomId === room.id) {
    partner.roomId = null;
    partner.slot = null;
    partner.state = 'online';
    if (notifyPartner) {
      sendJson(partner.ws, { type: 'ended', byPartner: true });
    }
  }
  // Ephemeral guarantee: delete room and message ring buffer immediately
  room.recentMessages.length = 0;
  rooms.delete(room.id);
}

function isPairBlocked(browserA: string, browserB: string): boolean {
  const key = hashPair(browserA, browserB);
  const exp = blockedPairs.get(key);
  if (!exp) return false;
  if (exp < Date.now()) {
    blockedPairs.delete(key);
    return false;
  }
  return true;
}

function isLangCompatible(a: MatchLang, b: MatchLang): boolean {
  return a === 'any' || b === 'any' || a === b;
}

function tryMatchOrEnqueue(seeker: ClientSession): void {
  removeFromQueue(seeker.id);
  const now = Date.now();

  for (let i = 0; i < waitingQueue.length; i++) {
    const candidateEntry = waitingQueue[i];
    const partner = clients.get(candidateEntry.clientId);
    if (!partner || partner.ws.readyState !== WebSocket.OPEN || partner.state !== 'waiting') {
      waitingQueue.splice(i, 1);
      i--;
      continue;
    }
    if (partner.id === seeker.id || partner.browserId === seeker.browserId) continue;
    if (!isLangCompatible(seeker.langPref, partner.langPref)) continue;
    if (isPairBlocked(seeker.browserId, partner.browserId)) continue;
    if (getActiveBan(partner.browserId)) {
      waitingQueue.splice(i, 1);
      i--;
      continue;
    }

    // Atomic single-threaded pairing!
    waitingQueue.splice(i, 1);
    const roomId = `rm_${crypto.randomBytes(8).toString('hex')}`;
    const room: ActiveRoom = {
      id: roomId,
      slotA: seeker.id,
      slotB: partner.id,
      browserA: seeker.browserId,
      browserB: partner.browserId,
      recentMessages: [],
      reported: false,
    };
    rooms.set(roomId, room);

    seeker.roomId = roomId;
    seeker.slot = 'a';
    seeker.state = 'chatting';
    seeker.matchTimestamps.push(now);

    partner.roomId = roomId;
    partner.slot = 'b';
    partner.state = 'chatting';

    bumpStat('totalChats');
    sendJson(seeker.ws, { type: 'matched', slot: 'a' });
    sendJson(partner.ws, { type: 'matched', slot: 'b' });
    scheduleBroadcastCounters();
    return;
  }

  seeker.state = 'waiting';
  seeker.matchTimestamps.push(now);
  waitingQueue.push({
    clientId: seeker.id,
    browserId: seeker.browserId,
    lang: seeker.langPref,
    enqueuedAt: now,
  });
  sendJson(seeker.ws, { type: 'searching' });
  scheduleBroadcastCounters();
}

// ---------------------------------------------------------------------------
// Admin Passcode Helpers
// ---------------------------------------------------------------------------
function hasEnvPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.length > 0);
}

function isPasscodeConfigured(): boolean {
  return hasEnvPasscode() || Boolean(claimedPasscodeHash && claimedPasscodeSalt);
}

function verifyAdminPasscode(input: string): boolean {
  if (!input) return false;
  if (hasEnvPasscode()) {
    const expected = Buffer.from(process.env.ADMIN_PASSCODE as string, 'utf8');
    const actual = Buffer.from(input, 'utf8');
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  }
  if (!claimedPasscodeSalt || !claimedPasscodeHash) return false;
  const derived = crypto.scryptSync(input, claimedPasscodeSalt, 64);
  return crypto.timingSafeEqual(derived, claimedPasscodeHash);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const expiry = adminTokens.get(token);
  if (!token || !expiry || expiry < Date.now()) {
    if (token) adminTokens.delete(token);
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Express + HTTP + WebSocket Boot
// ---------------------------------------------------------------------------
async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ...computeCounters() });
  });

  app.get('/api/public/settings', (_req, res) => {
    res.json(getPublicSettings());
  });

  app.get('/api/admin/status', (_req, res) => {
    res.json({
      configured: isPasscodeConfigured(),
      needsSetup: !isPasscodeConfigured(),
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (isPasscodeConfigured()) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    claimedPasscodeSalt = crypto.randomBytes(16).toString('hex');
    claimedPasscodeHash = crypto.scryptSync(passcode, claimedPasscodeSalt, 64);
    const token = crypto.randomBytes(32).toString('hex');
    adminTokens.set(token, Date.now() + 12 * 3600_000);
    res.json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Invalid passcode.' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    adminTokens.set(token, Date.now() + 12 * 3600_000);
    res.json({ token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token) adminTokens.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
    res.json({
      counters: computeCounters(),
      queueLength: waitingQueue.length,
      stats: getSevenDayStats(),
      reports: reports.slice(0, 100),
      bans: Array.from(bans.values()).slice(0, 100),
      settings,
    });
  });

  app.post('/api/admin/reports/:id/action', requireAdmin, (req, res) => {
    const report = reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const status = req.body?.status as ReportStatus;
    const banSeverity = req.body?.banSeverity as BanSeverity | undefined;
    const adminNote = sanitizeText(req.body?.adminNote, 300);

    if (!['dismissed', 'warned', 'banned'].includes(status)) {
      res.status(400).json({ error: 'Invalid action.' });
      return;
    }
    report.status = status;
    report.adminNote = adminNote;

    if (banSeverity && ['warning', 'temp_1h', 'temp_24h', 'permanent'].includes(banSeverity)) {
      const now = Date.now();
      const expiresAtMs =
        banSeverity === 'temp_1h'
          ? now + 3600_000
          : banSeverity === 'temp_24h'
            ? now + 24 * 3600_000
            : null;
      const count = reports.filter((r) => r.reportedBrowserId === report.reportedBrowserId).length;
      bans.set(report.reportedBrowserId, {
        browserId: report.reportedBrowserId,
        reason: `${report.reason}${adminNote ? ` — ${adminNote}` : ''}`.slice(0, 300),
        severity: banSeverity,
        active: true,
        reportCount: count,
        createdAtMs: now,
        expiresAtMs,
      });

      if (banSeverity !== 'warning') {
        for (const c of clients.values()) {
          if (c.browserId === report.reportedBrowserId) {
            removeFromQueue(c.id);
            endRoomForClient(c, true);
            sendJson(c.ws, {
              type: 'banned',
              severity: banSeverity,
              reason: report.reason,
              expiresAtMs,
            });
          }
        }
        scheduleBroadcastCounters();
      }
    }

    res.json({ ok: true });
  });

  app.post('/api/admin/bans', requireAdmin, (req, res) => {
    const browserId = typeof req.body?.browserId === 'string' ? req.body.browserId.trim() : '';
    const severity = req.body?.severity as BanSeverity;
    const reason = sanitizeText(req.body?.reason, 300) || 'Manual moderation';
    if (!SAFE_ID_RE.test(browserId) || !['temp_1h', 'temp_24h', 'permanent'].includes(severity)) {
      res.status(400).json({ error: 'Invalid ban input.' });
      return;
    }
    const now = Date.now();
    const expiresAtMs =
      severity === 'temp_1h' ? now + 3600_000 : severity === 'temp_24h' ? now + 24 * 3600_000 : null;
    bans.set(browserId, {
      browserId,
      reason,
      severity,
      active: true,
      reportCount: 0,
      createdAtMs: now,
      expiresAtMs,
    });
    res.json({ ok: true });
  });

  app.delete('/api/admin/bans/:browserId', requireAdmin, (req, res) => {
    const existing = bans.get(req.params.browserId);
    if (existing) existing.active = false;
    res.json({ ok: true });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const b = req.body ?? {};
    if (typeof b.maintenanceMode === 'boolean') settings.maintenanceMode = b.maintenanceMode;
    if (typeof b.linkFilterEnabled === 'boolean') settings.linkFilterEnabled = b.linkFilterEnabled;
    if (typeof b.phoneFilterEnabled === 'boolean') settings.phoneFilterEnabled = b.phoneFilterEnabled;
    if (typeof b.messageCooldownMs === 'number') {
      settings.messageCooldownMs = Math.max(250, Math.min(10000, Math.round(b.messageCooldownMs)));
    }
    if (typeof b.maxMessageLength === 'number') {
      settings.maxMessageLength = Math.max(50, Math.min(500, Math.round(b.maxMessageLength)));
    }
    if (typeof b.maxMatchesPerMinute === 'number') {
      settings.maxMatchesPerMinute = Math.max(1, Math.min(30, Math.round(b.maxMatchesPerMinute)));
    }
    if (typeof b.autoBanThreshold === 'number') {
      settings.autoBanThreshold = Math.max(2, Math.min(25, Math.round(b.autoBanThreshold)));
    }
    if (Array.isArray(b.bannedWords)) {
      settings.bannedWords = b.bannedWords
        .filter((x: unknown): x is string => typeof x === 'string')
        .map((x: string) => x.trim().slice(0, 64))
        .filter(Boolean)
        .slice(0, 200);
    }
    if (typeof b.announcementEn === 'string') settings.announcementEn = b.announcementEn.slice(0, 240);
    if (typeof b.announcementBn === 'string') settings.announcementBn = b.announcementBn.slice(0, 240);

    broadcastPublicSettings();
    res.json({ ok: true, settings });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `c_${crypto.randomBytes(8).toString('hex')}`;
    const session: ClientSession = {
      id: clientId,
      browserId: clientId,
      ws,
      state: 'online',
      langPref: 'any',
      roomId: null,
      slot: null,
      lastMsgAt: 0,
      matchTimestamps: [],
      alive: true,
    };
    clients.set(clientId, session);

    sendJson(ws, { type: 'settings', settings: getPublicSettings() });
    sendJson(ws, { type: 'counters', ...computeCounters() });
    scheduleBroadcastCounters();

    ws.on('pong', () => {
      session.alive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        return;
      }
      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'hello') {
        const bId = typeof msg.browserId === 'string' && SAFE_ID_RE.test(msg.browserId) ? msg.browserId : clientId;
        session.browserId = bId;
        const activeBan = getActiveBan(bId);
        if (activeBan) {
          sendJson(ws, {
            type: 'banned',
            severity: activeBan.severity,
            reason: activeBan.reason,
            expiresAtMs: activeBan.expiresAtMs,
          });
        }
        scheduleBroadcastCounters();
        return;
      }

      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'find') {
        if (settings.maintenanceMode) {
          sendJson(ws, { type: 'notice', code: 'maintenance' });
          return;
        }
        const activeBan = getActiveBan(session.browserId);
        if (activeBan) {
          sendJson(ws, {
            type: 'banned',
            severity: activeBan.severity,
            reason: activeBan.reason,
            expiresAtMs: activeBan.expiresAtMs,
          });
          return;
        }
        const now = Date.now();
        session.matchTimestamps = session.matchTimestamps.filter((t) => now - t < 60_000);
        if (session.matchTimestamps.length >= settings.maxMatchesPerMinute) {
          sendJson(ws, { type: 'notice', code: 'match_limit' });
          return;
        }
        const lang = msg.lang === 'bn' || msg.lang === 'en' ? msg.lang : 'any';
        session.langPref = lang;
        if (session.roomId) {
          endRoomForClient(session, true);
        }
        tryMatchOrEnqueue(session);
        return;
      }

      if (type === 'cancel_search') {
        removeFromQueue(session.id);
        if (session.state === 'waiting') {
          session.state = 'online';
          scheduleBroadcastCounters();
        }
        return;
      }

      if (type === 'leave') {
        removeFromQueue(session.id);
        if (session.roomId) {
          endRoomForClient(session, true);
          sendJson(ws, { type: 'ended', byPartner: false });
          scheduleBroadcastCounters();
        }
        return;
      }

      if (type === 'typing') {
        if (!session.roomId || !session.slot) return;
        const room = rooms.get(session.roomId);
        if (!room) return;
        const partnerId = session.slot === 'a' ? room.slotB : room.slotA;
        const partner = clients.get(partnerId);
        if (partner) {
          sendJson(partner.ws, { type: 'typing', typing: Boolean(msg.typing) });
        }
        return;
      }

      if (type === 'send') {
        if (!session.roomId || !session.slot) return;
        const room = rooms.get(session.roomId);
        if (!room) return;
        const now = Date.now();
        if (now - session.lastMsgAt < settings.messageCooldownMs) {
          sendJson(ws, { type: 'notice', code: 'cooldown' });
          return;
        }
        const check = validateMessage(String(msg.text ?? ''));
        if (!check.ok) {
          sendJson(ws, { type: 'notice', code: check.code });
          return;
        }
        session.lastMsgAt = now;
        const clientMsgId =
          typeof msg.clientMsgId === 'string' && SAFE_ID_RE.test(msg.clientMsgId)
            ? msg.clientMsgId
            : `m_${crypto.randomBytes(6).toString('hex')}`;

        const stored: StoredMessage = { slot: session.slot, text: check.text, ts: now };
        room.recentMessages.push(stored);
        if (room.recentMessages.length > 50) room.recentMessages.shift();
        bumpStat('totalMessages');

        const payload = { type: 'message', clientMsgId, slot: session.slot, text: check.text, ts: now };
        sendJson(ws, payload);
        const partnerId = session.slot === 'a' ? room.slotB : room.slotA;
        const partner = clients.get(partnerId);
        if (partner) {
          sendJson(partner.ws, payload);
        }
        return;
      }

      if (type === 'report') {
        if (!session.roomId || !session.slot) return;
        const room = rooms.get(session.roomId);
        if (!room) return;
        const rawReason = String(msg.reason ?? 'other') as ReportReason;
        const reason: ReportReason = VALID_REASONS.has(rawReason) ? rawReason : 'other';
        const details = sanitizeText(msg.details, 300);
        const reportedBrowserId = session.slot === 'a' ? room.browserB : room.browserA;

        room.reported = true;
        const snapshot = room.recentMessages.slice(-50);
        reports.unshift({
          id: `rep_${crypto.randomBytes(6).toString('hex')}`,
          roomId: room.id,
          reporterBrowserId: session.browserId,
          reportedBrowserId,
          reason,
          details,
          messages: snapshot,
          messageCount: snapshot.length,
          status: 'open',
          adminNote: '',
          createdAtMs: Date.now(),
        });
        if (reports.length > 200) reports.length = 200;

        blockedPairs.set(hashPair(session.browserId, reportedBrowserId), Date.now() + 24 * 3600_000);
        bumpStat('totalReports');

        // Auto-restrict repeat offenders after N unique reporters
        const uniqueReporters = new Set(
          reports.filter((r) => r.reportedBrowserId === reportedBrowserId).map((r) => r.reporterBrowserId),
        );
        if (uniqueReporters.size >= settings.autoBanThreshold) {
          bans.set(reportedBrowserId, {
            browserId: reportedBrowserId,
            reason: `Auto-restricted after ${uniqueReporters.size} unique reports`,
            severity: 'temp_24h',
            active: true,
            reportCount: uniqueReporters.size,
            createdAtMs: Date.now(),
            expiresAtMs: Date.now() + 24 * 3600_000,
          });
        }

        sendJson(ws, { type: 'notice', code: 'report_sent' });
      }
    });

    ws.on('close', () => {
      removeFromQueue(session.id);
      endRoomForClient(session, true);
      clients.delete(session.id);
      scheduleBroadcastCounters();
    });
  });

  // Periodic heartbeat evicts stale mobile connections and expired blocks/tokens
  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const c of clients.values()) {
      if (!c.alive) {
        c.ws.terminate();
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
    for (const [k, exp] of blockedPairs.entries()) {
      if (exp < now) blockedPairs.delete(k);
    }
    for (const [tok, exp] of adminTokens.entries()) {
      if (exp < now) adminTokens.delete(tok);
    }
  }, 25_000);
  wss.on('close', () => clearInterval(heartbeat));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const idx = path.join(distDir, 'index.html');
      if (fs.existsSync(idx)) {
        res.sendFile(idx);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Dhaka College Strangers server listening on http://localhost:${PORT}`);
  });
}

void bootstrap();
