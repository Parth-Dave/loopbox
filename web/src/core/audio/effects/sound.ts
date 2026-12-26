/* Pure numbers and choices for effects, shared by the effect catalog, the Strudel insert
   chain (platform/strudel/audio/effects.ts), the download panel and unit tests.
   No audio nodes or Tone.js types live here. */
import { expo, lerp } from '../instruments/params';
import type { EffectUse } from '../../song/types';

export const choiceIndex = (v: number, count: number): number => Math.min(count - 1, Math.floor(v * count));
export const ECHO_TIMES = [
  { label: 'sixteenth', time: '16n' },
  { label: 'eighth', time: '8n' },
  { label: 'dotted eighth', time: '8n.' },
  { label: 'quarter', time: '4n' },
  { label: 'half', time: '2n' },
] as const;
export const echoTimeIndex = (v: number): number => choiceIndex(v, ECHO_TIMES.length);
export const HALL_SIZES = [{ name: 'Room', seconds: 1.4 }, { name: 'Hall', seconds: 3.2 }, { name: 'Cave', seconds: 5.4 }] as const;
export const CHOP_RATES = [{ name: 'Quarter notes', beats: 1 }, { name: 'Eighth notes', beats: 0.5 }, { name: 'Sixteenth notes', beats: 0.25 }] as const;
export const crushLevels = (amount: number): number => 2 ** Math.round(lerp(6, 2, amount));
export const muffleHz = (amount: number): number => expo(4000, 300, amount);
export const driveAmount = (amount: number): number => lerp(0.2, 0.9, amount);
export const echoSend = (amount: number): number => lerp(0.2, 0.9, amount);

/** Compatibility view of the four original effect amounts, as plain numbers. */
export function fxTargets(fx: ReadonlyMap<string, EffectUse>) {
  const drive = fx.get('drive');
  const crush = fx.get('crush');
  const muffle = fx.get('muffle');
  const echo = fx.get('echo');
  return {
    drive: driveAmount(drive?.amount ?? 0.5),
    driveWet: drive ? lerp(0.4, 1, drive.amount) : 0,
    levels: crushLevels(crush?.amount ?? 0.5),
    crushWet: crush ? lerp(0.5, 1, crush.amount) : 0,
    muffle: muffle ? muffleHz(muffle.amount) : 20000,
    echo: echo ? echoSend(echo.amount) : 0,
    echoTime: ECHO_TIMES[echoTimeIndex(echo?.extra ?? 0.5)]!.time,
  };
}
