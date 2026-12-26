/* Headless browser checks on the Strudel WAV download path (engine.render): file format,
   non-silence, requested bar range and off-grid code onset timing in the rendered samples.
   Run: node tests/sound/render.mjs  (no speakers used; spins an isolated Vite dev server). */
import assert from 'node:assert/strict';
import { inPage } from './harness.mjs';

const report = await inPage(async () => {
  const { engine } = await import('/src/platform/strudel/engine.ts');
  const { defaultSong, setBlockCode } = await import('/src/core/song/actions.ts');
  const { barSeconds, renderSeconds, RENDER_RATE } = await import('/src/core/audio/render.ts');

  function decode(wav) {
    const view = new DataView(wav);
    const tag = (at) => String.fromCharCode(...Array.from({ length: 4 }, (_, i) => view.getUint8(at + i)));
    const channels = view.getUint16(22, true);
    const rate = view.getUint32(24, true);
    const bits = view.getUint16(34, true);
    const bytes = view.getUint32(40, true);
    const frames = bytes / (channels * 2);
    const mono = new Float64Array(frames);
    let peak = 0;
    for (let i = 0; i < frames; i++) {
      let sum = 0;
      for (let c = 0; c < channels; c++) sum += view.getInt16(44 + (i * channels + c) * 2, true) / 32768;
      const x = sum / channels;
      mono[i] = x;
      peak = Math.max(peak, Math.abs(x));
    }
    return { ok: tag(0) === 'RIFF' && tag(8) === 'WAVE' && tag(36) === 'data' && bits === 16, channels, rate, frames, mono, peak };
  }

  function stats(wav, song, range) {
    const d = decode(wav);
    const expectedSeconds = renderSeconds(song, range);
    const fromSec = range.from * barSeconds(song);
    let sq = 0;
    for (const x of d.mono) sq += x * x;
    return { ...d, mono: undefined, rms: Math.sqrt(sq / d.frames), expectedFrames: Math.ceil(expectedSeconds * d.rate), fromSec };
  }

  // Onset detection on a mono envelope: 2 ms RMS windows, rising threshold crossings separated by quiet gaps.
  function onsets(wav, maxTime) {
    const d = decode(wav);
    const win = Math.round(d.rate * 0.002);
    const n = Math.floor(Math.min(d.frames, maxTime * d.rate) / win);
    const rms = [];
    for (let w = 0; w < n; w++) {
      let s = 0;
      for (let i = w * win; i < (w + 1) * win; i++) s += d.mono[i] * d.mono[i];
      rms.push(Math.sqrt(s / win));
    }
    const peak = Math.max(...rms);
    const found = [];
    let inHit = false;
    let lastStart = -Infinity;
    for (let w = 0; w < n; w++) {
      const t = w * 0.002;
      if (!inHit && rms[w] >= peak * 0.2 && t - lastStart >= 0.35) {
        found.push(t);
        lastStart = t;
        inHit = true;
      } else if (inHit && rms[w] < peak * 0.05) inHit = false;
    }
    return { found, peak };
  }

  const base = defaultSong();
  const fullRange = { from: 0, to: base.length - 1 };
  const full = stats(await engine.render(base, fullRange, {}), base, fullRange);

  // One-bar code triplet block on drums only, dry (echo/room sends and block effects off).
  const drums = base.tracks.find((t) => t.type === 'drums');
  const drySound = { ...drums.sound, echo: 0, room: 0 };
  const tripletSong = { ...base, length: 1, fx: [], swing: 0, tracks: [{ ...drums, sound: drySound, fx: [], vol: 0, blocks: [{ ...drums.blocks[0], fx: [], start: 0, bars: 1, code: 's("kick*3")' }] }] };
  const tripletRange = { from: 0, to: 0 };
  const tripletWav = await engine.render(tripletSong, tripletRange);
  const tripletStats = stats(tripletWav, tripletSong, tripletRange);
  const triplet = onsets(tripletWav, barSeconds(tripletSong) + 0.5);

  // Bar range: bar 0 silent, bars 1-2 code kick pattern; rendering only bars 0 or 1..2.
  const rangedTrack = { ...drums, sound: drySound, fx: [], vol: 0, blocks: [
    { ...drums.blocks[0], fx: [], id: 'b0', start: 0, bars: 1, code: 'silence' },
    { ...drums.blocks[0], fx: [], id: 'b1', start: 1, bars: 2, code: 's("kick ~")' },
  ] };
  const rangedSong = { ...base, length: 3, fx: [], swing: 0, tracks: [rangedTrack] };
  const silentBar = stats(await engine.render(rangedSong, { from: 0, to: 0 }), rangedSong, { from: 0, to: 0 });
  const laterBarsWav = await engine.render(rangedSong, { from: 1, to: 2 });
  const laterBars = stats(laterBarsWav, rangedSong, { from: 1, to: 2 });
  const laterOnsets = onsets(laterBarsWav, barSeconds(rangedSong) * 2.2).found;

  return {
    full: { ok: full.ok, channels: full.channels, rate: full.rate, peak: full.peak, rms: full.rms, frames: full.frames, expectedFrames: full.expectedFrames },
    triplet: { peak: tripletStats.peak, barSeconds: barSeconds(tripletSong), found: triplet.found, statsPeak: tripletStats.peak },
    silentBarRms: silentBar.rms,
    laterBars: { rms: laterBars.rms, found: laterOnsets },
    rise: await (async () => {
      // Song-wide Rise on bars 0-1 with no note blocks: only the noise voice sounds, so we can
      // measure that its level builds continuously instead of resetting to zero each bar.
      const riseSong = { ...base, length: 2, fx: [], barFx: [{ id: 'rise-test', type: 'rise', amount: 1, bar: 0, to: 2 }], tracks: base.tracks.map((t) => ({ ...t, blocks: [], fx: [] })) };
      const w = decode(await engine.render(riseSong, { from: 0, to: 1 }));
      const spanSec = barSeconds(riseSong);
      const rmsIn = (a, b) => {
        let s = 0; const i0 = Math.floor(a * w.rate), i1 = Math.floor(b * w.rate);
        for (let i = i0; i < i1; i++) s += w.mono[i] * w.mono[i];
        return Math.sqrt(s / (i1 - i0));
      };
      const early = rmsIn(0.15, 0.15 + 0.15 * spanSec);
      const late = rmsIn(0.7 * spanSec, 0.85 * spanSec);
      const midSecondBar = rmsIn(spanSec + 0.05, spanSec + 0.15);
      return { early, late, midSecondBar, spanSec };
    })(),
  };
});

