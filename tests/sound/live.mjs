/* Live transport checks on the Strudel SoundEngine in headless Chromium (no speakers):
   real playback produces sound and step callbacks, stop halts it, restart from a later bar
   plays the right bar, a one-bar loop range wraps on bar lines, and marks() light playing loops.
   Run: node tests/sound/live.mjs */
import assert from 'node:assert/strict';
import { inPage } from './harness.mjs';

const result = await inPage(async () => {
  const { engine } = await import('/src/platform/strudel/engine.ts');
  const { defaultSong } = await import('/src/core/song/actions.ts');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const song = { ...defaultSong(), bpm: 240, length: 4 };
  let current = song;
  const steps = [];
  const states = [];
  const host = {
    getSong: () => current,
    onStep: (pos) => steps.push({ ...pos, at: performance.now() }),
    onState: (playing) => states.push({ playing, at: performance.now() }),
  };
  const player = engine.open(host);
  try {
    const started = await player.start(0);
    if (!started) return { blocked: true };
    await sleep(900);
    const playingPosition = player.position();
    const maxLevelFirst = Math.max(0, ...Object.values(player.levels()));
    const marksWhilePlaying = player.marks().length;

    // Mute one track and check channel meter falls to zero after gain settles.
    const trackId = current.tracks[0].id;
    current = { ...current, tracks: current.tracks.map((t, i) => i === 0 ? { ...t, mute: true } : t) };
    player.sync(current);
    await sleep(250);
    const mutedLevel = player.levels()[trackId] ?? 0;
    current = song;
    player.sync(current);

    player.stop();
    const posAfterStop = player.position();
    const stepsAtStop = steps.length;

    // Restart from bar 1: should report bar 1 (or beyond), never stuck on bar 0.
    const restarted = await player.start(1);
    await sleep(350);
    const afterRestartBars = steps.slice(stepsAtStop).map((s) => s.bar);
    player.stop();

    // One-bar loop range around bar 1 for ~2.6 s at 240 bpm (bar = 1 s).
    const loopStepsBefore = steps.length;
    player.setLoop({ start: 1, bars: 1 });
    await player.start(1);
    await sleep(2600);
    const loopBars = steps.slice(loopStepsBefore).map((s) => s.bar);
    player.stop();

    // `once` with a loop range must still finish after one pass of the loop, not play forever.
    player.setLoop({ start: 0, bars: 1 });
    await player.start(0, true);
    await sleep(1900);
    const onceWithLoopPlaying = player.playing;
    player.stop();
    player.setLoop(null);

    // Custom track voices (used by private review) still sound after stop/start.
    const { registerTrackVoice, unregisterTrackVoice } = await import('/src/platform/strudel/audio/custom.ts');
    let customCalls = 0;
    const { defineInstrument, instrument } = await import('/src/core/audio/instruments/index.ts');
    defineInstrument({ ...instrument('drums'), id: 'test-custom' });
    registerTrackVoice('test-custom', () => ({
      trigger() { customCalls++; },
      stop() {},
      dispose() {},
    }));
    const customTrack = { ...song.tracks[0], id: 'custom-t', type: 'test-custom', code: undefined, blocks: [{ ...song.tracks[0].blocks[0], start: 0, bars: 1, code: 's("kick*2")' }] };
    current = { ...song, tracks: [customTrack] };
    player.setLoop(null);
    await player.start(0);
    await sleep(300);
    player.stop();
    const callsBeforeRestart = customCalls;
    await player.start(0);
    await sleep(300);
    player.stop();
    const customRestartDelta = customCalls - callsBeforeRestart;
    unregisterTrackVoice('test-custom');
    player.dispose();

    return {
      blocked: false, playingPosition, maxLevelFirst, marksWhilePlaying, mutedLevel,
      posAfterStop, restarted, afterRestartBars, loopBars, onceWithLoopPlaying, callsBeforeRestart, customRestartDelta,
      states: states.map((s) => s.playing),
    };
  } catch (e) {
    player.dispose();
    return { error: String(e && e.stack || e) };
  }
});

assert.ok(!result.error, 'live probe error: ' + result.error);
assert.equal(result.blocked, false, 'AudioContext was not blocked in headless run');
assert.ok(result.playingPosition !== null && result.playingPosition > 0, 'position advances during playback: ' + result.playingPosition);
assert.ok(result.maxLevelFirst > 0.001, 'analyser meter sees signal: ' + result.maxLevelFirst);
assert.ok(result.marksWhilePlaying > 0, 'marks() non-empty while unmuted tracks play');
assert.ok(result.mutedLevel < result.maxLevelFirst, 'muted track meter drops (' + result.mutedLevel + ' vs ' + result.maxLevelFirst + ')');
assert.equal(result.posAfterStop, null, 'position null after stop');
assert.ok(result.states[0] === true && result.states.includes(false), 'onState saw play then stop');
assert.equal(result.restarted, true, 'restart succeeded');
assert.ok(result.afterRestartBars.length > 0 && result.afterRestartBars.every((b) => b >= 1), 'restart from bar 1 stays at bar >= 1: ' + JSON.stringify(result.afterRestartBars.slice(0, 5)));
assert.ok(result.loopBars.length >= 30, 'loop emitted clock steps: ' + result.loopBars.length);
assert.ok(result.loopBars.every((b) => b === 1), 'one-bar loop at bar 1 never leaves bar 1: ' + JSON.stringify([...new Set(result.loopBars)]));
assert.equal(result.onceWithLoopPlaying, false, 'once with a loop range stops at end of one loop pass');
assert.ok(result.callsBeforeRestart > 0 && result.customRestartDelta > 0, 'custom track voices fire before and after stop/start: ' + result.callsBeforeRestart + ' / ' + result.customRestartDelta);

console.log('PASS live transport: play/stop/restart, meters, mute, marks, one-bar loop wrap, once+loop stop and custom voice restart');
