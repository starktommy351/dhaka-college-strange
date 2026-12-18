import type { AppSettings } from '../types/app';
import { SCHEMA_LIMITS } from '../types/app';

const URL_REGEX =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|bd|edu|gov|io|me|co|xyz|info|biz|tv|ly|gg|app|dev|site|shop|top|live|online)\b(?:\/\S*)?/i;

// Catches Bangladesh mobile numbers (+8801XXXXXXXXX, 01XXXXXXXXX) including common spacing/dashes
const BD_PHONE_REGEX = /(?:\+?88[\s\-.)]*)?0[\s\-.)]*1[\s\-.)]*[3-9](?:[\s\-.)]*\d){8}\b/;
const GENERIC_PHONE_REGEX = /(?:\+?\d[\s\-.)]*){10,14}/;

export function sanitizePlainText(input: string, maxLength: number = SCHEMA_LIMITS.messageMaxLength): string {
  // Remove control characters except newline/tab, normalize CRLF, strip null bytes
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export type ValidationFailure = 'empty' | 'too_long' | 'link_blocked' | 'phone_blocked' | 'profanity';

export function validateOutgoingMessage(
  rawText: string,
  settings: AppSettings,
): { ok: true; text: string } | { ok: false; reason: ValidationFailure } {
  const maxLen = Math.min(settings.maxMessageLength || 500, SCHEMA_LIMITS.messageMaxLength);
  const text = sanitizePlainText(rawText, maxLen + 50);

  if (!text) return { ok: false, reason: 'empty' };
  if (text.length > maxLen) return { ok: false, reason: 'too_long' };

  if (settings.linkFilterEnabled && URL_REGEX.test(text)) {
    return { ok: false, reason: 'link_blocked' };
  }

  if (settings.phoneFilterEnabled && (BD_PHONE_REGEX.test(text) || GENERIC_PHONE_REGEX.test(text))) {
    return { ok: false, reason: 'phone_blocked' };
  }

  const normalized = text.toLowerCase().replace(/\s+/g, ' ');
  for (const rawWord of settings.bannedWords || []) {
    const word = rawWord.trim().toLowerCase();
    if (!word || word.length < 2) continue;
    if (/[a-z0-9]/.test(word)) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
      if (re.test(normalized)) {
        return { ok: false, reason: 'profanity' };
      }
    } else if (normalized.includes(word)) {
      return { ok: false, reason: 'profanity' };
    }
  }

  return { ok: true, text };
}

export async function computePairBlockId(uidA: string, uidB: string): Promise<string> {
  const ordered = [uidA, uidB].sort().join('::');
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(ordered);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return (
      'p_' +
      hashArray
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    );
  }
  // Safe deterministic fallback if subtle crypto is unavailable
  let hash = 2166136261;
  for (let i = 0; i < ordered.length; i++) {
    hash ^= ordered.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `p_${(hash >>> 0).toString(16)}`;
}

const MATCH_RATE_KEY = 'tsbd_match_timestamps';

export function checkAndRecordMatchRate(maxPerMinute: number): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  try {
    const raw = localStorage.getItem(MATCH_RATE_KEY);
    const parsed: number[] = raw ? JSON.parse(raw) : [];
    const recent = parsed.filter((t) => typeof t === 'number' && now - t < windowMs);
    if (recent.length >= Math.max(1, maxPerMinute)) {
      localStorage.setItem(MATCH_RATE_KEY, JSON.stringify(recent));
      return false;
    }
    recent.push(now);
    localStorage.setItem(MATCH_RATE_KEY, JSON.stringify(recent));
    return true;
  } catch {
    return true;
  }
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`.slice(0, SCHEMA_LIMITS.idMaxLength);
}

export function getTabSessionId(): string {
  const key = 'tsbd_tab_id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && SCHEMA_LIMITS.idPattern.test(existing)) return existing;
    const next = generateSafeId('tab');
    sessionStorage.setItem(key, next);
    return next;
  } catch {
    return generateSafeId('tab');
  }
}
