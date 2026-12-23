// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-022. Extra columns on a tablet (board tablet-34): a long press on a channel head opens its
// menu, and a finger that wanders more than the movement every long press allows (ui.TOUCH_SLOP, 8 px) does not; the review picture of the
// Pro tablet layout with the menu open goes to capture-out/review/columns/.
/* global PointerEvent */
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write' }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const heads = (page) => page.locator('.tracker .tracker-ch');

async function kickOverBass(page) {
  await page.evaluate(() => {
    const App = window.App;
    App.ui.app.store.edit((sg) => {
      sg.samples.push({ name: 'Kick', loop: 3, frames: [15, 13, 10, 0].map((v) => ({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) }); window.App.core.storeInstruments(sg);
      if (!App.core.extraCount(sg, 0)) App.core.addColumn(sg, 0);
      const p = sg.patterns[sg.positions[0]];
      const a2 = App.core.ensureColumnList(sg, p, 0, 1);
      for (const r of [0, 8, 14, 16, 24]) {
        p.channels['1A'][r] = { note: 33, sample: 0 };
        a2[r] = { note: 48, sample: sg.samples.length - 1 };
      }
      return true;
    }, null);
  });
}

// A finger on a channel head: down, a move of `drift` px, then held for a long press.
async function press(page, drift) {
  const box = await heads(page).first().boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + 8;
  await heads(page).first().evaluate((el, a) => {
    const fire = (type, dx) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: a.x + dx, clientY: a.y, button: 0 }));
    fire('pointerdown', 0);
    if (a.drift) fire('pointermove', a.drift);
    window.__held = () => fire('pointerup', a.drift);
  }, { x, y, drift });
  await page.waitForTimeout(700);
}

test('a long press on a head opens its menu while the finger stays within ui.TOUCH_SLOP', async ({ page }) => {
  const slop = await page.evaluate(() => window.App.ui.TOUCH_SLOP);
  await press(page, slop - 1);
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menu')).toContainText('Long-press');
});

test('a finger that wanders past ui.TOUCH_SLOP is not a long press: no menu', async ({ page }) => {
  const slop = await page.evaluate(() => window.App.ui.TOUCH_SLOP);
  await press(page, slop + 1);
  await expect(page.getByRole('menu')).toHaveCount(0);
  await page.evaluate(() => window.__held());
});

test('review picture: the Pro tablet layout with the menu open on A2', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-tablet-landscape', 'one picture, at the board\'s 1024 x 768');
  await kickOverBass(page);
  await page.locator('#cell-0-0 .f-note').tap();
  await heads(page).nth(1).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const fire = (type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: r.left + 20, clientY: r.top + 8, button: 0 }));
    fire('pointerdown');
    window.__up = () => fire('pointerup');
  });
  await page.waitForTimeout(700);
  await expect(page.getByRole('menu')).toBeVisible();
  await page.screenshot({ path: path.join(__dirname, '..', '..', 'capture-out', 'review', 'columns', testInfo.project.name + '-tablet-34-extra-columns.png') });
  await page.evaluate(() => window.__up());
});
