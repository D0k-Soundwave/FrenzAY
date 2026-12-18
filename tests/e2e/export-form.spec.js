// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, EXP-012, NFR-007. The user's choice of form in
// the Export dialog (docs/design/import-export.md 3.1, help text AG): Form
// · Smallest / Compact (XAY) / Stream on the .tap and .asm rows in Pro view,
// one choice for the export; a form that cannot play the song offers the
// nearest, one click away; the song form of Settings > Files is where the
// dialog starts, and the dialog's choice is for its export only.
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

async function open(page, lowNote) {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; window.showOpenFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((low) => window.App.ui.app.store.edit((s) => {
    s.title = 'Neon Harbour';
    // A note below C-1 (MIDI 21): the compact form cannot hold it.
    s.patterns[0].channels['1A'][0] = { note: low ? 21 : 60, sample: 0 };
    s.patterns[0].channels['1B'][8] = { note: 67, sample: 0 };
    return true;
  }), !!lowNote);
}
const dialog = (page) => page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });
async function openExport(page) {
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Save as…' }).click();
  await page.waitForFunction(() => window.App.loaded('export'));
  await expect(dialog(page)).toBeVisible();
}
const formOn = (row) => row.getByRole('radiogroup', { name: 'Form' }).locator('[aria-checked="true"]');

test('the .tap and .asm rows have Form · Smallest / Compact (XAY) / Stream, Smallest first, one choice for both', PLATFORM, async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  // On first use only the Project file is ticked (import-export.md 12.2).
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  const tapRow = d.locator('.export-tap');
  await expect(tapRow.getByRole('radiogroup', { name: 'Form' }).getByRole('radio')).toHaveText(['Smallest', 'Compact (XAY)', 'Stream']);
  await expect(formOn(tapRow)).toHaveText('Smallest');
  await tapRow.getByRole('radio', { name: 'Stream' }).click();
  await expect(formOn(tapRow)).toHaveText('Stream');
  await d.locator('.tile.file', { hasText: '.asm' }).click();
  await expect(formOn(d.locator('.export-asm'))).toHaveText('Stream');
  // The ready check says the form was the user's: "as you chose" when it is
  // larger, "as asked" when it is the smaller anyway.
  await expect(d.locator('.ready-line').filter({ hasText: /as you chose|as asked/ }).first()).toBeVisible();
});

test('a form that cannot play the song: the ready check says why and the nearest form is one click away', PLATFORM, async ({ page }) => {
  await open(page, true);
  await openExport(page);
  const d = dialog(page);
  // On first use only the Project file is ticked (import-export.md 12.2).
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  const tapRow = d.locator('.export-tap');
  await tapRow.getByRole('radio', { name: 'Compact (XAY)' }).click();
  const offer = d.getByRole('button', { name: 'The Compact (XAY) form can\'t play this song exactly: a note is outside C-1 to B-8. Use Stream instead?' });
  await expect(offer).toBeVisible();
  await offer.click();
  await expect(formOn(tapRow)).toHaveText('Stream');
  await expect(d.locator('.ready-offer')).toHaveCount(0);
});

test('the dialog starts on the song form of Settings > Files, and the dialog\'s own choice is for its export only', PLATFORM, async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('filesSetting', { songForm: 'stream' })));
  await openExport(page);
  const d = dialog(page);
  await d.locator('.tile.file', { hasText: '.tap' }).click();
  await expect(formOn(d.locator('.export-tap'))).toHaveText('Stream');
  await d.locator('.export-tap').getByRole('radio', { name: 'Smallest' }).click();
  await d.getByRole('button', { name: 'Close' }).click();
  await openExport(page);
  // Closed without saving, nothing was kept: .tap is ticked again to see its row.
  await dialog(page).locator('.tile.file', { hasText: '.tap' }).click();
  await expect(formOn(dialog(page).locator('.export-tap'))).toHaveText('Stream');
});
