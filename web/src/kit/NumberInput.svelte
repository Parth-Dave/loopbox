<script lang="ts">
  let { label, value, oninput, min = 0, max = 64 }: {
    label: string; value: string; oninput(value: string): void; min?: number; max?: number;
  } = $props();
</script>
<label><span>{label}</span><input type="number" inputmode="numeric" {min} {max} step="1" {value} placeholder="Your count" oninput={(event) => oninput(event.currentTarget.value)} /></label>
<style>
  label { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  span { font: 600 13px/1.4 var(--font-ui); }
  input { width: 100%; max-width: 180px; min-height: 40px; border: 1.5px solid var(--edge); border-radius: var(--r-block); padding: 8px 10px; background: var(--card); color: var(--ink); font: 14px var(--font-ui); }
  input::placeholder { color: var(--mute); }
</style>
