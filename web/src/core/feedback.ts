/* Feedback and the wishlist (docs/redesign/17-feedback.md): what a message may hold, checked the
   same way in the browser (core) and in the Worker (worker/feedback.ts). */

export const FEEDBACK_KINDS = ['problem', 'idea'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** Fewest and most characters in a message's words. */
export const WORDS_MIN = 3;
export const WORDS_MAX = 1000;
/** A message sent sooner than this after the panel opened is taken for a bot. */
export const MIN_MS = 3000;
/** The longest song that can ride along with a problem, as a share string. */
export const SONG_MAX = 100_000;
/** Messages kept in one day across everyone; past it the Worker answers "full". */
export const DAY_CAP = 300;
/** Ideas shown to visitors on the wishlist. */
export const WISHES_SHOWN = 5;
/** The longest wish title the lead can write. */
export const TITLE_MAX = 60;

/** What the panel sends to POST /api/feedback. */
export interface FeedbackBody {
  /** The message's own random id: a retry of the same message is stored once. */
  i: string;
  k: FeedbackKind;
  w: string;
  /** home or studio. */
  p: string;
  /** The open song as a share string, only when ticked. */
  s?: string;
  /** Milliseconds between opening the panel and sending. */
  ms: number;
  /** The hidden field; people leave it empty. */
  hp?: string;
}

export interface CheckedFeedback {
  id: string;
  kind: FeedbackKind;
  words: string;
  page: 'home' | 'studio';
  song: string | null;
}

/** Words as they are kept: trimmed, with runs of blank lines folded. */
export const cleanWords = (w: string): string => w.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** True when the words are long enough to send. */
export const canSend = (w: string): boolean => {
  const n = cleanWords(w).length;
  return n >= WORDS_MIN && n <= WORDS_MAX;
};

export type FeedbackCheck = { ok: true; feedback: CheckedFeedback } | { ok: false; why: 'bot' | 'bad' };

/** Checks a message. "bot" for the hidden field or a send too quick for a person; "bad" for anything malformed. */
export function checkFeedback(body: unknown): FeedbackCheck {
  if (!body || typeof body !== 'object') return { ok: false, why: 'bad' };
  const b = body as Record<string, unknown>;
  if (typeof b.hp === 'string' && b.hp !== '') return { ok: false, why: 'bot' };
  if (typeof b.ms !== 'number' || !Number.isFinite(b.ms) || b.ms < MIN_MS) return { ok: false, why: 'bot' };
  if (typeof b.i !== 'string' || !/^[a-z0-9]{6,24}$/i.test(b.i)) return { ok: false, why: 'bad' };
  if (!(FEEDBACK_KINDS as readonly unknown[]).includes(b.k)) return { ok: false, why: 'bad' };
  if (typeof b.w !== 'string' || !canSend(b.w)) return { ok: false, why: 'bad' };
  const page = b.p === 'studio' ? 'studio' : 'home';
  let song: string | null = null;
  if (b.s !== undefined && b.s !== null && b.s !== '') {
    if (b.k !== 'problem' || typeof b.s !== 'string' || b.s.length > SONG_MAX || !/^A[A-Za-z0-9_-]+$/.test(b.s)) return { ok: false, why: 'bad' };
    song = b.s;
  }
  return { ok: true, feedback: { id: b.i, kind: b.k as FeedbackKind, words: cleanWords(b.w), page, song } };
}

/** A wish title as the lead writes it: one line, trimmed, at most TITLE_MAX characters. */
export const cleanTitle = (t: string): string => t.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);

/** A first title for a wish, from the idea's words. */
export function titleFrom(words: string): string {
  const line = cleanTitle(words.split(/[\n.!?]/)[0] ?? '');
  return line ? line[0]!.toUpperCase() + line.slice(1) : '';
}

/** The browser family, from the browser name. */
export function browserOf(ua: string): string {
  if (/SamsungBrowser/i.test(ua)) return 'Samsung';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Firefox|FxiOS/i.test(ua)) return 'Firefox';
  if (/Chrome|CriOS|Chromium/i.test(ua)) return 'Chrome';
  if (/Safari/i.test(ua)) return 'Safari';
  return 'Other';
}

/** An idea on the wishlist, as visitors see it. */
export interface Wish {
  id: number;
  title: string;
  votes: number;
}

/** A message as the lead sees it on the metrics page. */
export interface FeedbackItem {
  id: number;
  day: string;
  kind: FeedbackKind;
  words: string;
  page: string;
  device: string;
  browser: string;
  country: string;
  song: string | null;
  done: boolean;
  /** The wish made from this idea, if any. */
  wish: number | null;
}

/** What GET /api/feedback/list returns. */
export interface FeedbackList {
  items: FeedbackItem[];
  /** Messages not yet marked done, in the range. */
  fresh: number;
  /** Every wish, hidden ones included. */
  wishes: (Wish & { hidden: boolean })[];
}
