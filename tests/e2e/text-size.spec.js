// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-043, UIX-039, UIX-040, UIX-002. Spec: docs/design/layout.md 1.5, 1.6, 3 and 8; board desktop-195.
// Text size in a real browser, through the app's state (the Settings row that sets it waits for the rulings on the
// larger sizes): a size changes the whole app, the Settings window and the screen behind it, in the same frame
// (measured: the scale is read back in the same task as the change, before the browser can draw); the choice is kept
// on this device and reads back after a reload, never in a saved project; the hover card grows with it; the screen
// type never changes.
/* global requestAnimationFrame */
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { SIZES, useFor } = require('../helpers/window-sizes.js');

const SIZE_IDS = ['auto', 'smaller', 'normal', 'larger', 'largest'];
// The sized tests set the window themselves, so one project runs them: the desktop Chromium of the folder (Chrome in
// the release set). The others would repeat the same page.
function once() {
  test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
}

async function open(page, view) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', library: false }), view || 'pro');
  await page.waitForTimeout(400);
}
const fileMenu = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const dialog = (page) => page.getByRole('dialog', { name: 'Settings' });
async function openLook(page) {
  await fileMenu(page).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).locator('.settings-section', { hasText: 'Look' }).click();
}
// Sets a Text size as Settings does and lets the rows settle.
async function useSize(page, id) {
  await page.evaluate((v) => window.App.ui.app.store.set({ textSize: v }), id);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(150);
}

test.describe('Text size through the app\'s state', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  startInPro(test);

  test('Automatic at first: the app is drawn at 100% on this window', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => ({ size: window.App.ui.app.store.state.textSize, zoom: document.getElementById('app').style.zoom, attr: document.getElementById('app').getAttribute('data-text-size'), token: document.getElementById('app').style.getPropertyValue('--app-zoom') }));
    expect(r).toEqual({ size: 'auto', zoom: '', attr: 'auto', token: '1' });
  });

  test('a size changes the whole app and the Settings window in the same frame', async ({ page }) => {
    await open(page);
    await openLook(page);
    // Read in the same task as the change: nothing can have been drawn between the two.
    const r = await page.evaluate(() => {
      const play = document.querySelector('#app .transport [data-help="transport.play"]');
      const title = document.querySelector('#app .dialog.settings .settings-title');
      const before = { play: play.getBoundingClientRect().height, title: title.getBoundingClientRect().height };
      const t0 = performance.now();
      let frames = 0;
      requestAnimationFrame(() => { frames++; });
      window.App.ui.app.store.set({ textSize: 'larger' });
      return {
        frames, ms: performance.now() - t0, zoom: document.getElementById('app').style.zoom,
        play: play.getBoundingClientRect().height / before.play, title: title.getBoundingClientRect().height / before.title,
        attr: document.getElementById('app').getAttribute('data-text-size'),
      };
    });
    console.log('TEXT-SIZE frame: ' + JSON.stringify(r));
    expect(r.frames).toBe(0);
    expect(r.attr).toBe('larger');
    expect(r.zoom).toBe('1.15');
    expect(Math.abs(r.play - 1.15)).toBeLessThan(0.02);
    expect(Math.abs(r.title - 1.15)).toBeLessThan(0.02);
    // A dialog's window-sized limits stay the window's: the Settings window is no wider than the window less 32 px.
    const w = await page.evaluate(() => document.querySelector('#app .dialog.settings').getBoundingClientRect().width);
    expect(w).toBeLessThanOrEqual(1366 - 32 + 0.5);
  });

  test('the choice is kept on this device, reads back after a reload, and never reaches a saved project', async ({ page }) => {
    await open(page);
    await useSize(page, 'largest');
    await page.waitForTimeout(300);
    const text = await page.evaluate(() => window.App.core.writeProject(window.App.ui.app.store.state.song).text);
    expect(text).not.toMatch(/textSize|largest|data-text-size|--app-zoom/);
    expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('textSize')))).toBe('largest');
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    await page.waitForTimeout(300);
    const back = await page.evaluate(() => ({ size: window.App.ui.app.store.state.textSize, zoom: document.getElementById('app').style.zoom }));
    expect(back).toEqual({ size: 'largest', zoom: '1.3' });
  });

  test('the hover card grows with it: its text at Larger is 1.15 times its text at Normal', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop keyboard path');
    await open(page);
    const cardText = async () => {
      const play = page.locator('#app .transport [data-help="transport.play"]');
      await play.focus();
      await page.keyboard.press('F1');
      await expect(page.getByRole('tooltip')).toBeVisible();
      const h = await page.evaluate(() => {
        const c = document.getElementById('help-card');
        const p = c.querySelector('p, h4');
        const cs = getComputedStyle(p);
        return parseFloat(cs.fontSize) * p.currentCSSZoom;
      });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('tooltip')).toBeHidden();
      return h;
    };
    await useSize(page, 'normal');
    const normal = await cardText();
    await useSize(page, 'larger');
    const larger = await cardText();
    console.log('TEXT-SIZE hover card text: normal ' + normal + ' px, larger ' + larger + ' px');
    expect(Math.abs(larger / normal - 1.15)).toBeLessThan(0.01);
  });
});


test.describe('Text size never changes the screen type', () => {
  for (const size of [SIZES[0], SIZES[9], SIZES[11]]) {
    test.describe(size.id, () => {
      test.use(useFor(size));
        test('the same screen type at every Text size', async ({ page }) => {
        once();
        await open(page, 'pro');
        const first = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
        for (const id of SIZE_IDS) {
          await useSize(page, id);
          expect(await page.evaluate(() => document.getElementById('app').getAttribute('data-layout')), id).toBe(first);
        }
      });
    });
  }
});

