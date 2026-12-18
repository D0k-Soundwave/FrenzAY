// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, BGN-002. Touch layouts: every control of the All formats sheet is on top at its own
// centre (the side column never lies over the choices); Start's sample buttons and the phone's drum
// boxes are at least 44 px; no pressed control is smaller than the boards' size.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);

test('Start: each style card is at least 44 px square on a tablet or phone and shows a focus ring', async ({ page }) => {
  test.skip((await layout(page)) === 'desktop', 'touch layouts only');
  // The card is the one button (ten starters, D0k, 11 December 2026); was a separate sample button on each card.
  const samples = page.locator('.style-card');
  const n = await samples.count();
  expect(n).toBe(10);
  for (let i = 0; i < n; i++) {
    const box = await samples.nth(i).boundingBox();
    expect(box.width, 'card ' + i + ' width').toBeGreaterThanOrEqual(43.5);
    expect(box.height, 'card ' + i + ' height').toBeGreaterThanOrEqual(43.5);
  }
  await samples.first().focus();
  expect(await samples.first().evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
});

test('All formats: every control is the topmost thing at its own centre', async ({ page }) => {
  test.skip((await layout(page)) !== 'phone', 'phone layout only');
  await page.evaluate(async () => {
    await window.App.load('export');
    const st = window.App.ui.app.store;
    window.App.ui.showExport(document.getElementById('app'), { song: st.state.song, view: 'simple', choice: null, untitled: 'Song', go() {} });
  });
  const dialog = page.locator('.dialog.export');
  await expect(dialog).toBeVisible();
  const controls = dialog.locator('button, input, select, [role=radio], [role=checkbox]');
  const count = await controls.count();
  expect(count).toBeGreaterThan(5);
  const covered = [];
  for (let i = 0; i < count; i++) {
    const c = controls.nth(i);
    if (!(await c.isVisible())) continue;
    await c.scrollIntoViewIfNeeded();
    const hit = await c.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !top || el === top || el.contains(top) || top.contains(el) || (el.closest('label') && el.closest('label').contains(top));
    });
    if (!hit) covered.push(await c.evaluate((el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el.tagName + '.' + el.className + ' under ' + (t ? t.tagName + '.' + t.className : 'nothing') + ' at y ' + Math.round(r.top) + ' h ' + innerHeight; }));
  }
  expect(covered).toEqual([]);
});
