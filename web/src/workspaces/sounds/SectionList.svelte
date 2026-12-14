<!--
  The stages of a sound, in the order the sound is made: one row each, with a live
  miniature of that stage and a summary in words. A row opens its section page.
-->
<script lang="ts" module>
  import type { InstrumentDef, SoundSection, SoundSettings } from '../../core/audio/instruments/types';
  import type { PictureKind } from './pictures/Picture.svelte';

  /** Which picture stands for a section. */
  export function pictureOf(section: SoundSection, sound: SoundSettings): PictureKind {
    if (section.drum) return 'hit';
    if (section.id === 'wave') return sound.wave === 'bell' ? 'cycle' : 'bars';
    if (section.id === 'kit') return 'tone';
    return section.id as PictureKind;
  }
</script>

<script lang="ts">
  import Picture from './pictures/Picture.svelte';
  import { summary } from './edit';

  interface Props {
    def: InstrumentDef;
    sound: SoundSettings;
    /** The sections to list; default: all of them. A drum instrument lists only the drums it shows. */
    sections?: SoundSection[];
    /** The section on show beside the list (desktop), if any. */
    chosen?: string | null;
    onopen(id: string): void;
  }
  let { def, sections, sound, chosen = null, onopen }: Props = $props();
</script>

<div class="list" role="group" aria-label="Parts of the sound">
  {#each sections ?? def.sections as s (s.id)}
    {@const said = summary(def, sound, s)}
    <button
      type="button"
      class="li"
      class:on={chosen === s.id}
      aria-current={chosen === s.id ? 'true' : undefined}
      aria-label="{s.label}: {said}"
      data-section={s.id}
      data-help="{s.about}. Opens this part of the sound with its picture and every setting."
      data-help-title={s.label}
      onclick={() => onopen(s.id)}
    >
      <span class="mini"><Picture kind={pictureOf(s, sound)} {def} {sound} slots={12} drum={s.drum} width={44} height={26} ink={def.ink} /></span>
      <span class="txt"><b>{s.label}</b><small>{said}</small></span>
      <span class="chev" aria-hidden="true">›</span>
    </button>
  {/each}
</div>

<style>
  .list { display: flex; flex-direction: column; border-top: 1px solid var(--edge); }
  .li {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 10px;
    gap: 10px;
    align-items: center;
    padding: 8px 2px;
    border: 0;
    border-bottom: 1px solid var(--edge);
    background: transparent;
    color: var(--ink);
    text-align: left;
    font: inherit;
    min-height: 44px;
    cursor: pointer;
  }
  .li:hover { background: color-mix(in srgb, var(--cell) 60%, transparent); }
  .li.on { background: var(--cell); border-radius: 8px; border-bottom-color: transparent; padding-left: 6px; padding-right: 6px; }
  .li:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; border-radius: 8px; }
  .mini { width: 44px; height: 26px; border-radius: 6px; overflow: hidden; display: block; }
  .mini :global(svg) { border-radius: 6px; }
  .txt { min-width: 0; }
  .txt b { display: block; font-size: 13px; }
  .txt small { display: block; font-size: 11px; color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chev { color: var(--mute); font-weight: 700; }
</style>
