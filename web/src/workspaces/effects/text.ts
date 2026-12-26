/* Words for effects on screen: chip labels and the "Plays on" ladder (docs/redesign/13).
   Places are always named by the song's bar numbers, never by bars counted inside a block. */
import { effect } from '../../core/audio/effects/registry';
import { blockById, gridOf, trackById, trackName } from '../../core/song/actions';
import { barsWords, blockFxLevel, placeWords, type FxTarget } from '../../core/song/effects';
import type { Block, BlockEffect, EffectUse, Song, Track } from '../../core/song/types';

export interface Place {
  target: FxTarget;
  /** Short, for the ladder and chips: "Step 3", "Bar 12", "Bars 11–12", "All of Bass", "Whole song". */
  label: string;
  /** The ladder's small second line: "of bar 12", "bass", "the block", "whole song", "every instrument". */
  sub: string;
  /** In a sentence, for help and screen readers: "Bass, bar 12". */
  long: string;
}

function blockOf(song: Song, target: FxTarget): Block | undefined {
  if (!('blockId' in target)) return undefined;
  const t = trackById(song, target.trackId);
  return t && blockById(t, target.blockId);
}

function nameOf(song: Song, trackId: string): string {
  const t = trackById(song, trackId);
  return t ? trackName(song, t) : 'Instrument';
}

/** "Bar 3" or "Bars 3–8": a run of the song's bars, for the ladder and chips. */
function barsLabel(bar: number, to?: number): string {
  const end = to ?? bar + 1;
  return end > bar + 1 ? `Bars ${bar + 1}–${end}` : `Bar ${bar + 1}`;
}

export function placeOf(song: Song, target: FxTarget): Place {
  const long = placeWords(song, target);
  switch (target.level) {
    case 'song':
      return { target, label: 'Whole song', sub: 'every instrument', long };
    case 'songBar':
      return { target, label: barsLabel(target.bar, target.to), sub: 'every instrument', long };
    case 'track':
      if (target.bar === undefined) return { target, label: `All of ${nameOf(song, target.trackId)}`, sub: 'whole song', long };
      return { target, label: barsLabel(target.bar, target.to), sub: `of ${nameOf(song, target.trackId)}`, long };
    case 'block': {
      const b = blockOf(song, target);
      const a = (b?.start ?? 0) + 1;
      const n = b?.bars ?? 1;
      // A one-bar block is one bar: it is named like one (rule 1, F11).
      if (n === 1) return { target, label: `Bar ${a}`, sub: nameOf(song, target.trackId), long };
      return { target, label: `Bars ${a}–${a + n - 1}`, sub: 'the block', long };
    }
    case 'bar': {
      const b = blockOf(song, target);
      return { target, label: `Bar ${(b?.start ?? 0) + target.barInBlock + 1}`, sub: nameOf(song, target.trackId), long };
    }
    case 'step': {
      const b = blockOf(song, target);
      const grid = b ? gridOf(song, b) : song.stepsPerBar;
      const bar = (b?.start ?? 0) + Math.floor(target.step / grid) + 1;
      return { target, label: `Step ${(target.step % grid) + 1}`, sub: `of bar ${bar}`, long };
    }
  }
}

/**
 * The "Plays on" ladder for an effect at `target`, from the smallest place out to the whole song:
 * Step 3 · Bar 12 · Bars 11–12 · All of Bass · Bar 12, every instrument · Whole song.
 * `step` is the step in view, when there is one; `barInBlock` the bar of the block in view.
 * For an effect on the song's bars (docs/redesign/14): its bars on this instrument · on every
 * instrument · Whole song ("All of Bass · Whole song" when it covers all of them). `trackId` is
 * the instrument in view, for a run on every instrument.
 */
export function placesFor(song: Song, target: FxTarget, step = -1, barInBlock = -1, trackId?: string): Place[] {
  const whole = placeOf(song, { level: 'song' });
  if (target.level === 'song') return [whole];
  if (target.level === 'track') {
    if (target.bar === undefined) return [placeOf(song, target), whole];
    return [placeOf(song, target), placeOf(song, { level: 'songBar', bar: target.bar, to: target.to }), whole];
  }
  if (target.level === 'songBar') {
    const mine = trackId && trackById(song, trackId) ? [placeOf(song, { level: 'track', trackId, bar: target.bar, to: target.to ?? target.bar + 1 })] : [];
    return [...mine, placeOf(song, target), whole];
  }
  const b = blockOf(song, target);
  const grid = b ? gridOf(song, b) : song.stepsPerBar;
  const { blockId } = target;
  const st = target.level === 'step' ? target.step : step;
  const bar = target.level === 'bar' ? target.barInBlock : st >= 0 ? Math.floor(st / grid) : Math.max(0, barInBlock);
  const out: FxTarget[] = [];
  const tid = target.trackId;
  if (st >= 0) out.push({ level: 'step', trackId: tid, blockId, step: st });
  // On a one-bar block the bar and the block are the same stretch: one choice, kept where it is.
  if (b && b.bars === 1) out.push(target.level === 'block' ? target : { level: 'bar', trackId: tid, blockId, barInBlock: 0 });
  else out.push({ level: 'bar', trackId: tid, blockId, barInBlock: bar }, { level: 'block', trackId: tid, blockId });
  out.push({ level: 'track', trackId: tid }, { level: 'songBar', bar: (b?.start ?? 0) + bar }, { level: 'song' });
  return out.map((x) => placeOf(song, x));
}

