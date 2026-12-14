<!--
  Every kit piece in every state, on one page (open the app at #gallery).
  Used to review the look against the design board and by the UI tests.
-->
<script lang="ts">
  import Block from './Block.svelte';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import GalleryPanel from './GalleryPanel.svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import Knob from './Knob.svelte';
  import MenuItem from './MenuItem.svelte';
  import Segmented from './Segmented.svelte';
  import Slider from './Slider.svelte';
  import StepGrid from './StepGrid.svelte';
  import { input } from './input.svelte';
  import { panels } from './panels.svelte';
  import { messages } from './messages.svelte';
  import { tip } from './tooltip.svelte';

  const INKS = ['cobalt', 'rose', 'marigold', 'sage', 'orange', 'violet'];
  const ICONS = ['play', 'stop', 'undo', 'redo', 'more', 'plus', 'idea', 'sound', 'quiet', 'left', 'right', 'up', 'down', 'trash', 'copy', 'loop', 'edit', 'close', 'check'] as const;
  const ROWS = [
    { key: 'hat', label: 'Hat' },
    { key: 'snare', label: 'Snare' },
    { key: 'kick', label: 'Kick' },
  ];

  let theme = $state<'auto' | 'light' | 'dark'>('auto');
  $effect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    return () => delete document.documentElement.dataset.theme;
  });

  let toggle = $state(false);
  let choice = $state('b');
  let amount = $state(40);
  let dial = $state(0.3);
  let kick = $state(0);
  let gestureLog = $state('nothing yet');
  let pattern = $state<Record<string, boolean>>({ 'kick:0': true, 'kick:4': true, 'snare:4': true, 'hat:2': true, 'hat:6': true });
  let first = $state<HTMLButtonElement | null>(null);
  let second = $state<HTMLButtonElement | null>(null);

  const log = (what: string) => () => (gestureLog = what);
</script>