assert.equal(report.full.ok, true, 'WAV header');
assert.equal(report.full.channels, 2);
assert.equal(report.full.rate, 44100);
assert.equal(report.full.frames, report.full.expectedFrames, 'rendered frame count');
assert.ok(report.full.peak > 0.05 && report.full.peak <= 1, 'default song peak ' + report.full.peak);
assert.ok(report.full.rms > 0.01, 'default song rms ' + report.full.rms);

assert.ok(report.triplet.statsPeak > 0.05, 'triplet peak');
const tripletBeats = report.triplet.found.map((t) => t / report.triplet.barSeconds);
assert.equal(tripletBeats.length, 3, 'three triplet onsets in rendered audio: ' + JSON.stringify(report.triplet.found));
for (const [i, want] of [0, 1 / 3, 2 / 3].entries()) {
  assert.ok(Math.abs(tripletBeats[i] - want) < 0.025, `triplet onset ${i} at bar ${tripletBeats[i]}, expected ${want}`);
}

assert.ok(report.silentBarRms < 0.0005, 'silent bar range stays silent: rms ' + report.silentBarRms);
assert.ok(report.laterBars.rms > 0.01, 'later bars range has sound: rms ' + report.laterBars.rms);
const firstLater = report.laterBars.found[0];
assert.ok(firstLater !== undefined && firstLater < 0.1, 'bar range starts on first requested bar: ' + firstLater);

assert.ok(report.rise.late > report.rise.early * 1.5, 'rise builds across the stretch: ' + report.rise.early + ' -> ' + report.rise.late);
assert.ok(report.rise.midSecondBar > report.rise.early, 'rise keeps building into the next bar rather than resetting: ' + report.rise.midSecondBar);

console.log('PASS engine.render WAV header, non-silence, triplet timing, silent bar and bar-range start', JSON.stringify({
  tripletBeats: tripletBeats.map((x) => +x.toFixed(4)),
  firstLaterSec: +firstLater.toFixed(4),
  peak: +report.full.peak.toFixed(3),
}));
