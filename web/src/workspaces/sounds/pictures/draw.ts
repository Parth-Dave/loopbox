/* Drawings for the sound editor's pictures, as SVG path strings. They follow the
   approved renders (docs/redesign/sound-effects-board.html) and are pure, so the
   pictures can be drawn at any size, big on a section page or tiny in the list. */
import { cycle } from '../../../core/audio/instruments/harmonics';

const f = (n: number): string => String(Math.round(n * 100) / 100);

/** One or two cycles of a wave whose harmonic levels are given. */
export function wavePath(levels: number[], W: number, H: number, cycles = 2): string {
  const n = 96;
  const one = cycle(levels.length ? levels : [1], n);
  const pts: string[] = [];
  for (let i = 0; i <= n * cycles; i++) {
    const y = one[i % n]!;
    pts.push(`${i ? 'L' : 'M'}${f((i / (n * cycles)) * W)} ${f(H / 2 - y * H * 0.38)}`);
  }
  return pts.join(' ');
}

/** The Bell wave: a sine shaken by another, drawn as a wobbling sine. */
export function bellPath(W: number, H: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * 2 * 2 * Math.PI;
    const y = Math.sin(t + 1.6 * Math.sin(3 * t));
    pts.push(`${i ? 'L' : 'M'}${f((i / 120) * W)} ${f(H / 2 - y * H * 0.38)}`);
  }
  return pts.join(' ');
}

export interface Bar { x: number; y: number; w: number; h: number }
export function barRects(levels: number[], W: number, H: number, gap = 2): Bar[] {
  const n = Math.max(1, levels.length);
  const bw = (W - gap * (n - 1)) / n;
  return levels.map((v, i) => {
    const h = Math.max(1.5, v * (H - 4));
    return { x: i * (bw + gap), y: H - h, w: bw, h };
  });
}

/** The note's life: rise (Fade in), fall to the Hold level, hold, ring out. */
export function envelopePoints(a: number, d: number, s: number, r: number, W: number, H: number) {
  const x0 = 8;
  const base = H - 8;
  const top = 10;
  const xa = x0 + a * W * 0.24;
  const xd = xa + d * W * 0.22 + 8;
  const ys = base - s * (base - top);
  const xs = W * 0.66;
  const xr = Math.min(W - 4, xs + r * W * 0.3);
  return { x0, base, top, xa, xd, ys, xs, xr, path: `M${x0} ${base} L${f(xa)} ${top} L${f(xd)} ${f(ys)} L${f(xs)} ${f(ys)} L${f(xr)} ${base}` };
}

/** How much of each pitch gets through the Brightness filter, with the Edge bump at the cut. Low notes left, high right. */
export function tonePath(cut: number, q: number, W: number, H: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const x = i / 80;
    const d = (x - cut) / 0.09;
    let y = x < cut ? 0.15 : 0.15 + (x - cut) * 3.2;
    y -= q * 0.55 * Math.exp(-d * d);
    pts.push(`${i ? 'L' : 'M'}${f(x * W)} ${f(Math.min(H - 3, Math.max(4, (y + 0.25) * H * 0.62)))}`);
  }
  return pts.join(' ');
}
export function toneDot(cut: number, q: number, W: number, H: number): { x: number; y: number } {
  return { x: cut * W, y: Math.max(6, Math.min(H - 6, (0.15 - q * 0.55 + 0.25) * H * 0.62)) };
}

/** The pitch over a note: straight until the delay, then wobbling. */
export function wobblePath(amount: number, speed: number, delay: number, W: number, H: number): string {
  const pts: string[] = [];
  const turns = 1.5 + speed * 6;
  for (let i = 0; i <= 90; i++) {
    const x = i / 90;
    const on = x < delay ? 0 : Math.min(1, (x - delay) / 0.12);
    const y = Math.sin(x * Math.PI * 2 * turns) * amount * on;
    pts.push(`${i ? 'L' : 'M'}${f(x * W)} ${f(H / 2 - y * H * 0.36)}`);
  }
  return pts.join(' ');
}

/** Echo repeats fading out: the first bar is the sound itself. */
export function echoBars(amount: number, W: number, H: number): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < 6; i++) {
    const v = i === 0 ? 1 : Math.pow(Math.max(0.0001, amount), 0.55 * i) * 0.8;
    const h = v * (H - 6);
    out.push({ x: 6 + i * W * 0.155, y: H - h - 2, w: W * 0.08, h });
  }
  return out;
}

/** A drum hit: loudness fading (solid), and for the kick its pitch dropping (dashed). */
export function hitPaths(length: number, drop: number | null, W: number, H: number): { fade: string; pitch: string | null } {
  const fade: string[] = [];
  const pitch: string[] = [];
  const k = 12 - length * 9.5;
  for (let i = 0; i <= 80; i++) {
    const x = i / 80;
    fade.push(`${i ? 'L' : 'M'}${f(x * W)} ${f(H - 4 - (H - 10) * Math.exp(-x * k))}`);
    if (drop !== null) pitch.push(`${i ? 'L' : 'M'}${f(x * W)} ${f(H - 4 - (H - 14) * (0.25 + 0.75 * Math.exp(-x * (40 - drop * 34))))}`);
  }
  return { fade: fade.join(' '), pitch: drop === null ? null : pitch.join(' ') };
}
