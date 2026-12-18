// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-008, UIX-001, UIX-021. The tablet and phone style sheets are read only by the layouts that use them:
// in place before the first picture where the screen is a tablet or a phone, never fetched on a desktop screen,
// and fetched when a desktop window is made narrow.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const identity = require('../helpers/identity.js');

const TABLET = /src\/ui\/tablet\.css/;
const PHONE = /src\/ui\/phone\.css/;

async function sheetsLinked(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('link[rel="stylesheet"]'), (l) => l.getAttribute('href')));
}
async function layoutClass(page) {
  return page.getByRole('application', { name: identity.name }).getAttribute('data-layout');
}

test.describe('touch style sheets', () => {
  test('the sheets linked match the layout, and were there when the page finished loading', async ({ page }) => {
    // Seen from the page's own first moments: the links the parser had met by DOMContentLoaded.
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        window.__sheetsAtLoad = Array.from(document.querySelectorAll('link[rel="stylesheet"]'), (l) => l.getAttribute('href'));
      });
    });
    await page.goto('index.html');
    await expect(page.getByRole('application', { name: identity.name })).toHaveAttribute('data-layout', /desktop|tablet|phone/);
    const cls = await layoutClass(page);
    const atLoad = await page.evaluate(() => window.__sheetsAtLoad);
    const now = await sheetsLinked(page);
    const has = (list, re) => list.some((h) => re.test(h));
    expect(has(atLoad, TABLET), 'tablet sheet at load').toBe(cls !== 'desktop');
    expect(has(atLoad, PHONE), 'phone sheet at load').toBe(cls === 'phone');
    expect(has(now, TABLET)).toBe(cls !== 'desktop');
    expect(has(now, PHONE)).toBe(cls === 'phone');
  });

  test('a desktop window made narrow fetches the tablet sheet and takes its rules', async ({ page }) => {
    test.skip(page.viewportSize().width < 1280, 'needs a desktop-sized start');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html');
    await expect(page.getByRole('application', { name: identity.name })).toHaveAttribute('data-layout', 'desktop');
    expect(await sheetsLinked(page)).not.toContain('src/ui/tablet.css');
    await page.setViewportSize({ width: 900, height: 1000 });
    await expect(page.getByRole('application', { name: identity.name })).toHaveAttribute('data-layout', 'tablet');
    await expect.poll(async () => (await sheetsLinked(page)).some((h) => TABLET.test(h))).toBe(true);
    // The tablet sheet's own rule for the layout is in force once it has arrived.
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('#app')).getPropertyValue('--h-touch').trim())).toBe('44px');
  });
});
