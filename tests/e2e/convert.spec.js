// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-022, FMT-010, FMT-011, CNV-001. The Pro Convert stage (boards desktop-47 to 49): the import report in
// three groups, the Chip view (AY or YM, the release 1 clocks, notes kept in tune, one undo step) opened by the
// top bar's Chip button, and the Samples view of a MOD import with the swap of one chip sound for another.
// Review pictures of each view go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { demoMod } = require('../helpers/mod-bytes.js');

startInPro(test);

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layouts only (the tablet has its own spec)');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write' }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// A MOD import as File, Import brings it in: the reader, the song and the report kept with it.
async function seedMod(page) {
  const bytes = Array.from(demoMod());
  await page.evaluate(async (list) => {
    await window.App.load('mod');
    const read = window.App.formats.importMOD(new Uint8Array(list), { title: 'sunset groove' });
    read.song.importReport = window.App.ui.importReportOf('mod', 'sunset-groove.mod', read);
    window.App.ui.app.store.setSong(read.song);
  }, bytes);
}
const stage = (page) => page.locator('.convert');
const tab = (page, name) => page.locator('.convert-tab[data-tab="' + name + '"]');
const openConvert = async (page) => { await page.locator('.stage-tab[data-stage="convert"]').click(); await expect(stage(page)).toBeVisible(); };
async function shot(page, testInfo, name) {
  if (testInfo.project.name === 'folder-chromium') await page.screenshot({ path: path.join(REVIEW, 'convert-' + name + '-desktop.png') });
}

test('Convert is a built stage, and a song with no import says there is no report and has no Samples view', async ({ page }) => {
  await expect(page.locator('.stage-tab[data-stage="convert"]')).toBeEnabled();
  await openConvert(page);
  await expect(page.locator('.convert-empty')).toHaveCount(1);
  await expect(tab(page, 'report')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, 'chip')).toHaveCount(1);
  await expect(tab(page, 'samples')).toHaveCount(0);
});

test('the import report: three groups with a count each, the lines in Pro words, and the file it came from', async ({ page }, testInfo) => {
  await seedMod(page);
  await openConvert(page);
  await expect(page.locator('.convert-from')).toHaveText('From sunset-groove.mod · MOD, 3 channels');
  const cards = page.locator('.convert-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText('What came in');
  await expect(cards.nth(1)).toContainText('What was changed');
  await expect(cards.nth(2)).toContainText('What was left out');
  await expect(cards.nth(0).locator('.convert-line').first()).toContainText('Tune:');
  const counts = await page.locator('.convert-card .convert-count').allTextContents();
  const lines = await cards.evaluateAll((els) => els.map((e) => e.querySelectorAll('.convert-line:not(.convert-none)').length));
  expect(counts.map(Number)).toEqual(lines);
  await expect(page.locator('.convert-note')).toContainText('is saved with the song until another file is imported');
  await shot(page, testInfo, 'report');
});

test('in Pro a fresh import opens on the Import report of Convert', PLATFORM, async ({ page }) => {
  // The browser's own file picker cannot be driven by a test: the ordinary file chooser is used.
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const waiting = page.waitForEvent('filechooser');
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Open…' }).click();
  const chooser = await waiting;
  await chooser.setFiles({ name: 'sunset-groove.mod', mimeType: 'application/octet-stream', buffer: Buffer.from(demoMod()) });
  // Reading and fitting the module is real work: 1.1 s in Chromium and 1.8 s in Firefox on an idle
  // machine (measured 6 December 2026, one worker); with eight browsers at once it can pass the
  // 5 s default, so the wait allows 20 s. The result asked for is unchanged.
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title), { timeout: 20000 }).toBe('sunset groove');
  expect(await page.evaluate(() => [window.App.ui.app.store.state.stage, window.App.ui.app.store.state.convertTab])).toEqual(['convert', 'report']);
  await expect(stage(page)).toBeVisible();
  await expect(tab(page, 'report')).toHaveAttribute('aria-selected', 'true');
  expect(await page.locator('.convert-line').count()).toBeGreaterThan(0);
});

test('the report stays with the song through an undo and is the next import\'s to replace', async ({ page }) => {
  await seedMod(page);
  await openConvert(page);
  const before = await page.locator('.convert-line').count();
  await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((song) => { song.title = 'Renamed'; return true; }); s.undo(); });
  expect(await page.locator('.convert-line').count()).toBe(before);
  await page.evaluate(() => { const st = window.App.ui.app.store; st.setSong(window.App.core.createSong({ rows: 16 })); });
  await expect(page.locator('.convert-empty')).toHaveCount(1);
});

