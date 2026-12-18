// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-004, EXP-008, PLT-005. One Open, one Save as built
// (docs/design/import-export.md 12, boards desktop-59 to desktop-64,
// tablet-45 and 46, phone-39 and 40): each screen of the boards is reached,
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

test('desktop: Save as, the Project file first and alone ticked (board desktop-59)', async ({ page }) => {
  test.skip(await layout(page) !== 'desktop', 'desktop layout only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSaveAs(page);
  await expect(saveAs(page).locator('.tile.file .tile-ext').first()).toHaveText('Project file');
  await expect(tile(page, 'Project file').locator('input')).toBeChecked();
  await expect(saveAs(page).locator('.export-go')).toHaveText('Save');
  await shot(page, 'desktop-59-save-as');
});

test('desktop: Save as without the Project file, then the amber indicator (boards desktop-60 and 61)', async ({ page }) => {
  test.skip(await layout(page) !== 'desktop', 'desktop layout only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSaveAs(page);
  await tile(page, 'Project file').click();
  await tile(page, '.tap').click();
  await tile(page, 'WAV').click();
  await expect(saveAs(page).locator('.export-go')).toHaveText('Save 2 files');
  await shot(page, 'desktop-60-save-as-no-project');
  await saveAs(page).locator('.export-go').click();
  await expect(saveAs(page)).toHaveCount(0);
  // The indicator in amber, naming the types (help text BJ).
  await expect(page.locator('.keeping')).toHaveAttribute('data-state', 'partial');
  await expect(page.locator('.keeping')).toHaveText(/WAV/);
  await shot(page, 'desktop-61-save-as-no-project-after');
});

test('desktop: a type that cannot hold the song any more, with its two offers (board desktop-62)', async ({ page }) => {
  test.skip(await layout(page) !== 'desktop', 'desktop layout only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSaveAs(page);
  await tile(page, '.pt3').click();
  await saveAs(page).locator('.export-go').click();
  await expect(saveAs(page)).toHaveCount(0);
  // The song changes so PT3 cannot hold it: Save opens Save as on the set, saying why.
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.target.rate = 100; return true; }));
  await page.keyboard.press('Control+s');
  await expect(saveAs(page)).toBeVisible();
  await expect(saveAs(page).locator('.save-cannot')).toBeVisible();
  await expect(saveAs(page).locator('.export-go')).toBeDisabled();
  await shot(page, 'desktop-62-save-cannot');
});

test('desktop: the File menu, with Open recent and no Import or Export (board desktop-63)', async ({ page }) => {
  test.skip(await layout(page) !== 'desktop', 'desktop layout only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'File' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Import|Export/ })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Open recent' }).click();
  await shot(page, 'desktop-63-file-menu');
});

test('desktop: Simple\'s Share page, Keep working on it later first (board desktop-64)', async ({ page }) => {
  test.skip(await layout(page) !== 'desktop', 'desktop layout only');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Share' }).click();
  await page.waitForFunction(() => window.App.loaded('share'));
  const stage = page.getByRole('region', { name: 'Share “Neon Harbour”' });
  await expect(stage).toBeVisible();
  await expect(stage.locator('.share-card').first()).toHaveAttribute('data-help', 'share.keep');
  await expect(stage.getByRole('button', { name: 'Save as…' })).toBeVisible();
  await shot(page, 'desktop-64-simple-share');
});
