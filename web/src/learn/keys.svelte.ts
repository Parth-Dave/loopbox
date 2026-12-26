/* The Studio's keys in a lesson (docs/redesign/18, "Keys in lessons"). The page that is showing
   registers what Space, Ctrl+Z and the grid keys do; LearnPage listens and calls them. */
import type { GridKey } from '../kit/grid-keys';

export interface GridKeys {
  stepsPerBeat: number;
  key(k: GridKey): void;
}

class LearnKeys {
  /** Space: play or stop the page's song, or the question's clip. */
  play = $state.raw<(() => void) | null>(null);
  undo = $state.raw<(() => void) | null>(null);
  redo = $state.raw<(() => void) | null>(null);
  /** The grid the number and arrow keys work on: the last one touched or shown. */
  grid = $state.raw<GridKeys | null>(null);
}

export const learnKeys = new LearnKeys();

/** Sets one of the handlers while a component is shown; the returned function takes it back. */
export function claim<K extends 'play' | 'undo' | 'redo' | 'grid'>(slot: K, value: LearnKeys[K]): () => void {
  learnKeys[slot] = value;
  return () => {
    if (learnKeys[slot] === value) learnKeys[slot] = null as LearnKeys[K];
  };
}
