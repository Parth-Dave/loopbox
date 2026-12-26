/* The visit counter's notes (TASK-012, docs/redesign/11-metrics-and-bots.md). Shared by the browser
   (web/src/platform/metrics.ts) and the Worker (worker/index.ts), so both agree on what a note is.
   A browser keeps two dates and nothing else: the day it first came and the last day it came. */

import { STUDIO_REASONS, STUDIO_STAGES, STUDIO_TIME_BANDS } from './studio';

/** What a note can be about. `visit` is the one-per-day note that counts a person. */
export const KINDS = ['visit', 'home', 'studio', 'learn', 'play', 'edit', 'song', 'level', 'error', 'time', 'studio-view', 'studio-reason'] as const;
export type Kind = (typeof KINDS)[number];

/** Kinds sent at most once per browser per day. `time` and `error` may be sent more often. */
const ONCE: ReadonlySet<Kind> = new Set(['visit', 'home', 'studio', 'learn', 'play', 'edit', 'song', 'level', 'studio-view', 'studio-reason']);
/** At most this many error notes per browser per day. */
export const ERRORS_PER_DAY = 3;

export interface Dates {
  /** The first day this browser came, YYYY-MM-DD in UTC. */
  first: string;
  /** The last day it came. */
  last: string;
}

/** What goes to POST /api/hit. Short keys keep the note small. */
export interface Note {
  k: Kind;
  /** The day it happened (it may be sent later, after a failed try). */
  d: string;
  /** A random number for this note alone, so a note sent twice is stored once. Not tied to a person. */
  i: string;
  /** First day this browser came. */
  f: string;
  /** For `visit`: the last day it came before today, or null for a first visit. */
  l?: string | null;
  /** For `visit`: the other site's name, when one sent the visitor. */
  r?: string;
  /** The page: home, studio or learn. */
  p?: string;
  /** Minutes for `time`, a time-band index for `studio-view`. */
  v?: number;
  /** An error message, a Studio stage, or a Studio feedback choice. */
  m?: string;
}

/** A page error as one line: the message, then where it was thrown, at most 200 characters.
    Null for the browser's ResizeObserver loop warning, which reaches the page as an error but breaks nothing. */
export function errorText(message: string, stack?: string): string | null {
  if (/^ResizeObserver loop/.test(message)) return null;
  const where = (stack ?? '').split('\n').map((line) => line.trim()).find((line) => /:\d+:\d+\)?$/.test(line));
  const place = where?.replace(/^at /, '').replace(/https?:\/\/[^/\s)]+/g, '');
  return (place ? `${message} @ ${place}` : message).slice(0, 200);
}

/** What the browser remembers about today's notes. */
export interface Sent {
  day: string;
  kinds: string[];
}

export const PAGES = ['home', 'studio', 'learn'] as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (s: unknown): s is string => typeof s === 'string' && DAY.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

/** A date as YYYY-MM-DD in UTC. */
export const dayOf = (d: Date): string => d.toISOString().slice(0, 10);

/** The day `n` days after `day` (n may be negative). */
export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return dayOf(d);
}

/** Whole days from `a` to `b`. */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

