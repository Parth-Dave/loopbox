<!--
  Kit Mute and Solo buttons for one instrument, as the Studio's mixer draws them. Learn's
  "take a track apart" pages use them beside the song lane.
-->
<script lang="ts">
  interface Props {
    name: string;
    mute: boolean;
    solo: boolean;
    onmute: () => void;
    onsolo: () => void;
  }
  let { name, mute, solo, onmute, onsolo }: Props = $props();
</script>

<div class="ms">
  <button
    type="button"
    class:act={mute}
    aria-label="Mute {name}"
    aria-pressed={mute}
    data-mute={name}
    data-help="Mute {name}: silences this instrument until you press it again."
    data-help-title="Mute {name}"
    onclick={onmute}
  >M</button>
  <button
    type="button"
    class:act={solo}
    aria-label="Solo {name}"
    aria-pressed={solo}
    data-solo={name}
    data-help="Solo: plays only this instrument (and any others set to solo), so you can hear it on its own."
    data-help-title="Solo {name}"
    onclick={onsolo}
  >S</button>
</div>

<style>
  .ms { display: flex; gap: 5px; flex: none; }
  .ms button {
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1.5px solid var(--edge);
    border-radius: 8px;
    background: var(--card);
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    box-shadow: var(--depth-ledge);
    touch-action: manipulation;
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
  }
  .ms button:active { transform: translateY(var(--ledge)); box-shadow: none; }
  .ms button.act { background: var(--ink); color: var(--paper); border-color: var(--ink); }
</style>
