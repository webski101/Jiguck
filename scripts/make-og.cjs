// Renders scripts/og.html to og.png (1200x630) with the pre-installed Playwright.
// Usage: node scripts/dev.mjs 3000 &  then  node scripts/make-og.cjs [http://localhost:3000]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const base = process.argv[2] || 'http://localhost:3000';
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto(base + '/scripts/og.html');
  await p.waitForFunction(() => document.title === 'ready');
  await p.screenshot({ path: path.join(__dirname, '..', 'og.png') });
  await b.close();
  console.log('wrote og.png');
})();
