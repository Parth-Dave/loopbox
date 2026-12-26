/* node tests/sound/pack.mjs — isolated procedural sound probes. No speakers. */
import assert from 'node:assert/strict';
import { inPage } from './harness.mjs';

const report = await inPage(async () => {
  const { StrudelAudio } = await import('/src/platform/strudel/audio/index.ts');
  const { INSTRUMENTS, presetSound } = await import('/src/core/audio/instruments/index.ts');
  const { PACK_DRUMS } = await import('/src/platform/strudel/pack/names.ts');
  const rows = [];
  const sounds = [...PACK_DRUMS, ...Object.keys(INSTRUMENTS).filter(k => k !== 'drums'), 'sine', 'triangle', 'square', 'sawtooth'];
  const rate = 44100;
  for (const row of sounds) {
    const type = PACK_DRUMS.includes(row) ? 'drums' : INSTRUMENTS[row] ? row : 'lead';
    const def = INSTRUMENTS[type];
    const track = { id: row, type, sound: presetSound(def), vol: 0 };
    const ctx = new OfflineAudioContext(2, rate * 2, rate);
    const audio = new StrudelAudio(ctx);
    const note = def.base ?? 60;
    audio.trigger({ note, s: row, pan: 0, room: 0, delay: 0 }, track, .025, .25, .5);
    const buffer = await ctx.startRendering();
    const peak = (side, start, end) => {
      let max = 0;
      for (const v of buffer.getChannelData(side).subarray(start * rate, end * rate)) max = Math.max(max, Math.abs(v));
      return max;
    };
    rows.push({ row, pre: peak(0, 0, .024), left: peak(0, .025, 1.8), right: peak(1, .025, 1.8) });
    audio.dispose();
  }
  return rows;
});
for (const { row, pre, left, right } of report) {
  assert.equal(pre, 0, row + ' began early');
  assert.ok(left > .0001 && left < 5, row + ' level ' + left);
  assert.ok(right < .0001, row + ' pan failed');
}
console.log('PASS', report.length, 'voices, silence before onset, hard-left pan');
