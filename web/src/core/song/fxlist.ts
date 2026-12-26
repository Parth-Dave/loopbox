/* Keeping a block's effects right when the block itself changes: copied, made
   longer or shorter, given another grid, slid in time, or losing a bar. Used by
   core/song/actions.ts; nothing here knows about songs or tracks.

   A block effect's span counts steps in the block's own grid, `to` not included.
   A span that covers exactly one bar of the block is a bar effect and stays on
   its bar; any other span follows the notes. */
import type { BarEffect, BlockEffect, TrackEffect } from './types';

let counter = 0;
export function fxId(): string {
  counter = (counter + 1) % 46656;
  return 'fx' + Math.random().toString(36).slice(2, 8) + counter.toString(36);
}

/** Is this span one whole bar of the block? */
export function isBarSpan(span: { from: number; to: number }, grid: number): boolean {
  return span.from % grid === 0 && span.to - span.from === grid;
}

/** The same effects with new ids, for a copied block. */
export function copyFx(list: BlockEffect[] | undefined): BlockEffect[] | undefined {
  if (!list?.length) return undefined;
  return list.map((f) => ({ ...f, id: fxId(), ...(f.span ? { span: { ...f.span } } : {}) }));
}

function tidy(list: BlockEffect[]): BlockEffect[] | undefined {
  return list.length ? list : undefined;
}

/** A block got longer or shorter. Like its notes, effects on steps and bars repeat into the new bars or are cut off. */
export function resizeFx(list: BlockEffect[] | undefined, oldSteps: number, newSteps: number): BlockEffect[] | undefined {
  if (!list?.length) return list;
  const out: BlockEffect[] = [];
  for (const f of list) {
    if (!f.span) {
      out.push(f);
      continue;
    }
    for (let k = 0; f.span.from + k * oldSteps < newSteps; k++) {
      if (k > 0 && newSteps <= oldSteps) break;
      const from = f.span.from + k * oldSteps;
      const to = Math.min(newSteps, f.span.to + k * oldSteps);
      out.push({ ...f, id: k ? fxId() : f.id, span: { from, to } });
    }
  }
  return tidy(out);
}

/** The block's grid changed: spans move to the nearest new steps; a bar stays a bar. */
export function remapFx(list: BlockEffect[] | undefined, fromGrid: number, toGrid: number): BlockEffect[] | undefined {
  if (!list?.length) return list;
  const out: BlockEffect[] = [];
  const seen = new Set<string>();
  for (const f of list) {
    if (!f.span) {
      out.push(f);
      continue;
    }
    const from = Math.round((f.span.from * toGrid) / fromGrid);
    // An effect on one step stays on one step, the one its note moves to.
    const one = f.span.to - f.span.from === 1;
    const to = one ? from + 1 : Math.max(from + 1, Math.round((f.span.to * toGrid) / fromGrid));
    // Going coarser can merge two step effects of the same kind: keep one.
    const key = f.type + ':' + from + ':' + to;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...f, span: { from, to } });
  }
  return tidy(out);
}

/** The notes slid one step earlier or later (wrapping round): step effects go with them. */
export function shiftFx(list: BlockEffect[] | undefined, dir: number, steps: number, grid: number): BlockEffect[] | undefined {
  if (!list?.length) return list;
  return list.map((f) => {
    if (!f.span || isBarSpan(f.span, grid)) return f;
    const w = f.span.to - f.span.from;
    const from = (((f.span.from + dir) % steps) + steps) % steps;
    return { ...f, span: { from, to: Math.min(steps, from + w) } };
  });
}

/** One bar of the block was removed: its effects go and later ones move back a bar. */
export function removeBarFx(list: BlockEffect[] | undefined, barInBlock: number, grid: number): BlockEffect[] | undefined {
  if (!list?.length) return list;
  const lo = barInBlock * grid;
  const hi = lo + grid;
  const out: BlockEffect[] = [];
  for (const f of list) {
    if (!f.span) out.push(f);
    else if (f.span.to <= lo) out.push(f);
    else if (f.span.from >= hi) out.push({ ...f, span: { from: f.span.from - grid, to: f.span.to - grid } });
    else {
      // Crossing the removed bar: keep the parts either side.
      const from = Math.min(f.span.from, lo);
      const to = Math.max(lo, f.span.to - grid);
      if (to > from) out.push({ ...f, span: { from, to } });
    }
  }
  return tidy(out);
}

