// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-010, FMT-001. MusicXML in the app's own screens, from a folder
// and from a web address (docs/design/import-export.md 9): the Export
// dialog's .musicxml tile, and File, Import… taking a score. The parts that
// need the engine's reader and writer run where the app has them.
'use strict';
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { holdToolCancel } = require('../helpers/file-chooser.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// The menu bar and its File menu are Pro view's; Simple view's tile list is the same list (checked in the unit tests).
startInPro(test);

const SCORE = '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>'
  + '<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
  + '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>';

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; window.showDirectoryPicker = undefined; });
  await holdToolCancel(page);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    s.title = 'Neon Harbour';
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    return true;
  }));
}
const hasEngine = (page) => page.evaluate(() => !!window.App.files.onDemand.musicxml);
const fileButton = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const fileMenu = (page) => page.getByRole('menu', { name: 'File' });
const dialog = (page) => page.getByRole('dialog', { name: 'Save as “Neon Harbour”' });

async function openExport(page) {
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'Save as…' }).click();
  await page.waitForFunction(() => window.App.loaded('export'));
  await expect(dialog(page)).toBeVisible();
}

test('the Export dialog has a .musicxml tile called Sheet music, not ticked, on every target', async ({ page }) => {
  await open(page);
  await openExport(page);
  const d = dialog(page);
  const tile = d.locator('.tile.file', { hasText: '.musicxml' });
  await expect(tile).toBeVisible();
  await expect(tile.locator('.tile-sub')).toHaveText('Sheet music');
  await expect(tile.locator('input')).not.toBeChecked();
  for (const target of ['ZX Spectrum 128K', 'Pentagon', 'PC']) {
    await d.locator('.tile.target', { hasText: target }).click();
    await expect(tile.locator('input')).toBeEnabled();
  }
  // The wording of its hover help comes from the design's own row.
  await expect(tile).toHaveAttribute('data-help', 'export.fmt.musicxml');
});

test('ticking .musicxml writes an uncompressed score of the song, loading the writer then', PLATFORM, async ({ page }) => {
  await open(page);
  test.skip(!(await hasEngine(page)), 'the MusicXML engine is not in this copy yet');
  await openExport(page);
  expect(await page.evaluate(() => window.App.loaded('musicxml'))).toBe(false);
  const d = dialog(page);
  // On first use only the Project file is ticked (import-export.md 12.2): a WAV and the score instead.
  for (const f of ['Project file', 'WAV', '.musicxml']) await d.locator('.tile.file', { hasText: f }).click();
  const downloads = [];
  page.on('download', (x) => downloads.push(x));
  await d.getByRole('button', { name: 'Save 2 files' }).click();
  await expect.poll(() => downloads.length).toBe(2);
  expect(await page.evaluate(() => window.App.loaded('musicxml'))).toBe(true);
  const score = downloads.find((x) => x.suggestedFilename() === 'Neon Harbour.musicxml');
  expect(score).toBeTruthy();
  expect(fs.readFileSync(await score.path(), 'utf8')).toContain('<score-partwise');
});

async function importFile(page, name, text) {
  const waiting = page.waitForEvent('filechooser');
  await fileButton(page).click();
  await fileMenu(page).getByRole('menuitem', { name: 'Open…' }).click();
  const chooser = await waiting;
  await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
}

test('Import… takes a .musicxml as a new song, loading the reader then', PLATFORM, async ({ page }) => {
  await open(page);
  test.skip(!(await hasEngine(page)), 'the MusicXML engine is not in this copy yet');
  expect(await page.evaluate(() => window.App.loaded('musicxml'))).toBe(false);
  await importFile(page, 'whole-note.musicxml', SCORE);
  // An import that opens as its own song is a new project; the song has a step to lose, so a new project asks first (UIX-029).
  await page.getByRole('dialog', { name: 'Start a new project? The changes made to this one can no longer be undone.' }).getByRole('button', { name: 'Start new' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('whole-note');
  expect(await page.evaluate(() => window.App.loaded('musicxml'))).toBe(true);
  const notes = await page.evaluate(() => window.App.ui.app.store.state.song.patterns.reduce((n, p) => n + ((p.parts && p.parts.tune) || []).length, 0));
  expect(notes).toBe(1);
});

test('a .xml that is not a score is refused with the reason, and the song stays', PLATFORM, async ({ page }) => {
  await open(page);
  test.skip(!(await hasEngine(page)), 'the MusicXML engine is not in this copy yet');
  await importFile(page, 'shopping.xml', '<?xml version="1.0"?><list><item>milk</item></list>');
  await expect(page.locator('.status-hint')).toContainText('shopping.xml');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('Neon Harbour');
});
