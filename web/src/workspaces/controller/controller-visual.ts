/* Pure visual mapping for the phone controller. No DOM, Svelte or browser code:
   the page turns these numbers into rings, strings or equalizer bars. */

export interface VisualParams {
  kind: 'drums' | 'strings' | 'synth' | 'chords';
  bars: number;
  accent: string;
}

const BARS: Record<VisualParams['kind'], number> = {
  drums: 12,
  strings: 8,
  synth: 12,
  chords: 12,
};

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

/** Pick the visual family for an instrument, using its kind plus id/label text. */
export function visualParamsFor(kind: 'drum' | 'notes', trackKindLabelOrId: string, ink: string): VisualParams {
  const text = String(trackKindLabelOrId ?? '').toLowerCase();
  let family: VisualParams['kind'];
  if (kind === 'drum') family = 'drums';
  else if (text.includes('chord')) family = 'chords';
  else if (text.includes('guitar') || text.includes('piano') || text.includes('string')) family = 'strings';
  else family = 'synth';
  return { kind: family, bars: BARS[family], accent: ink || 'cobalt' };
}

/**
 * Deterministic 0..1 bar heights for the equalizer visual.
 * `frame` advances on a timer; `activeCount` and a decaying `peakVelocity` (0..1)
 * carry the energy, so the bars dance while notes sound and settle to zero after release.
 */
export function barHeightsFor(
  frame: number,
  activeCount: number,
  peakVelocity: number,
  style: VisualParams['kind'],
): number[] {
  const count = BARS[style] ?? 12;
  const f = Number.isFinite(frame) ? frame : 0;
  const active = Number.isFinite(activeCount) ? Math.max(0, activeCount) : 0;
  const velocity = clamp01(peakVelocity);
  const energy = clamp01(velocity * (active > 0 ? 1 : 0.65));
  const center = (count - 1) / 2 || 1;
  const heights: number[] = [];

  for (let i = 0; i < count; i++) {
    const edge = 1 - Math.abs(i - center) / center;
    let wave: number;
    let shape: number;
    let amplitude: number;

    if (style === 'drums') {
      const punch = Math.pow(0.5 + 0.5 * Math.sin(f * 0.55 + i * 1.7), 3);
      const sway = 0.5 + 0.5 * Math.sin(f * 0.23 - i * 0.9);
      wave = 0.55 * punch + 0.45 * sway;
      shape = 0.65 + 0.35 * edge;
      amplitude = 0.95;
    } else if (style === 'strings') {
      wave = 0.45 + 0.55 * Math.abs(Math.sin(f * 0.16 + i * 0.72));
      shape = 0.6 + 0.4 * Math.sin(((i + 0.5) / count) * Math.PI);
      amplitude = 0.78;
    } else if (style === 'chords') {
      wave = 0.5 + 0.5 * Math.sin(f * 0.2 + i * 0.52) * Math.cos(f * 0.11 - i * 0.31);
      shape = 0.7 + 0.3 * Math.cos(((i - center) / count) * Math.PI);
      amplitude = 0.86;
    } else {
      wave = 0.5 + 0.3 * Math.sin(f * 0.34 + i * 0.95) + 0.4 * Math.abs(Math.sin(f * 0.19 - i * 1.3));
      shape = 0.55 + 0.45 * edge;
      amplitude = 1;
    }

    const floor = active > 0 ? 0.07 : 0;
    heights.push(clamp01(floor + amplitude * energy * clamp01(wave) * clamp01(shape)));
  }
  return heights;
}

/** Chromatic MIDI notes starting at `baseMidi` (12 by default: one octave). */
export function octaveNotesFor(baseMidi: number, count = 12): number[] {
  const start = Number.isFinite(baseMidi) ? Math.round(baseMidi) : 0;
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 12;
  return Array.from({ length: n }, (_, i) => start + i);
}