<div class="page" data-gallery>
  <header>
    <h1 class="t-slab">Kit gallery</h1>
    <span class="t-data t-mute">Layout: {input.layout}</span>
    <Segmented
      label="Paper"
      options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Day' }, { value: 'dark', label: 'Night' }]}
      value={theme}
      onchange={(v) => (theme = v)}
    />
    <a href="#/">Back to the app</a>
  </header>

  <section>
    <h2 class="t-data">Buttons</h2>
    <div class="row">
      <Button>Plain</Button>
      <Button variant="primary"><Icon name="play" /> Primary</Button>
      <Button variant="quiet">Quiet</Button>
      <Button pressed={toggle} onclick={() => (toggle = !toggle)}>Toggle</Button>
      <Button small>Small</Button>
      <Button disabled>Disabled</Button>
      <IconButton icon="undo" label="Undo" hint="Ctrl+Z" />
      <IconButton icon="loop" label="Loop" pressed />
      <IconButton icon="idea" label="New idea" size="tiny" />
    </div>
  </section>

  <section>
    <h2 class="t-data">Chips, choices, sliders</h2>
    <div class="row">
      <Chip>120 BPM</Chip>
      <Chip pressed>A minor</Chip>
      <Segmented
        label="Example choice"
        options={[{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }, { value: 'c', label: 'Three' }]}
        value={choice}
        onchange={(v) => (choice = v)}
      />
    </div>
    <div class="narrow">
      <Slider label="Amount" value={amount} min={0} max={100} lo="less" hi="more" display="{amount}%" oninput={(v) => (amount = v)} />
    </div>
    <div class="row knobs">
      <Knob label="Brightness" value={dial} home={0.62} lo="dark" hi="bright" ink="rose" oninput={(v) => (dial = v)} />
      <Knob label="Small" small value={dial} lo="less" hi="more" ink="cobalt" oninput={(v) => (dial = v)} />
      <span class="t-data t-mute" data-knob-value>Knob: {Math.round(dial * 100)}</span>
    </div>
  </section>

  <section>
    <h2 class="t-data">Blocks</h2>
    <div class="blocks">
      {#each INKS as ink (ink)}
        <Block {ink} label="{ink} block" />
      {/each}
    </div>
    <div class="blocks">
      <Block ink="rose" muted label="Muted" />
      <Block ink="sage" selected label="Selected" />
      <Block ink="marigold" waiting label="Waiting" />
      <Block ink="cobalt" lifted label="Lifted" />
      <Block empty label="Empty" />
      <Block empty target label="Drop target" />
    </div>
    <div class="row">
      <div class="one"><Block ink="orange" {kick} label="Kick demo" /></div>
      <Button small onclick={() => (kick += 1)} data-kick>Play a note</Button>
    </div>
    <div class="row">
      <div class="one">
        <Block
          ink="violet"
          label="Gesture demo"
          cell="demo"
          gesture={{
            onTap: log('tap'),
            onHold: log('hold'),
            onFlickUp: log('flick up'),
            onMenu: log('menu'),
            onDragStart: log('drag'),
            onDragEnd: log('drop'),
          }}
        />
      </div>
      <span class="t-data" data-gesture-log>Last gesture: {gestureLog}</span>
    </div>
  </section>

  <section>
    <h2 class="t-data">Step grid</h2>
    <div class="narrow">
      <StepGrid
        label="Example beat"
        rows={ROWS}
        ink="cobalt"
        from={0}
        to={8}
        stepsPerBeat={4}
        now={2}
        isOn={(r, s) => !!pattern[r + ':' + s]}
        isGuide={(r, s) => r === 'hat' && s % 2 === 0}
        ontoggle={(r, s, on) => (pattern = { ...pattern, [r + ':' + s]: on })}
      />
    </div>
  </section>

  <section>
    <h2 class="t-data">Floating panels</h2>
    <p class="t-mute">Only one is ever open. Press outside, Esc or Done to close. “Go deeper” swaps the content and shows a back arrow.</p>
    <div class="row">
      <Button bind:el={first} data-open="first" onclick={() => panels.toggle({ id: 'first', title: 'First panel', component: GalleryPanel, props: { name: 'first' }, anchor: first })}>
        Open first
      </Button>
      <Button bind:el={second} data-open="second" onclick={() => panels.toggle({ id: 'second', title: 'Second panel', component: GalleryPanel, props: { name: 'second' }, anchor: second, size: 'menu' })}>
        Open second
      </Button>
      <Button data-toast onclick={() => messages.show('Something happened', { action: { label: 'Undo', run: log('undo pressed') } })}>Show a message</Button>
      <span class="hinted t-data" use:tip={'A hover hint'}>Hover me (desktop)</span>
    </div>
  </section>

  <section>
    <h2 class="t-data">Menu rows and icons</h2>
    <div class="menu">
      <MenuItem icon="idea" detail="R">New idea</MenuItem>
      <MenuItem ink="rose" checked>Chosen row</MenuItem>
      <MenuItem more detail="16 steps">Goes deeper</MenuItem>
      <MenuItem icon="trash" danger>Remove</MenuItem>
    </div>
    <div class="row icons">
      {#each ICONS as name (name)}<span title={name}><Icon {name} /></span>{/each}
    </div>
  </section>
</div>

<style>
  .page {
    max-width: 880px;
    margin: 0 auto;
    padding: 20px 16px 120px;
    display: flex;
    flex-direction: column;
    gap: 26px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  h1 { font-size: 28px; margin-right: auto; }
  a { color: inherit; font-weight: 700; }
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  h2 { color: var(--mute); }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .narrow { max-width: 380px; }
  .blocks {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    grid-auto-rows: 52px;
    gap: 6px;
    max-width: 600px;
  }
  .one { width: 96px; height: 52px; display: grid; }
  .menu {
    max-width: 280px;
    padding: 6px;
    border: 1.5px solid var(--edge);
    border-radius: var(--r-panel);
    background: var(--card);
  }
  .icons { gap: 14px; }
  .knobs { gap: 24px; padding-top: 22px; }
  .hinted {
    padding: 6px 8px;
    border: 1.5px dashed var(--edge);
    border-radius: 8px;
  }
  p { font-size: 13px; max-width: 60ch; }
</style>
