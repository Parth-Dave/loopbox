/* One chain per track. Build a node on its first use and keep the rest of the track connected. */
import type { Channel, ToneAudioNode } from 'tone';
import type { EffectUse } from '../../song/types';
import type { SoundFx } from '../sequencer';
import { lerp } from '../instruments/params';
import type { ToneLib } from '../instruments/types';
import { effect } from './registry';
import {
  crushLevels, driveAmount, echoSend, ECHO_TIMES, echoTimeIndex, muffleHz,
  type EffectClock, type EffectNodes, type EffectPosition, type SharedEffects,
} from './sound';

export { crushLevels, driveAmount, echoSend, muffleHz } from './sound';

/** The settings of the original four effects, used by the compatibility tests. */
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

export function effectPosition(from: number, to: number, bar: number, stepsPerBar: number, secondsPerBar: number): EffectPosition {
  return {
    progress: Math.max(0, Math.min(1, (bar - from) / Math.max(1 / stepsPerBar, to - from - 1 / stepsPerBar))),
    seconds: (to - from) * secondsPerBar,
  };
}

export function fxChain(T: ToneLib, from: ToneAudioNode, chan: Channel, out: ToneAudioNode, shared: SharedEffects) {
  const built = new Map<string, { order: number; nodes: EffectNodes; perStep: boolean; last?: EffectUse; seconds?: number }>();
  let links: [ToneAudioNode, ToneAudioNode][] = [[from, chan]];

  function connectInserts(): void {
    for (const [a, b] of links) a.disconnect(b);
    const inserts = [...built.values()].sort((a, b) => a.order - b.order).flatMap(({ nodes }) => nodes.input && nodes.output ? [nodes] : []);
    let prev = from;
    links = [];
    for (const nodes of inserts) {
      links.push([prev, nodes.input!]);
      prev = nodes.output!;
    }
    links.push([prev, chan]);
    for (const [a, b] of links) a.connect(b);
  }

  return {
    apply(fx: SoundFx, time: number, clock: EffectClock, bar: number, grid: number, secondsPerBar: number): void {
      let reconnect = false;
      for (const id of fx.keys()) {
        const def = effect(id)?.sound;
        if (!def || built.has(id)) continue;
        const nodes = def.build(T, chan, out, shared);
        built.set(id, { order: def.order, nodes, perStep: !!def.perStep });
        reconnect ||= !!nodes.input;
      }
      if (reconnect) connectInserts();
      for (const [id, active] of built) {
        const heard = fx.get(id);
        const step = active.perStep && !!heard;
        if (!step && active.last === heard?.use && active.seconds === clock.secondsPerBeat) continue;
        const position = heard && effectPosition(heard.from, heard.to, bar, grid, secondsPerBar);
        active.nodes.apply(heard?.use, time, clock, position);
        active.last = heard?.use;
        active.seconds = clock.secondsPerBeat;
      }
    },
    dispose(): void {
      for (const { nodes } of built.values()) nodes.dispose();
      built.clear();
    },
  };
}
