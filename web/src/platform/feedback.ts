/* Feedback and the wishlist in the browser (docs/redesign/17-feedback.md): sends a message, reads
   the wishlist, votes, and remembers this browser's votes. The lead's view is for the metrics page. */

import type { FeedbackBody, FeedbackList, Wish } from '../core/feedback';

const VOTES = 'loopbox.votes';

export type SendResult = 'sent' | 'limit' | 'full' | 'offline' | 'failed';

/** A short random id for a message, so a retry is kept once. */
export const messageId = (): string => Math.random().toString(36).slice(2, 12).padEnd(8, '0');

export async function sendFeedback(body: FeedbackBody): Promise<SendResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try {
    const res = await fetch('/api/feedback', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    if (res.ok) return 'sent';
    if (res.status === 429) return 'limit';
    if (res.status === 503) return 'full';
    return 'failed';
  } catch {
    return typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'failed';
  }
}

/** The wishlist, or null when it could not be read. */
export async function loadWishes(): Promise<Wish[] | null> {
  try {
    const res = await fetch('/api/wishes', { cache: 'no-store' });
    if (!res.ok) return null;
    const list = (await res.json()) as unknown;
    return Array.isArray(list) ? (list as Wish[]) : null;
  } catch {
    return null;
  }
}

/** The wishes this browser voted for. */
export function myVotes(): Set<number> {
  try {
    const raw = JSON.parse(localStorage.getItem(VOTES) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((n): n is number => Number.isInteger(n)) : []);
  } catch {
    return new Set();
  }
}

function keepVotes(votes: Set<number>): void {
  try {
    localStorage.setItem(VOTES, JSON.stringify([...votes]));
  } catch {
    /* storage refused: the vote still counts, this browser just forgets it */
  }
}

/** Adds this browser's vote for a wish, or takes it back. False when it was not counted. */
export async function vote(id: number, on: boolean): Promise<boolean> {
  try {
    const res = await fetch('/api/vote', { method: 'POST', body: JSON.stringify({ w: id, on }), headers: { 'content-type': 'application/json' } });
    if (!res.ok) return false;
    const votes = myVotes();
    if (on) votes.add(id);
    else votes.delete(id);
    keepVotes(votes);
    return true;
  } catch {
    return false;
  }
}

/* ---- The metrics page (behind the lock, like the numbers) ---- */

export async function loadFeedback(days: number, all: boolean): Promise<FeedbackList | null> {
  try {
    const res = await fetch(`/api/feedback/list?days=${days}&view=${all ? 'all' : 'new'}`, { cache: 'no-store', credentials: 'same-origin' });
    return res.ok ? ((await res.json()) as FeedbackList) : null;
  } catch {
    return null;
  }
}

export type FeedbackEdit =
  | { op: 'done'; id: number; done: boolean }
  | { op: 'wish'; id: number; title: string }
  | { op: 'hide'; wish: number; hidden: boolean };

export async function editFeedback(change: FeedbackEdit): Promise<boolean> {
  try {
    const res = await fetch('/api/feedback/edit', { method: 'POST', body: JSON.stringify(change), credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
    return res.ok;
  } catch {
    return false;
  }
}
