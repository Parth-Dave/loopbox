<!--
  One stage of a sound (design renders, "Wave, with harmonics", "Note shape", "A drum"):
  a picture you can drag, the section's main knobs, and every remaining setting under
  "Fine settings". The picture and the knobs change the same settings.
-->
<script lang="ts">
  import { customFrom } from '../../core/audio/instruments/harmonics';
  import { PARAMS, WAVES, settingOf } from '../../core/audio/instruments/params';
  import type { InstrumentDef, SoundSettings } from '../../core/audio/instruments/types';
  import { homeSound } from '../../core/song/actions';
  import type { Track } from '../../core/song/types';
  import { rowNotes } from '../../core/theory';
  import Button from '../../kit/Button.svelte';
  import Fold from '../../kit/Fold.svelte';
  import Knob from '../../kit/Knob.svelte';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { controlsOf, patchFor, RULE_KEYS, shortLabel, words } from './edit';
  import Picture from './pictures/Picture.svelte';
  import { pictureOf } from './SectionList.svelte';

  interface Props {
    def: InstrumentDef;
    track: Track;
    section: string;
    /** Desktop: a bigger picture and fine settings open. */
    wide?: boolean;
  }
  let { def, track, section, wide = false }: Props = $props();

  const sound = $derived(track.sound);
  const sec = $derived(def.sections.find((s) => s.id === section) ?? def.sections[0]!);
  const home = $derived(homeSound(songStore.song, track));
  const main = $derived(controlsOf(def, sound, sec.id, 'main'));
  const fine = $derived(controlsOf(def, sound, sec.id, 'fine'));
  const isWave = $derived(sec.id === 'wave' && def.kind === 'notes');
  const showBars = $derived(isWave && sound.wave !== 'bell');
  /** On the Wave page the three harmonic rule knobs sit with the bars; the rest are the main knobs. */
  const mainKnobs = $derived(showBars ? main.filter((c) => !RULE_KEYS.includes(c.key)) : main);
  let fineOpen = $state(false);
  $effect.pre(() => {
    fineOpen = wide;
  });

  let width = $state(300);
  let hitW = $state(180);
  const picW = $derived(Math.max(160, Math.floor(width - 22)));
  const picH = $derived(sec.id === 'wave' ? (wide ? 120 : 70) : sec.id === 'shape' ? (wide ? 150 : 112) : sec.drum ? 58 : wide ? 110 : 84);

  let gesture = 0;
  const v = (key: string): number => settingOf(def, sound, key);
  const homeOf = (key: string): number | undefined => (home ? settingOf(def, home, key) : undefined);

  function set(key: string, value: number): void {
    cmd.setSoundPatch(track.id, patchFor(sound, key, value), String(gesture));
  }
  function apply(patch: Partial<SoundSettings>): void {
    cmd.setSoundPatch(track.id, patch, String(gesture));
  }
  /** A test note when a turn ends while the song is stopped, so the change is heard. */
  function hear(force = false): void {
    if (playback.playing && !force) return;
    if (def.kind === 'drum') playback.preview(track.id, sec.drum ?? 'kick');
    else playback.preview(track.id, [rowNotes(def.base, songStore.song.key, songStore.song.scale)[2]!], def.gate);
  }
  function pickWave(w: string): void {
    gesture += 1;
    apply(w === 'custom' ? customFrom(sound) : { wave: w as SoundSettings['wave'] });
    hear();
  }

  const KNOB_HELP = 'Drag, scroll or use the arrow keys; hold Shift for fine steps; double-click to go back to the sound’s own setting.';
  const pictureWords = $derived(
    sec.id === 'shape'
      ? ['attack', 'hold', 'release'].map((k) => ({ b: shortLabel(k), t: words(k, v(k)) }))
      : sec.drum
        ? [{ b: '', t: '— loudness' }, ...(sec.drum === 'kick' ? [{ b: '', t: '- - pitch' }] : [])]
        : [],
  );
  const pictureHelp: Record<string, string> = {
    shape: 'The life of one note. Drag the dots: the first is Fade in, the second Fall (and Hold), the third Hold, the last Ring out.',
    tone: 'How much of each pitch gets through, low on the left and high on the right. Drag the dot: across is Brightness, up is Edge.',
    motion: 'The pitch while a note plays. Drag: across is Wobble speed, away from the middle line is Wobble.',
    space: 'The sound and its echoes fading away. Drag up for more space.',
    hit: 'One hit fading away (solid line); for the kick, its pitch dropping too (dashed). Drag across to make it longer or shorter.',
  };
</script>

