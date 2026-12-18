// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034, UIX-021. The ready-made beats in the palette at a tablet's size (boards tablet-134 and 135):
// the drawer from the edge tab holds the Sounds and Beats tabs, a beat is used by choosing it and Use, the
// options open over the drawer, and Pick another beat on the Drums page opens the drawer on the Beats tab.
// A desktop is checked by beats-palette.spec.js; the phone's beats are built with the phone pages.
// Review pictures go to capture-out/review/c545.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');
const shots = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c545');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('sounds');
    const core = App.core;
    const lib = App.presets.library.sounds;
    const s = core.createSong({ rows: 64 });
    s.speed = 6;
    s.bpm = 125;
    s.key = { fifths: 0, mode: 'minor' };
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72]].map(([row, length, note]) => ({ row, length, note })),
      bass: [{ row: 0, length: 8, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
    };
    ['flute', 'violin'].forEach((id) => core.paletteAdd(s, { id, name: lib[id].name, kind: 'tone', sound: JSON.parse(JSON.stringify(lib[id].sound)) }));
    ['rock-2', 'four-on-the-floor', 'breakbeat-1', 'boom-bap'].forEach((id) => core.paletteBeatAdd(s, id));
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
const drumHits = (page) => page.evaluate(() => (window.App.ui.app.store.state.song.patterns[0].parts.drums || []).map((h) => h.row + ':' + h.drum + ':' + (h.level || 2)).sort());
async function shot(page, name) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${name}.png`) }); }
const beatRow = (page, name) => page.locator('.write-host .spal-drawer .beat-item', { has: page.locator('.beat-name', { hasText: new RegExp('^' + name + '$') }) }).first();

test('the drawer has the Sounds and Beats tabs; a beat is chosen and used, and the options open over the drawer', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout !== 'tablet', 'the desktop is checked by beats-palette.spec.js and the phone is built with the phone pages');
  await page.locator('.write-host .spal-tab').click();
  const drawer = page.locator('.write-host .spal-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('.spal-switch[data-tab="sounds"] .spal-switch-n')).toHaveText('2');
  await expect(drawer.locator('.spal-switch[data-tab="beats"] .spal-switch-n')).toHaveText('4');
  await drawer.locator('.spal-switch[data-tab="beats"]').click();
  await expect(drawer.locator('.beats-in .beat-item')).toHaveCount(4);
  await expect(drawer.locator('.beats-find')).toBeVisible();
  await shot(page, 'tablet-134-beats-drawer');
  const before = await drumHits(page);
  await beatRow(page, 'Four on the floor').locator('.beat-pick').click();
  await beatRow(page, 'Four on the floor').locator('.beat-use').click();
  expect(await drumHits(page)).not.toEqual(before);
  await expect(page.locator('.drum-beats .label')).toHaveText('Beats: Four on the floor');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await drumHits(page)).toEqual(before);
  await drawer.locator('.spal-options-button').click();
  const menu = page.locator('.spal-options-menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('input[data-option="suit"]')).not.toBeChecked();
  await expect(menu.locator('input[data-option="keep"]')).toBeChecked();
  const box = await menu.boundingBox();
  const vp = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  await shot(page, 'tablet-135-beats-tempo-option');
});

test('Pick another beat on the Drums page opens the drawer on the Beats tab with the search ready', async ({ page }) => {
  const layout = await layoutOf(page);
  test.skip(layout !== 'tablet', 'the desktop is checked by beats-palette.spec.js and the phone is built with the phone pages');
  await page.evaluate(async () => {
    await window.App.load('beatLibrary');
    const hits = window.App.ui.beatModel.hits(window.App.ui.beatModel.find('rock-2'), 64);
    window.App.ui.app.store.edit((s) => { s.patterns[0].parts.drums = hits; return true; });
  });
  await page.locator('.part-chip', { hasText: 'Drums' }).first().click();
  const bc = page.locator('.part-page-beat-card');
  await expect(bc.locator('.part-page-beat-name')).toHaveText('Rock 2');
  await bc.locator('.part-page-beat-pick').click();
  await expect(page.locator('.write-host .spal-drawer')).toBeVisible();
  await expect(page.locator('.write-host .spal-drawer .beats-panel')).toBeVisible();
  await expect(page.locator('.write-host .spal-drawer .beats-find')).toBeFocused();
});
