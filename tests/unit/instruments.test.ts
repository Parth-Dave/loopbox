import { describe, expect, it } from 'vitest';
import { INSTRUMENTS, PARAMS, WAVES, firstPresetName, presetSound, type NoteInstrument, type SoundSettings } from '../../web/src/core/audio/instruments';
import { bassPlan } from '../../web/src/core/audio/instruments/bass';
import { kitPlan } from '../../web/src/core/audio/instruments/drums';
import { countOf, cycle, levelsOf, partialsFor, ruleLevels, ruleOf, ruleSettings, WAVE_RULES } from '../../web/src/core/audio/instruments/harmonics';
import { settingOf } from '../../web/src/core/audio/instruments/params';
import { synthPlan } from '../../web/src/core/audio/instruments/synth';
import { filterShape } from '../../web/src/core/audio/instruments/shaping';
import { loadLegacy, plain } from './helpers/legacy';

const legacy = loadLegacy();
const old = legacy.ctx.INSTRUMENTS as Record<string, any>;
const oldParams = plain(legacy.ctx.PARAMS) as Record<string, object>;

describe('instruments match the live app', () => {
  it('keeps the classic instruments in the same order before newer instruments', () => {
    expect(Object.keys(INSTRUMENTS).slice(0, Object.keys(old).length)).toEqual(Object.keys(old));
  });

  it('keeps every classic setting and wave with the same words', () => {
    for (const [key, def] of Object.entries(oldParams)) expect(PARAMS[key], key).toMatchObject(def);
    for (const [id, w] of Object.entries(plain(legacy.ctx.WAVES) as Record<string, object>)) expect(WAVES[id as keyof typeof WAVES]).toEqual(w);
  });

  for (const id of Object.keys(old)) {
    it(`${id}: same name, rows, classic settings and built-in sounds`, () => {
      const now = INSTRUMENTS[id]!;
      const was = old[id];
      expect(now.label).toBe(was.label);
      expect(now.kind).toBe(was.kind);
      expect(now.params).toEqual(expect.arrayContaining(plain(was.params)));
      expect(now.presets).toMatchObject(plain(was.presets));
      expect(firstPresetName(now)).toBe(Object.keys(was.presets)[0]);
      if (now.kind === 'drum') {
        expect(now.rows).toEqual(plain(was.rows));
      } else {
        expect(now.base).toBe(was.base);
        expect(now.gate).toBe(was.gate);
        expect(!!now.mono).toBe(!!was.mono);
        // The classic waves, in order, then Custom.
        expect(now.waves.slice(0, was.waves.length)).toEqual(plain(was.waves));
        expect(now.waves.at(-1)).toBe('custom');
      }
    });
  }
});

describe('every built-in sound is complete', () => {
  for (const def of Object.values(INSTRUMENTS)) {
    for (const [name, sound] of Object.entries(def.presets)) {
      it(`${def.label} / ${name}`, () => {
        for (const key of (old[def.id]?.params ?? ['bright', 'echo']) as string[]) {
          if (def.presetTags?.[name] && sound[key] === undefined) continue;
          const v = sound[key];
          expect(typeof v, `${key} is a number`).toBe('number');
          expect(v as number).toBeGreaterThanOrEqual(0);
          expect(v as number).toBeLessThanOrEqual(1);
        }
        if (def.kind === 'notes' && def.waves.length) expect(def.waves).toContain(sound.wave);
        for (const [key, value] of Object.entries(sound)) {
          if (key === 'wave') continue;
          expect(def.params, key).toContain(key);
          expect(value).toBeTypeOf('number');
          expect(value as number).toBeGreaterThanOrEqual(0);
          expect(value as number).toBeLessThanOrEqual(1);
        }
      });
    }
  }

  it('describes every setting, puts it in a section, and keeps defaults between 0 and 1', () => {
    for (const def of Object.values(INSTRUMENTS)) {
      const sections = new Set(def.sections.map((s) => s.id));
      for (const c of def.controls) {
        expect(PARAMS[c.key], `${def.id}.${c.key} is described`).toBeDefined();
        expect(sections.has(c.section), `${def.id}.${c.key} section`).toBe(true);
        expect(c.default).toBeGreaterThanOrEqual(0);
        expect(c.default).toBeLessThanOrEqual(1);
      }
      expect(new Set(def.params).size).toBe(def.params.length);
    }
  });

  it('hands out copies, so editing a sound never changes the built-in one', () => {
    const def = INSTRUMENTS.bass!;
    const copy = presetSound(def);
    copy.bright = 0;
    expect(def.presets[firstPresetName(def)]!.bright).not.toBe(0);
  });
});

/* ---- the synthesis values the instruments used before every number became a setting ---- */
const lerp = (a: number, b: number, v: number): number => a + (b - a) * v;
const expo = (a: number, b: number, v: number): number => a * Math.pow(b / a, v);
const n = (p: SoundSettings, k: string): number => (typeof p[k] === 'number' ? (p[k] as number) : 0);