test('the top bar\'s Chip button opens the Chip view; the clocks are the 128K and the Pentagon only', async ({ page }, testInfo) => {
  await seedMod(page);
  await page.locator('.chip-button').click();
  await expect(stage(page)).toBeVisible();
  await expect(tab(page, 'chip')).toHaveAttribute('aria-selected', 'true');
  const clocks = page.locator('.convert-clock-option');
  await expect(clocks).toHaveCount(2);
  const text = (await clocks.allTextContents()).join(' | ');
  expect(text).toContain('ZX Spectrum 128K');
  expect(text).toContain('Pentagon');
  expect(text).not.toContain('Atari');
  await expect(page.locator('.convert-switch')).toBeDisabled();
  await expect(page.locator('.convert-changes')).toContainText('Nothing');
  await page.locator('.convert-radio[data-chip="YM"]').click();
  await expect(page.locator('.convert-changes')).toContainText('Chip: AY-3-8912 → YM2149');
  await expect(page.locator('.convert-switch')).toHaveText('Switch to YM2149');
  await expect(page.locator('.convert-switch').locator('xpath=..')).not.toContainText('.tap');
  await shot(page, testInfo, 'chip');
});

test('switching the chip is one step of undo, and each chip can be heard before the switch', async ({ page }) => {
  await seedMod(page);
  await page.locator('.chip-button').click();
  const chipOf = () => page.evaluate(() => window.App.ui.app.store.state.song.target.chipType[0]);
  expect(await chipOf()).toBe('AY');
  await page.locator('.convert-hear[data-hear="YM"]').click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(true);
  expect(await chipOf()).toBe('AY');      // hearing changes nothing
  await page.evaluate(() => window.App.ui.app.transport && window.App.ui.app.transport.stop());
  await page.locator('.convert-radio[data-chip="YM"]').click();
  await page.locator('.convert-switch').click();
  expect(await chipOf()).toBe('YM');
  await expect(page.locator('.convert-radio[data-chip="YM"] .convert-now')).toHaveCount(1);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await chipOf()).toBe('AY');
});

test('a clock change retunes by default; with the switch off the pitch note says by how much', async ({ page }) => {
  await page.locator('.chip-button').click();
  const other = page.locator('.convert-clock-option[aria-checked="false"]');
  await other.click();
  await expect(page.locator('.convert-changes')).toContainText('Clock: ');
  await expect(page.locator('.convert-changes')).toContainText('retuned');
  await page.locator('.convert-retune').uncheck();
  await expect(page.locator('.convert-retune-note')).toContainText('cents');
  await page.locator('.convert-switch').click();
  const machine = await page.evaluate(() => window.App.ui.app.store.state.song.target.machine);
  expect(machine).toBe('PENTAGON');
});

test('Samples: each sample beside its chip sound, with play buttons for both and Swap', async ({ page }, testInfo) => {
  await seedMod(page);
  await openConvert(page);
  await expect(tab(page, 'samples')).toContainText('3');
  await tab(page, 'samples').click();
  const rows = page.locator('.convert-row[data-sample]');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('bassline');
  await expect(rows.nth(0).locator('[data-play="sample"]')).toBeVisible();
  await expect(rows.nth(0).locator('[data-play="sound"]')).toBeVisible();
  await expect(rows.nth(0).locator('.convert-swap')).toHaveText('Swap…');
  await page.locator('.convert-find').fill('snare');
  await expect(rows).toHaveCount(1);
  await page.locator('.convert-find').fill('');
  await rows.nth(0).locator('.convert-swap').click();
  await expect(page.locator('.convert-side')).toBeVisible();
  await expect(page.locator('.convert-swap-tab')).toHaveCount(3);
  await shot(page, testInfo, 'samples');
});

test('Swap: a library sound for a melodic sample is one step of undo; a drum sample is offered kit drums', async ({ page }) => {
  await seedMod(page);
  await openConvert(page);
  await tab(page, 'samples').click();
  const soundOf = () => page.evaluate(() => { const s = window.App.ui.app.store.state.song; return JSON.stringify(window.App.core.partSoundsOf(s)); });
  const before = await soundOf();
  const lead = page.locator('.convert-row[data-sample="3"]');
  await lead.locator('.convert-swap').click();
  await expect(page.locator('.convert-cand.now')).toHaveCount(1);
  await page.locator('.convert-swap-tab[data-swap-tab="library"]').click();
  await page.locator('.convert-side .convert-find').fill('violin');
  await page.locator('.convert-cand-pick').first().click();
  await expect(page.locator('.convert-use')).toBeEnabled();
  await page.locator('.convert-use').click();
  expect(await soundOf()).not.toBe(before);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await soundOf()).toBe(before);
  // The drum sample: kit drums in every tab but My sounds.
  const snare = page.locator('.convert-row[data-sample="2"]');
  await snare.locator('.convert-swap').click();
  await expect(page.locator('.convert-cand').first()).toContainText('Now');
  await expect(page.locator('.convert-cands')).toContainText('Kick');
  await page.locator('.convert-swap-tab[data-swap-tab="mine"]').click();
  await expect(page.locator('.convert-cand')).toHaveCount(0);
});

test('the Convert stage loads only when it is first opened', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('convert'))).toBe(false);
  await openConvert(page);
  await expect.poll(() => page.evaluate(() => window.App.loaded('convert'))).toBe(true);
});
