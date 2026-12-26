<!--
  An instrument's panel (docs/redesign/10, A1): everything about one instrument in one
  place, opened by pressing its name. It wears the instrument's colour and shape.
    Sound    ready-made sounds as cards (F1), Original or Mine (F2), the Brightness and
             Space pad, Punch, then the stages of the sound, each a page of its own
    Volume   loudness, mute and solo, with a live meter
    Effects  effects on everything this instrument plays
  Phone: a tall sheet with its own header and Done. Desktop: the side panel.
-->
<script lang="ts">
  import { kits, samples } from '../../platform/strudel/library';
  import { tick } from 'svelte';
  import { instrument, presetGroups } from '../../core/audio/instruments';
  import { levelsOf } from '../../core/audio/instruments/harmonics';
  import { PARAMS, settingOf } from '../../core/audio/instruments/params';
  import type { SoundSettings } from '../../core/audio/instruments/types';
  import { homeSound, shownSections, trackById, trackName } from '../../core/song/actions';
  import { findEffect } from '../../core/song/effects';
  import { rowNotes } from '../../core/theory';
  import Button from '../../kit/Button.svelte';
  import Chip from '../../kit/Chip.svelte';
  import Knob from '../../kit/Knob.svelte';
  import Pad2D from '../../kit/Pad2D.svelte';
  import Segmented from '../../kit/Segmented.svelte';
  import { panels } from '../../kit/panels.svelte';
  import { ms, reducedMotion, settle, T } from '../../kit/motion';
  import { cmd } from '../../state/commands';
  import { playback } from '../../state/playback.svelte';
  import { songStore } from '../../state/song.svelte';
  import { ui, type Part } from '../../state/ui.svelte';
  import EffectChips from '../effects/EffectChips.svelte';
  import TrackMix from '../mix/TrackMix.svelte';
  import { bellPath, wavePath } from '../sounds/pictures/draw';
  import { words } from '../sounds/edit';
  import SectionList from '../sounds/SectionList.svelte';
  import SectionPage from '../sounds/SectionPage.svelte';

  let { trackId, part: startPart = 'sound', sheet = false }: { trackId: string; part?: Part; sheet?: boolean } = $props();

  const song = $derived(songStore.song);
  const track = $derived(trackById(song, trackId));
  const def = $derived(track ? instrument(track.type) : null);
  const name = $derived(track ? trackName(song, track) : '');
  const mine = $derived(track ? (song.mySounds[track.type] ?? []) : []);
  const isMine = $derived(!!track?.soundName && mine.some((m) => m.name === track.soundName));
  const home = $derived(track ? homeSound(song, track) : undefined);
  /** The sound was shaped away from the ready-made one it started from. */
  const changed = $derived(!!track && !!home && track.sound !== home && JSON.stringify(track.sound) !== JSON.stringify(home));

  let part = $state<Part>('sound');
  $effect.pre(() => {
    part = startPart;
  });
  /** A stage of the sound open in place of the list, if any. */
  let open = $state<string | null>(null);
  /** A drum's section shows only while its row is on the instrument (docs/redesign/12). */
  const sections = $derived(def && track ? shownSections(def, track) : []);
  $effect.pre(() => {
    if (open && !sections.some((s) => s.id === open)) open = null;
  });
  let root = $state<HTMLElement | null>(null);
  let gesture = 0;
  let saving = $state(false);
  let saveName = $state('');

  /** F2: the sound as changed, kept while the original is being heard. */
  let kept = $state<SoundSettings | null>(null);
  $effect.pre(() => {
    void trackId;
    kept = null;
  });

  function choosePart(p: Part): void {
    part = p;
    open = null;
    if (ui.track?.trackId === trackId) ui.showTrack(trackId, p);
  }

  function openSection(id: string): void {
    open = id;
    void tick().then(() => root?.scrollIntoView({ block: 'nearest' }));
  }

  function hear(): void {
    if (!track || !def || playback.playing) return;
    if (def.kind === 'drum') playback.preview(track.id, 'kick');
    else playback.preview(track.id, [rowNotes(def.base, song.key, song.scale)[2]!], def.gate);
  }

  function save(): void {
    if (!track || !saveName.trim()) return;
    cmd.saveSound(track.id, saveName);
    saveName = '';
    saving = false;
  }

  function compare(which: 'original' | 'mine'): void {
    if (!track || !home) return;
    if (which === 'original' && !kept) {
      kept = track.sound;
      cmd.setSoundPatch(track.id, home, 'compare:' + track.id);
    } else if (which === 'mine' && kept) {
      cmd.setSoundPatch(track.id, kept, 'compare:' + track.id);
      kept = null;
    }
    hear();
  }

  /** Two plain words for a ready-made sound, e.g. "dark, punchy". */
  function twoWords(s: SoundSettings): string {
    if (!def) return '';
    const p = def.punch.get(s);
    return `${words('bright', settingOf(def, s, 'bright'))}, ${p < 0.34 ? 'soft' : p > 0.66 ? 'punchy' : 'even'}`;
  }

  /** A small picture of a ready-made sound: its wave, or a drum hit that dies away. */
  function picture(s: SoundSettings): string {
    if (def?.kind === 'drum') {
      const decay = 0.25 + (1 - def.punch.get(s)) * 0.6;
      let d = 'M0 14';
      for (let i = 0; i <= 60; i++) {
        const x = i;
        const y = 14 - Math.sin(i * 1.3) * 11 * Math.exp(-i / (60 * decay * 0.4));
        d += ` L${x} ${Math.round(y * 10) / 10}`;
      }
      return d;
    }
    return s.wave === 'bell' ? bellPath(60, 28) : wavePath(levelsOf(s), 60, 28, 2);
  }

  /** The page slides in from the side it belongs to (E3). */
  function slide(_n: Element, { from }: { from: number }) {
    if (reducedMotion()) return { duration: ms(T.quick), css: (t: number) => `opacity:${t}` };
    return { duration: T.move, easing: settle, css: (t: number) => `opacity:${0.4 + 0.6 * t}; transform: translateX(${(1 - t) * from}px)` };
  }
