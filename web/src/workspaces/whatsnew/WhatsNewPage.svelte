<!--
  What's new & Changelog (/whats-new, /changelog, or #whats-new).
  One page with the latest release highlights on top and the dated changelog below.
  Stays light: lazy-loaded by App.svelte and never loads Studio or Strudel on its own.
-->
<script lang="ts">
  import LicenceNote from '../../kit/LicenceNote.svelte';
  import { inApp, route } from '../../kit/route.svelte';
  import { CHANGELOG, LATEST_RELEASE } from '../../core/changelog';
  import { learnOpen, sourceRequestMailto, sourceUrl } from '../../platform/site';
  import { ui } from '../../state/ui.svelte';

  const areas = [...new Set(LATEST_RELEASE.highlights.map((h) => h.area))];

  function back(): void {
    if (history.length > 1 && document.referrer) history.back();
    else route.go('/');
  }
</script>

<div class="wn-page" class:night={ui.night} data-whatsnew-page>
  <header class="wn-top">
    <a class="brand" href="/" use:inApp>LOOPBOX</a>
    <nav class="top-links" aria-label="Page links">
      <a class="nav-link" href="/" use:inApp>Home</a>
      <a class="btn pri" href="/studio" use:inApp data-whatsnew-open-studio>Open Studio</a>
    </nav>
  </header>

  <main class="wn-main">
    <section class="hero">
      <p class="eyebrow">Release notes</p>
      <h1>What's new in Loopbox</h1>
      <p class="lede">{LATEST_RELEASE.summary}</p>
      <div class="hero-meta">
        <span class="date-badge">{LATEST_RELEASE.label}</span>
        <a class="jump" href="#changelog">Jump to full changelog ↓</a>
      </div>
      <div class="actions">
        <a class="btn pri" href="/studio" use:inApp>Make a song in Studio</a>
        {#if learnOpen}<a class="btn" href="/learn" use:inApp>Open Learn</a>{/if}
        <button type="button" class="btn ghost" onclick={back}>Back</button>
      </div>
    </section>

    <section class="whats-new" aria-labelledby="wn-latest-h">
      <div class="sec-head">
        <h2 id="wn-latest-h">Highlights of this update</h2>
        <div class="area-pills" aria-label="Areas covered in this update">
          {#each areas as area (area)}<span class="area-pill">{area}</span>{/each}
        </div>
      </div>
      <div class="cards">
        {#each LATEST_RELEASE.highlights as h (h.title)}
          <article class="card" data-whatsnew-card>
            <span class="area-tag">{h.area}</span>
            <h3>{h.title}</h3>
            <p>{h.detail}</p>
          </article>
        {/each}
      </div>
    </section>

    <section class="changelog" id="changelog" aria-labelledby="wn-log-h" data-changelog-section>
      <h2 id="wn-log-h">Changelog</h2>
      <ol class="releases">
        {#each CHANGELOG as rel (rel.title)}
          <li class="release">
            <div class="rel-head">
              <time class="rel-date" datetime={rel.date}>{rel.label}</time>
              {#if rel.badge}<span class="latest-pill">{rel.badge}</span>{/if}
            </div>
            <h3>{rel.title}</h3>
            <p class="rel-summary">{rel.summary}</p>
            {#if rel.items}
              <ul class="rel-list">
                {#each rel.items as item (item)}<li>{item}</li>{/each}
              </ul>
            {/if}
          </li>
        {/each}
      </ol>
    </section>

    <p class="strudel-note">
      Loopbox runs on <b>Strudel</b>'s pattern engine and sound synthesis (AGPL-3.0-or-later, copyright Strudel contributors).
      Music you make is your own.
    </p>
    <LicenceNote sourceHref={sourceUrl ?? sourceRequestMailto} />
  </main>
</div>

<style>
  .wn-page {
    min-height: 100dvh;
    background: var(--paper, #eeece6);
    color: var(--ink, #2c3352);
    font-family: var(--font-ui, system-ui, -apple-system, 'Segoe UI', sans-serif);
    padding: 16px 16px 40px;
    box-sizing: border-box;
  }
  .wn-page *, .wn-page *::before, .wn-page *::after { box-sizing: border-box; }
  .wn-top, .wn-main { max-width: 880px; margin: 0 auto; }
  .wn-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 26px; }
  .brand { font: 700 19px var(--font-slab, system-ui, sans-serif); letter-spacing: 0.04em; color: var(--ink); text-decoration: none; }
  .top-links { display: flex; align-items: center; gap: 14px; }
  .nav-link { color: var(--ink); font-weight: 700; font-size: 13px; text-decoration: underline; text-decoration-color: var(--hot, #e58aa8); text-decoration-thickness: 2px; text-underline-offset: 3px; }
  .hero { display: flex; flex-direction: column; gap: 12px; margin-bottom: 30px; }
  .eyebrow { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--mute, #62677d); }
  h1 { margin: 0; font: 700 clamp(30px, 5vw, 44px)/1.08 var(--font-slab, system-ui, sans-serif); letter-spacing: -0.01em; }
  .lede { margin: 0; max-width: 68ch; font-size: 16px; line-height: 1.5; color: var(--ink); }
  .hero-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .date-badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: var(--ink); color: var(--paper); font-size: 12px; font-weight: 700; }
  .jump { font-size: 13px; font-weight: 600; color: var(--ink); text-decoration-color: var(--hot, #e58aa8); }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 4px; }
  .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 42px; padding: 9px 16px; border: 2px solid var(--ink); border-radius: 10px; background: var(--card, #f8f7f3); color: var(--ink); font: 700 14px var(--font-ui, sans-serif); text-decoration: none; cursor: pointer; box-shadow: 0 3px 0 var(--ink); }
  .btn.pri { background: var(--ink); color: var(--paper); box-shadow: 0 3px 0 var(--hot, #e58aa8); }
  .btn.ghost { box-shadow: none; background: transparent; }
  .btn:active { transform: translateY(2px); box-shadow: none; }
  .sec-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 14px; margin-bottom: 14px; }
  h2 { margin: 0 0 14px; font: 700 22px var(--font-slab, system-ui, sans-serif); }
  .sec-head h2 { margin: 0; }
  .area-pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .area-pill, .area-tag { display: inline-block; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 999px; background: color-mix(in srgb, var(--t-cobalt, #6278d6) 14%, transparent); color: var(--ink); }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-bottom: 34px; }
  .card { display: flex; flex-direction: column; gap: 9px; padding: 16px; border: 2px solid var(--edge, #cfccc2); border-radius: 14px; background: var(--card, #f8f7f3); box-shadow: 0 4px 0 var(--edge, #cfccc2); }
  .card .area-tag { align-self: flex-start; }
  .card h3 { margin: 0; font: 700 16px/1.3 var(--font-ui, sans-serif); }
  .card p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--ink); }
  .changelog { border-top: 2px solid var(--edge); padding-top: 22px; scroll-margin-top: 16px; }
  .releases { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 18px; }
  .release { padding: 16px 18px; border-left: 4px solid var(--t-cobalt, #6278d6); background: color-mix(in srgb, var(--card, #f8f7f3) 80%, transparent); border-radius: 0 12px 12px 0; }
  .rel-head { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .rel-date { font-size: 12px; font-weight: 700; color: var(--mute, #62677d); }
  .latest-pill { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--hot, #e58aa8); color: #1d2135; }
  .release h3 { margin: 0 0 6px; font: 700 17px/1.3 var(--font-ui, sans-serif); }
  .rel-summary { margin: 0 0 8px; font-size: 13.5px; line-height: 1.45; color: var(--mute, #62677d); }
  .rel-list { margin: 6px 0 0; padding-left: 20px; font-size: 13.5px; line-height: 1.55; display: flex; flex-direction: column; gap: 3px; }
  .strudel-note { margin: 26px 0 14px; font-size: 12.5px; line-height: 1.5; color: var(--mute, #62677d); text-align: center; }
  .strudel-note b { color: var(--ink); }
</style>
