<!--
  A row of effect chips with "+ Effect" (design board: the selected block, the notes,
  "Effects on this instrument", "Song effects"). A chip opens its effect.
-->
<script lang="ts">
  import { effect as effectDef } from '../../core/audio/effects/registry';
  import type { FxTarget } from '../../core/song/effects';
  import type { EffectUse } from '../../core/song/types';
  import Chip from '../../kit/Chip.svelte';
  import FxMark from '../../kit/FxMark.svelte';
  import { songStore } from '../../state/song.svelte';
  import { openEffect, openEffectPicker } from './open';
  import { chipText } from './text';

  interface Props {
    /** `where` says where this one sits even when the row does not ("MUFFLE · BARS 3–8"). */
    chips: { use: EffectUse; target: FxTarget; where?: boolean }[];
    /** The "+" chips: what they say and where the new effect goes. */
    adds: { label: string; target: FxTarget }[];
    /** Say where each effect sits ("· STEP 4"). */
    withWhere?: boolean;
    /** The step in view, if any. */
    step?: number;
    /** The bar of the block in view, if any. */
    bar?: number;
    label: string;
    /** One line that scrolls sideways (the phone's row under the song), instead of wrapping. */
    scroll?: boolean;
  }
  let { chips, adds, withWhere = true, step = -1, bar = -1, label, scroll = false }: Props = $props();
</script>

<div class="fxrow" class:scroll role="group" aria-label={label} data-effect-chips>
  {#each chips as c (c.use.id)}
    {@const def = effectDef(c.use.type)}
    <Chip
      data-effect-chip={c.use.type}
      data-help="{def?.help ?? ''} Press to change it, move it, copy it to other instruments or take it off."
      data-help-title={def?.label}
      onclick={(e) => openEffect(c.use.id, { anchor: e.currentTarget, step, bar })}
    ><FxMark type={c.use.type} mark={effectDef(c.use.type)} />{chipText(songStore.song, c.use, c.target, c.where ?? withWhere)}</Chip>
  {/each}
  {#each adds as a (a.label)}
    <Chip
      dashed
      data-add-effect={a.target.level}
      data-help="Adds an effect here: an echo, grit, warmth, a muffle, or a change to how the notes are played."
      data-help-title="Add an effect"
      onclick={(e) => openEffectPicker(a.target, { anchor: e.currentTarget, step, bar })}
    >+ {a.label}</Chip>
  {/each}
</div>

<style>
  .fxrow { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .fxrow.scroll { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: -2px; padding: 2px; }
  .fxrow.scroll :global(.chip) { flex: none; }
</style>