/** The same place, whatever order its fields were written in. A one-bar run is the same with or without its `to`. */
export function sameTarget(a: FxTarget, b: FxTarget): boolean {
  const key = (t: FxTarget): string => {
    const o: Record<string, unknown> = { ...t };
    if ((t.level === 'songBar' || t.level === 'track') && t.bar !== undefined && (t.to ?? t.bar + 1) === t.bar + 1) delete o.to;
    return JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  };
  return key(a) === key(b);
}

/** "ECHO · STEP 4", "ROLL · 2 STEPS", "MUFFLE · BLOCK" (the chip shows it in capitals). */
export function chipText(song: Song, use: EffectUse, target: FxTarget, withWhere = true): string {
  const name = effect(use.type)?.label ?? use.type;
  if (!withWhere) return name;
  if (target.level === 'step') {
    const t = trackById(song, target.trackId);
    const b = t && blockById(t, target.blockId);
    const f = b?.fx?.find((x) => x.id === use.id) as BlockEffect | undefined;
    const w = f?.span ? f.span.to - f.span.from : 1;
    if (w > 1) return `${name} · ${w} steps`;
  }
  return `${name} · ${placeOf(song, target).label}`;
}

/** The level an effect on a block has, for code that only has the block. */
export { blockFxLevel };

/** Every effect on a block, with where it sits, for a chip row. */
export function blockChips(song: Song, trackId: string, blockId: string): { use: EffectUse; target: FxTarget }[] {
  const t = trackById(song, trackId);
  const b = t && blockById(t, blockId);
  if (!b?.fx) return [];
  const grid = gridOf(song, b);
  return b.fx
    .filter((f) => effect(f.type))
    .map((f) => {
      const level = blockFxLevel(f, grid);
      const target: FxTarget =
        level === 'block' ? { level, trackId, blockId }
        : level === 'bar' ? { level, trackId, blockId, barInBlock: f.span!.from / grid }
        : { level, trackId, blockId, step: f.span!.from };
      return { use: f as EffectUse, target };
    })
    .sort((a, b) => order(a.target) - order(b.target));
}

const ORDER = ['block', 'bar', 'step'];
function order(t: FxTarget): number {
  return ORDER.indexOf(t.level) * 10000 + (t.level === 'step' ? t.step : t.level === 'bar' ? t.barInBlock : 0);
}

/** "3", "3 and 11", "3, 7 and 11". */
function joinWords(xs: string[]): string {
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/**
 * What is on a block, in words, one entry per kind of effect, for screen readers and the
 * desktop hover card: "Crush", "Soft on bar 2", "Roll on steps 3 and 11", "Crush off".
 * Bars are the song's bar numbers; steps count from 1 within their bar.
 */
export function blockFxWords(song: Song, block: Block): string[] {
  const grid = gridOf(song, block);
  const kinds = new Map<string, { whole: boolean; off: boolean; bars: number[]; steps: string[] }>();
  for (const f of block.fx ?? []) {
    if (!effect(f.type)) continue;
    const k = kinds.get(f.type) ?? { whole: false, off: false, bars: [], steps: [] };
    kinds.set(f.type, k);
    if (f.amount <= 0) k.off = true;
    const level = blockFxLevel(f, grid);
    if (level === 'block') k.whole = true;
    else if (level === 'bar') k.bars.push(block.start + f.span!.from / grid + 1);
    else {
      const s = f.span!.from;
      const word = (x: number): string => String((x % grid) + 1) + (block.bars > 1 ? ` of bar ${block.start + Math.floor(x / grid) + 1}` : '');
      k.steps.push(f.span!.to - f.span!.from > 1 ? `${word(s)} to ${word(f.span!.to - 1)}` : word(s));
    }
  }
  const out: string[] = [];
  for (const [type, k] of kinds) {
    const name = effect(type)!.label + (k.off ? ' off' : '');
    const where: string[] = [];
    if (k.bars.length) where.push(`bar${k.bars.length > 1 ? 's' : ''} ${joinWords(k.bars.map(String))}`);
    if (k.steps.length) where.push(`step${k.steps.length > 1 ? 's' : ''} ${joinWords(k.steps)}`);
    out.push(k.whole || !where.length ? name : `${name} on ${where.join(' and ')}`);
  }
  return out;
}

/** Effects a block hears from further out: its instrument, its bars of the song, the song. */
export function outerFxWords(song: Song, track: Track, block: Block): string[] {
  const out: string[] = [];
  const name = trackName(song, track);
  const end = block.start + block.bars;
  for (const u of track.fx ?? []) {
    if (!effect(u.type)) continue;
    if (u.bar === undefined) out.push(`${effect(u.type)!.label}, on all of ${name}`);
    else if (u.bar < end && (u.to ?? u.bar + 1) > block.start) out.push(`${effect(u.type)!.label}, on ${name}, ${barsWords(u.bar, u.to)}`);
  }
  for (const u of song.barFx ?? []) {
    if (effect(u.type) && u.bar < end && (u.to ?? u.bar + 1) > block.start) out.push(`${effect(u.type)!.label}, on ${barsWords(u.bar, u.to)} (every instrument)`);
  }
  for (const u of song.fx ?? []) if (effect(u.type)) out.push(`${effect(u.type)!.label}, on the whole song`);
  return out;
}
