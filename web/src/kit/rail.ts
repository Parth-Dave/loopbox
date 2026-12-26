/* The effect rail along the bottom of a block (docs/redesign/effect-marks-board.html):
   one mark per kind of effect, above the step where it first starts, and under the marks a
   line for how far each one reaches (a short upright tick for a single step).
   Marks never overlap: they are pushed right, and the ones that do not fit become "+n". */

/** One effect on the block, in steps of the block (`to` not included). */
export interface RailItem {
  type: string;
  from: number;
  to: number;
}

export interface RailLayout {
  /** Marks, left edge in px from the block's left edge. */
  marks: { type: string; x: number }[];
  /** "+n" for the kinds that did not fit, and where it starts. */
  more: { n: number; x: number } | null;
  /** Lines under the marks, in px. */
  covers: { x: number; w: number }[];
  /** Centres of single-step ticks, in px. */
  pips: number[];
}

/** Inner padding of a block (matches the block's own padding). */
export const RAIL_PAD = 5;
const GAP = 3;
/** Room kept for the "+n" text. */
const MORE_W = 13;

export function layoutRail(items: readonly RailItem[], steps: number, width: number, glyph: number): RailLayout {
  const inner = Math.max(1, width - RAIL_PAD * 2);
  const stepW = inner / Math.max(1, steps);
  const covers: RailLayout['covers'] = [];
  const pips: number[] = [];
  for (const f of items) {
    const x = RAIL_PAD + f.from * stepW;
    if (f.to - f.from === 1) pips.push(x + stepW / 2);
    else covers.push({ x, w: (f.to - f.from) * stepW });
  }

  // One mark per kind, at the first place it starts; wider ones first when two start together.
  const first = new Map<string, RailItem>();
  for (const f of [...items].sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from))) {
    if (!first.has(f.type)) first.set(f.type, f);
  }
  const kinds = [...first.values()];
  const limit = width - RAIL_PAD;
  const marks: RailLayout['marks'] = [];
  let at = RAIL_PAD - 1;
  let hidden = 0;
  for (let i = 0; i < kinds.length; i++) {
    const f = kinds[i]!;
    const want = RAIL_PAD + f.from * stepW + (f.to - f.from === 1 ? stepW / 2 - glyph / 2 : 0);
    const x = Math.max(at, Math.min(want, limit - glyph));
    if (x + glyph > limit) {
      hidden = kinds.length - i;
      break;
    }
    marks.push({ type: f.type, x });
    at = x + glyph + GAP;
  }
  // Make room for "+n" by giving up marks from the right.
  while (hidden > 0 && marks.length && marks[marks.length - 1]!.x + glyph + 2 + MORE_W > limit + 2) {
    marks.pop();
    hidden++;
  }
  const end = marks.length ? marks[marks.length - 1]!.x + glyph + 2 : RAIL_PAD;
  return { marks, more: hidden > 0 ? { n: hidden, x: end } : null, covers, pips };
}