/** A bar of the song was removed: song bar effects there go, later ones move back. */
/** Room for a new bar inside a block, at bar `barInBlock`: step effects after it move one bar later,
    and one that runs across the place grows by a bar. `copyFrom` repeats that bar's own step
    effects in the new bar (duplicate); without it the new bar has none (insert). */
export function insertBarFx(list: BlockEffect[] | undefined, barInBlock: number, grid: number, copyFrom?: number): BlockEffect[] | undefined {
  if (!list?.length) return list;
  const at = barInBlock * grid;
  const out: BlockEffect[] = [];
  for (const f of list) {
    if (!f.span || f.span.to <= at) out.push(f);
    else if (f.span.from >= at) out.push({ ...f, span: { from: f.span.from + grid, to: f.span.to + grid } });
    else out.push({ ...f, span: { from: f.span.from, to: f.span.to + grid } });
  }
  if (copyFrom !== undefined) {
    const lo = copyFrom * grid;
    const hi = lo + grid;
    for (const f of list) {
      if (f.span && f.span.from >= lo && f.span.to <= hi) out.push({ ...f, id: fxId(), span: { from: f.span.from - lo + at, to: f.span.to - lo + at } });
    }
  }
  return out;
}

/** A run of song bars from `bar` up to `to` (not included), moved for a new bar before `at`.
    A run passing over `at` grows; with `copyFrom`, a run ending on the bar copied grows over its copy. */
function runWithBar<T extends { bar: number; to?: number }>(f: T, at: number, copyFrom?: number): T {
  const to = f.to ?? f.bar + 1;
  if (f.bar >= at) return { ...f, bar: f.bar + 1, to: to + 1 };
  if (to > at || (copyFrom !== undefined && to === at && f.bar <= copyFrom)) return { ...f, to: to + 1 };
  return f;
}

/** A run of song bars without bar `bar`, or null when that was its only bar. */
function runWithoutBar<T extends { bar: number; to?: number }>(f: T, bar: number): T | null {
  const to = f.to ?? f.bar + 1;
  if (bar < f.bar) return { ...f, bar: f.bar - 1, to: to - 1 };
  if (bar >= to) return f;
  return to - 1 > f.bar ? { ...f, to: to - 1 } : null;
}

/** One bar long: no `to` (docs/redesign/14). */
const tidyBar = (f: BarEffect): BarEffect => {
  if (f.to !== f.bar + 1) return f;
  const { to: _to, ...rest } = f;
  return rest;
};

/** Room for a new bar of the song at `at`: runs of bars after it move one later, a run over it
    grows. `copyFrom` (the bar copied into the new one): a run ending on it grows over the copy. */
export function insertSongBarFx(list: BarEffect[] | undefined, at: number, copyFrom?: number): BarEffect[] | undefined {
  if (!list?.length) return list;
  return list.map((f) => tidyBar(runWithBar(f, at, copyFrom)));
}

export function removeSongBarFx(list: BarEffect[] | undefined, bar: number): BarEffect[] | undefined {
  if (!list?.length) return list;
  const out = list.map((f) => runWithoutBar(f, bar)).filter((f): f is BarEffect => !!f).map(tidyBar);
  return out.length ? out : undefined;
}

/** The same for an instrument's effects on a run of its bars; those on all of it stay. */
export function insertTrackBarFx(list: TrackEffect[] | undefined, at: number, copyFrom?: number): TrackEffect[] | undefined {
  if (!list?.some((f) => f.bar !== undefined)) return list;
  return list.map((f) => (f.bar === undefined ? f : runWithBar(f as TrackEffect & { bar: number }, at, copyFrom)));
}

export function removeTrackBarFx(list: TrackEffect[] | undefined, bar: number): TrackEffect[] | undefined {
  if (!list?.some((f) => f.bar !== undefined)) return list;
  const out = list.map((f) => (f.bar === undefined ? f : runWithoutBar(f as TrackEffect & { bar: number }, bar))).filter((f): f is TrackEffect => !!f);
  return out.length ? out : undefined;
}
