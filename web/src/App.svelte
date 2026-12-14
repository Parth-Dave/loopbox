<!--
  The app: the home page at "/", the Studio at "/studio" (the phone or desktop shell), Learn at
  "/learn", and the floating layers, mounted once for all of them.
  Two extra pages for the people building it: #gallery (every kit piece) and
  #soundcheck (hear each instrument). An address ending in #s=… is a shared song: it opens in
  the Studio as a visitor song.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import PanelHost from './kit/PanelHost.svelte';
  import MessageBar from './kit/MessageBar.svelte';
  import TooltipHost from './kit/TooltipHost.svelte';
  import { input } from './kit/input.svelte';
  import { route } from './kit/route.svelte';
  import { panels } from './kit/panels.svelte';
  import Startup from './shell/Startup.svelte';
  import HomePage from './home/HomePage.svelte';
  import { learnOpen } from './platform/site';
  import { songStore } from './state/song.svelte';
  import { ui } from './state/ui.svelte';
  import { readShare } from './core/song/share';
  import { openRead } from './workspaces/library/open';

  // A shared link to the home page opens in the Studio, on load and when the address changes.
  function sharedToStudio(): void {
    if (location.pathname !== '/' || !location.hash.startsWith('#s=')) return;
    history.replaceState(history.state, '', '/studio' + location.hash);
    route.path = '/studio';
  }
  if (typeof location !== 'undefined') sharedToStudio();
  $effect.pre(() => {
    if (route.path === '/' && route.hash.startsWith('#s=')) untrack(sharedToStudio);
  });

  const isLearnRoute = $derived(learnOpen && (route.path === '/learn' || route.hash === '#learn'));
  const page = $derived(
    isLearnRoute ? 'learn' : route.hash === '#gallery' ? 'gallery' : route.hash === '#soundcheck' ? 'soundcheck' : route.path === '/studio' ? 'app' : 'home',
  );
  const TITLES: Record<string, string> = { home: 'Loopbox', learn: 'Learn · Loopbox' };
  $effect(() => {
    if (page === 'app') document.title = `${songStore.song.title?.trim() || 'Studio'} · Loopbox`;
    else if (TITLES[page]) document.title = TITLES[page];
  });

  // Open a shared song once the songs of this browser are read, and again if the address changes to another one.
  let openedHash = '';
  $effect(() => {
    const hash = route.hash;
    if (page !== 'app' || !songStore.ready || !hash.startsWith('#s=') || hash === openedHash) return;
    openedHash = hash;
    untrack(() => openRead(readShare(location.href), 'link'));
  });
  let loading = false;

  // The Studio's code (shells, Tone.js) loads on its own, so the home page paints without it (L13).
  // The home page fetches it once it is up, so Open Studio is quick; Startup shows until it is in.
  type StudioCode = typeof import('./shell/studio');
  let studio = $state<StudioCode | null>(null);
  let studioLoad: Promise<unknown> | null = null;
  function loadStudio(): void {
    studioLoad ??= import('./shell/studio').then(
      (m) => (studio = m),
      () => {
        // A new version replaced the files this page was opened with: load the page again.
        studioLoad = null;
        if (navigator.onLine) location.reload();
      },
    );
  }
  $effect(() => {
    if (page === 'app') {
      untrack(loadStudio);
      return;
    }
    if (page !== 'home') return;
    const t = setTimeout(loadStudio, 1500);
    return () => clearTimeout(t);
  });

  onMount(() => {
    const stopWatching = input.watch();
    const stopTheme = ui.watchTheme();
    const stopRoute = route.watch(() => panels.close());
    return () => {
      stopWatching();
      stopTheme();
      stopRoute();
    };
  });

  // The song opens the first time the Studio or the home page is shown (home draws it); Learn on its own never touches it.
  $effect(() => {
    if ((page !== 'app' && page !== 'home') || songStore.ready || loading) return;
    loading = true;
    void songStore.load();
  });
  // Moving between Studio and Learn closes what was open.
  $effect(() => {
    void page;
    untrack(() => panels.close());
  });

  // Shortcuts belong to the song screen only.
  $effect(() => {
    if (page === 'app' && studio) return studio.shortcuts();
  });

  /** Room to leave under a toast so it never covers the play row or the tabs. */
  const toastBottom = $derived(
    page !== 'app' ? 20 : input.layout === 'desktop' ? (ui.mixer ? 200 : 44) : input.sideways ? 62 : ui.dockH + 10,
  );

  // A panel that was opened in one layout would be the wrong shape in the other.
  $effect(() => {
    void input.layout;
    untrack(() => panels.close());
  });
</script>

{#if page === 'gallery'}
  {#await import('./kit/Gallery.svelte') then { default: Gallery }}
    <Gallery />
  {/await}
{:else if page === 'soundcheck'}
  {#await import('./dev/SoundCheck.svelte') then { default: SoundCheck }}
    <div class="dev"><SoundCheck /><a href="#/">Back to the app</a></div>
  {/await}
{:else if page === 'home'}
  <HomePage />
{:else if page === 'learn'}
  {#await import('./learn/LearnPage.svelte') then { default: LearnPage }}
    <LearnPage night={ui.night} onnight={() => ui.toggleNight()} />
  {/await}
{:else if songStore.ready && studio}
  {#if input.layout === 'desktop'}
    <studio.DesktopShell />
  {:else}
    <studio.PhoneShell />
  {/if}
{:else}
  <Startup />
{/if}

<!-- One set of floating layers for the Studio and Learn alike (H6). -->
<PanelHost />
<MessageBar bottom={toastBottom} />
{#if page === 'app' && studio}<studio.Explain /><studio.Problems />{/if}
<TooltipHost />

<style>
  .dev {
    max-width: 720px;
    margin: 0 auto;
    padding: 20px 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .dev a { color: inherit; font-weight: 700; }
</style>
