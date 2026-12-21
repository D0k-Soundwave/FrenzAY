// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-033, UIX-021, EXP-014. The Start page at the tablet and phone sizes of the approved boards (tablet-141, phone-286):
// the tablet has no demo strip and fits 1024 x 768 without scrolling; the phone, held sideways, is a page with the page header
// (Back to the song, its name, Flip where there are versions, the mini-player), the starters three across, the styles in one row,
// and the ways in in one row; Back to the song leaves Start. Also the loop tick of the song panel: a song set to play once
// is ticked off, and the tick turns looping back on in one step. Review pictures go to capture-out/review/c555.
// The file name carries "responsive" so the tablet and phone projects run it too.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c555');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

test('tablet-141: no demo strip, and the whole page fits the screen without scrolling', async ({ page }) => {
  test.skip((await layout(page)) !== 'tablet', 'tablet only');
  await expect(page.locator('section.start-stage')).toBeVisible();
  await expect(page.locator('.start-demo')).toBeHidden();
  await expect(page.locator('.purpose-card')).toHaveCount(6);
  const host = await page.locator('.start-host').evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(host).toBeLessThanOrEqual(1);
  await shot(page, 'tablet-141');
});

test('phone-286: a page with the page header, the starters, the styles and the ways in in one row', async ({ page }) => {
  test.skip((await layout(page)) !== 'phone', 'phone only');
  const head = page.locator('#app > .pp-header');
  await expect(head).toBeVisible();
  await expect(head.locator('.pp-back')).toContainText('Back to the song');
  await expect(head.locator('.pp-title')).toHaveText('Start');
  await expect(head.locator('.pp-mini-play')).toBeVisible();
  await expect(head.locator('.pp-time')).toBeVisible();
  await expect(page.locator('.start-demo')).toBeHidden();
  await expect(page.locator('.start-head')).toBeHidden();
  // The four ways in and the link button stand in one row, each 44 px tall or more.
  const names = ['.start-open', '.start-open-link', '.start-bring', '.start-examples', '.start-tab-go'];
  const boxes = [];
  for (const n of names) { const b = await page.locator(n).evaluate((e) => { const c = e.closest('.start-card:not(.carry)'); const r = (c || e).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }); expect(b.height).toBeGreaterThanOrEqual(44); boxes.push(b); }
  for (const b of boxes) expect(Math.abs(b.y - boxes[0].y)).toBeLessThanOrEqual(2);
  // The ten styles are one row that scrolls sideways.
  const ys = await page.locator('.style-card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(1);
  // The page fits the screen: nothing below to scroll to.
  const host = await page.locator('.start-host').evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(host).toBeLessThanOrEqual(1);
  await shot(page, 'phone-286');
});

test('phone-286: Back to the song leaves Start for the song', async ({ page }) => {
  test.skip((await layout(page)) !== 'phone', 'phone only');
  await page.locator('#app > .pp-header .pp-back').click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.start)).toBe(false);
  await expect(page.locator('#app > .pp-header')).toBeHidden();
});

test('the loop tick: a song set to play once is unticked, and one tick turns the loop back on', async ({ page }) => {
  await page.evaluate(() => {
    const App = window.App;
    return App.ui.app.store.set({ start: false, stage: 'song' });
  });
  const kind = await layout(page);
  test.skip(kind === 'phone', 'the song panel is the larger sizes');
  await page.evaluate(() => {
    window.App.ui.app.store.edit((song) => { window.App.core.setPlaysOnce(song, true); return true; });
  });
  const tick = page.locator('.song-loops-tick');
  await expect(tick).not.toBeChecked();
  await tick.check();
  await expect.poll(() => page.evaluate(() => window.App.core.playsOnce(window.App.ui.app.store.state.song))).toBe(false);
  await expect(tick).toBeChecked();
});
