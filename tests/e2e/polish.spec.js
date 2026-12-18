// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-004, NOT-009, NFR-008. The Pro Polish stage, the sound check (roadmap M6.3, board desktop-08): opened
// from the stage tab and F6, loaded on first use; it lists what the check found with where it is, Apply safe
// fixes and each one-click fix are one step of undo each, a finding jumps to its place, and Re-check runs again.
'use strict';
// The songs built here were written with the earlier part defaults and Rock kit: a part with no
// sound named keeps them (core.keepEarlierSounds), as a song saved before the re-voice does.
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const panel = (page) => page.locator('.polish-panel');
const cards = (page) => panel(page).locator('.polish-card');
const state = (page, f) => page.evaluate(f);

async function open(page, how) {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 32 });
    song.patterns[0].parts = {
      tune: [{ row: 0, length: 16, note: 72 }, { row: 16, length: 16, note: 108 }],
      bass: [{ row: 0, length: 32, note: 36, loudness: 5 }]
    };
    store.setSong(window.App.core.keepEarlierSounds(song));
    store.set({ view: 'pro', stage: 'write' });
  });
  if (how === 'key') await page.keyboard.press('F6');
  else await page.locator('.stage-tab[data-stage="polish"]').click();
  await expect(panel(page)).toBeVisible();
}

test('the Polish tab is built, loads its files on first use and lists what the check found', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('polish'))).toBe(false);
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('polish'))).toBe(true);
  await expect(cards(page).first()).toBeVisible();
  await expect(panel(page).locator('.polish-summary')).toContainText('to fix');
  await expect(cards(page).filter({ has: page.locator('[data-help="check.out-of-tune"]') })).toHaveCount(1);
  await expect(panel(page).locator('.polish-apply')).toBeVisible();
});

test('F6 opens the stage', async ({ page }) => {
  await open(page, 'key');
  expect(await state(page, () => window.App.ui.app.store.state.stage)).toBe('polish');
});

test('a fix is one step of undo and the finding goes', async ({ page }) => {
  await open(page);
  const tune = panel(page).locator('.polish-card[data-rule="out-of-tune"]');
  await expect(tune).toHaveCount(1);
  await tune.getByRole('button', { name: 'Octave down' }).click();
  await expect.poll(() => state(page, () => window.App.ui.app.store.state.song.patterns[0].parts.tune[1].note)).toBe(96);
  await expect(panel(page).locator('.polish-card[data-rule="out-of-tune"]')).toHaveCount(0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await state(page, () => window.App.ui.app.store.state.song.patterns[0].parts.tune[1].note)).toBe(108);
});

test('Apply safe fixes turns the quiet Bass up in one undo step', async ({ page }) => {
  await open(page);
  await panel(page).locator('.polish-apply').click();
  expect(await state(page, () => window.App.ui.app.store.state.song.patterns[0].parts.bass[0].loudness)).toBeGreaterThan(5);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await state(page, () => window.App.ui.app.store.state.song.patterns[0].parts.bass[0].loudness)).toBe(5);
});

test('a finding jumps to its row, and the check runs again after an edit and from Re-check', async ({ page }) => {
  await open(page);
  await panel(page).locator('.polish-card[data-rule="out-of-tune"] .polish-where').click();
  expect(await state(page, () => window.App.ui.app.store.state.row)).toBe(16);
  // An edit made behind the panel's back is picked up, and so is Re-check.
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((s) => { s.patterns[0].parts.tune[1].note = 72; return true; });
  });
  await expect(panel(page).locator('.polish-card[data-rule="out-of-tune"]')).toHaveCount(0);
  await panel(page).getByRole('button', { name: 'Re-check' }).click();
  await expect(panel(page).locator('.polish-summary')).toBeVisible();
});

test('a song with nothing found says so', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 72 }] };
    store.setSong(window.App.core.keepEarlierSounds(song));
    store.set({ view: 'pro', stage: 'polish' });
  });
  await expect(panel(page).locator('.polish-headline')).toHaveText('Sounds good');
  await expect(panel(page).locator('.polish-empty')).toBeVisible();
});
