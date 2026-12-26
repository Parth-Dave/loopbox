<!-- A number that rolls to its new value (docs/redesign/10, E7): the old one slides up and away, the new one comes up from below. -->
<script lang="ts">
  import { ms, settle, T } from './motion';

  let { value }: { value: string | number } = $props();
  let up = $state(true);
  let last: string | number | null = null;
  $effect.pre(() => {
    const v = value;
    if (last !== null && typeof v === 'number' && typeof last === 'number') up = v > last;
    last = v;
  });

  function roll(_node: Element, { into }: { into: boolean }) {
    const from = (into ? 1 : -1) * (up ? 1 : -1);
    return { duration: ms(into ? T.quick : T.press), easing: settle, css: (t: number) => `opacity:${t}; transform: translateY(${(1 - t) * from * 0.6}em)` };
  }
</script>

<span class="roll">{#key value}<span class="v" in:roll={{ into: true }} out:roll={{ into: false }}>{value}</span>{/key}</span>

<style>
  .roll { display: inline-grid; overflow: hidden; vertical-align: bottom; }
  .v { grid-area: 1 / 1; font-variant-numeric: tabular-nums; }
</style>
