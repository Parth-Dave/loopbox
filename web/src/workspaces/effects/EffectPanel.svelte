<!--
  FLOW-26 and FLOW-27, one effect (docs/redesign/effects-board.html, frames 2 to 5): where it is,
  its picture, its amount and at most one extra control, "Plays on" (moves it), what is heard
  instead of it at smaller places, "Copy to" other instruments at the same place, and Remove.
  Opened by pressing an effect chip. On desktop, from the notes, it sits in the side panel (`side`).
  For an effect on the song's bars (docs/redesign/14, effect-drag-board.html frames 1 to 7): the
  Bars row, "Take off some bars…" and "Other bars…". While it is open its mark on the song is
  outlined, with a tab and ends to drag (Timeline.svelte).
-->
<script lang="ts">
  import { MOVES, type MoveId } from '../../core/song/types';
  import { movePeriod } from '../../core/strudel/motion';
  const motionLabels = { wave: 'Wave', up: 'Rise', down: 'Fall', flip: 'Alternate', random: 'Random', drift: 'Wander' };
  import { onDestroy, untrack } from 'svelte';
  import { effect as effectDef } from '../../core/audio/effects/registry';
  import { instrument } from '../../core/audio/instruments';
  import { barsWords, blocksIn, effectFits, findEffect, landing, overridesOf, placeWords, runOf, runTarget, songStretch, stretchWords } from '../../core/song/effects';
  import { trackById, trackName } from '../../core/song/actions';
  import Button from '../../kit/Button.svelte';
  import Chip from '../../kit/Chip.svelte';
  import FxMark from '../../kit/FxMark.svelte';
  import Icon from '../../kit/Icon.svelte';
  import Knob from '../../kit/Knob.svelte';
  import Segmented from '../../kit/Segmented.svelte';
  import Stepper from '../../kit/Stepper.svelte';
  import { input } from '../../kit/input.svelte';
  import { reducedMotion } from '../../kit/motion';
  import { panels } from '../../kit/panels.svelte';
  import { cmd } from '../../state/commands';
  import { songStore } from '../../state/song.svelte';
  import { ui } from '../../state/ui.svelte';
  import FxPicture from './FxPicture.svelte';
  import { leaveEffect } from './open';
  import { placesFor, sameTarget } from './text';

  interface Props {
    id: string;
    /** The step in view when it was opened, so "Step" can be offered. */
    step?: number;
    /** The bar of the block in view, for "Bar 12" when no step is. */
    bar?: number;
    /** Desktop: shown in the side panel in place of the notes, with "Back to the notes". */
    side?: boolean;
  }
  let { id, step = -1, bar = -1, side = false }: Props = $props();

  const song = $derived(songStore.song);
  const found = $derived(findEffect(song, id));
  const def = $derived(found ? effectDef(found.use.type) : undefined);
  const trackId = $derived(found && 'trackId' in found.target ? found.target.trackId : null);
  const ink = $derived.by(() => {
    const t = trackId ? trackById(song, trackId) : undefined;
    return t ? instrument(t.type).ink : 'cobalt';
  });
  const phone = $derived(input.layout === 'phone');
  // Keep offering the step that was in view, even after the effect moved off it.
  let seenStep = $state(-1);
  $effect.pre(() => {
    if (seenStep < 0) seenStep = found?.target.level === 'step' ? found.target.step : step;
  });
  /* An effect on the song's bars has a run (14): its bars, on one instrument or on every one. */
  const run = $derived(found ? runOf(song, found.target) : null);
  /** While an end is dragged on the song, the bars it would cover: the Bars row, the where line and the ladder follow. */
  const live = $derived(ui.fxLive?.id === id ? ui.fxLive : null);
  const shown = $derived(found && run && live ? runTarget({ scope: run.scope, from: live.from, to: live.to, all: false }) : found?.target);
  const shownRun = $derived(run && live ? { ...run, from: live.from, to: live.to, all: false } : run);
  /** The instrument in view, for "Bars 3–4 of Bass" in the ladder of an effect on every instrument. */
  const inView = $derived(ui.selected?.trackId);
  const places = $derived(found && shown ? placesFor(song, shown, seenStep, bar, inView)
    .filter((choice) => sameTarget(choice.target, shown) || effectFits(song, choice.target, found.use.type)) : []);
  const canAll = $derived(run && found && effectFits(song, runTarget({ ...run, all: true }), found.use.type));
  const here = $derived(shown ? places.findIndex((p) => sameTarget(p.target, shown)) : -1);
  /** "Bass, bar 12": where it is now. */
  const where = $derived(shown ? placeWords(song, shown) : '');
  $effect(() => {
    ui.openFx = id;
    return () => {
      if (untrack(() => ui.openFx) === id) ui.openFx = null;
    };
  });
  const blurb = $derived(def ? def.blurb.charAt(0).toLowerCase() + def.blurb.slice(1) : '');
  const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

  /* What is heard instead of it at smaller places (rule 5). */
  const over = $derived(found ? overridesOf(song, id) : []);
  const overWords = $derived.by(() => {
    if (!found || !def || !over.length) return null;
    const first = over[0]!;
    const sameBlock = 'blockId' in found.target && 'blockId' in first.target && first.target.blockId === found.target.blockId;
    const place = cap(sameBlock ? stretchWords(song, first.target) : placeWords(song, first.target));
    if (over.length > 1) return { place, rest: ` and ${over.length - 1} more ${over.length === 2 ? 'place' : 'places'} have their own ${def.label}, heard there instead.` };
    return { place, rest: first.use.amount > 0 ? ` has its own ${def.label}, heard there instead.` : ` has ${def.label} switched off.` };
  });

  /* Copy to: the same place on other instruments (rule 3). */
  const stretch = $derived(found ? songStretch(song, id) : null);
  // An effect on one instrument's bars needs no block to land on: nothing is faded (14).
  const others = $derived(
    stretch && run?.scope !== null
      ? song.tracks
          .filter((t) => t.id !== stretch.trackId && !(def?.skipDrums && instrument(t.type).kind === 'drum'))
          .map((t) => ({ id: t.id, name: trackName(song, t), ink: instrument(t.type).ink, plays: !!run || blocksIn(t, stretch.from, stretch.to).length > 0 }))
      : [],
  );
  const playing = $derived(others.filter((o) => o.plays));
  const faded = $derived(others.filter((o) => !o.plays));
  const copyWords = $derived(found ? (run?.all ? 'bars' : stretchWords(song, found.target)) : '');
  /** One bar of the song: "Bar 12, every instrument" covers the instruments with nothing there too. */
  const oneBar = $derived(!!stretch && found?.target.level !== 'track' && stretch.to - stretch.from === 1 && Number.isInteger(stretch.from));
  /** Instruments that got it from here, while it stays where it is. */
  let copied = $state<string[]>([]);
  let copiedAt = $state('');
  const got = $derived(copiedAt === where ? copied : []);
  let copyRow = $state<HTMLElement | null>(null);
  // A drag on the song copied it to an instrument: its chip shows a tick too (frame 4).
  $effect(() => {
    const c = ui.fxCopied;
    if (!c || c.id !== id) return;
    untrack(() => {
      copied = [...new Set([...got, c.trackId])];
      copiedAt = where;
    });
  });

  /* The Bars row: from ‹ › to ‹ ›, All bars (14, rule 2). Shown 1-based; `to` is the last bar. */
  function setBars(from: number, to: number): void {
    if (!run || (from === run.from && to === run.to && !run.all)) return;
    cmd.setEffectRun(id, from, to);
  }
  function allBars(): void {
    if (run && !run.all) cmd.setEffectRun(id, 0, song.length, true);
  }
  let barsRow = $state<HTMLElement | null>(null);
  // Phone: while an end is dragged the sheet drops to half height and the Bars row stays in view (frame 2).
  let wasLive = false;
  $effect(() => {
    const on = !!live;
    if (on && !wasLive && phone) {
      panels.lower();
      requestAnimationFrame(() => barsRow?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }));
    }
    wasLive = on;
  });

  /* "Take off some bars…": a gap, the effect staying on both sides with the same settings (rule 3). */
  let gap = $state<{ from: number; to: number } | null>(null);
  function openGap(): void {
    if (!run) return;
    const len = run.to - run.from;
    const from = run.from + Math.floor(len / 2);
    gap = { from, to: Math.min(run.to, from + 2) };
  }
  // The bars are hatched on the song while the box is open.
  $effect(() => {
    ui.fxGap = gap ? { id, ...gap } : null;
  });
  onDestroy(() => (ui.fxGap = null));
  const gapWhole = $derived(!!gap && !!run && gap.from <= run.from && gap.to >= run.to);
  const stays = $derived.by(() => {
    if (!gap || !run) return [];
    return [
      { from: run.from, to: Math.min(run.to, gap.from) },
      { from: Math.max(run.from, gap.to), to: run.to },
    ].filter((x) => x.to > x.from).map((x) => barsWords(x.from, x.to));
  });
  function takeOff(): void {
    if (!gap || gapWhole) return;
    cmd.takeOffBars(id, gap.from, gap.to);
    gap = null;
  }

  /* "Other bars…": a copy on another run of bars of the same length, on the same instrument. */
  let other = $state<number | null>(null);
  const runLen = $derived(run ? run.to - run.from : 0);
  function openOther(): void {
    if (run) other = Math.min(song.length - runLen, run.to);
  }
  const otherTarget = $derived(run && other !== null ? landing(song, id, run.scope, other) : null);
  const otherSame = $derived(!!otherTarget && !!found && sameTarget(otherTarget, found.target));
  function copyOther(): void {
    if (!otherTarget || otherSame) return;
    cmd.copyEffectTo(id, otherTarget);
    other = null;
  }

  function copyAcross(ids: string[]): void {
    const now = cmd.copyEffectToTracks(id, ids);
    ui.fxPreview = null;
    if (!now.length) return;
    copied = [...new Set([...got, ...now])];
    copiedAt = where;
    if (!phone) return;
    // Frame 3: the sheet drops to half height so the bar shows, and the copy row stays in view.
    panels.lower();
    requestAnimationFrame(() => copyRow?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }));
  }
  /** Desktop: outline where the copies would land while the pointer is on a chip. */
  function preview(ids: string[] | null): void {
    if (phone || !stretch) return;
    ui.fxPreview = ids?.length ? { trackIds: ids, from: stretch.from, to: stretch.to } : null;
  }
  onDestroy(() => (ui.fxPreview = null));

  function remove(): void {
    cmd.removeEffect(id);
    leaveEffect();
  }

  let gesture = 0;
  const pct = (v: number): string => String(Math.round(v * 100));
  const W = $derived(phone ? 330 : side ? 340 : 268);
  const backWords = $derived(ui.focus.kind === 'block' ? 'Back to the notes' : 'Back');
