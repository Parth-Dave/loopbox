#!/usr/bin/env node
/* Builds the phone MIDI controller as ONE self-contained dist/controller.html (all JS and CSS
   inlined, no external chunks, fonts or modulepreloads). Why:
   - Staging (LOCK = "all") exempts /controller from the metrics key, but not /assets/*.js: a phone
     without the metrics cookie got 401 HTML for its scripts and saw a blank page.
   - Inlining also makes the page load in one round-trip on mobile data and keeps the Studio/Strudel
     engine and home page off the phone entirely.

   Run after `vite build`: node scripts/build-controller.mjs */

import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmpDir = mkdtempSync(path.join(tmpdir(), 'loopbox-controller-'));
const licenseNote = '<!-- Loopbox MIDI controller · AGPL-3.0-or-later (https://www.gnu.org/licenses/agpl-3.0.html) -->';

try {
  await build({
    root: path.join(root, 'web'),
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: 'warn',
    plugins: [svelte()],
    define: {
      __LEARN_OPEN__: 'true',
      __APP_BUILD__: JSON.stringify(Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 60000)),
    },
    build: {
      outDir: tmpDir,
      emptyOutDir: true,
      target: 'es2022',
      cssCodeSplit: false,
      assetsInlineLimit: 100000000,
      modulePreload: { polyfill: false },
      rollupOptions: {
        input: path.join(root, 'web/controller.html'),
        output: { codeSplitting: false },
      },
    },
  });

  let html = readFileSync(path.join(tmpDir, 'controller.html'), 'utf8');
  html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>\s*/gi, '');

  // Inline stylesheets.
  const cssLinks = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/gi)].map((m) => m[0]);
  for (const tag of cssLinks) {
    const href = tag.match(/href="([^"]+)"/)?.[1];
    if (!href) throw new Error('stylesheet link without href: ' + tag);
    const file = path.join(tmpDir, decodeURIComponent(href.replace(/^\//, '')));
    const css = readFileSync(file, 'utf8');
    html = html.replace(tag, () => `<style>${css}</style>`);
  }

  // Inline module scripts.
  const scriptTags = [...html.matchAll(/<script\b[^>]*src="[^"]+"[^>]*>\s*<\/script>/gi)].map((m) => m[0]);
  for (const tag of scriptTags) {
    const src = tag.match(/src="([^"]+)"/)?.[1];
    if (!src) throw new Error('script tag without src: ' + tag);
    const file = path.join(tmpDir, decodeURIComponent(src.replace(/^\//, '')));
    const js = readFileSync(file, 'utf8').replace(/<\/script/gi, '<\\/script');
    html = html.replace(tag, () => `<script type="module">${js}</script>`);
  }

  if (/<script\b[^>]*src=/i.test(html) || /<link\b[^>]*rel="stylesheet"/i.test(html)) {
    throw new Error('controller.html still references external scripts or stylesheets');
  }

  const themeScript = `<script>try{var t=JSON.parse(localStorage.getItem('loopbox.ui')||'{}').theme;if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>`;
  html = html.replace('</head>', themeScript + '</head>');
  html = html.replace('<head>', '<head>\n    ' + licenseNote);
  html = html.replace('</style>', '</style>\n    <style>:root{--font-ui:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--font-slab:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--font-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}</style>');

  const out = path.join(root, 'dist', 'controller.html');
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, html, 'utf8');
  console.log(`controller.html self-contained: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
