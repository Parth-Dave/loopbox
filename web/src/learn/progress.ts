/* How far a learner has got, on this device only (docs/redesign/15, "Progress"). Lesson depth,
   lessons done and practice difficulty stay separate (DEC-017). */
import type { Song } from '../core/song/types';
import { OUTLINE, routeLessons } from './course/outline';
import type { LessonInfo, RouteId } from './course/types';

export const LEARN_KEY = 'loopbox.learn.v4';
/** Listen, Learn, Try, Check. */
export const PAGES = 4;
export const LEVELS = 5;

export interface LessonState {
  /** Pages finished, 0 to 4. */
  pages: number;
  /** The page to open on Continue, 0 to 4 (4 is Done). */
  at: number;
  done: boolean;
  /** Check questions answered right, and how many needed Show answer. */
  right: number;
  helped: number;
  /** Practice difficulties marked Practised, 0 to 5. */
  practised: number;
}

export interface Progress {
  lessons: Record<string, LessonState>;
  /** The route picked on the map; Start here until another is picked. */
  route?: RouteId;
  /** Today's round: the day it was last answered (YYYY-MM-DD, this device's date). */
  round?: string;
  /** The learner's own song on Start here, grown lesson by lesson. */
  song?: Song;
}

export const fresh = (): LessonState => ({ pages: 0, at: 0, done: false, right: 0, helped: 0, practised: 0 });

export function loadProgress(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Progress {
  try {
    const raw = storage?.getItem(LEARN_KEY);
    const p = raw ? (JSON.parse(raw) as Progress) : null;
    if (p && typeof p.lessons === 'object' && p.lessons) return { ...p, lessons: p.lessons };
  } catch {
    /* unreadable: start fresh */
  }
  return { lessons: {} };
}

export function saveProgress(p: Progress, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(LEARN_KEY, JSON.stringify(p));
  } catch {
    /* storage refused: progress lasts for this visit */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function stateOf(p: Progress, id: string): LessonState {
  return p.lessons[id] ?? fresh();
}

export function update(p: Progress, id: string, change: Partial<LessonState>): Progress {
  return { ...p, lessons: { ...p.lessons, [id]: { ...stateOf(p, id), ...change } } };
}

export const routeIn = (p: Progress): RouteId => p.route ?? 'start';

/** A page was finished: the ring fills and Continue opens the next one. */
export function finishPage(p: Progress, id: string, page: number): Progress {
  const s = stateOf(p, id);
  return update(p, id, { pages: Math.max(s.pages, page + 1), at: Math.min(PAGES, page + 1) });
}

export function finishLesson(p: Progress, id: string, right: number, helped: number): Progress {
  return update(p, id, { pages: PAGES, at: PAGES, done: true, right, helped: Math.max(stateOf(p, id).helped, helped) });
}

export function practised(p: Progress, id: string, level: number): Progress {
  return update(p, id, { practised: Math.max(stateOf(p, id).practised, level) });
}

export type Mark = 'none' | 'started' | 'done';
export function markOf(s: LessonState): Mark {
  return s.done ? 'done' : s.pages > 0 || s.at > 0 ? 'started' : 'none';
}

/** The next lesson on a route (the picked one by default): the first one not complete. */
export function nextLesson(p: Progress, route: RouteId = routeIn(p)): LessonInfo | null {
  return routeLessons(route).find((l) => !stateOf(p, l.id).done) ?? null;
}

/** Today, as this device counts days. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function doneIn(p: Progress, lessons: LessonInfo[]): number {
  return lessons.filter((l) => stateOf(p, l.id).done).length;
}

/** True once anything has been started. */
export function begun(p: Progress): boolean {
  return OUTLINE.some((l) => markOf(stateOf(p, l.id)) !== 'none');
}

