/* The visit counter in the browser (TASK-012, docs/redesign/11-metrics-and-bots.md). It keeps two
   dates (first and last visit) and what it already sent today, and sends short notes to /api/hit.
   It sends nothing from automated browsers (tests, most bots), nor from a browser that holds the
   metrics key or has "Count this browser" turned off. No cookie, no ID. */

import { BATCH_MAX, dayOf, enqueue, errorText, planEvent, planVisit, readDates, readOutbox, readSent, settle, type Kind, type Note } from '../core/metrics/note';
import type { Report } from '../core/metrics/report';
import { readStudioView, studioStage, studioTimeBand, type StudioView } from '../core/metrics/studio';

const DATES = 'loopbox.visit';
const SENT = 'loopbox.sent';
const OFF = 'loopbox.noCount';
const OUTBOX = 'loopbox.outbox';
const SEEN = 'loopbox.metricsSeen';
const VIEW = 'loopbox.studioView';
const VISIT_DELAY_MS = 3000;

export type CountedPage = 'home' | 'studio' | 'learn';

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage refused: the counter just counts this browser again */
  }
}

/** Whether this browser is counted at all. */
export function counted(): boolean {
  if (typeof navigator === 'undefined' || navigator.webdriver) return false;
  return get(OFF) === null;
}

export function setCounted(on: boolean): void {
  set(OFF, on ? null : 'off');
}

/* The queue lives in the browser's storage, so notes survive a closed tab; where storage is
   refused it lives in memory for this visit only. */
let memory: Note[] = [];
function outbox(): Note[] {
  const raw = get(OUTBOX);
  return raw === null ? memory : readOutbox(raw);
}
function keepOutbox(notes: Note[]): void {
  memory = notes;
  try {
    if (notes.length) localStorage.setItem(OUTBOX, JSON.stringify(notes));
    else localStorage.removeItem(OUTBOX);
  } catch {
    /* memory only */
  }
}

const noteId = (): string => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

let sending = false;

/** Sends what is queued, a batch at a time. Notes leave the queue only once the Worker has stored them. */
export async function flush(): Promise<void> {
  if (sending || typeof fetch !== 'function') return;
  const batch = outbox().slice(0, BATCH_MAX);
  if (!batch.length) return;
  sending = true;
  let stored = false;
  try {
    const res = await fetch('/api/hit', { method: 'POST', body: JSON.stringify(batch), keepalive: true, headers: { 'content-type': 'application/json' } });
    stored = res.ok;
  } catch {
    stored = false; // offline, or the request failed: the notes wait for the next try
  }
  sending = false;
  if (!stored) return;
  keepOutbox(settle(outbox(), batch));
  if (outbox().length) void flush();
}

function send(note: Omit<Note, 'i'>): void {
  keepOutbox(enqueue(outbox(), { ...note, i: noteId() } as Note, dayOf(new Date())));
  void flush();
}

/** Queues a note about something done today. Most kinds go once a day. */
export function countEvent(kind: Exclude<Kind, 'visit'>, extra: Pick<Note, 'p' | 'v' | 'm'> = {}): boolean {
  if (!counted()) return false;
  if (studioView && extra.p === 'studio') {
    if (kind === 'play') studioView.played = true;
    if (kind === 'edit') studioView.edited = true;
  }
  const dates = readDates(get(DATES));
  if (!dates) return false; // not counted as a visit yet: nothing to attach this to
  const today = dayOf(new Date());
  const plan = planEvent(kind, readSent(get(SENT)), today);
  if (!plan.ok) return false;
  set(SENT, JSON.stringify(plan.next));
  send({ k: kind, d: today, f: dates.first, ...extra });
  return true;
}

export function canSendStudioReason(): boolean {
  return counted() && planEvent('studio-reason', readSent(get(SENT)), dayOf(new Date())).ok;
}

function referrer(): string | undefined {
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    return host && host !== location.hostname ? host : undefined;
  } catch {
    return undefined;
  }
}

/** Counts today's visit, once a day, then the page. */
function countVisit(page: CountedPage): void {
  if (!counted()) return;
  if (page === 'studio' && studioView) studioView.counted = true;
  const today = dayOf(new Date());
  const plan = planVisit(readDates(get(DATES)), today);
  if (plan) {
    set(DATES, JSON.stringify(plan.next));
    send({ ...plan.note, p: page, r: referrer() });
  }
  countEvent(page, { p: page });
}

let current: CountedPage | null = null;
let armed = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** A page is counted once it has been open for 3 seconds, or on the first tap, click or key. */
export function countPage(page: CountedPage | null): void {
  current = page;
  clearTimeout(timer);
  if (!page || !counted()) return;
  const now = (): void => {
    clearTimeout(timer);
    if (current) countVisit(current);
  };
  timer = setTimeout(now, VISIT_DELAY_MS);
  if (!armed) {
    armed = true;
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => current && countVisit(current), { capture: true, passive: true });
  }
}

