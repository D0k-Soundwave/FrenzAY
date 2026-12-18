// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-004, EXP-008, PLT-005. One Open, one Save as built on a tablet
// and a phone (the desktop boards are in save-review.spec.js)
// (docs/design/import-export.md 12, boards desktop-59 to desktop-64,
// tablet-45, phone-40): each screen of the boards is reached,
// what the board shows is on it, and a review picture is saved beside the
// others in the review folder (tests/helpers/review-dir.js) (save-*.png).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');

const REVIEW = reviewDir();
const shot = (page, name) => page.screenshot({ path: path.join(REVIEW, 'save-' + name + '.png') });

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  // No save or folder dialog: a save is a download, so nothing waits on a person.
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; window.showOpenFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'Neon Harbour' });
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1B'][8] = { note: 67, sample: 0 };
    window.App.ui.app.store.setSong(song);
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
const saveAs = (page) => page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
const tile = (page, name) => saveAs(page).locator('.tile.file', { hasText: name });
async function openSaveAs(page) {
  await page.keyboard.press('Control+Shift+S');
  await page.waitForFunction(() => window.App.loaded('export'));
  await expect(saveAs(page)).toBeVisible();
}

test('tablet: Save as, sideways (board tablet-45)', async ({ page }) => {
  test.skip(await layout(page) !== 'tablet', 'tablet layout only');
  await openSaveAs(page);
  await expect(tile(page, 'Project file').locator('input')).toBeChecked();
  await expect(saveAs(page).locator('.export-go')).toBeInViewport();
  await shot(page, 'tablet-45-save-as');
});

test('phone: Save as, sideways (board phone-40)', async ({ page }) => {
  test.skip(await layout(page) !== 'phone', 'phone layout only');
  await openSaveAs(page);
  await expect(tile(page, 'Project file').locator('input')).toBeChecked();
  await expect(saveAs(page).locator('.export-go')).toBeInViewport();
  await shot(page, 'phone-40-landscape-save-as');
});
