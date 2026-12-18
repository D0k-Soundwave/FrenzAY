// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017. Pro view's transport row never runs past its box (menus.md "Always
// reachable" 7: nothing in the top bar overlaps): where the room is short, Speed, Octave and Step
// collapse into one compact box, Position and Tempo stay whole, a click opens all three.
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
  // Where even the tightest form is too wide the row scrolls sideways, so nothing is cut off unreachably.
  const scrolls = await page.evaluate(() => document.getElementById('app').dataset.transport === 'scroll' && getComputedStyle(document.querySelector('#app .transport')).overflowX === 'auto');
  if (scrolls) return;
  expect(got.scroll, 'the row has content past its edge').toBeLessThanOrEqual(got.client + 1);
  expect(got.right, 'a control runs past the row').toBeLessThanOrEqual(got.edge + 1);
}

for (const [width, height] of [[1440, 900], [1024, 768], [900, 700], [768, 600]]) {
  test('Pro view at ' + width + ' px: the transport row fits, with the three collapsed only where it must', async ({ page }, testInfo) => {
    await start(page, testInfo, width, height, 'pro');
    await fits(page);
    for (const name of ['position', 'tempo']) await expect(page.locator('#app .transport .readout.' + name)).toBeVisible();
    const collapsed = await compact(page).isVisible();
    for (const name of ['speed', 'octave', 'step']) {
      await expect(page.locator('#app .transport .readout.' + name)).toBeVisible({ visible: !collapsed });
    }
    // The 1024 px window is the one the review found cut (about 1123 px of content).
    if (width === 1024 || width === 900) expect(collapsed).toBe(true);
    // From 940 px up the row fits whole, with no sideways scroll (Pro's 44 px rule on tablets made the
    // controls wider; at 900 px the row scrolls instead, which `fits` allows).
    if (width >= 940) expect(await page.locator('#app').getAttribute('data-transport')).not.toBe('scroll');
    if (width === 1440) expect(collapsed).toBe(false);
  });
}

test('the collapsed box reads speed, octave and step in one line, with the labels in its hover and name', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  await expect(compact(page)).toBeVisible();
  const state = await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.song.speed, s.octave, s.step]; });
  await expect(compact(page)).toContainText(state.join(' · '));
  const name = await compact(page).getAttribute('aria-label');
  expect(name).toMatch(/Speed/);
  expect(name).toMatch(/Octave/);
  expect(name).toMatch(/Step/);
  await compact(page).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
});

test('a click on the collapsed box opens all three, and they follow the song', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  await compact(page).click();
  const pop = page.locator('#app .compact-pop');
  await expect(pop).toBeVisible();
  for (const label of ['Speed', 'Octave', 'Step']) await expect(pop).toContainText(label);
  await expect(compact(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await expect(compact(page)).toBeFocused();
});

test('the row goes back to the three boxes when the window widens, and in Simple view nothing is collapsed', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  await expect(compact(page)).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(compact(page)).toBeHidden();
  await expect(page.locator('#app .transport .readout.speed')).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(compact(page)).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await expect(compact(page)).toBeHidden();
  await expect(page.locator('#app')).toHaveAttribute('data-transport', 'full');
});

test('where the row is tight the search box stays on one line with the short placeholder, and the folded box hover names the figures', async ({ page }, testInfo) => {
  await start(page, testInfo, 1024, 768, 'pro');
  const box = page.locator('#app .top-bar .search, #app .search').first();
  await expect(box.locator('.search-short')).toBeVisible();
  await expect(box.locator('.search-short')).toHaveText('Search\u2026');
  const h = await box.evaluate((e) => e.getBoundingClientRect().height);
  expect(h, 'the search box wrapped onto two lines').toBeLessThanOrEqual(48); // one line is 44 px under Pro's touch rule; two lines would be 60 or more
  await compact(page).hover();
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeVisible();
  const state = await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.song.speed, s.octave, s.step]; });
  await expect(tip).toContainText('Speed ' + state[0] + ', Octave ' + state[1] + ', Step ' + state[2]);
});
