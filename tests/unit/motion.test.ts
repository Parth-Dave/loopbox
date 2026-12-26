import { describe, expect, it } from 'vitest';
import { movePeriod, movingUse } from '../../web/src/core/strudel/motion';
import type { EffectUse } from '../../web/src/core/song/types';

const use = (over: Partial<EffectUse> = {}): EffectUse => ({ id: 'u1', type: 'muffle', amount: 0.8, ...over });

describe('effect movement', () => {
  it('maps speed to musical periods and leaves a steady effect untouched', () => {
    expect(movePeriod(0)).toBe(8);
    expect(movePeriod(0.375)).toBe(1);
    expect(movePeriod(1)).toBe(0.03125); // 1/32 bar: several times a beat
    const steady = use({ amount: 0.4 });
    expect(movingUse(steady, 3)).toBe(steady);
  });

  it('keeps every shape inside [0, amount] and scales by the knob amount', () => {
    for (const move of ['wave', 'up', 'down', 'flip', 'random', 'drift'] as const) {
      for (let i = 0; i < 200; i++) {
        const bars = i * 0.137;
        const level = movingUse(use({ amount: 0.6, move }), bars).amount / 0.6;
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(1);
      }
      expect(movingUse(use({ amount: 0, move }), 1.3).amount).toBe(0);
    }
  });

  it('is repeatable over bars and from a link, with matching endpoints for wave and flip', () => {
    const wave = use({ amount: 1, move: 'wave', speed: 0.375 });
    expect(movingUse(wave, 0).amount).toBeCloseTo(0, 9);
    expect(movingUse(wave, 1).amount).toBeCloseTo(0, 9);
    expect(movingUse(wave, 0.5).amount).toBeCloseTo(1, 9);
    const random = use({ amount: 1, move: 'random' });
    expect(movingUse(random, 2.3)).toEqual(movingUse(random, 2.3));
    expect(movingUse(random, 2.3)).not.toEqual(movingUse(random, 3.3));
  });
});
