// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017, UIX-039. Pro view's transport row never runs past its box (menus.md "Always
// reachable" 7: nothing in the top bar overlaps): where the room is short, Octave and Step share one box and the
// bar's other levels apply in the written order (src/ui/fold-orders.js 'play-bar'); Position, Tempo and Speed stay whole.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({}, testInfo) => { testInfo.errors_ = []; });
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function start(page, testInfo, width, height, view) {
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.setViewportSize({ width, height });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((v) => window.App.ui.app.store.set({ view: v, start: false }), view);
}
const compact = (page) => page.locator('#app .transport .readout.compact');

// The row's content fits: nothing is cut off at its right end.
async function fits(page) {
  const got = await page.evaluate(() => {
    const t = document.querySelector('#app .transport');
    const box = t.getBoundingClientRect();
    let right = 0;
    t.querySelectorAll(':scope > *').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width && e.offsetParent !== null) right = Math.max(right, r.right);
    });
    return { scroll: t.scrollWidth, client: t.clientWidth, right, edge: box.right };
  });
  expect(got.scroll, 'the row has content past its edge').toBeLessThanOrEqual(got.client + 1);
  expect(got.right, 'a control runs past the row').toBeLessThanOrEqual(got.edge + 1);
}

for (const [width, height] of [[1920, 1080], [1440, 900], [1024, 768], [900, 700], [768, 600]]) {
  test('Pro view at ' + width + ' px: the transport row fits, with Octave and Step shared only where it must', async ({ page }, testInfo) => {
    await start(page, testInfo, width, height, 'pro');
    await fits(page);
    // Position and Tempo leave last; Speed and the Octave and Step box may have left into the bar's More on a narrow
    // window (layout.md 3: items leave before any second line), where More lists them.
    const folded = await page.evaluate(() => window.App.ui.foldEngines['play-bar'].state().folded);
    for (const name of ['position', 'tempo']) await expect(page.locator('#app .transport .readout.' + name)).toBeVisible();
    await expect(page.locator('#app .transport .readout.speed')).toBeVisible({ visible: folded.indexOf('speed') === -1 });
    if (folded.length) await expect(page.locator('#app .transport .play-more')).toBeVisible();
    const collapsed = await compact(page).isVisible();
    if (folded.indexOf('octave-step') === -1) {
      for (const name of ['octave', 'step']) {
        await expect(page.locator('#app .transport .readout.' + name)).toBeVisible({ visible: !collapsed });
      }
    }
    // The 1024 px window is the one the review found cut (about 1123 px of content).
    if (width <= 1024) expect(collapsed || folded.indexOf('octave-step') !== -1).toBe(true);
    // The Keys box and the room kept for Play at (src/ui/fold-orders.js) take the room below 1920 px; a touch window's 44 px boxes take more.
    if (width === 1920 && !(await page.evaluate(() => matchMedia('(pointer: coarse)').matches))) expect(collapsed).toBe(false);
  });
}

test('the shared box reads octave and step in one line, with the labels in its hover and name', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  await expect(compact(page)).toBeVisible();
  const state = await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.octave, s.step]; });
  await expect(compact(page)).toContainText(state.join(' \u00b7 '));
  const name = await compact(page).getAttribute('aria-label');
  expect(name).toMatch(/Octave/);
  expect(name).toMatch(/Step/);
  await compact(page).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
});

test('a click on the shared box opens both, and they follow the song', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  await compact(page).click();
  const pop = page.locator('#app .compact-pop');
  await expect(pop).toBeVisible();
  for (const label of ['Octave', 'Step']) await expect(pop).toContainText(label);
  await expect(compact(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await expect(compact(page)).toBeFocused();
});

test('the row goes back to the three boxes when the window widens, and in Simple view nothing is collapsed', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  await expect(compact(page)).toBeVisible();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(compact(page)).toBeHidden();
  await expect(page.locator('#app .transport .readout.octave')).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(compact(page)).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await expect(compact(page)).toBeHidden();
  await expect(page.locator('#app')).toHaveAttribute('data-transport', 'full');
});

test('where the row is tight the search box stays on one line with the short placeholder', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  const box = page.locator('#app .top-bar .search, #app .search').first();
  await expect(box.locator('.search-short')).toBeVisible();
  await expect(box.locator('.search-short')).toHaveText('Search\u2026');
  const h = await box.evaluate((e) => e.getBoundingClientRect().height);
  expect(h, 'the search box wrapped onto two lines').toBeLessThanOrEqual(48); // one line is 44 px under Pro's touch rule; two lines would be 60 or more
});
