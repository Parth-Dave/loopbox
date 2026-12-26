// Build settings for the redesigned app in web/ (see docs/redesign/01-foundation.md).
// Two builds:
//   npm run build       staging (and the flow tests): page marked noindex.
//   npm run build:live  loopbox.party (`--mode live`): the page can be indexed (TASK-011, 2026-11-16).
// Learn is open in both since 2026-12-07 (TASK-017).
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

/** The live page: no noindex, no "(preview)". */
function livePage(): Plugin {
  return {
    name: 'loopbox-live-page',
    transformIndexHtml(html) {
      return html
        .replace(/\s*<!-- Preview only:[^>]*-->\s*<meta name="robots" content="noindex">/, '')
        .replace('<title>Loopbox (preview)</title>', '<title>Loopbox</title>')
        .replace(
          /<meta name="description" content="[^"]*">/,
          '<meta name="description" content="A small music studio in your browser: build a song from blocks, with chords that keep it in tune.">',
        );
    },
  };
}

/** The Studio's own page, studio.html: the home page with the shared-song link preview, since a shared
    song opens at /studio#s=… (docs/redesign/16, L6). Cloudflare serves it at /studio. */
function studioPage(): Plugin {
  const swaps: [string, string][] = [
    ['<link rel="canonical" href="https://loopbox.party/">', '<link rel="canonical" href="https://loopbox.party/studio">'],
    ['<meta property="og:url" content="https://loopbox.party/">', '<meta property="og:url" content="https://loopbox.party/studio">'],
    ['content="Loopbox: make a beat in your browser"', 'content="A song made with Loopbox"'],
    [
      'content="A small music studio in your browser. Build a song from blocks and share it as a link. Nothing to install."',
      'content="Open this link to hear it, then change it if you like. Nothing to install."',
    ],
    ['https://loopbox.party/og-home.png', 'https://loopbox.party/og.png'],
    ['with the words: Make a beat in your browser.', 'with the words: Make a song in your browser. Open this link to hear it.'],
  ];
  return {
    name: 'loopbox-studio-page',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const home = bundle['index.html'];
      if (!home || home.type !== 'asset') return;
      let html = String(home.source);
      for (const [from, to] of swaps) {
        if (!html.includes(from)) this.error(`studio.html: "${from}" is not in index.html`);
        html = html.replace(from, to);
      }
      this.emitFile({ type: 'asset', fileName: 'studio.html', source: html });
    },
  };
}

/** The What's new & Changelog page as static HTML copies, so /whats-new and /changelog work on plain static hosts too. */
function whatsNewPage(): Plugin {
  return {
    name: 'loopbox-whatsnew-page',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const home = bundle['index.html'];
      if (!home || home.type !== 'asset') return;
      const html = String(home.source)
        .replace(/<title>[^<]*<\/title>/, "<title>What's new · Loopbox</title>")
        .replace('<link rel="canonical" href="https://loopbox.party/">', '<link rel="canonical" href="https://loopbox.party/whats-new">');
      this.emitFile({ type: 'asset', fileName: 'whats-new.html', source: html });
      this.emitFile({ type: 'asset', fileName: 'changelog.html', source: html });
    },
  };
}

// /controller gets its own self-contained controller.html (scripts/build-controller.mjs, run after vite build).

export default defineConfig(({ mode }) => ({
  root: 'web',
  publicDir: 'static',
  plugins: [svelte(), ...(mode === 'live' ? [livePage()] : []), studioPage(), whatsNewPage()],
  define: {
    // Learn is open on staging and live since 2026-12-07 (TASK-017).
    __LEARN_OPEN__: 'true',
    // The build number (minutes since 2020), saved as `library.app`: an older open copy of the app
    // that reads a higher number asks for a reload (docs/redesign/07, "Keeping saved songs safe").
    __APP_BUILD__: JSON.stringify(Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 60000)),
  },
  build: {
    outDir: '../dist',
    license: { fileName: 'third-party-licenses.md' },
    emptyOutDir: true,
    target: 'es2022',
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
}));
