<!--
  Download (docs/redesign/07, "Download as audio"; FLOW-32): the whole song or some bars as a
  stereo WAV, with its name, length and size first; then the steps while it works. The panel can
  be closed while it works: a message says when the file is saved.
-->
<script lang="ts">
  import { renderBytes, renderSeconds } from '../../core/audio/render';
  import { fileName } from '../../core/song/file';
  import Button from '../../kit/Button.svelte';
  import Icon from '../../kit/Icon.svelte';
  import Segmented from '../../kit/Segmented.svelte';
  import { download } from '../../state/download.svelte';
  import { songStore } from '../../state/song.svelte';

  const song = $derived(songStore.song);
  let some = $state(false);
  let fromText = $state('1');
  let toText = $state(String(songStore.song.length));

  const clamp = (t: string, d: number): number => Math.max(1, Math.min(song.length, Math.round(Number(t)) || d));
  const range = $derived.by(() => {
    if (!some) return { from: 0, to: song.length - 1 };
    const a = clamp(fromText, 1);
    const b = clamp(toText, song.length);
    return { from: Math.min(a, b) - 1, to: Math.max(a, b) - 1 };
  });
  const seconds = $derived(renderSeconds(song, range));
  const time = $derived(`${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`);
  const mb = $derived(renderBytes(song, range) / 1_000_000);
  const size = $derived(mb < 1 ? `${Math.max(0.1, Math.round(mb * 10) / 10)} MB` : `${mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb)} MB`);
  const name = $derived(fileName(song, '.wav'));

  const STEPS = [
    { id: 'ready', words: 'Getting the instruments ready' },
    { id: 'playing', words: 'Playing the song into a file' },
    { id: 'writing', words: 'Writing the WAV' },
    { id: 'saving', words: 'Saving to your device' },
  ] as const;
  const at = $derived(STEPS.findIndex((s) => s.id === download.step));
  const share = $derived(download.bars ? download.bar / download.bars : 0);
  const fill = $derived(at < 0 ? 0 : at === 0 ? 0.04 : at === 1 ? 0.06 + share * 0.8 : at === 2 ? 0.9 : 0.97);

  $effect(() => {
    if (download.step === 'done' || download.step === 'failed') {
      const t = setTimeout(() => download.reset(), 2500);
      return () => clearTimeout(t);
    }
  });
</script>

<div class="dl" data-download-panel data-download-step={download.step}>
  {#if download.busy}
    <div class="head">
      <span class="t-sub">{name}</span>
      <button type="button" class="cancel" data-download-cancel data-help="Stops making the file. Nothing is saved." data-help-title="Cancel" onclick={() => download.cancel()}>Cancel</button>
    </div>
    <div class="meter" role="progressbar" aria-label="Download progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(fill * 100)}><i style:width="{fill * 100}%"></i></div>
    <ol class="steps">
      {#each STEPS as s, i (s.id)}
        <li class:done={i < at} class:now={i === at}>
          <span class="dot">{#if i < at}<Icon name="check" size={12} />{/if}</span>
          <span class="w">{s.words}</span>
          {#if s.id === 'playing' && i === at}<small class="t-data">bar {Math.max(1, Math.min(download.bars, download.bar + 1))} of {download.bars}</small>{/if}
        </li>
      {/each}
    </ol>
    <p class="note">You can keep using Loopbox while this works.</p>
  {:else}
    <Segmented
      label="Which bars"
      options={[
        { value: 'whole', label: 'Whole song' },
        { value: 'some', label: 'Some bars' },
      ]}
      value={some ? 'some' : 'whole'}
      onchange={(v) => (some = v === 'some')}
      help="The whole song once through, or only the bars you choose."
    />
    <div class="range" class:off={!some}>
      <span>Bars</span>
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max={song.length}
        disabled={!some}
        aria-label="First bar"
        data-download-from
        data-help="The first bar in the file."
        data-help-title="From bar"
        value={some ? fromText : '1'}
        oninput={(e) => (fromText = e.currentTarget.value)}
      />
      <span>to</span>
      <input
        type="number"
        inputmode="numeric"
        min="1"
        max={song.length}
        disabled={!some}
        aria-label="Last bar"
        data-download-to
        data-help="The last bar in the file."
        data-help-title="To bar"
        value={some ? toText : String(song.length)}
        oninput={(e) => (toText = e.currentTarget.value)}
      />
    </div>
    <p class="note" data-download-info><b>{name}</b> · {time} · about {size}<br />Stereo WAV, CD quality. Echoes are left to fade out at the end.</p>
    <Button
      variant="primary"
      data-download-start
      data-help="Makes a sound file of the song and saves it to this device. Nothing is uploaded."
      data-help-title="Download"
      onclick={() => void download.start(range)}
    ><Icon name="download" />Download</Button>
  {/if}
</div>

<style>
  .dl { display: flex; flex-direction: column; gap: 12px; min-width: min(340px, 86vw); max-width: 380px; }
  .range { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 14px; }
  .range.off { opacity: 0.45; }
  .range input { width: 52px; min-height: 40px; text-align: center; border: 1.5px solid var(--edge); border-radius: 10px; background: var(--card); color: var(--ink); font: 15px var(--font-mono); }
  .note { margin: 0; font-size: 12px; line-height: 1.5; color: var(--mute); }
  .note b { color: var(--ink); }
  .dl > :global(.btn) { gap: 8px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .cancel { border: 0; background: transparent; color: var(--mute); font: 600 15px var(--font-ui); cursor: pointer; padding: 6px 4px; }
  .cancel:hover { color: var(--ink); }
  .meter { height: 10px; border-radius: 5px; background: var(--cell); overflow: hidden; }
  .meter i { display: block; height: 100%; background: var(--ink); border-radius: 5px; transition: width var(--t-move) var(--ease-settle); }
  .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .steps li { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--mute); }
  .steps li.done { color: var(--ink); }
  .steps li.now { color: var(--ink); font-weight: 700; }
  .dot { width: 20px; height: 20px; border-radius: 50%; border: 1.5px solid var(--edge); display: grid; place-items: center; flex: none; }
  .done .dot { background: var(--t-sage); border-color: var(--t-sage); color: var(--ink); }
  .now .dot { border-color: var(--ink); border-width: 2px; }
  .w { flex: 1; }
  small { color: var(--mute); font-weight: 400; text-transform: none; }
</style>
