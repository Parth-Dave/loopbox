/* Undo and redo. Because every change makes a new song and leaves the old one
   untouched, history is just a short list of earlier songs. Unchanged parts are
   shared between them, so the list stays small even for a long song.
   Each step can carry a few words saying what it changed, for the undo list. */

export interface History<T> {
  /** Remember `before` as the state to return to. A repeated `merge` key (one drag, one slider move) adds nothing. */
  push(before: T, merge?: string): void;
  /** Words for the newest step ("Bass, bar 3 muted"). */
  name(words: string): void;
  /** Returns the state to go back to, or null. Pass the current state so redo can return to it. */
  undo(current: T): T | null;
  redo(current: T): T | null;
  canUndo(): boolean;
  canRedo(): boolean;
  /** Words for the steps undo would take back, newest first. Unnamed steps are "". */
  names(): string[];
  /** Words for the step redo would bring back, or "". */
  redoName(): string;
  clear(): void;
}

export function createHistory<T>(limit = 50): History<T> {
  let past: { state: T; words: string }[] = [];
  let future: { state: T; words: string }[] = [];
  let lastMerge: string | undefined;
  return {
    push(before, merge) {
      if (merge !== undefined && merge === lastMerge && past.length) {
        future = [];
        return;
      }
      past.push({ state: before, words: '' });
      if (past.length > limit) past.shift();
      future = [];
      lastMerge = merge;
    },
    name(words) {
      const last = past[past.length - 1];
      if (last) last.words = words;
    },
    undo(current) {
      const prev = past.pop();
      if (prev === undefined) return null;
      future.push({ state: current, words: prev.words });
      lastMerge = undefined;
      return prev.state;
    },
    redo(current) {
      const next = future.pop();
      if (next === undefined) return null;
      past.push({ state: current, words: next.words });
      lastMerge = undefined;
      return next.state;
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    names: () => past.map((p) => p.words).reverse(),
    redoName: () => future[future.length - 1]?.words ?? '',
    clear() {
      past = [];
      future = [];
      lastMerge = undefined;
    },
  };
}
