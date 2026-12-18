// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-022. The Pro Convert stage on a tablet (boards tablet-28 to 30): the three views stacked in
// the tablet's order, every control 44 px or more, and the swap panel as a drawer over the list. Review pictures
// of each view go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { demoMod } = require('../helpers/mod-bytes.js');

startInPro(test);

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write' }));
  await page.evaluate(async (list) => {
    await window.App.load('mod');
    const read = window.App.formats.importMOD(new Uint8Array(list), { title: 'sunset groove' });
    read.song.importReport = window.App.ui.importReportOf('mod', 'sunset-groove.mod', read);
    window.App.ui.app.store.setSong(read.song);
  }, Array.from(demoMod()));
  await page.locator('.stage-tab[data-stage="convert"]').click();
  await expect(page.locator('.convert')).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const tab = (page, name) => page.locator('.convert-tab[data-tab="' + name + '"]');
async function shot(page, testInfo, name) {
  if (testInfo.project.name === 'folder-tablet-landscape') await page.screenshot({ path: path.join(REVIEW, 'convert-' + name + '-tablet.png') });
}
async function sizes(page, selector) {
  return page.locator(selector).evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }));
}

test('the report stacks its three groups one under the other, and the tabs and Import are 44 px tall', async ({ page }, testInfo) => {
  const tops = await page.locator('.convert-card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops.length).toBe(3);
  expect(tops[1]).toBeGreaterThan(tops[0]);
  expect(tops[2]).toBeGreaterThan(tops[1]);
  for (const sel of ['.convert-tab', '.convert-import']) for (const [, h] of await sizes(page, sel)) expect(h).toBeGreaterThanOrEqual(44);
  await shot(page, testInfo, 'report');
});

test('the Chip view: two chip cards, the clock choices, the switch, all 44 px or more', async ({ page }, testInfo) => {
  await tab(page, 'chip').click();
  await expect(page.locator('.convert-clock-option')).toHaveCount(2);
  for (const sel of ['.convert-radio', '.convert-hear', '.convert-clock-option', '.convert-switch']) {
    for (const [, h] of await sizes(page, sel)) expect(h).toBeGreaterThanOrEqual(44);
  }
  await page.locator('.convert-radio[data-chip="YM"]').click();
  await expect(page.locator('.convert-switch')).toBeEnabled();
  await shot(page, testInfo, 'chip');
});

test('Samples: Swap opens the swap panel as a drawer with a Close button, and its controls are 44 px or more', async ({ page }, testInfo) => {
  await tab(page, 'samples').click();
  const first = page.locator('.convert-row[data-sample]').first();
  await first.locator('.convert-swap').click();
  const side = page.locator('.convert-side');
  await expect(side).toBeVisible();
  const box = await side.boundingBox();
  const view = page.viewportSize();
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1);
  for (const sel of ['.convert-side .convert-play', '.convert-swap-tab', '.convert-use', '.convert-close', '.convert-hear-row .button', '.convert-row .convert-play']) {
    for (const [w, h] of await sizes(page, sel)) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
  }
  await shot(page, testInfo, 'samples');
  await page.locator('.convert-close').click();
  await expect(side).toHaveCount(0);
});
