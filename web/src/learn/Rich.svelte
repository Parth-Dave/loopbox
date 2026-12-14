<!-- One short paragraph of a lesson: **word** is bold, [[term]] opens its glossary entry under the paragraph. -->
<script lang="ts">
  import { glossaryEntry } from './course';
  let { text }: { text: string } = $props();
  type Seg = { t: 'text' | 'b' | 'term'; v: string };
  function parse(s: string): Seg[] {
    const out: Seg[] = [];
    let last = 0;
    for (const m of s.matchAll(/\*\*([^*]+)\*\*|\[\[([^\]]+)\]\]/g)) {
      if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) });
      out.push(m[1] ? { t: 'b', v: m[1] } : { t: 'term', v: m[2]! });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
    return out;
  }
  const segs = $derived(parse(text));
  let open = $state<string | null>(null);
</script>

<p class="lp">{#each segs as s, i (i)}{#if s.t === 'text'}{s.v}{:else if s.t === 'b'}<b>{s.v}</b>{:else}<button type="button" class="term" aria-expanded={open === s.v} data-term={s.v} onclick={() => (open = open === s.v ? null : s.v)}>{s.v}</button>{/if}{/each}</p>
{#if open}
  <p class="def" data-glossary><b>{open.charAt(0).toUpperCase() + open.slice(1)}</b> {glossaryEntry(open)}</p>
{/if}

<style>
  .lp { margin: 0; color: var(--mute); font-size: 15px; line-height: 1.5; }
  .lp b { color: var(--ink); }
  .term {
    font: inherit; font-weight: 700; color: var(--ink); background: none; border: 0; padding: 0; cursor: pointer;
    text-decoration: underline dotted; text-underline-offset: 3px;
  }
  .term[aria-expanded='true'] { text-decoration-style: solid; text-decoration-color: var(--hot); text-decoration-thickness: 3px; }
  .def { margin: 0; padding: 8px 12px; border-left: 3px solid var(--hot); background: var(--card); border-radius: 0 10px 10px 0; font-size: 14px; line-height: 1.45; color: var(--mute); }
  .def b { color: var(--ink); margin-right: 4px; }
</style>
