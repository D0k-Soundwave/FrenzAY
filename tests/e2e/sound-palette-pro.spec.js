// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034, EDT-027. The palette in Pro's tracker (board desktop-153): the palette card in the
// inspector, a sound given to a chosen cell by clicking it or by dragging it onto the cell, the cell showing
// its instrument number in the sound's colour with a dot, one Undo step. Review pictures go to
// capture-out/review/design.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { reviewDir } = require('../helpers/review-dir.js');

startInPro(test);
test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const App = window.App;
    const core = App.core;
    const s = core.createSong({ rows: 32 });
    s.samples[0].name = 'Lead square';
    s.samples.push({ name: 'Echo lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(s);
    s.samples.push({ name: 'Soft pad', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 6, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(s);
    [0, 4, 8].forEach((r) => { s.patterns[0].channels['1A'][r] = { note: 60 + r, sample: 0 }; });
    core.paletteAdd(s, { id: 'sample:0', name: '01 Lead square', kind: 'instrument', sample: 0 });
    core.paletteAdd(s, { id: 'sample:1', name: '02 Echo lead', kind: 'instrument', sample: 1 });
    core.paletteAdd(s, { id: 'sample:2', name: '03 Soft pad', kind: 'instrument', sample: 2 });
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'pro', stage: 'write', start: false, row: 4, channel: 0, anchor: null });
  });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2000 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const samples = (page) => page.evaluate(() => [0, 4, 8].map((r) => window.App.ui.app.store.state.song.patterns[0].channels['1A'][r].sample));
const layoutOf = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
async function shot(page, name) {
  const layout = await layoutOf(page);
  await page.screenshot({ path: path.join(reviewDir(), `${name.replace('@', layout)}.png`) });
}
async function palette(page) {
  const card = page.locator('.inspector .sound-palette');
  if (!(await card.isVisible().catch(() => false))) {
    const open = page.locator('[data-help="inspector.toggle"], .inspector-toggle, [aria-label="Inspector"]').first();
    if (await open.count()) await open.click().catch(() => {});
    await page.evaluate(() => window.App.ui.app.store.set({ panels: { right: 'docked' } }));
  }
  await expect(card).toBeVisible();
  return card;
}

test('the palette card is in the inspector with the song\'s instruments and its buttons', async ({ page }) => {
  const card = await palette(page);
  await expect(card.locator('.spal-count')).toHaveText('3 sounds');
  await expect(card.locator('.spal-item .spal-name')).toHaveText(['01 Lead square', '02 Echo lead', '03 Soft pad']);
  for (const name of ['Add a sound', 'Remove', 'Save set-up', 'Load set-up']) await expect(card.getByRole('button', { name })).toBeVisible();
  await shot(page, '@-153-pro-standard-palette');
});

test('a cell chosen, then a sound clicked: the cell has that instrument, its number in the sound\'s colour with a dot, one Undo step', async ({ page }) => {
  const card = await palette(page);
  await card.locator('.spal-item', { hasText: 'Echo lead' }).locator('.spal-pick').click();
  expect(await samples(page)).toEqual([0, 1, 0]);
  const cell = page.locator('#cell-4-0 .f-instrument');
  await expect(cell).toHaveText('02');
  await expect(cell).toHaveClass(/cell-own-sound/);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await samples(page)).toEqual([0, 0, 0]);
});

test('a sound dragged onto a cell gives it, and letting go elsewhere changes nothing', async ({ page }) => {
  const card = await palette(page);
  await card.locator('.spal-item', { hasText: 'Soft pad' }).scrollIntoViewIfNeeded();
  const from = await card.locator('.spal-item', { hasText: 'Soft pad' }).locator('.spal-pick').boundingBox();
  const on = await page.locator('#cell-8-0').boundingBox();
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x - 30, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(on.x + 10, on.y + on.height / 2, { steps: 8 });
  await expect(page.locator('.spal-tip-title')).toHaveText('Drop to give this cell the 03 Soft pad sound');
  await page.mouse.up();
  expect(await samples(page)).toEqual([0, 0, 2]);
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x - 200, from.y + 300, { steps: 8 });
  await page.mouse.up();
  expect(await samples(page)).toEqual([0, 0, 2]);
});

test.describe('on a large window grown to 115% (layout.md 1.6)', () => {
  test.use({ viewport: { width: 2560, height: 1440 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'one engine is enough');
  test('the drag preview follows the pointer, 12 px right and 4 px down', async ({ page }) => {
    const card = await palette(page);
    const from = await card.locator('.spal-item', { hasText: 'Soft pad' }).locator('.spal-pick').boundingBox();
    const x = from.x + 20, y = from.y + from.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 30, y, { steps: 4 });
    const at = { x: x - 60, y: y + 40 };
    await page.mouse.move(at.x, at.y, { steps: 4 });
    const g = await page.locator('.spal-ghost').boundingBox();
    expect(Math.abs(g.x - (at.x + 12))).toBeLessThanOrEqual(1.5);
    expect(Math.abs(g.y - (at.y + 4))).toBeLessThanOrEqual(1.5);
    await page.mouse.up();
  });
});