function oldSynth(p: SoundSettings, trim: number) {
  const wave = p.wave ?? 'sawtooth';
  const env = { attack: expo(0.003, 1.2, n(p, 'attack')), decay: 0.25, sustain: lerp(0, 0.9, n(p, 'hold')), release: expo(0.05, 2.5, n(p, 'release')) };
  if (wave === 'bell') {
    return {
      fm: true, volume: -12 + trim,
      options: {
        harmonicity: 3.01, modulationIndex: 9,
        envelope: { attack: env.attack, decay: 0.7, sustain: env.sustain * 0.5, release: env.release },
        modulationEnvelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.3 },
      },
    };
  }
  const width = n(p, 'width');
  const oscillator = width > 0.05 ? { type: 'fat' + wave, count: 3, spread: width * 50 } : { type: wave };
  return { fm: false, volume: (wave === 'sine' || wave === 'triangle' ? -11 : -16) + trim, options: { oscillator, envelope: env } };
}

function oldBass(p: SoundSettings) {
  const wave = p.wave ?? 'sine';
  const wah = n(p, 'wah');
  return {
    volume: wave === 'sine' ? -2 : wave === 'triangle' ? -4 : -9,
    options: {
      oscillator: { type: wave },
      envelope: { attack: 0.004, decay: 0.2, sustain: lerp(0.05, 0.9, n(p, 'hold')), release: expo(0.04, 0.8, n(p, 'release')) },
      filter: { Q: lerp(0.5, 9, n(p, 'edge')), type: 'lowpass', rolloff: -24 },
      filterEnvelope: { attack: 0.004, decay: 0.16, sustain: lerp(0.6, 0.1, wah), release: 0.2, baseFrequency: lerp(260, 80, wah), octaves: lerp(0.5, 5, wah) },
    },
  };
}

function oldKit(p: SoundSettings) {
  const env = (d: number) => ({ attack: 0.001, decay: d, sustain: 0, release: 0.02 });
  return {
    kickHz: expo(32, 65, n(p, 'kickPitch')),
    kick: { pitchDecay: 0.05, octaves: 6, oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: expo(0.15, 0.9, n(p, 'kickLen')), sustain: 0, release: 0.05 }, volume: 0 },
    snareFilter: 1200,
    snare: { noise: { type: 'white' }, envelope: env(expo(0.08, 0.4, n(p, 'snareLen'))), volume: -6 },
    bodyNote: 43,
    body: { pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.02 }, volume: -10 },
    hatFilter: 7500,
    hat: { noise: { type: 'white' }, envelope: env(expo(0.02, 0.14, n(p, 'hatLen'))), volume: -12 },
    ohat: { noise: { type: 'white' }, envelope: env(expo(0.12, 0.6, n(p, 'hatLen'))), volume: -14 },
    clapFilter: { frequency: 1400, Q: 1.2 },
    clap: { noise: { type: 'pink' }, envelope: { attack: 0.004, decay: expo(0.1, 0.35, n(p, 'snareLen')), sustain: 0, release: 0.02 }, volume: -2 },
  };
}

/** Numbers equal to 9 places, everything else equal. */
function same(actual: unknown, expected: unknown, path = ''): void {
  if (typeof expected === 'number') {
    expect(typeof actual, path).toBe('number');
    expect(actual as number, path).toBeCloseTo(expected, 9);
    return;
  }
  if (expected && typeof expected === 'object') {
    expect(Object.keys(actual as object).sort(), path).toEqual(Object.keys(expected).sort());
    for (const k of Object.keys(expected)) same((actual as any)[k], (expected as any)[k], `${path}.${k}`);
    return;
  }
  expect(actual, path).toEqual(expected);
}

describe('every existing built-in sound is built exactly as before', () => {
  for (const id of ['lead', 'pad']) {
    const def = INSTRUMENTS[id] as NoteInstrument;
    const trim = id === 'pad' ? -3 : 0;
    for (const [name, p] of Object.entries(def.presets).filter(([name]) => !def.presetTags?.[name])) {
      it(`${def.label} / ${name}`, () => {
        const now = synthPlan(def, p, trim);
        const was = oldSynth(p, trim);
        expect(now.fm).toBe(was.fm);
        same(now.volume, was.volume, 'volume');
        same(now.options, was.options, 'options');
        expect(now.play).toEqual({ gate: 1, shift: 0, wobble: null });
      });
    }
  }
  for (const [name, p] of Object.entries(INSTRUMENTS.bass!.presets).filter(([name]) => !INSTRUMENTS.bass!.presetTags?.[name])) {
    it(`Bass / ${name}`, () => {
      const now = bassPlan(p);
      const was = oldBass(p);
      same(now.volume, was.volume, 'volume');
      same(now.options, was.options, 'options');
      expect(now.play).toEqual({ gate: 1, shift: 0, wobble: null });
    });
  }
  for (const [name, p] of Object.entries(INSTRUMENTS.drums!.presets).filter(([name]) => !INSTRUMENTS.drums!.presetTags?.[name])) {
    it(`Drums / ${name}`, () => same(kitPlan(p), oldKit(p)));
  }
  it('keeps the track filter at Tone.js’s own Q 1 and 12 dB', () => {
    for (const def of Object.values(INSTRUMENTS)) {
      for (const p of Object.values(def.presets)) {
        const f = filterShape(def, p);
        expect(f.Q).toBeCloseTo(1, 9);
        expect(f.rolloff).toBe(-12);
      }
    }
  });
});

