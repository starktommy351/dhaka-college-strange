import type {
  AppSettings,
  BanSeverity,
  ChatMessage,
  ChatSlot,
  LiveCounters,
  ReportReason,
} from '../types/app';

export interface ServerBanNotice {
  severity: BanSeverity;
  reason: string;
  expiresAtMs: number | null;
}

export interface ChatClientCallbacks {
  onConnectionChange: (connected: boolean) => void;
  onCounters: (counters: LiveCounters) => void;
  onSettings: (settings: Partial<AppSettings>) => void;
  onSearching: () => void;
  onMatched: (slot: ChatSlot) => void;
  onMessage: (msg: ChatMessage) => void;
  onTyping: (typing: boolean) => void;
  onEnded: (byPartner: boolean) => void;
  onBanned: (ban: ServerBanNotice) => void;
  onNotice: (code: string) => void;
}

const BROWSER_ID_KEY = 'tsbd_anon_id';

function getBrowserId(): string {
  try {
    const existing = localStorage.getItem(BROWSER_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,80}$/.test(existing)) return existing;
    const next =
      'b_' +
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 12) + Date.now().toString(36));
    localStorage.setItem(BROWSER_ID_KEY, next);
    return next;
  } catch {
    return 'b_' + Math.random().toString(36).slice(2, 12);
  }
}

export class StrangerSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private disposed = false;
  private callbacks: ChatClientCallbacks;
  private browserId: string;
  private handleOnline = () => {
    if (!this.disposed && !this.isConnected()) {
      this.reconnectNow();
    }
  };

  constructor(callbacks: ChatClientCallbacks) {
    this.callbacks = callbacks;
    this.browserId = getBrowserId();
    window.addEventListener('online', this.handleOnline);
    this.connect();
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
  }

  isConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  reconnectNow(): void {
    if (this.disposed) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.callbacks.onConnectionChange(true);
      return;
    }
    this.clearTimers();
    const stale = this.ws;
    this.ws = null;
    if (stale) {
      try {
        stale.close();
      } catch {
        // Ignore close errors
      }
    }
    this.connect();
  }

  private connect(): void {
    if (this.disposed) return;
    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      if (this.connectTimeoutTimer !== null) {
        window.clearTimeout(this.connectTimeoutTimer);
      }
      this.connectTimeoutTimer = window.setTimeout(() => {
        if (this.disposed || this.ws !== ws) return;
        if (ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // Ignore close errors
          }
        }
      }, 8000);

      ws.onopen = () => {
        if (this.disposed || this.ws !== ws) return;
        if (this.connectTimeoutTimer !== null) {
          window.clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        this.callbacks.onConnectionChange(true);
        this.send({ type: 'hello', browserId: this.browserId });
      };

      ws.onmessage = (event) => {
        if (this.disposed || this.ws !== ws) return;
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return;
        }
        switch (data.type) {
          case 'counters':
            this.callbacks.onCounters({
              online: Number(data.online ?? 0),
              chatting: Number(data.chatting ?? 0),
              waiting: Number(data.waiting ?? 0),
              connected: true,
              transport: 'rtdb',
            });
            break;
          case 'settings':
            if (data.settings && typeof data.settings === 'object') {
              this.callbacks.onSettings(data.settings as Partial<AppSettings>);
            }
            break;
          case 'searching':
            this.callbacks.onSearching();
            break;
          case 'matched':
            if (data.slot === 'a' || data.slot === 'b') {
              this.callbacks.onMatched(data.slot);
            }
            break;
          case 'message':
            if ((data.slot === 'a' || data.slot === 'b') && typeof data.text === 'string') {
              this.callbacks.onMessage({
                id: String(data.clientMsgId ?? Date.now()),
                clientMsgId: String(data.clientMsgId ?? Date.now()),
                slot: data.slot,
                text: data.text,
                ts: typeof data.ts === 'number' ? data.ts : Date.now(),
              });
            }
            break;
          case 'typing':
            this.callbacks.onTyping(Boolean(data.typing));
            break;
          case 'ended':
            this.callbacks.onEnded(Boolean(data.byPartner));
            break;
          case 'banned':
            this.callbacks.onBanned({
              severity: (data.severity as BanSeverity) ?? 'temp_24h',
              reason: String(data.reason ?? ''),
              expiresAtMs: typeof data.expiresAtMs === 'number' ? data.expiresAtMs : null,
            });
            break;
          case 'notice':
            if (typeof data.code === 'string') {
              this.callbacks.onNotice(data.code);
            }
            break;
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        if (this.connectTimeoutTimer !== null) {
          window.clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        if (this.disposed) return;
        this.callbacks.onConnectionChange(false);
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        try {
          ws.close();
        } catch {
          // Ignore close errors
        }
      };
    } catch {
      this.callbacks.onConnectionChange(false);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || this.disposed) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 1500);
  }

  private send(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  find(lang: 'any' | 'en' | 'bn'): boolean {
    return this.send({ type: 'find', lang });
  }

  cancelSearch(): void {
    this.send({ type: 'cancel_search' });
  }

  sendMessage(text: string, clientMsgId: string): boolean {
    return this.send({ type: 'send', text, clientMsgId });
  }

  setTyping(typing: boolean): void {
    this.send({ type: 'typing', typing });
  }

  leave(): void {
    this.send({ type: 'leave' });
  }

  report(reason: ReportReason, details: string): boolean {
    return this.send({ type: 'report', reason, details });
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('online', this.handleOnline);
    this.clearTimers();
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close();
    } catch {
      // Ignore close errors
    }
  }
}
