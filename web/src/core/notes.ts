/* A lane stores attacks separately from their continuation. A plain attack uses the sound's gate. */
export const OFF = 0;
export const ON = 1;
export const HOLD = 2;
export const HELD_ONSET = 3;

export interface Note {
  step: number;
  /** Missing means the sound's own gate. A length of one is an explicit one-step gate. */
  length?: number;
}

export function isOnset(cell: number | undefined): boolean {
  return cell === ON || cell === HELD_ONSET;
}

export function noteAt(lane: readonly number[], step: number): Note | undefined {
  while (step > 0 && lane[step] === HOLD) step--;
  if (!isOnset(lane[step])) return;
  if (lane[step] === ON) return { step };
  let end = step + 1;
  while (lane[end] === HOLD) end++;
  return { step, length: end - step };
}

export function notesOf(lane: readonly number[]): Note[] {
  const notes: Note[] = [];
  for (let step = 0; step < lane.length; step++) {
    if (!isOnset(lane[step])) continue;
    const note = noteAt(lane, step)!;
    notes.push(note);
    step += (note.length ?? 1) - 1;
  }
  return notes;
}

/** Equal start times merge, retaining the longest explicit gate. A new attack ends the previous note in its row. */
export function toLane(notes: readonly Note[], steps: number): number[] {
  const lane = new Array<number>(steps).fill(OFF);
  const sorted = [...notes].sort((a, b) => a.step - b.step || (a.length ?? 0) - (b.length ?? 0));
  for (let i = 0; i < sorted.length; i++) {
    const { step, length } = sorted[i]!;
    const next = sorted[i + 1]?.step ?? steps;
    if (step < 0 || step >= steps || next === step) continue;
    lane[step] = length === undefined ? ON : HELD_ONSET;
    if (length !== undefined) lane.fill(HOLD, step + 1, Math.min(steps, next, step + Math.max(1, length)));
  }
  return lane;
}

/** First different attack reached by an explicit bass note, including its end boundary. */
export function nextAttack(lanes: readonly (readonly number[])[], step: number, end: number): { row: number; step: number } | undefined {
  for (let at = step + 1; at <= end; at++) {
    const row = lanes.findIndex((lane) => isOnset(lane[at]));
    if (row >= 0) return { row, step: at };
  }
}

/** Step within a block, or -1 outside it. */
export function blockStepAt(position: number, start: number, grid: number, steps: number, round = Math.floor): number {
  const offset = (position - start) * grid;
  return offset < 0 || offset >= steps ? -1 : Math.min(steps - 1, round(offset));
}

/** The nearest step on a loop. Just before the downbeat, the closest step can be the first one. */
export function recordStepAt(position: number, start: number, grid: number, steps: number): number {
  const offset = (position - start) * grid;
  return offset < 0 || offset >= steps ? -1 : Math.round(offset) % steps;
}