{#snippet knob(key: string, small: boolean)}
  {@const p = PARAMS[key]!}
  <Knob
    label={shortLabel(key)}
    value={v(key)}
    home={homeOf(key)}
    lo={p.lo}
    hi={p.hi}
    display={p.display}
    ink={def.ink}
    {small}
    help="{p.help} {KNOB_HELP}"
    onstart={() => (gesture += 1)}
    oninput={(x) => set(key, x)}
    onend={() => hear()}
  />
{/snippet}

<div class="page" style:--c="var(--t-{def.ink})" data-section-page={sec.id} bind:clientWidth={width}>
  {#if wide}
    <h3 class="t-h title">{sec.label}<span class="about">{sec.about}</span></h3>
  {/if}

  {#if isWave && def.kind === 'notes'}
    <div class="waves" role="radiogroup" aria-label="Wave">
      {#each def.waves as w (w)}
        <button
          type="button"
          role="radio"
          aria-checked={(sound.wave ?? def.waves[0]) === w}
          class:on={(sound.wave ?? def.waves[0]) === w}
          data-wave={w}
          data-help={WAVES[w].help}
          data-help-title={WAVES[w].label}
          onclick={() => pickWave(w)}
        >
          <Picture kind="cycle" {def} sound={{ ...(w === 'custom' ? sound : {}), wave: w }} width={wide ? 60 : 46} height={wide ? 18 : 16} />
          {WAVES[w].label}
        </button>
      {/each}
    </div>
  {/if}

  {#if showBars}
    <div class="card">
      <div class="words"><b>{wide ? 'Harmonics 1 to 32' : 'Harmonics'}</b><span>{wide ? 'drag a bar · double-click to reset it' : 'drag a bar'}</span></div>
      <Picture
        kind="bars"
        {def}
        {sound}
        slots={wide ? 32 : 16}
        width={picW}
        height={picH}
        ink={def.ink}
        interactive
        label="Harmonics: drag a bar to set its level, or use the arrow keys. Double-click a bar to put it back on the rule."
        onstart={() => (gesture += 1)}
        onchange={apply}
        onend={() => hear()}
      />
      <div class="knobs tight rule">
        {#each main.filter((c) => RULE_KEYS.includes(c.key)) as c (c.key)}{@render knob(c.key, true)}{/each}
        <div class="result">
          <Picture kind="cycle" {def} {sound} width={wide ? 168 : 48} height={wide ? 44 : 30} label="One cycle of the wave these harmonics make" />
          <span>{wide ? 'One cycle of the result' : 'Result'}</span>
        </div>
      </div>
    </div>
  {:else if !isWave}
    <div class="card" data-help={pictureHelp[pictureOf(sec, sound)]} data-help-title="{sec.label} picture">
      {#if sec.drum}
        <div class="hitrow">
          <Button variant="primary" data-hear={sec.drum} onclick={() => hear(true)}>Hear {sec.label.toLowerCase()}</Button>
          <span class="grow" bind:clientWidth={hitW}>
            <Picture kind="hit" {def} {sound} drum={sec.drum} width={Math.max(100, hitW)} height={picH} ink={def.ink} interactive label="{sec.label} hit" onstart={() => (gesture += 1)} onchange={apply} onend={() => hear()} />
          </span>
        </div>
      {:else}
        <Picture kind={pictureOf(sec, sound)} {def} {sound} width={picW} height={picH} ink={def.ink} interactive label="{sec.label} picture" onstart={() => (gesture += 1)} onchange={apply} onend={() => hear()} />
      {/if}
      {#if pictureWords.length}
        <div class="words">
          {#each pictureWords as w, i (i)}<span>{#if w.b}<b>{w.b}</b>{' '}{/if}{w.t}</span>{/each}
        </div>
      {/if}
    </div>
  {/if}

  {#if mainKnobs.length}
    <div class="knobs" class:spread={mainKnobs.length >= 3 && !wide}>
      {#each mainKnobs as c (c.key)}{@render knob(c.key, false)}{/each}
    </div>
  {/if}

  {#if fine.length}
    <Fold label="Fine settings" detail="{fine.length} more" bind:open={fineOpen} help="Every other number for this part of the sound. Each starts where the instrument always had it.">
      <div class="knobs tight">
        {#each fine as c (c.key)}{@render knob(c.key, true)}{/each}
      </div>
    </Fold>
  {/if}
</div>

<style>
  .page { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .title { display: flex; align-items: baseline; gap: 8px; font-size: 16px; flex-wrap: wrap; }
  .about { font-size: 11px; font-weight: 400; color: var(--mute); }
  .waves { display: grid; grid-template-columns: repeat(auto-fit, minmax(44px, 1fr)); gap: 5px; max-width: 460px; }
  .waves button {
    border: 1.5px solid var(--edge);
    border-radius: 9px;
    padding: 5px 2px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    font: 700 10px var(--font-ui, inherit);
    background: var(--paper);
    color: var(--ink);
    cursor: pointer;
    min-height: 44px;
  }
  .waves button :global(svg) { background: transparent; }
  .waves button.on { border-color: var(--ink); background: var(--ink); color: var(--paper); }
  .waves button.on :global(.line) { stroke: var(--paper); }
  .card {
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    min-width: 0;
  }
  .words { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--mute); flex-wrap: wrap; }
  .words b { color: var(--ink); }
  .knobs { display: flex; gap: 14px; flex-wrap: wrap; padding-top: 22px; }
  .knobs.spread { justify-content: space-between; }
  .knobs.tight { gap: 10px; }
  .rule { justify-content: space-between; align-items: flex-end; }
  .result { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; }
  .result :global(svg) { padding: 4px; box-sizing: content-box; }
  .hitrow { display: flex; gap: 10px; align-items: center; }
  .grow { flex: 1; min-width: 0; }
</style>
