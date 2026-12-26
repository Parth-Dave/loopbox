/* node tests/sound/sends.mjs — echo/room tails follow live mute, solo and volume on their track.
   Renders an echo tail offline, then on a live AudioContext mutes a ringing track and checks the
   tail through an AnalyserNode against an unmuted control. No speakers. */
import assert from 'node:assert/strict';
import { inPage } from './harness.mjs';

const report = await inPage(async () => {
  const { StrudelAudio } = await import('/src/platform/strudel/audio/index.ts');
  const { INSTRUMENTS, presetSound } = await import('/src/core/audio/instruments/index.ts');
  const def = INSTRUMENTS.lead;
  const sound = { ...presetSound(def, 'Chip'), attack: 0, hold: 0.1, release: 0.02 };
  const track = { id: 'lead', type: 'lead', soundName: 'Chip', sound, vol: 0, mute: false, solo: false, blocks: [] };
  const song = (mute, vol = 0, solo = false) => ({
    bpm: 120,
    tracks: [{ ...track, mute, vol, solo }],
  });
  const hit = { note: 66, s: 'lead', pan: 0, room: 0, delay: 1, delaytime: 0.2, delayfeedback: 0.85 };

  // 1. Offline render: a short hit on an unmuted track keeps ringing in the echo tail.
  const rate = 44100;
  const offline = new OfflineAudioContext(2, rate * 2, rate);
  const offlineAudio = new StrudelAudio(offline);
  offlineAudio.trigger(hit, track, 0.05, 0.06, 0.5);
  const buffer = await offline.startRendering();
  const rms = (data, from, to) => {
    const a = Math.max(0, Math.floor(from * rate));
    const b = Math.min(data.length, Math.floor(to * rate));
    let sum = 0;
    for (let i = a; i < b; i++) sum += data[i] * data[i];
    return b > a ? Math.sqrt(sum / (b - a)) : 0;
  };
  const offlineTail = Math.sqrt((rms(buffer.getChannelData(0), 0.28, 0.9) ** 2 +
    rms(buffer.getChannelData(1), 0.28, 0.9) ** 2) / 2);
  const offlinePre = Math.max(
    Math.abs(buffer.getChannelData(0)[0] ?? 0), Math.abs(buffer.getChannelData(1)[0] ?? 0));
  offlineAudio.dispose();

  // 2. Live AudioContext: mute a track mid-tail and compare with an unmuted control.
  const ctx = new AudioContext();
  await ctx.resume();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.connect(ctx.destination);
  const audio = new StrudelAudio(ctx, analyser);
  const data = new Float32Array(analyser.fftSize);
  const readRms = () => {
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    return Math.sqrt(sum / data.length);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function runLive(muteAt) {
    const t0 = ctx.currentTime + 0.06;
    audio.trigger(hit, track, t0, 0.06, 0.5);
    const samples = [];
    let syncAt = null;
    while (ctx.currentTime - t0 < 1.25) {
      const t = ctx.currentTime - t0;
      samples.push({ t, rms: readRms() });
      if (muteAt !== null && syncAt === null && t >= muteAt) {
        syncAt = t;
        audio.sync(song(true));
      }
      await sleep(12);
    }
    return { samples, syncAt };
  }
  const avg = (samples, from, to) => {
    const hitSamples = samples.filter((s) => s.t >= from && s.t <= to);
    return hitSamples.length ? hitSamples.reduce((a, s) => a + s.rms, 0) / hitSamples.length : 0;
  };

  // Control: no mute, tail stays audible through the whole window.
  const control = await runLive(null);
  const controlBefore = avg(control.samples, 0.25, 0.55);
  const controlAfter = avg(control.samples, 0.75, 1.15);
  audio.stop();

  // Mute: call sync(muted) at 0.55 s while the tail is ringing.
  const muted = await runLive(0.55);
  const muteBeforeWindow = avg(muted.samples, 0.25, 0.55);
  const muteAfterWindow = avg(muted.samples, 0.75, 1.15);

  // 3. Solo another track: the ringing soloed-out track also goes silent.
  audio.stop();
  const soloTrack = { ...track, id: 'other', type: 'bass', soundName: null, sound: presetSound(INSTRUMENTS.bass) };
  const soloSong = { bpm: 120, tracks: [{ ...track, solo: false }, { ...soloTrack, solo: true }] };
  const tSolo = ctx.currentTime + 0.06;
  audio.trigger(hit, track, tSolo, 0.06, 0.5);
  const soloSamples = [];
  let soloSyncAt = null;
  while (ctx.currentTime - tSolo < 1.15) {
    const t = ctx.currentTime - tSolo;
    soloSamples.push({ t, rms: readRms() });
    if (soloSyncAt === null && t >= 0.55) {
      soloSyncAt = t;
      audio.sync(soloSong);
    }
    await sleep(12);
  }
  const soloBefore = avg(soloSamples, 0.25, 0.55);
  const soloAfter = avg(soloSamples, 0.75, 1.05);
  audio.dispose();
  await ctx.close();

  return {
    offlinePre, offlineTail,
    controlBefore, controlAfter,
    muteBefore: muteBeforeWindow, muteAfter: muteAfterWindow,
    soloBefore, soloAfter,
    controlSyncAt: control.syncAt, muteSyncAt: muted.syncAt, soloSyncAt,
  };
});

assert.equal(report.offlinePre, 0, 'offline render silent before onset');
assert.ok(report.offlineTail > 0.001, 'offline echo tail audible in RMS: ' + report.offlineTail);
assert.ok(report.controlBefore > 0.001, 'live control tail audible before window: ' + report.controlBefore);
assert.ok(report.controlAfter > 0.001, 'unmuted control tail stays audible: ' + report.controlAfter);
assert.ok(report.muteBefore > 0.001, 'live tail audible before mute: ' + report.muteBefore);
assert.ok(report.muteAfter < report.muteBefore * 0.1,
  'muted track tail drops near zero: ' + report.muteAfter + ' vs ' + report.muteBefore);
assert.ok(report.soloBefore > 0.001, 'live tail audible before solo: ' + report.soloBefore);
assert.ok(report.soloAfter < report.soloBefore * 0.1,
  'soloed-out track tail drops near zero: ' + report.soloAfter + ' vs ' + report.soloBefore);

console.log('PASS sends follow track mute/solo:', JSON.stringify(report));
