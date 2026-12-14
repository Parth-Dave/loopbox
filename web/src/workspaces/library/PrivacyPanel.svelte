<script lang="ts">
  const PARTS: [string, string][] = [
    ['Your songs', 'Songs and lesson progress stay in this browser. Download a song file before clearing site data.'],
    ['Sharing', 'A share link contains a copy of your song. Anyone with the link can open it and make their own changes.'],
    ['Sound', 'Your browser plays the instruments and creates the WAV file on this device.'],
  ];
</script>

<div class="privacy" data-privacy-panel>
  {#each PARTS as [title, words] (title)}
    <section>
      <b>{title}</b>
      <p>{words}</p>
    </section>
  {/each}
</div>

<style>
  .privacy { display: flex; flex-direction: column; gap: var(--s-4); max-width: 400px; padding-bottom: var(--s-2); }
  b { display: block; font-size: 15px; margin-bottom: 4px; }
  p { margin: 0; font-size: 14px; line-height: 1.45; }
</style>
