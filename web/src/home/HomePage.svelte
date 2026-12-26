<!--
  The home page at "/" (docs/redesign/home-board.html, directions A and C, chosen 2026-11-16).
  A first visit sees two doors: Studio and Learn, each with a picture of what is behind it.
  A device that already has a song or Learn progress sees "Pick up where you left off": the
  song drawn as its real blocks with Keep going and New, and the next lesson or level.
  Moving to Studio or Learn does not reload the page (H6). On the live site Learn is not open
  yet: its door and the top bar say "Coming soon" (platform/site.ts).
-->
<script lang="ts">
  import { KEYS, SCALES } from '../core/theory';
  import Icon from '../kit/Icon.svelte';
  import LicenceNote from '../kit/LicenceNote.svelte';
  import { input } from '../kit/input.svelte';
  import { inApp } from '../kit/route.svelte';
  import { OUTLINE, routeLessons } from '../learn/course/outline';
  import { begun, doneIn, loadProgress, nextLesson, stateOf } from '../learn/progress';
  import { panels } from '../kit/panels.svelte';
  import { contactEmail, discordUrl, learnOpen, sourceRequestMailto, sourceUrl } from '../platform/site';
  import { songStore } from '../state/song.svelte';
  import { ui } from '../state/ui.svelte';
  import SongPicture from './SongPicture.svelte';
  import PrivacyPanel from '../workspaces/library/PrivacyPanel.svelte';
  import FeedbackPanel from '../workspaces/library/FeedbackPanel.svelte';
  import { openStylePicker } from '../workspaces/song/open-style';

  const song = $derived(songStore.song);
  // The Studio's gestures in this device's words: a finger on a phone or tablet, a mouse on a desktop.
  const studioLine = $derived(
    input.layout === 'desktop'
      ? 'Build a song from blocks. Click a block to change it, drag it to copy.'
      : 'Build a song from blocks. Tap to mute, hold to write notes, drag to copy.',
  );
  // Saved on this device: opened from storage, or written since this visit began.
  const hasSong = $derived(songStore.ready && (songStore.fromSave || songStore.saves > 0) && song.tracks.length > 0);
  const title = $derived(song.title?.trim() || 'Untitled song');
  const SHORT: Record<string, string> = { minor: 'min', major: 'maj', penta: 'penta', dorian: 'dor' };
  const facts = $derived(`${song.bpm} BPM · ${KEYS[song.key]} ${SHORT[song.scale] ?? SCALES[song.scale].label} · ${song.length} ${song.length === 1 ? 'bar' : 'bars'}`);

  // How far Learn has got on this device. Read once: Learn writes it, the home page only shows it.
  const progress = loadProgress();
  const foundations = routeLessons('start');
  const next = nextLesson(progress);
  const place = (id: string): number => foundations.findIndex((l) => l.id === id) + 1;
  const foundationsDone = doneIn(progress, foundations);
  // On the live site Learn is not open yet: its door says "Coming soon" (TASK-011).
  const hasLearn = learnOpen && begun(progress);
  const learnNow = next
    ? { head: place(next.id) ? `Learn · Start here · ${place(next.id)}` : 'Learn · next lesson', what: next.title, go: 'Carry on with the lesson' }
    : { head: 'Learn · every lesson complete', what: 'Practise any lesson', go: 'Open Learn' };
  /** Where each Start here lesson stands: complete, the one up next, or still ahead. The last is the song project. */
  const stops = foundations.map((l, i) => ({
    n: i + 1,
    project: !!l.project,
    s: stateOf(progress, l.id).done ? 'done' : (hasLearn ? next?.id === l.id : i === 0) ? 'now' : 'ahead',
  }));

  const back = $derived(hasSong || hasLearn);

  function newSong(e: MouseEvent): void {
    openStylePicker({ home: true, anchor: e.currentTarget as HTMLElement });
  }
</script>

