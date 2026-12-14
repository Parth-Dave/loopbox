import { CHOP_RATES, choiceIndex, crushLevels, ECHO_TIMES, echoTimeIndex } from './sound';

export interface EffectDrawing {
  wave?: (x: number) => number;
  bars?: { x: number; h: number; faint?: boolean }[];
  text?: string;
}

export type DrawEffect = (amount: number, extra: number) => EffectDrawing;
const phase = (x: number): number => x - Math.floor(x);
export const wave = (x: number): number => Math.sin(x * Math.PI * 4);
const shape = (f: (x: number, a: number, e: number) => number): DrawEffect => (a, e) => ({ wave: (x) => f(x, a, e) });
const accents = (loud: boolean): DrawEffect => (a) => ({
  bars: [0.08, 0.33, 0.58, 0.83].flatMap((x) => [
    { x, h: 0.5, faint: true }, { x: x + 0.07, h: loud ? (1 + a) / 2 : (1 - 0.8 * a) / 2 },
  ]),
});

export const drawings = {
  echo: (a, e) => {
    const i = echoTimeIndex(e);
    const gap = [0.07, 0.12, 0.16, 0.2, 0.3][i]!;
    const bars = [];
    for (let n = 0; n * gap < 0.95; n++) bars.push({ x: 0.03 + n * gap, h: (0.25 + a * 0.6) ** n });
    return { bars, text: ECHO_TIMES[i]!.label + ' apart' };
  },
  crush: shape((x, a) => {
    const n = Math.max(2, crushLevels(a) / 8);
    const curve = 40 - a * 28;
    return Math.round(wave(Math.floor(x * curve) / curve) * n) / n;
  }),
  drive: shape((x, a) => Math.tanh((1 + a * 7) * wave(x)) / Math.tanh(1 + a * 7)),
  muffle: shape((x, a) => {
    let v = 0;
    for (let n = 1; n <= Math.max(1, Math.round(9 - a * 8)); n++) v += wave(n * x) / n;
    return v * 0.6;
  }),
  thin: shape((x, a) => wave(x) * (1 - a) + wave(x * 3) * 0.55 * a),
  dust: shape((x, a) => Math.sin(x * 592) * Math.sin(x * 225) * a * (0.45 + Math.abs(wave(x * 3)) ** 8 * 0.5)),
  hall: shape((x, a, e) => wave(7 * x) * a * Math.exp(-x * (6 - 4 * e))),
  spread: shape((x, a) => (wave(x) + a * wave(x * 1.8 + 0.15)) / (1 + a)),
  pan: shape((x, a, e) => a * (e < 1 / 3 ? -0.7 : e < 2 / 3 ? 0.7 : wave(x / 2))),
  swirl: shape((x, a) => wave(x + Math.sin(x * Math.PI * 2) * a / 4)),
  pump: shape((x, a) => wave(x * 2) * (1 - a * Math.exp(-4 * phase(x * 4)))),
  chop: shape((x, a, e) => wave(x * 3) * (phase(x * 2 / CHOP_RATES[choiceIndex(e, CHOP_RATES.length)]!.beats) < 0.5 ? 1 : 1 - a)),
  sweep: shape((x, a, e) => wave(x * 2) * (1 - a) + wave(x * 5) * a * (e < 1 / 3 ? x : 1 - x)),
  rise: shape((x, a) => Math.sin(x * (30 + x * 600)) * x * a),
  swell: shape((x, a, e) => wave(x * 2) * (1 - a + a * (e < 0.5 ? x : 1 - x))),
  stop: shape((x, a) => wave(x * (3 - a * x)) * (1 - a * x ** 3)),
  loud: accents(true),
  soft: accents(false),
  roll: (a) => {
    const n = 2 + choiceIndex(a, 3);
    return { bars: [0.06, 0.56].flatMap((x) => Array.from({ length: n }, (_, i) => ({ x: x + i * 0.4 / n, h: 0.9 - 0.12 * i }))) };
  },
  octave: shape((x, a) => wave(x * (a > 0.5 ? 3 : 2)) * 0.85),
  arp: (a, e) => ({ bars: [0.2, 0.55, 0.9, 0.55].slice(0, e >= 2 / 3 ? 4 : 3).map((h, i) => ({
    x: 0.08 + i * (0.09 + 0.18 * a), h: e >= 1 / 3 && e < 2 / 3 ? 1.1 - h : h,
  })) }),
  dive: shape((x, a) => wave(x * (3 - x * a * 1.4)) * (1 - x * 0.4)),
} satisfies Record<string, DrawEffect>;