</script>

{#if track && def}
  <section
    class="inst"
    class:sheet
    style:--c="var(--t-{def.ink})"
    data-instrument-panel={track.id}
    aria-label="{name}: sound, volume and effects"
    bind:this={root}
  >
    <header class="band">
      <i class="sw" data-ink={def.ink}></i>
      <div class="who">
        <b>{name}</b>
        <small class="t-data">{track.soundName ?? 'Custom'}{changed ? ' · changed' : ''}</small>
      </div>
      <svg class="live" class:on={playback.playing && (playback.levels[track.id] ?? 0) > 0.02} viewBox="0 0 120 28" aria-hidden="true" style:--amp={Math.min(1, (playback.levels[track.id] ?? 0) * 3)}>
        <path d={def.kind === 'drum' ? picture(track.sound) : track.sound.wave === 'bell' ? bellPath(120, 28) : wavePath(levelsOf(track.sound), 120, 28, 4)} />
      </svg>
      {#if sheet}<button type="button" class="done" onclick={() => panels.close('done')}>Done</button>{/if}
    </header>

    <div class="parts">
      <Segmented
        label="Part of {name}"
        options={[{ value: 'sound', label: 'Sound' }, { value: 'volume', label: 'Volume' }, { value: 'effects', label: 'Effects' }]}
        value={part}
        onchange={(p) => choosePart(p as Part)}
      />
    </div>

    {#if part === 'sound'}
      {#if open}
        {@const sec = sections.find((s) => s.id === open)!}
        <div class="page" in:slide={{ from: 36 }}>
          <div class="back">
            <Button variant="quiet" small data-back onclick={() => (open = null)}>‹ {name} sound</Button>
            <b class="t-h">{sec.label}</b>
          </div>
          <div class="switch" role="tablist" aria-label="Parts of the sound">
            {#each sections as s (s.id)}
              <Chip pressed={s.id === open} role="tab" aria-selected={s.id === open} onclick={() => openSection(s.id)}>{s.label}</Chip>
            {/each}
          </div>
          {#key track.id + open}
            <SectionPage {def} {track} section={open} />
          {/key}
        </div>
      {:else}
        <div class="page" in:slide={{ from: -36 }}>
          <div class="row head">
            <span class="lbl">Sound</span>
            {#if changed || kept}
              <Segmented
                label="Compare with the ready-made sound"
                options={[{ value: 'original', label: 'Original' }, { value: 'mine', label: 'Mine' }]}
                value={kept ? 'original' : 'mine'}
                onchange={(v) => compare(v as 'original' | 'mine')}
              />
            {/if}
            <span class="hear">
              <Button variant="quiet" small data-help="Starts or stops the song, so you can hear a sound change in the music." data-help-title="Play" onclick={() => cmd.play()}>
                {playback.playing ? 'Stop' : 'Play'}
              </Button>
            </span>
          </div>

          {#snippet presetCard(pname: string)}
              {@const preset = def.presets[pname]!}
              <button
                type="button"
                class="card"
                class:on={track.soundName === pname}
                aria-pressed={track.soundName === pname}
                data-sound={pname}
                data-help="A ready-made sound for {name}. Press to hear it in the song; shape it with the controls below."
                data-help-title={pname}
                onclick={() => {
                  cmd.pickSound(track.id, pname);
                  kept = null;
                  hear();
                }}
              >
                <svg viewBox="0 0 60 28" aria-hidden="true"><path d={picture(preset)} /></svg>
                <b>{pname}</b>
                <small>{twoWords(preset)}</small>
              </button>
          {/snippet}
          <div class="cards" role="group" aria-label="Ready-made sounds">
            {#each presetGroups(def)[0]?.names ?? [] as pname (pname)}{@render presetCard(pname)}{/each}
            {#each mine as m (m.name)}
              <button
                type="button"
                class="card"
                class:on={track.soundName === m.name}
                aria-pressed={track.soundName === m.name}
                data-sound={m.name}
                data-help="A sound you saved."
                data-help-title={m.name}
                onclick={() => {
                  cmd.pickSound(track.id, m.name);
                  hear();
                }}
              >
                <svg viewBox="0 0 60 28" aria-hidden="true"><path d={picture(m.params)} /></svg>
                <b>{m.name}</b>
                <small>yours</small>
              </button>
            {/each}
            <button
              type="button"
              class="card add"
              aria-pressed={saving}
              data-help="Keeps the sound as it is now under a name of your own, so you can use it again on any instrument of this kind."
              data-help-title="Save mine"
              onclick={() => (saving = !saving)}
            ><b>+ Save mine</b><small>keep this sound</small></button>
          </div>
          <label class="library">
            <span>{def.kind === 'drum' ? 'Drum library' : 'Sample library'}</span>
            <select aria-label="Sample library" value={track.sound.sample ?? ''}
              onchange={(e) => {
                cmd.setSoundPatch(trackId, { sample: e.currentTarget.value || undefined }, 'sample:' + e.timeStamp);
                hear();
              }}>
              <option value="">Use preset voice</option>
              {#each Object.entries(def.kind === 'drum' ? kits : samples) as [name, entry]}
                <option value={'sample_' + name}>{entry.label}</option>
              {/each}
            </select>
          </label>
          {#if def.presetTags}
            <details class="style-sounds" open={!!track.soundName && Object.hasOwn(def.presetTags ?? {}, track.soundName)}>
              <summary>Style sounds</summary>
              {#each presetGroups(def).slice(1) as group (group.label)}
                <div class="style-name">{group.label}</div>
                <div class="cards">{#each group.names as name (name)}{@render presetCard(name)}{/each}</div>
              {/each}
            </details>
          {/if}

          {#if saving}
            <form class="save" onsubmit={(e) => { e.preventDefault(); save(); }}>
              <input aria-label="Name for your sound" maxlength="24" placeholder="Name your sound" bind:value={saveName} />
              <Button variant="primary" type="submit" disabled={!saveName.trim()}>Save</Button>
            </form>
          {:else if isMine}
            <div class="row">
              <span class="t-sub">“{track.soundName}” is one of yours.</span>
              <Button variant="quiet" small onclick={() => track.soundName && cmd.deleteSound(track.type, track.soundName)}>Delete it</Button>
            </div>
          {/if}

          <div class="simple">
            <Pad2D
              label="Brightness and Space"
              x={settingOf(def, track.sound, 'bright')}
              y={settingOf(def, track.sound, 'echo')}
              xName="Brightness"
              yName="Space"
              left="dark"
              right="bright"
              top="more space"
              ink={def.ink}
              xWords={(x) => `${Math.round(x * 100)} · ${words('bright', x)}`}
              yWords={(y) => `${Math.round(y * 100)} · ${words('echo', y)}`}
              help="{PARAMS.bright!.help} Up and down is Space: {PARAMS.echo!.help.toLowerCase()} Drag the dot, or use the arrow keys."
              onstart={() => (gesture += 1)}
              oninput={(x, y) => cmd.setSoundPatch(track.id, { bright: x, echo: y }, String(gesture))}
              onend={hear}
            />
            <Knob
              label="Punch"
              value={def.punch.get(track.sound)}
              home={home ? def.punch.get(home) : undefined}
              lo="soft"
              hi="punchy"
              ink={def.ink}
              help="{def.punch.help} Drag, scroll or use the arrow keys; double-click to go back to the sound’s own setting."
              onstart={() => (gesture += 1)}
              oninput={(v) => cmd.setSoundPatch(track.id, def.punch.set(track.sound, v), String(gesture))}
              onend={hear}
            />
          </div>

          <span class="lbl">Shape it</span>
          <SectionList {def} {sections} sound={track.sound} onopen={openSection} />
        </div>
      {/if}
    {:else if part === 'volume'}
      <div class="page" data-part="volume">
        <TrackMix trackId={track.id} size="panel" />
        <p class="t-sub">Loudness of {name} against the other instruments. Mute silences it for the whole song; Solo plays it on its own.</p>
      </div>
    {:else}
      <div class="page" data-part="effects">
        <span class="lbl" data-track-effects>Effects on everything {name} plays</span>
        <EffectChips
          label="Effects on this instrument"
          withWhere={false}
          chips={(track.fx ?? []).map((use) => ({ use, target: findEffect(song, use.id)?.target ?? { level: 'track' as const, trackId: track.id }, where: use.bar !== undefined }))}
          adds={[{ label: 'Effect', target: { level: 'track', trackId: track.id } }]}
        />
      </div>
    {/if}

    {#if song.tracks.length > 1}
      <div class="row end">
        <Button
          variant="quiet"
          small
          data-help="Takes this instrument and all its blocks out of the song. Undo brings it back."
          data-help-title="Remove {name}"
          onclick={() => {
            panels.close();
            ui.showSong();
            cmd.removeInstrument(track.id);
          }}
        >Remove {name} from the song</Button>
      </div>
    {/if}
  </section>
{/if}

<style>
  .library { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; font-weight: 700; font-size: 13px; }
  .library select { font: inherit; color: inherit; border: 1px solid currentColor; background: var(--paper); border-radius: 8px; padding: 7px; }
  .style-sounds summary { font-size: 12px; color: var(--mute); cursor: pointer; }
  .style-name { font: 700 10px var(--font-mono); color: var(--mute); margin: 7px 0 4px; }
  .inst {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    width: 100%;
    min-width: 0;
    padding-bottom: var(--s-3);
  }
  .band {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3);
    border-radius: var(--r-panel);
    background: color-mix(in srgb, var(--c) 30%, var(--card));
    border-left: 4px solid var(--c);
  }
  .sheet .band {
    margin: calc(-1 * var(--s-2)) calc(-1 * 14px) 0;
    border-radius: 0;
    border-left: 0;
    border-top: 4px solid var(--c);
    padding: var(--s-3) 14px;
  }
  .band .sw { width: 14px; height: 14px; }
  .who { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .who b { font-size: var(--fs-title); line-height: 1.2; }
  .who small { color: var(--mute); text-transform: uppercase; font-size: 10.5px; letter-spacing: 0.05em; }
  /* F3: the sound's own wave, moving while the instrument is heard. */
  .live { width: 84px; height: 28px; flex: none; overflow: visible; }
  .live path {
    fill: none;
    stroke: var(--c);
    stroke-width: 2.4;
    stroke-linecap: round;
    transform-origin: center;
    transform: scaleY(0.35);
    transition: transform var(--t-quick) var(--ease-settle);
  }
  .live.on path { transform: scaleY(calc(0.4 + var(--amp) * 0.6)); animation: drift var(--t-loop) linear infinite; }
  @keyframes drift { from { translate: 0 0; } to { translate: -30px 0; } }
  .done {
    border: 0;
    background: transparent;
    color: var(--ink);
    min-height: var(--touch);
    padding: 0 var(--s-2);
    border-radius: 8px;
    font-weight: 700;
    font-size: var(--fs-button);
  }
  .parts :global([role="radiogroup"]) { width: 100%; }
  .page { display: flex; flex-direction: column; gap: var(--s-3); min-width: 0; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2); min-width: 0; }
  .row.end { margin-top: var(--s-1); }
  .head { justify-content: space-between; }
  .lbl { font-weight: 700; font-size: var(--fs-body); }
  .hear { margin-left: auto; }
  .cards {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(104px, 1fr);
    gap: var(--s-2);
    overflow-x: auto;
    padding: 2px 2px var(--s-2);
    scrollbar-width: thin;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-height: 88px;
    padding: var(--s-2);
    border: 1.5px solid var(--edge);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
    text-align: left;
    box-shadow: var(--depth-ledge);
    touch-action: manipulation;
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle), border-color var(--t-quick) var(--ease-settle);
  }
  .card:active { transform: translateY(var(--ledge)); box-shadow: none; }
  .card.on { border-color: var(--ink); box-shadow: 0 var(--ledge) 0 var(--c); }
  .card svg { width: 100%; height: 28px; overflow: visible; }
  .card path { fill: none; stroke: var(--c); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .card b { font-family: var(--font-mono); font-size: var(--fs-data); text-transform: uppercase; letter-spacing: 0.05em; margin-top: var(--s-1); }
  .card small { font-size: var(--fs-help); color: var(--mute); }
  .card.add { border-style: dashed; box-shadow: none; justify-content: center; }
  .card.add b { font-family: var(--font-ui); text-transform: none; letter-spacing: 0; font-size: var(--fs-body); }
  .simple { display: flex; gap: 14px; align-items: center; padding-top: 22px; }
  .back { display: flex; align-items: center; gap: var(--s-2); }
  .back b { font-size: 15px; }
  .switch {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
    padding-bottom: 2px;
    mask-image: linear-gradient(to right, #000 88%, transparent);
  }
  .switch :global(.chip) { flex: none; }
  .save { display: flex; gap: var(--s-2); }
  .save input {
    flex: 1;
    min-width: 0;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-block);
    padding: 8px 10px;
    background: var(--card);
    color: var(--ink);
    font-size: 16px;
  }
  p { margin: 0; }
</style>
