// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-008, UIX-001, UIX-021, UIX-039. The tablet and phone style sheets are read only by the layouts that use
// them: in place before the first picture where the screen is a tablet or a phone, never part of a desktop screen's
// start-up, and the tablet sheet linked once start-up is over (every rule in it is for the tablet or phone layout,
// so a desktop draws nothing from it) so that the first picture of a desktop window made narrow already has it.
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
    if (cls !== 'desktop') expect(has(now, TABLET)).toBe(true);
    expect(has(now, PHONE)).toBe(cls === 'phone');
  });

  test('a desktop window made narrow fetches the tablet sheet and takes its rules', async ({ page }) => {
    test.skip(page.viewportSize().width < 1280, 'needs a desktop-sized start');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html');
    await expect(page.getByRole('application', { name: identity.name })).toHaveAttribute('data-layout', 'desktop');
    await page.setViewportSize({ width: 900, height: 1000 });
    await expect(page.getByRole('application', { name: identity.name })).toHaveAttribute('data-layout', 'tablet');
    await expect.poll(async () => (await sheetsLinked(page)).some((h) => TABLET.test(h))).toBe(true);
    // The tablet sheet's own rule for the layout is in force once it has arrived.
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('#app')).getPropertyValue('--h-touch').trim())).toBe('44px');
  });

  test('on a desktop the tablet sheet is linked after start-up, draws nothing there, and the first tablet picture has it', async ({ page }) => {
    test.skip(page.viewportSize().width < 1280, 'needs a desktop-sized start');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html');
    await page.evaluate(() => window.App.ui.app.ready);
    const app = page.getByRole('application', { name: identity.name });
    await expect(app).toHaveAttribute('data-layout', 'desktop');
    await expect.poll(async () => (await sheetsLinked(page)).some((h) => TABLET.test(h)), 'linked once start-up is over').toBe(true);
    expect(await sheetsLinked(page)).not.toContain('src/ui/phone.css');
    // Read and in place (a link's sheet exists once the browser has it).
    await expect.poll(() => page.evaluate(() => !!(document.querySelector('link[rel="stylesheet"][href$="src/ui/tablet.css"]') || {}).sheet)).toBe(true);
    // Nothing of it on the desktop (the stage bar's height is the tablet sheet's own property).
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#app')).getPropertyValue('--h-stages').trim())).not.toBe('52px');
    // The first picture after the window is made narrow: the tablet layout with its own rules in force.
    await page.evaluate(() => {
      window.__first = null;
      window.addEventListener('resize', () => window.requestAnimationFrame(() => {
        if (window.__first) return;
        const el = document.querySelector('#app');
        window.__first = { layout: el.getAttribute('data-layout'), stages: getComputedStyle(el).getPropertyValue('--h-stages').trim() };
      }));
    });
    await page.setViewportSize({ width: 900, height: 1000 });
    await expect.poll(() => page.evaluate(() => window.__first)).toEqual({ layout: 'tablet', stages: '52px' });
  });
});
