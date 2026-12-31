// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, EXP-012, EXP-044, NFR-007. The Export dialog
// offers no form or player choice (help text CB): every Spectrum export
// plays the one player, and an old song form in the setting is ignored.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; window.showOpenFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    s.title = 'Neon Harbour';
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns[0].channels['1B'][8] = { note: 67, sample: 0 };
    return true;
  }));
}
const dialog = (page) => page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
async function openExport(page) {
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Save as…' }).click();
  await page.waitForFunction(() => window.App.loaded('export'));
  await expect(dialog(page)).toBeVisible();
}

test('the .tap and .asm rows offer no form or player choice: every export plays the one player', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  await d.locator('.tile.file', { hasText: '.asm' }).click();
  await expect(d.locator('.export-tap')).toBeVisible();
  await expect(d.getByRole('radiogroup', { name: 'Form' })).toHaveCount(0);
  await expect(d.getByRole('radiogroup', { name: 'Player', exact: true })).toHaveCount(0);
  await expect(d.locator('.ready-line').filter({ hasText: /^Uses .+'s one player: [\d,]+ bytes, the same in every export for this machine\.$/ }).first()).toBeVisible();
  await expect(d.locator('.ready-line').filter({ hasText: /as you chose|as asked|Smallest|Quickest/ })).toHaveCount(0);
});

test('a song form kept by an older version is ignored: the dialog opens as usual', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('filesSetting', { songForm: 'stream' })));
  await openExport(page);
  const d = dialog(page);
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  await expect(d.getByRole('radiogroup', { name: 'Form' })).toHaveCount(0);
});