{#snippet path(big: boolean)}
  <ol class="path" class:big aria-label="{foundationsDone} of {foundations.length} Start here lessons complete">
    {#each stops as st (st.n)}
      <li class="lv {st.s}" class:proj={st.project} aria-label="Lesson {st.n}{st.s === 'done' ? ', complete' : ''}">
        {#if st.s === 'done'}<Icon name="check" size={big ? 14 : 11} />{:else}{st.n}{/if}
      </li>
    {/each}
  </ol>
{/snippet}

<div class="home">
  <header class="top">
    <a class="wm t-slab" href="/" use:inApp aria-label="Loopbox home">LOOPBOX</a>
    <span class="sp"></span>
    <nav class="nav" aria-label="Site">
      <a href="/studio" use:inApp data-help="Make songs from blocks." data-help-title="Studio">Studio</a>
      {#if learnOpen}
        <a href="/learn" use:inApp data-help="Short lessons on rhythm, notes, chords and songs." data-help-title="Learn">Learn</a>
      {:else}
        <span class="soon-nav" data-learn-soon data-help="Short lessons on rhythm, notes, chords and songs. Coming soon." data-help-title="Learn">Learn <small>soon</small></span>
      {/if}
    </nav>
    <button
      type="button"
      class="night"
      aria-label="Night mode"
      aria-pressed={ui.night}
      data-help="Switches between day paper and night paper. The Studio and Learn follow it."
      data-help-title="Night mode"
      onclick={() => ui.toggleNight()}
    ><Icon name="moon" size={17} /></button>
  </header>

  {#if songStore.ready}
    <main class="body" class:back data-home={back ? 'back' : 'first'}>
      {#if back}
        <div class="hero row">
          <div class="words">
            <span class="t-data hello">Welcome back</span>
            <h1 class="hl t-slab">Pick up where you left off.</h1>
          </div>
          {#if hasSong}
            <button type="button" class="btn wide-only" data-home-new data-help="Start with one drum bar or choose a style." data-help-title="New song" onclick={newSong}><Icon name="plus" size={16} />New song</button>
          {/if}
        </div>
      {:else}
        <div class="hero">
          <h1 class="hl t-slab">Make a beat. <em>Learn</em> why it works.</h1>
          <p class="sub">{learnOpen ? 'A small music studio in your browser, and short lessons on how music works.' : 'A small music studio in your browser. Short lessons on how music works are coming soon.'}</p>
        </div>
      {/if}

      <div class="doors">
        {#if hasSong}
          <section class="card song" style:--c="var(--t-cobalt)" aria-label="Your song" data-home-song>
            <div class="band">
              <Icon name="song" size={22} />
              <div class="t">
                <b>{title}<span class="tick"><Icon name="check" size={9} /></span></b>
                <span class="t-data">{facts}</span>
              </div>
            </div>
            <div class="in">
              <div class="picwrap mine"><SongPicture {song} /></div>
              <div class="acts">
                <a class="btn pri" href="/studio" use:inApp data-home-keep data-help="Opens this song in the Studio, just as you left it." data-help-title="Keep going">Keep going<span class="wide-only">in Studio</span><Icon name="arrow" size={16} /></a>
                <button type="button" class="btn phone-only" data-home-new data-help="Start with one drum bar or choose a style." data-help-title="New song" onclick={newSong}><Icon name="plus" size={16} />New</button>
              </div>
            </div>
          </section>
        {:else}
          <section class="card door" style:--c="var(--t-cobalt)" aria-label="Studio" data-home-studio>
            <div class="pic"><SongPicture /></div>
            <div class="in">
              <h2><Icon name="blocks" size={20} />Studio</h2>
              <p>{studioLine}</p>
              <a class="btn pri" href="/studio" use:inApp data-help="Opens the Studio, where you make songs from blocks." data-help-title="Open Studio">Open Studio<Icon name="arrow" size={16} /></a>
            </div>
          </section>
        {/if}

        {#if hasLearn}
          <section class="card learn" style:--c="var(--t-sage)" aria-label="Learn" data-home-learn>
            <div class="band">
              <Icon name="learn" size={22} />
              <div class="t">
                <b>{learnNow.head}</b>
                <span class="t-data">{learnNow.what}</span>
              </div>
            </div>
            <div class="in">
              {@render path(false)}
              <p class="note">{foundationsDone} of {foundations.length} Start here lessons complete.</p>
              <a class="btn" href="/learn" use:inApp data-help="Opens Learn where you stopped." data-help-title="Carry on">{learnNow.go}<Icon name="arrow" size={16} /></a>
            </div>
          </section>
        {:else}
          <section class="card door" class:closed={!learnOpen} style:--c="var(--t-sage)" aria-label="Learn" data-home-learn>
            <div class="pic learnpic">
              {@render path(true)}
              <span class="t-data">{OUTLINE.length} lessons · start with a beat</span>
            </div>
            <div class="in">
              <h2><Icon name="learn" size={20} />Learn{#if !learnOpen}<span class="soon-tag">Coming soon</span>{/if}</h2>
              <p>Short lessons on rhythm, tunes, chords and songs. Start with a beat; eleven lessons later you have a short song of your own.</p>
              <div class="phone-only">{@render path(false)}</div>
              {#if learnOpen}
                <a class="btn" href="/learn" use:inApp data-help="Opens the first lesson. Your progress is saved on this device." data-help-title="Start learning">Start learning<Icon name="arrow" size={16} /></a>
              {:else}
                <p class="soon-line" data-learn-soon>Opening soon, right here.</p>
              {/if}
            </div>
          </section>
        {/if}
      </div>

      <footer class="foot">
        <span>Nothing to install</span><i></i><span>Songs stay on this device</span>
        <span class="links"><i></i><button
          type="button"
          class="link"
          data-privacy
          data-help="Where your songs are kept, and what Loopbox never does."
          data-help-title="Privacy"
          onclick={(e) => panels.open({ id: 'privacy', title: 'Privacy', component: PrivacyPanel, anchor: e.currentTarget })}
        >Privacy</button><i></i><button
          type="button"
          class="link"
          data-feedback
          data-help="Tell us what went wrong, or what you'd like Loopbox to do."
          data-help-title="Send feedback"
          onclick={(e) => panels.open({ id: 'feedback', title: 'Send feedback', component: FeedbackPanel, props: { page: 'home' }, anchor: e.currentTarget })}
        >Send feedback</button><i></i><a
          class="link"
          href={discordUrl}
          target="_blank"
          rel="noopener"
          data-discord
          data-help="Talk with other people making songs on Loopbox. Opens Discord in a new tab."
          data-help-title="Discord"
        >Join us on Discord</a><i></i><a
          class="link"
          href="/whats-new"
          use:inApp
          data-whats-new
          data-help="See what changed recently in Loopbox and the full changelog."
          data-help-title="What's new"
        >What's new</a><i></i><a
          class="link"
          href="mailto:{contactEmail}"
          data-contact
          data-help="Write to {contactEmail}. Opens your email app."
          data-help-title="Contact us"
        >Contact us</a></span>
      </footer>
      <LicenceNote sourceHref={sourceUrl ?? sourceRequestMailto} />
    </main>
  {/if}
</div>

<style>
  .home {
    min-height: 100dvh;
    max-width: 1280px;
    margin: 0 auto;
    /* --consent-room: the analytics cookies question's space, so the footer stays above it (shell/ConsentCard). */
    padding: 14px 16px calc(16px + var(--consent-room, 0px));
    display: flex;
    flex-direction: column;
    gap: 14px;
    color: var(--ink);
  }
  .top { display: flex; align-items: center; gap: 10px; }
  .sp { flex: 1; }
  .wm { font-size: 22px; letter-spacing: 0.02em; text-shadow: 2px 2px 0 var(--hot); color: var(--ink); text-decoration: none; }
  .nav { display: none; gap: 4px; }
  .nav a { font-weight: 700; font-size: var(--fs-button); padding: 10px 12px; border-radius: 9px; color: var(--ink); text-decoration: none; }
  .nav a:hover { background: var(--cell); }
  .soon-nav { font-weight: 700; font-size: var(--fs-button); padding: 10px 12px; color: var(--mute); }
  .soon-nav small, .soon-tag { font: 700 10px var(--font-mono); letter-spacing: 0.06em; text-transform: uppercase; }
  .soon-tag { margin-left: 4px; padding: 2px 6px; border-radius: 5px; background: var(--cell); color: var(--mute); }
  .closed .path { opacity: 0.45; }
  .door .soon-line { margin: 0; color: var(--mute); font-weight: 600; font-size: 14px; }
  .night {
    width: 44px; height: 44px; border-radius: 50%;
    border: 1.5px solid var(--edge); background: transparent; color: var(--ink);
    display: inline-flex; align-items: center; justify-content: center;
    transition: background var(--t-quick) var(--ease-settle);
  }
  .night[aria-pressed='true'] { background: var(--cell); }

  .body { flex: 1; display: flex; flex-direction: column; gap: 12px; animation: rise var(--t-move) var(--ease-settle); }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } }
  .hero { display: flex; flex-direction: column; gap: 10px; }
  .hero.row { flex-direction: row; align-items: flex-end; justify-content: space-between; gap: 16px; }
  .words { display: flex; flex-direction: column; gap: 4px; }
  .hello { color: var(--mute); }
  .hl { margin: 0; font-size: 34px; line-height: 1.02; letter-spacing: 0.01em; }
  .back .hl { font-size: 30px; }
  .hl em { font-style: normal; text-shadow: 3px 3px 0 var(--hot); }
  .sub { margin: 0; color: var(--mute); font-size: 15px; line-height: 1.45; }

  .doors { display: flex; flex-direction: column; gap: 14px; }
  .card {
    border: 1.5px solid var(--edge);
    border-top: 6px solid var(--c);
    border-radius: 18px;
    background: var(--card);
    box-shadow: 0 4px 0 var(--edge);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .pic { background: color-mix(in srgb, var(--c) 16%, var(--paper)); padding: 12px 14px; --pic-h: 30px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; }
  .learnpic .t-data { color: var(--ink); }
  .learnpic { display: none; }
  .in { padding: 12px 16px 14px; display: flex; flex-direction: column; gap: 9px; }
  .door h2 { margin: 0; font-size: 20px; display: flex; align-items: center; gap: 8px; }
  .door h2 :global(svg) { color: var(--c); }
  .door p, .note { margin: 0; color: var(--mute); font-size: 14px; line-height: 1.4; }
  .band { display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: color-mix(in srgb, var(--c) 16%, var(--card)); }
  .band > :global(svg) { color: var(--c); flex: none; }
  .band .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .band b { font-size: 19px; display: flex; align-items: center; gap: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .band :global([data-stamp]) { font-size: 10px; padding: 2px 6px 1px; letter-spacing: 0.08em; }
  .band .t-data { color: var(--mute); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tick { width: 14px; height: 14px; border-radius: 50%; background: var(--t-sage); color: #1D2135; display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .mine { --pic-h: 30px; --pic-gap: 3px; }
  .acts { display: flex; gap: 10px; }
  .acts .pri { flex: 1; }

  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    min-height: 48px; padding: 12px 16px;
    border: 1.5px solid var(--edge); border-radius: 11px;
    background: var(--card); color: var(--ink);
    box-shadow: 0 var(--ledge) 0 var(--edge);
    font: 700 15px var(--font-ui); text-decoration: none; white-space: nowrap; cursor: pointer;
    transition: transform var(--t-press) var(--ease-settle), box-shadow var(--t-press) var(--ease-settle);
  }
  .btn.pri { background: var(--ink); border-color: var(--ink); color: var(--paper); box-shadow: 0 var(--ledge) 0 var(--hot); }
  .btn:active { transform: translateY(var(--ledge)); box-shadow: none; }
  .wide-only { display: none; }

  .path { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; --d: 22px; --gap: 6px; }
  .path.big { --d: 22px; --gap: 6px; }
  .lv {
    width: var(--d); height: var(--d); flex: none; border-radius: 50%;
    border: 1.5px solid var(--edge); background: var(--card); color: var(--ink);
    display: flex; align-items: center; justify-content: center;
    font: 400 calc(var(--d) * 0.45) var(--font-slab);
  }
  .lv.proj { border-radius: 7px; }
  .lv + .lv { margin-left: var(--gap); position: relative; }
  .lv + .lv::before { content: ''; position: absolute; right: 100%; width: calc(var(--gap) + 2px); height: 3px; background: var(--edge); }
  .lv.done + .lv::before { background: var(--t-sage); }
  .lv.done { background: var(--t-sage); border-color: var(--t-sage); color: #1D2135; }
  .lv.now { background: var(--ink); border-color: var(--ink); color: var(--paper); box-shadow: 0 0 0 4px color-mix(in srgb, var(--hot) 55%, transparent); }

  .foot { margin-top: auto; display: flex; gap: 14px; align-items: center; justify-content: center; flex-wrap: wrap; color: var(--mute); font-size: 12px; border-top: 2px solid var(--edge); padding-top: 10px; }
  .foot i { width: 4px; height: 4px; border-radius: 50%; background: var(--edge); }
  .foot .links { display: contents; }
  .foot .link { border: 0; background: none; padding: 0; font: 600 12px var(--font-ui); color: var(--ink); text-decoration: underline; text-decoration-color: var(--hot); text-decoration-thickness: 2px; text-underline-offset: 3px; cursor: pointer; }
  /* A phone: the links get a line of their own. */
  @media (max-width: 599px) {
    .foot .links { display: flex; flex-basis: 100%; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px 14px; }
    .foot .links > i:first-child { display: none; }
  }

  @media (min-width: 900px) {
    .home { padding: 18px 32px calc(20px + var(--consent-room, 0px)); gap: 26px; }
    .wm { font-size: 24px; }
    .nav { display: flex; }
    .body { gap: 30px; }
    .hero:not(.row) { align-items: center; text-align: center; padding-top: 10px; }
    .hl { font-size: 58px; }
    .back .hl { font-size: 46px; }
    .sub { font-size: 18px; max-width: 46ch; }
    .doors { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; padding: 0 40px; }
    .back .doors { grid-template-columns: 1.35fr 1fr; padding: 0 8px; align-items: start; }
    .pic { height: 218px; --pic-h: 40px; padding: 20px 40px; }
    .path.big { --d: 34px; --gap: 10px; }
    .path { --d: 30px; --gap: 8px; }
    .in { padding: 20px 24px 24px; gap: 12px; }
    .door h2 { font-size: 26px; }
    .door p, .note { font-size: 16px; }
    .band { padding: 18px 22px; }
    .band b { font-size: 24px; }
    .mine { --pic-h: 54px; --pic-gap: 6px; }
    .in .btn { align-self: flex-start; }
    .acts .pri { flex: none; }
    .wide-only { display: inline-flex; }
    .learnpic { display: flex; }
    .band :global([data-stamp]) { font-size: 12px; padding: 3px 8px 2px; }
    .phone-only { display: none; }
  }
  @media (prefers-reduced-motion: reduce) { .body { animation: none; } }
</style>
