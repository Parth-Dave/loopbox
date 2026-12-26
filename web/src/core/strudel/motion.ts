import type { EffectUse } from '../song/types';

export const movePeriod = (speed = 0.375): number => 2 ** (3 - Math.round(speed * 8));

// Repeatable in the editor, during a download, and for someone opening the same link.
function randomAt(index: number): number {
  const n = Math.sin(1 + index * 137.73) * 43758.5453;
  return n - Math.floor(n);
}

export function movingUse(use: EffectUse, bars: number): EffectUse {
  if (!use.move) return use;
  const cycle = bars / movePeriod(use.speed);
  const turn = Math.floor(cycle);
  const phase = cycle - turn;
  let level: number;
  switch (use.move) {
    case 'wave': level = (1 - Math.cos(phase * 2 * Math.PI)) / 2; break;
    case 'up': level = phase; break;
    case 'down': level = 1 - phase; break;
    case 'flip': level = phase < 0.5 ? 1 : 0; break;
    case 'random': level = randomAt(turn); break;
    case 'drift': level = randomAt(turn) * (1 - phase) + randomAt(turn + 1) * phase; break;
  }
  return { ...use, amount: use.amount * level };
}