/** Monday of the week `day` is in. */
export function weekOf(day: string): string {
  const dow = new Date(day + 'T00:00:00Z').getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

/**
 * Today's visit note, or null when this browser was already counted today.
 * `next` is what the browser should remember once the note is sent.
 */
export function planVisit(stored: Dates | null, today: string): { note: Omit<Note, 'i'>; next: Dates } | null {
  if (!stored) return { note: { k: 'visit', d: today, f: today, l: null }, next: { first: today, last: today } };
  if (stored.last >= today) return null;
  return { note: { k: 'visit', d: today, f: stored.first, l: stored.last }, next: { first: stored.first, last: today } };
}

/* ---- Notes waiting to be sent ----
   Every note goes into a small queue kept in the browser first, and leaves it only when the
   Worker says it stored it. A failed try (offline, the free daily limit, an error) keeps it for
   the next try. A batch is stored all together or not at all. */

/** Notes older than this are dropped, here and by the Worker. */
export const OUTBOX_DAYS = 7;
/** The queue keeps at most this many notes, dropping the oldest. */
export const OUTBOX_MAX = 200;
/** Notes per request. */
export const BATCH_MAX = 50;

/** Adds a note to the queue, dropping notes that are too old or too many. */
export function enqueue(outbox: Note[], note: Note, today: string): Note[] {
  const oldest = addDays(today, -OUTBOX_DAYS);
  return [...outbox.filter((n) => n.d >= oldest), note].slice(-OUTBOX_MAX);
}

/** Takes the notes a request carried out of the queue. */
export function settle(outbox: Note[], sent: Note[]): Note[] {
  const gone = new Set(sent.map((n) => n.i));
  return outbox.filter((n) => !gone.has(n.i));
}

export function readOutbox(raw: string | null): Note[] {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((n) => n && typeof n === 'object' && isDay(n.d) && typeof n.i === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether a note of this kind may still go today, and what to remember after it goes. */
export function planEvent(kind: Kind, sent: Sent | null, today: string): { ok: boolean; next: Sent } {
  const kinds = sent && sent.day === today ? sent.kinds : [];
  if (ONCE.has(kind) && kinds.includes(kind)) return { ok: false, next: { day: today, kinds } };
  if (kind === 'error' && kinds.filter((k) => k === 'error').length >= ERRORS_PER_DAY) return { ok: false, next: { day: today, kinds } };
  return { ok: true, next: { day: today, kinds: kind === 'time' ? kinds : [...kinds, kind] } };
}

/** Reads the browser's stored dates, accepting only a well-formed pair. */
export function readDates(raw: string | null): Dates | null {
  try {
    const v = raw ? JSON.parse(raw) : null;
    return v && isDay(v.first) && isDay(v.last) && v.first <= v.last ? { first: v.first, last: v.last } : null;
  } catch {
    return null;
  }
}

export function readSent(raw: string | null): Sent | null {
  try {
    const v = raw ? JSON.parse(raw) : null;
    return v && isDay(v.day) && Array.isArray(v.kinds) ? { day: v.day, kinds: v.kinds.filter((k: unknown) => typeof k === 'string') } : null;
  } catch {
    return null;
  }
}

/** Browser names that are not a person. */
export const BOT_UA = /bot|crawl|spider|slurp|headless|preview|scan|monitor|fetch|python|curl|wget|httpclient|okhttp|axios|node|go-http|java\/|scrapy|phantom|selenium|puppeteer|playwright|lighthouse|pagespeed|whatsapp|facebookexternalhit|embedly|validator|checker|measurement/i;

/** Phone, tablet or computer, from the browser name. */
export function deviceOf(ua: string): 'phone' | 'tablet' | 'computer' {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'phone';
  return 'computer';
}

export interface CheckedNote {
  /** The day it happened. */
  day: string;
  /** The note's own random number. */
  id: string;
  kind: Kind;
  first: string;
  last: string | null;
  page: string | null;
  ref: string | null;
  value: number | null;
  message: string | null;
}

/**
 * Checks a note against today (UTC). Returns null for anything impossible or malformed.
 * A note may be up to a week old (it waited in the browser's queue); a browser clock a day
 * ahead is taken as today.
 */
export function checkNote(body: unknown, today: string): CheckedNote | null {
  if (!body || typeof body !== 'object') return null;
  const n = body as Record<string, unknown>;
  const kind = n.k as Kind;
  if (!KINDS.includes(kind)) return null;
  if (typeof n.i !== 'string' || !/^[a-z0-9]{6,24}$/i.test(n.i)) return null;
  if (!isDay(n.d) || n.d > addDays(today, 1) || n.d < addDays(today, -OUTBOX_DAYS)) return null;
  const day = n.d > today ? today : n.d;
  if (!isDay(n.f) || n.f > n.d) return null;
  let last: string | null = null;
  if (kind === 'visit') {
    if (n.l !== null && n.l !== undefined) {
      if (!isDay(n.l) || n.l < n.f || n.l >= n.d) return null;
      last = n.l;
    } else if (n.f !== n.d) return null; // a first visit is on the day it happened
  }
  const page = typeof n.p === 'string' && (PAGES as readonly string[]).includes(n.p) ? n.p : null;
  const ref = kind === 'visit' && typeof n.r === 'string' && /^[a-z0-9.-]{1,100}$/i.test(n.r) ? n.r.toLowerCase().replace(/^www\./, '') : null;
  let value: number | null = null;
  let message = kind === 'error' && typeof n.m === 'string' ? n.m.slice(0, 200) : null;
  if (kind === 'time') {
    if (typeof n.v !== 'number' || !Number.isFinite(n.v) || n.v <= 0 || n.v > 240) return null;
    value = Math.round(n.v * 10) / 10;
  }
  if (kind === 'studio-view') {
    if (page !== 'studio' || typeof n.m !== 'string' || !Object.hasOwn(STUDIO_STAGES, n.m)) return null;
    if (typeof n.v !== 'number' || !Number.isInteger(n.v) || n.v < 0 || n.v >= STUDIO_TIME_BANDS.length) return null;
    value = n.v;
    message = n.m;
  }
  if (kind === 'studio-reason') {
    if (page !== 'studio' || typeof n.m !== 'string' || !Object.hasOwn(STUDIO_REASONS, n.m)) return null;
    message = n.m;
  }
  return { day, id: n.i, kind, first: n.f > day ? day : n.f, last, page, ref, value, message };
}
