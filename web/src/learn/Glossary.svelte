<!-- Every word the lessons link to, A to Z. -->
<script lang="ts">
  import { GLOSSARY } from './course';
  const words = Object.keys(GLOSSARY).sort((a, b) => a.localeCompare(b));
</script>

<section class="glossary" data-learn-glossary>
  <h1>Glossary</h1>
  <p class="lp">The words the lessons use. A dotted word in a lesson opens its line.</p>
  <dl>
    {#each words as w (w)}<div><dt>{w.charAt(0).toUpperCase() + w.slice(1)}</dt><dd>{GLOSSARY[w]}</dd></div>{/each}
  </dl>
</section>

<style>
  .glossary { display: flex; flex-direction: column; gap: 12px; padding: 16px 0 32px; max-width: 720px; }
  h1 { margin: 0; font-size: 26px; font-weight: 700; }
  .lp { margin: 0; color: var(--mute); font-size: 15px; line-height: 1.5; }
  dl { margin: 0; display: flex; flex-direction: column; border-top: 1px solid var(--edge); }
  dl div { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--edge); font-size: 14px; line-height: 1.45; }
  dt { font-weight: 700; }
  dd { margin: 0; color: var(--mute); }
</style>