let studioSince: number | null = null;
let studioMs = 0;
/** Today's first Studio view, on screen or paused while the tab is hidden. */
let studioView: StudioView | null = null;
let visibleNoteGrids = 0;

/** Mark a rendered note grid, including the docked editor on desktop and tablet. */
export function trackStudioNoteGrid(): () => void {
  visibleNoteGrids++;
  if (studioView) studioView.notes = true;
  return () => { visibleNoteGrids--; };
}

/** Adds the time on screen so far. The open view is kept in the browser, so a page closed while hidden still sends it next time. */
function pauseStudio(): void {
  if (studioSince === null) return;
  const elapsed = performance.now() - studioSince;
  studioSince = null;
  studioMs += elapsed;
  if (!studioView) return;
  studioView.ms += elapsed;
  set(VIEW, JSON.stringify(studioView));
}

/** Sends a first Studio view on the day it happened, once that day. A view under three seconds with no tap or key is not a visit. */
function sendStudioView(view: StudioView): void {
  if (!counted()) return;
  const today = dayOf(new Date());
  if (!view.counted) {
    if (view.ms < VISIT_DELAY_MS || view.day !== today) return;
    countVisit('studio');
  }
  const dates = readDates(get(DATES));
  if (!dates || dates.first > view.day) return;
  if (view.day === today) {
    const plan = planEvent('studio-view', readSent(get(SENT)), today);
    if (!plan.ok) return;
    set(SENT, JSON.stringify(plan.next));
  }
  send({ k: 'studio-view', d: view.day, f: dates.first, p: 'studio', v: studioTimeBand(view.ms), m: studioStage(view) });
}

/** The first Studio view ends when the visitor leaves Studio or closes the page. */
function finishStudioView(): void {
  pauseStudio();
  const view = studioView;
  if (!view) return;
  studioView = null;
  set(VIEW, null);
  sendStudioView(view);
}

/** Time in the Studio is added up while it is on screen and sent, in minutes, when the page is hidden. */
function flushTime(): void {
  pauseStudio();
  const minutes = Math.round(studioMs / 6000) / 10;
  if (minutes >= 0.5) {
    countEvent('time', { v: Math.min(240, minutes), p: 'studio' });
    studioMs = 0;
  }
}

export function inStudio(on: boolean): void {
  if (!on) {
    finishStudioView();
    return;
  }
  if (studioSince !== null || document.visibilityState !== 'visible') return;
  studioSince = performance.now();
  if (studioView || !counted()) return; // a paused view carries on
  const today = dayOf(new Date());
  if (planEvent('studio-view', readSent(get(SENT)), today).ok) {
    studioView = { day: today, ms: 0, counted: false, notes: visibleNoteGrids > 0, played: false, edited: false };
  }
}

/** Starts listening for page errors and for the page being hidden, and sends anything left from before. Call once. */
export function startCounting(isStudio: () => boolean): void {
  addEventListener('online', () => void flush());
  const kept = readStudioView(get(VIEW));
  set(VIEW, null);
  if (kept) sendStudioView(kept);
  if (counted()) void flush();
  const report = (message: string, stack: unknown): void => {
    const m = errorText(message, typeof stack === 'string' ? stack : undefined);
    if (m) countEvent('error', { m, p: current ?? undefined });
  };
  addEventListener('error', (e) => report(String(e.message || 'Error'), (e.error as Error | undefined)?.stack));
  addEventListener('unhandledrejection', (e) => report(String((e.reason as Error)?.message ?? e.reason ?? 'Rejected'), (e.reason as Error | undefined)?.stack));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushTime();
    else {
      if (isStudio()) inStudio(true);
      void flush();
    }
  });
  addEventListener('pagehide', () => {
    finishStudioView();
    flushTime();
  });
}

/* ---- The metrics page ----
   The page and its numbers sit behind the Worker's lock (worker/lock.ts): the metrics key, typed
   once on the lock page, leaves a cookie the browser sends with every request. */

export type MetricsResult = { ok: true; report: Report } | { ok: false; reason: 'locked' | 'not-set-up' | 'failed' };

/** Asks the Worker for the numbers. The first time they load, this browser stops counting itself. */
export async function loadMetrics(site: string, days: number): Promise<MetricsResult> {
  try {
    const res = await fetch(`/api/metrics?site=${encodeURIComponent(site)}&days=${days}`, { cache: 'no-store', credentials: 'same-origin' });
    if (res.status === 401) return { ok: false, reason: 'locked' };
    if (res.status === 503) return { ok: false, reason: 'not-set-up' };
    if (!res.ok) return { ok: false, reason: 'failed' };
    const report = (await res.json()) as Report;
    if (get(SEEN) === null) {
      set(SEEN, 'yes');
      setCounted(false);
    }
    return { ok: true, report };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
