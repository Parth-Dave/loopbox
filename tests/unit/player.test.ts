import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSong } from '../../web/src/core/song/actions';

const engine = vi.hoisted(() => ({
  wake: vi.fn<() => Promise<boolean>>(),
  createGraph: vi.fn(),
  mountTrack: vi.fn(),
}));

vi.mock('../../web/src/core/audio/engine', () => engine);

import { Player } from '../../web/src/core/audio/player';

function harness(song = defaultSong()) {
  const transport = {
    bpm: { value: 120 },
    swingSubdivision: '16n',
    swing: 0,
    scheduleRepeat: vi.fn((_tick: (time: number) => void, _interval: string) => 1),
    clear: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    getTicksAtTime: vi.fn(() => 0),
  };
  const T = {
    getTransport: () => transport,
    getContext: () => ({ state: 'running' }),
    getDraw: () => ({ schedule: vi.fn((callback: () => void) => callback()) }),
    immediate: () => 0,
    now: () => 0,
  } as never;
  const host = { getSong: () => song, onStep: vi.fn(), onState: vi.fn() };
  return { player: new Player(T, host), transport, T };
}

beforeEach(() => {
  engine.wake.mockReset().mockResolvedValue(true);
  engine.createGraph.mockReset().mockReturnValue({ master: { gain: { rampTo: vi.fn() } }, effects: { update: vi.fn() }, dispose: vi.fn() });
  engine.mountTrack.mockReset().mockReturnValue({ voice: { play: vi.fn() }, dispose: vi.fn(), setSound: vi.fn(), setVolume: vi.fn() });
});

describe('Player lifecycle', () => {
  it.each([{ beats: 4, bars: 3 }, { beats: 3, bars: 2 }])('plays a finite $beats/4 clip once without an extra downbeat', async ({ beats, bars }) => {
    const song = defaultSong({ beats, unit: 4 });
    song.length = bars;
    const block = song.tracks[0]!.blocks[0]!;
    block.bars = bars;
    if (!Array.isArray(block.pattern)) for (const key of Object.keys(block.pattern)) {
      const lane = block.pattern[key]!.slice();
      block.pattern[key] = Array.from({ length: lane.length * bars }, (_, i) => lane[i % lane.length]!);
    }
    const { player, transport } = harness(song);
    await player.start(0, true);
    const tick = transport.scheduleRepeat.mock.calls[0]![0];
    for (let i = 0; i < beats * 4 * bars; i++) tick(i);
    const voice = engine.mountTrack.mock.results[0]!.value.voice.play;
    const beforeEnd = voice.mock.calls.length;
    expect(beforeEnd).toBeGreaterThan(0);
    expect(player.playing).toBe(true);
    tick(beats * 4 * bars);
    expect(player.playing).toBe(false);
    expect(voice).toHaveBeenCalledTimes(beforeEnd);
    await player.start();
    tick(0);
    expect(player.playing).toBe(true);
    expect(voice.mock.calls.length).toBeGreaterThan(beforeEnd);
  });
  it('cancels a pending wake when stopped or disposed', async () => {
    let resolveWake!: (ok: boolean) => void;
    engine.wake.mockReturnValueOnce(new Promise((resolve) => { resolveWake = resolve; }));
    const first = harness();
    const pending = first.player.start();
    first.player.stop();
    resolveWake(true);
    await expect(pending).resolves.toBe(false);
    expect(engine.createGraph).not.toHaveBeenCalled();

    let resolveDispose!: (ok: boolean) => void;
    engine.wake.mockReturnValueOnce(new Promise((resolve) => { resolveDispose = resolve; }));
    const second = harness();
    const pendingDispose = second.player.start();
    second.player.dispose();
    resolveDispose(true);
    await expect(pendingDispose).resolves.toBe(false);
    expect(engine.createGraph).not.toHaveBeenCalled();
  });

  it('still supports ordinary start, stop, and restart', async () => {
    const { player, transport } = harness();
    await expect(player.start()).resolves.toBe(true);
    expect(player.playing).toBe(true);
    player.stop();
    expect(player.playing).toBe(false);
    await expect(player.start()).resolves.toBe(true);
    expect(player.playing).toBe(true);
    expect(transport.start).toHaveBeenCalledTimes(2);
    player.dispose();
  });
});