describe('harmonics', () => {
  it('sets each level by 1 / n^power, with the even ones scaled', () => {
    expect(ruleLevels({ count: 4, power: 1, even: 1 })).toEqual([1, 0.5, 0.3333, 0.25]);
    expect(ruleLevels({ count: 5, power: 2, even: 0 })).toEqual([1, 0, 0.1111, 0, 0.04]);
    expect(ruleLevels({ count: 3, power: 0, even: 0.5 })).toEqual([1, 0.5, 1]);
  });

  it('draws the plain waves as recipes and plays them as Tone.js’s exact waves', () => {
    expect(levelsOf({ wave: 'sine' })).toEqual([1]);
    expect(levelsOf({ wave: 'square' })).toHaveLength(32);
    expect(levelsOf({ wave: 'square' })[1]).toBe(0);
    expect(levelsOf({ wave: 'bell' })).toEqual([]);
    expect(partialsFor({ wave: 'sawtooth' })).toBeNull();
    expect(levelsOf({ wave: 'sawtooth' })).toEqual(ruleLevels(WAVE_RULES.sawtooth));
  });

  it('turns a plain wave into Custom with the same rule, and plays drawn levels', () => {
    const custom = { wave: 'custom' as const, ...ruleSettings(WAVE_RULES.square) };
    expect(ruleOf(custom)).toEqual(WAVE_RULES.square);
    expect(partialsFor(custom)).toEqual(levelsOf({ wave: 'square' }));
    expect(partialsFor({ wave: 'custom', partials: [1, 0, 0.5] })).toEqual([1, 0, 0.5]);
    expect(partialsFor({ wave: 'custom', partials: [0, 0] })).toEqual([1]);
    expect(countOf(0)).toBe(1);
    expect(countOf(1)).toBe(32);
    const plan = synthPlan(INSTRUMENTS.lead!, { ...INSTRUMENTS.lead!.presets.Saw!, wave: 'custom', partials: [1, 0.5] }, 0);
    expect(plan.options.oscillator).toEqual({ type: 'fatcustom', count: 3, spread: 0.45 * 50, partials: [1, 0.5] });
    expect(cycle([1], 5).map((y) => Math.round(y * 100) / 100 + 0)).toEqual([0, 1, 0, -1, 0]);
  });
});

describe('new settings', () => {
  it('follow another setting until set: the clap follows the snare, the open hat the closed hat', () => {
    const kit = INSTRUMENTS.drums!;
    expect(settingOf(kit, { snareLen: 0.3 }, 'clapLen')).toBe(0.3);
    expect(settingOf(kit, { snareLen: 0.3, clapLen: 0.9 }, 'clapLen')).toBe(0.9);
    expect(settingOf(kit, { hatLen: 0.6 }, 'ohatLen')).toBe(0.6);
  });

  it('change the synth when moved away from their defaults', () => {
    const lead = INSTRUMENTS.lead!;
    const p = { ...lead.presets.Saw!, octave: 1, gate: 1, wobble: 0.5, tune: 1, fall: 1 };
    const plan = synthPlan(lead, p, 0);
    expect(plan.play.shift).toBe(24);
    expect(plan.play.gate).toBeCloseTo(4, 9);
    expect(plan.play.wobble).not.toBeNull();
    expect(plan.options.detune).toBe(50);
    expect(plan.options.envelope.decay).toBeCloseTo(1, 9);
    expect(bassPlan({ ...INSTRUMENTS.bass!.presets.Sub!, glide: 1 }).options.portamento).toBeCloseTo(0.3, 9);
    expect(kitPlan({ kickVol: 0 }).kick.volume).toBe(-90);
  });

  it('Punch reads and writes the settings it stands for', () => {
    const kit = INSTRUMENTS.drums!;
    const boom = kit.presets.Boom!;
    expect(kit.punch.get(boom)).toBeCloseTo(0.4, 9);
    expect(kit.punch.set(boom, 0.5)).toEqual({ kickLen: 0.6, snareLen: 0.4 });
    expect(INSTRUMENTS.bass!.punch.set({}, 0.7)).toEqual({ wah: 0.7 });
    expect(INSTRUMENTS.lead!.punch.get({ attack: 0.2 })).toBeCloseTo(0.8, 9);
  });
});