</script>

<div class="fx" class:side style:--c="var(--t-{ink})" data-effect-panel={found?.use.type ?? ''}>
  {#if side}
    <div class="head">
      <button
        type="button"
        class="back"
        data-effect-back
        data-help={ui.focus.kind === 'block' ? "Back to the block's notes. The effect stays as it is." : 'Back to what the side panel showed before. The effect stays as it is.'}
        data-help-title={backWords}
        onclick={leaveEffect}
      ><Icon name="left" size={12} />{backWords}</button>
      <button
        type="button"
        class="done"
        data-help={ui.focus.kind === 'block' ? "Done with this effect: back to the block's notes." : 'Done with this effect.'}
        data-help-title="Done"
        onclick={leaveEffect}
      >Done</button>
    </div>
  {/if}
  {#if !found || !def}
    <p class="t-sub">This effect is no longer in the song.</p>
    <Button onclick={() => (side ? leaveEffect() : panels.close('done'))}>Done</Button>
  {:else}
    <p class="where" data-effect-where>
      <span class="mk"><FxMark type={def.id} mark={def} size={14} /></span>
      <span>On <b>{where}</b> · {blurb}</span>
    </p>
    <FxPicture type={def.id} amount={found.use.amount} extra={found.use.extra} width={W} height={phone ? 58 : 46} />
    <div class="knobs">
      <Knob
        label={def.amountLabel}
        value={found.use.amount}
        home={def.amount}
        {ink}
        display={(v) => `${pct(v)} · ${def.words(v)}`}
        help="{def.help} Drag, scroll or use the arrow keys; double-click to go back to {pct(def.amount)}."
        onstart={() => (gesture += 1)}
        oninput={(v) => cmd.setEffect(id, { amount: v }, String(gesture))}
      />
      {#if def.extra}
        {@const x = def.extra}
        <Knob
          label={x.label}
          value={found.use.extra ?? x.default}
          home={x.default}
          {ink}
          display={(v) => x.words(v)}
          help="{x.help} Double-click to go back."
          onstart={() => (gesture += 1)}
          oninput={(v) => cmd.setEffect(id, { extra: v }, String(gesture))}
        />
      {/if}
    </div>

    <div class="part">
      <label class="lbl">Movement
        <select aria-label="Effect movement" value={found.use.move ?? ''}
          onchange={(e) => cmd.setEffect(id, { move: (e.currentTarget.value || null) as MoveId | null })}>
          <option value="">Steady</option>
          {#each MOVES as move}<option value={move}>{motionLabels[move]}</option>{/each}
        </select>
      </label>
      {#if found.use.move}
        <Knob label="Speed" value={found.use.speed ?? 0.375} home={0.375} {ink}
          display={(v) => movePeriod(v) >= 1 ? movePeriod(v) + (movePeriod(v) === 1 ? ' bar' : ' bars') : '1/' + 1 / movePeriod(v) + ' bar'}
          help="How long each turn of the movement lasts. The amount knob sets its highest level."
          onstart={() => (gesture += 1)}
          oninput={(v) => cmd.setEffect(id, { speed: v }, String(gesture))} />
      {/if}
    </div>
    {#if places.length > 1}
      <div class="part">
        <div class="lbl"><span>Plays on</span><em>moves it</em></div>
        <Segmented
          label="Plays on"
          grid
          options={places.map((p, i) => ({ value: i, label: p.label, sub: p.sub, hint: p.long }))}
          value={here}
          onchange={(i) => cmd.moveEffect(id, places[i]!.target)}
          help="Moves this effect to a smaller or bigger part of the song: a step, a bar, the block, all of this instrument, one bar of every instrument, or the whole song. It keeps its settings. Where the same effect is set on a smaller part, that one is heard there."
        />
      </div>
    {/if}

    {#if run && shownRun}
      <div class="part" data-effect-bars bind:this={barsRow}>
        <div class="lbl"><span>Bars</span><em>or drag its ends on the song</em></div>
        <div class="range">
          <Stepper
            label="First bar"
            value={shownRun.from + 1}
            min={1}
            max={shownRun.to}
            live={live?.end === 'from'}
            data-bars-from
            help="The first and last bar this effect plays on. All bars follows the song as it grows."
            helpTitle="Bars"
            onchange={(v) => setBars(v - 1, run.all ? song.length : run.to)}
          />
          <span class="to">to</span>
          <Stepper
            label="Last bar"
            value={shownRun.to}
            min={shownRun.from + 1}
            max={song.length}
            live={live?.end === 'to'}
            data-bars-to
            help="The first and last bar this effect plays on. All bars follows the song as it grows."
            helpTitle="Bars"
            onchange={(v) => setBars(run.from, v)}
          />
          <Chip
            data-bars-all
            pressed={shownRun.all || undefined}
            disabled={!canAll}
            data-help="The first and last bar this effect plays on. All bars follows the song as it grows."
            data-help-title="All bars"
            onclick={allBars}
          >{#if shownRun.all}<b class="tick" aria-hidden="true">✓</b>{/if}All bars</Chip>
        </div>
      </div>
      {#if gap}
        <div class="take" data-take-off>
          <div class="lbl"><span>Take it off bars</span><em>leaves a gap</em></div>
          <div class="range">
            <Stepper label="Gap from bar" value={gap.from + 1} min={run.from + 1} max={gap.to} data-gap-from onchange={(v) => gap && (gap = { ...gap, from: v - 1 })} />
            <span class="to">to</span>
            <Stepper label="Gap to bar" value={gap.to} min={gap.from + 1} max={run.to} data-gap-to onchange={(v) => gap && (gap = { ...gap, to: v })} />
            <Button
              small
              variant="primary"
              disabled={gapWhole}
              data-take-off-go
              data-help="Leave a gap: the effect is split around those bars, with the same settings on both sides."
              data-help-title="Take off"
              onclick={takeOff}
            >Take off</Button>
            <Button small data-help="Leaves the effect on all its bars." data-help-title="Cancel" onclick={() => (gap = null)}>Cancel</Button>
          </div>
          <p class="note">
            {#if gapWhole}
              That is all of its bars: use <b>Remove</b> to take it off.
            {:else if stays.length === 2}
              It stays on <b>{stays[0]}</b> and <b>{stays[1]!.replace(/^bars? /, '')}</b>, with the same settings: two pieces you can change apart.
            {:else}
              It stays on <b>{stays[0]}</b>, with the same settings.
            {/if}
          </p>
        </div>
      {:else if runLen > 1}
        <button
          type="button"
          class="link"
          data-take-off-open
          data-help="Leave a gap: the effect is split around those bars, with the same settings on both sides."
          data-help-title="Take off some bars…"
          onclick={openGap}
        >Take off some bars…</button>
      {/if}
    {/if}

    {#if overWords}
      <div class="over" data-effect-over>
        <span class="w"><b>{overWords.place}</b>{overWords.rest}</span>
        <Button
          small
          data-use-this
          data-help="Takes the {def.label} off the smaller places that are heard instead of this one, so this one is heard all through. Undo brings them back."
          data-help-title="Use this one"
          onclick={() => cmd.useEffectThere(id, over.map((o) => o.use.id))}
        >Use this one</Button>
      </div>
    {/if}

    {#if others.length || (run && !run.all)}
      <div class="part" data-copy-across bind:this={copyRow}>
        <div class="lbl"><span>Copy to</span><em>{others.length ? `the same ${copyWords} on` : 'other bars'}</em></div>
        <div class="rowx">
          {#if playing.length > 1}
            {@const all = playing.every((o) => got.includes(o.id))}
            <Chip
              data-copy-to-track="all"
              pressed={all || undefined}
              aria-label={all ? 'Copied to every instrument' : 'Copy to every instrument'}
              data-help="Puts this effect, with the same settings, on every other instrument at the same place in the song. The same effect already there is replaced."
              data-help-title="Every instrument"
              onpointerenter={() => preview(playing.map((o) => o.id))}
              onpointerleave={() => preview(null)}
              onclick={() => copyAcross(playing.map((o) => o.id))}
            >{#if all}<b class="tick" aria-hidden="true">✓</b>{/if}Every instrument</Chip>
          {/if}
          {#each others as o (o.id)}
            {@const done = got.includes(o.id)}
            <Chip
              data-copy-to-track={o.id}
              disabled={!o.plays}
              pressed={done || undefined}
              aria-label={!o.plays ? `${o.name}: nothing plays there` : done ? `Copied to ${o.name}` : `Copy to ${o.name}`}
              data-help="Puts this effect, with the same settings, on {o.name} at the same place in the song. The same effect already there is replaced."
              data-help-title="Copy to {o.name}"
              onpointerenter={() => o.plays && preview([o.id])}
              onpointerleave={() => preview(null)}
              onclick={() => copyAcross([o.id])}
            ><i class="sw" data-ink={o.ink} style:--c="var(--t-{o.ink})"></i>{#if done}<b class="tick" aria-hidden="true">✓</b>{/if}{o.name}</Chip>
          {/each}
          {#if run && !run.all}
            <Chip
              dashed
              data-copy-other-bars
              pressed={other !== null || undefined}
              data-help="Copy this effect to another run of bars of the same length, on the same instrument."
              data-help-title="Other bars…"
              onclick={() => (other === null ? openOther() : (other = null))}
            >Other bars…</Chip>
          {/if}
        </div>
        {#if run && other !== null}
          <div class="range" data-other-bars>
            <span class="to">Start at bar</span>
            <Stepper label="Start at bar" value={other + 1} min={1} max={song.length - runLen + 1} data-other-start onchange={(v) => (other = v - 1)} />
            <Button
              small
              variant="primary"
              disabled={otherSame}
              data-copy-other-go
              data-help="Copy this effect to another run of bars of the same length, on the same instrument."
              data-help-title="Copy"
              onclick={copyOther}
            >Copy</Button>
          </div>
        {/if}
        {#if faded.length && oneBar && stretch}
          <small class="t-sub">
            {faded.map((o) => o.name).join(' and ')} {faded.length === 1 ? 'has' : 'have'} nothing in bar {stretch.from + 1}. For {faded.length === 1 ? 'it' : 'them'} too, choose
            <b>Bar {stretch.from + 1}, every instrument</b> in Plays on.
          </small>
        {:else if faded.length}
          <small class="t-sub">Faded: nothing plays there yet.</small>
        {/if}
      </div>
    {/if}

    <Button
      data-help="Takes this effect off. Undo brings it back."
      data-help-title="Remove"
      onclick={remove}
    >Remove</Button>
  {/if}
</div>

<style>
  select { font: inherit; color: inherit; background: var(--paper); padding: 5px 8px; border: 1px solid currentColor; border-radius: 5px; }
  .fx { display: flex; flex-direction: column; gap: 11px; min-width: 0; width: 100%; }
  :global(.pop) .fx { width: 320px; max-width: 100%; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .head button { border: 0; background: transparent; color: var(--ink); font: inherit; font-weight: 700; font-size: 15px; display: inline-flex; align-items: center; gap: 4px; padding: 4px 0; cursor: pointer; }
  .head .done { font-weight: 500; font-size: 13px; color: var(--mute); }
  .where { display: flex; align-items: center; gap: 7px; min-width: 0; margin: 0; font-size: 13px; }
  .where b { font-weight: 700; }
  .mk { width: 22px; height: 22px; border-radius: 6px; background: var(--ink); color: var(--paper); display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .knobs { display: flex; justify-content: center; gap: 34px; padding-top: 24px; }
  .part { display: flex; flex-direction: column; gap: 6px; min-width: 0; scroll-margin-bottom: 64px; }
  .lbl { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--mute); }
  .lbl em { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; font-style: normal; }
  .over {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 8px 8px 8px 10px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--t-orange) 22%, transparent);
    font-size: 12px;
    line-height: 1.35;
  }
  .over .w { flex: 1; min-width: 0; }
  .rowx { display: flex; flex-wrap: wrap; gap: 6px; }
  .rowx :global(.chip:disabled) { opacity: 0.4; border-style: dashed; cursor: default; }
  .tick { font-family: var(--font-ui); font-size: 12px; }
  small.t-sub { font-size: 12px; line-height: 1.4; }
  small.t-sub b { color: var(--ink); }
  .range { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .range .to { font-size: 13px; color: var(--mute); font-weight: 700; }
  .link {
    align-self: flex-start;
    padding: 2px 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .take {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1.5px dashed var(--t-orange);
    border-radius: 12px;
    background: color-mix(in srgb, var(--t-orange) 10%, transparent);
  }
  .note { margin: 0; font-size: 12px; color: var(--mute); line-height: 1.4; }
  .note b { color: var(--ink); }
</style>
