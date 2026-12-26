/* Runs a function inside the app's own dev page, so sound code can be tried and measured in a real
   browser with no speakers. Used by the checks in this folder.
     import { inPage } from './harness.mjs';
     await inPage(async () => { const m = await import('/src/platform/strudel/engine.ts'); … }); */
import { createServer } from 'vite';
import { chromium } from '@playwright/test';

export async function inPage(fn, arg, { quiet = false } = {}) {
  const server = await createServer({
    configFile: './vite.config.mts',
    server: { port: 0, strictPort: false, hmr: false, watch: null },
    // Each run gets its own cache folder, so runs side by side cannot reload each other's page.
    cacheDir: `node_modules/.vite-sound/${process.pid}`,
    optimizeDeps: { include: ['@strudel/core', '@strudel/mini', '@strudel/tonal', '@strudel/webaudio', 'superdough', 'acorn'] },
    logLevel: 'error',
  });
  await server.listen();
  const port = server.httpServer.address().port;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
    if (!quiet) page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 300)); });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
    return await page.evaluate(fn, arg);
  } finally {
    await browser.close();
    await server.close();
    const { rm } = await import('node:fs/promises');
    await rm(`node_modules/.vite-sound/${process.pid}`, { recursive: true, force: true }).catch(() => {});
  }
}
