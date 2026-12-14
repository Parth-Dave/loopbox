/* The same UI flows in the other two browser engines: WebKit (Safari, and every browser on
   an iPhone) at phone size with touch and at desktop size, and Firefox at desktop size
   (Playwright's Firefox has no phone mode). Run with `npm run test:engines`, build first. */
const base = require('./playwright.flows.config.js');

module.exports = {
  ...base,
  outputDir: 'test-results/engines',
  workers: 3,
  projects: [
    { name: 'phone', use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'desktop', use: { browserName: 'webkit', viewport: { width: 1280, height: 800 } } },
    { name: 'desktop-firefox', use: { browserName: 'firefox', viewport: { width: 1280, height: 800 } } },
  ],
};
