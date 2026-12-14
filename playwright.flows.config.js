/* UI flow tests for the redesigned app (web/). Each flow runs twice: at phone size with touch,
   and at desktop size with a mouse. */
const { defineConfig } = require('@playwright/test');

const PORT = 4176;

module.exports = defineConfig({
  testDir: './tests/flows',
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results/flows',
  timeout: 30000,
  expect: { timeout: 5000 },
  use: {
    browserName: 'chromium',
    headless: true,
    baseURL: `http://127.0.0.1:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'off',
    video: 'off',
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    // An unrelated preview on the same port must never stand in for this checkout.
    reuseExistingServer: false,
    timeout: 120000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
