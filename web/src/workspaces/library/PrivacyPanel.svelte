<!--
  Where songs are kept, what Loopbox never does, and the analytics cookies answer (docs/redesign/16, L2;
  launch-board.html, frame "privacy"; consent-board.html). Opened from the home page's footer and from More.
-->
<script lang="ts">
  import Segmented from '../../kit/Segmented.svelte';
  import { consent } from '../../platform/consent.svelte';

  const PARTS: [string, string][] = [
    ['Your songs', 'Stay in this browser. Nothing you make is uploaded, unless you add it to feedback. A share link carries the song inside the link itself.'],
    ['About you', 'Nothing that names you: no account, no name, no email.'],
  ];
</script>

<div class="privacy" data-privacy-panel>
  {#each PARTS as [title, words] (title)}
    <section>
      <b>{title}</b>
      <p>{words}</p>
    </section>
  {/each}
  <section data-consent-setting>
    <b>Analytics cookies</b>
    <p>Google Analytics shows us which parts of Loopbox people use. It keeps cookies in this browser.</p>
    <div class="seg">
      <Segmented
        label="Analytics cookies"
        options={[
          { value: 'yes', label: 'On' },
          { value: 'no', label: 'Off' },
        ]}
        value={consent.answer === 'yes' ? 'yes' : 'no'}
        onchange={(v) => consent.set(v === 'yes')}
        help="Turns Google Analytics on or off in this browser. Loopbox works the same either way."
      />
    </div>
  </section>
</div>

<style>
  .privacy { display: flex; flex-direction: column; gap: var(--s-4); max-width: 400px; padding-bottom: var(--s-2); }
  b { display: block; font-size: 15px; margin-bottom: 4px; }
  p { margin: 0; font-size: 14px; line-height: 1.45; }
  .seg { margin-top: var(--s-2); }
</style>
