// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, UIX-009, ENG-012, NFR-007, NFR-008. Settings in
// a real browser, from a folder and from a web address (board
// desktop-32-settings-files.png, help text AG, import-export.md 3.1):
// loaded the first time it is opened; six sections with Files open; the
// song form, the files to export for each machine, Made for and Ask where
// to save, each kept at once and still there at the next visit, and used
// by the Export dialog and by new songs.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { loseQuickWrites } = require('../helpers/quick-storage-loss.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
const fileMenu = (page) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
const dialog = (page) => page.getByRole('dialog', { name: 'Settings' });
async function openSettings(page) {
  await fileMenu(page).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  await expect(dialog(page)).toBeVisible();
}
const on = (d, name) => d.getByRole('radiogroup', { name }).locator('[aria-checked="true"]');

test('Settings loads the first time it is opened: six sections, Files open, as the board has it', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('settings'))).toBe(false);
  await openSettings(page);
  expect(await page.evaluate(() => window.App.loaded('settings'))).toBe(true);
  const d = dialog(page);
  await expect(d.locator('.settings-section')).toHaveText(['Look', 'Keyboard and MIDI', 'Files', 'Saving', 'Help']);
  await expect(d.locator('.settings-section[aria-current="true"]')).toHaveText('Files');
  await expect(d.getByRole('radiogroup', { name: 'Spectrum song form' }).getByRole('radio')).toHaveText(['Smallest', 'Compact (XAY)', 'Stream']);
  await expect(on(d, 'Spectrum song form')).toHaveText('Smallest');
  await expect(d.locator('.settings-machine')).toHaveText(['Spectrum 128K', 'Pentagon', 'PC']);
  // The Project file first in every row, and on first use the only one ticked (import-export.md 12.2 point 5).
  // The .tzx beside the .tap, like the others (FMT-028; D0k, 7 December 2026; the .csw dropped the same day).
  await expect(d.getByRole('group', { name: 'Spectrum 128K' }).locator('.settings-file')).toHaveText(['Project file', '.tap', '.tzx', '.pt3', '.asm', 'WAV', '.xay']);
  await expect(d.getByRole('group', { name: 'PC' }).locator('.settings-file')).toHaveText(['Project file', '.pt3', '.psg', '.ym', '.vgm', 'WAV']);
  await expect(d.getByRole('group', { name: 'Spectrum 128K' }).getByLabel('Project file')).toBeChecked();
  await expect(d.getByRole('group', { name: 'Spectrum 128K' }).getByLabel('.tap')).not.toBeChecked();
  await expect(on(d, 'Made for')).toHaveText('Spectrum 128K');
  await expect(on(d, 'Ask where to save')).toHaveText('Once per export');
  await expect(d.getByText('Settings are kept on this device. They change nothing in your songs.')).toBeVisible();
});

test('each change is kept at once and is there at the next visit; the Export dialog and new songs use it', PLATFORM, async ({ page }) => {
  await open(page);
  await openSettings(page);
  const d = dialog(page);
  await d.getByRole('radio', { name: 'Stream' }).click();
  await d.getByRole('group', { name: 'Spectrum 128K' }).getByLabel('.asm').check();
  await d.getByRole('radio', { name: 'Pentagon' }).click();
  await d.getByRole('radio', { name: 'Every file' }).click();
  await expect(on(d, 'Spectrum song form')).toHaveText('Stream');
  await d.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await openSettings(page);
  await expect(on(dialog(page), 'Spectrum song form')).toHaveText('Stream');
  await expect(dialog(page).getByRole('group', { name: 'Spectrum 128K' }).getByLabel('.asm')).toBeChecked();
  await expect(on(dialog(page), 'Made for')).toHaveText('Pentagon');
  await expect(on(dialog(page), 'Ask where to save')).toHaveText('Every file');
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  // A new song is made for the Pentagon.
  await page.evaluate(() => window.App.ui.app.store.set({ song: window.App.ui.newSong('pro') }));
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.target.machine)).toBe('PENTAGON');
  // The Export dialog starts on the setting's form, and ticks its files.
  await fileMenu(page).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Save as…' }).click();
  await page.waitForFunction(() => window.App.loaded('export'));
  const ex = page.locator('.dialog.export');
  await ex.locator('.tile.target', { hasText: 'ZX Spectrum 128K' }).click();
  await expect(ex.locator('.export-asm').getByRole('radiogroup', { name: 'Form' }).locator('[aria-checked="true"]')).toHaveText('Stream');
  const ticked = await page.evaluate(() => [...document.querySelectorAll('.dialog.export .tile.file')].filter((t) => t.querySelector('input').checked).map((t) => t.querySelector('.tile-ext').textContent));
  expect(ticked).toEqual(['Project file', '.asm']);
});

// Where the browser loses the quick copy of Made for at the reload, the
// database's copy stands, and new songs are made for it all the same. With
// Made for in the quick copy only, this failed 20 of 20 times [M,
// 14 December 2026, local Chromium from the folder].
test('new songs are made for the machine chosen when the browser loses the quick copy at the reload', PLATFORM, async ({ page }) => {
  await loseQuickWrites(page, { keys: /madeFor$/, beforeReloadOnly: true });
  await open(page);
  await openSettings(page);
  await dialog(page).getByRole('radio', { name: 'Pentagon' }).click();
  await expect(on(dialog(page), 'Made for')).toHaveText('Pentagon');
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ song: window.App.ui.newSong('pro') }));
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.target.machine)).toBe('PENTAGON');
});

// The first song of a visit is made before the database answers. Still empty and untouched when it answers,
// it is made again for the machine chosen, without a message; a touched song is left alone (D0k, 14 December 2026).
test('the first song of a visit, still untouched, is made again for the machine chosen when the quick copy was lost', PLATFORM, async ({ page }) => {
  await loseQuickWrites(page, { keys: /madeFor$/, beforeReloadOnly: true });
  await open(page);
  await openSettings(page);
  await dialog(page).getByRole('radio', { name: 'Pentagon' }).click();
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  const s = await page.evaluate(() => { const st = window.App.ui.app.store; return { machine: st.state.song.target && st.state.song.target.machine, undo: st.canUndo(), notice: st.state.notice || null }; });
  expect(s).toEqual({ machine: 'PENTAGON', undo: false, notice: null });
});

test('a first song touched before the database answers is left as it is', PLATFORM, async ({ page }) => {
  await loseQuickWrites(page, { keys: /madeFor$/, beforeReloadOnly: true });
  await open(page);
  await openSettings(page);
  await dialog(page).getByRole('radio', { name: 'Pentagon' }).click();
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  // On the reload the song is renamed as soon as the store is made, before the database can answer.
  await page.addInitScript(() => {
    if (performance.getEntriesByType('navigation')[0].type !== 'reload') return;
    const App = window.App = window.App || {};
    const ui = App.ui = App.ui || {};
    let made;
    Object.defineProperty(ui, 'createStore', {
      configurable: true,
      get() { return made; },
      set(f) {
        made = function () {
          const store = f.apply(this, arguments);
          queueMicrotask(() => store.edit((song) => { song.title = 'Touched'; return true; }));
          return store;
        };
      },
    });
  });
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  const s = await page.evaluate(() => { const st = window.App.ui.app.store; return { machine: st.state.song.target ? st.state.song.target.machine : 'ZX128', title: st.state.song.title }; });
  expect(s).toEqual({ machine: 'ZX128', title: 'Touched' });
});

// A page with nothing on it is not shown until it has rows (menus.md): Sound and About.
test('a section with nothing to set is left out of the list', async ({ page }) => {
  await open(page);
  await openSettings(page);
  const d = dialog(page);
  await expect(d.getByRole('button', { name: 'Sound', exact: true })).toHaveCount(0);
  await expect(d.getByRole('button', { name: 'About', exact: true })).toHaveCount(0);
  await expect(d.getByText('Nothing to set here yet.')).toHaveCount(0);
});

test('Close is a text button at the top right, each machine\'s files sit on one line in the UI font, and Ctrl+Comma opens Settings in Pro view', async ({ page }) => {
  await open(page);
  await openSettings(page);
  const d = dialog(page);
  const close = d.getByRole('button', { name: 'Close' });
  await expect(close).toHaveText('Close');
  expect(await close.locator('svg').count()).toBe(0);
  const head = await d.locator('.dialog-head').boundingBox();
  const at = await close.boundingBox();
  expect(at.x + at.width).toBeGreaterThan(head.x + head.width - 40);
  for (const name of ['Spectrum 128K', 'Pentagon', 'PC']) {
    const files = d.getByRole('group', { name }).locator('.settings-file');
    const tops = [];
    for (let i = 0; i < await files.count(); i++) tops.push(Math.round((await files.nth(i).boundingBox()).y));
    expect(new Set(tops).size, name).toBe(1);
  }
  const font = await d.locator('.settings-file').first().evaluate((e) => getComputedStyle(e).fontFamily);
  expect(font).not.toMatch(/mono/i);
  const box = await d.getByRole('group', { name: 'Spectrum 128K' }).getByLabel('.tap').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(box).not.toMatch(/245|255, 1[0-9][0-9]/);
  await close.click();
  await expect(d).toBeHidden();
  await page.keyboard.press('Control+,');
  await expect(d).toBeVisible();
});

// Hover help appears after (D0k, 20 December 2026): a slider, 1 to 10 whole seconds, 3 at first, in force at once
// and kept with the app settings, never in a song. It is Help's Pause, with the other hover help choices (board
// desktop-204).
test('Help\'s Pause sets how long hover help waits, 1 to 10 whole seconds, 3 at first, kept for the next visit', async ({ page }) => {
  await open(page);
  await openSettings(page);
  const d = dialog(page);
  await d.locator('.settings-section', { hasText: 'Help' }).click();
  const slider = d.getByRole('slider', { name: 'Hover help appears after' });
  await expect(slider).toHaveAttribute('min', '1');
  await expect(slider).toHaveAttribute('max', '10');
  await expect(slider).toHaveAttribute('step', '1');
  await expect(slider).toHaveValue('3');
  await expect(d.locator('.settings-hover-value')).toHaveText('3 s');
  await slider.fill('6');
  expect(await page.evaluate(() => window.App.ui.app.store.state.hoverWait)).toBe(6);
  await expect(d.locator('.settings-hover-value')).toHaveText('6 s');
  const song = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  expect(song).not.toContain('hoverWait');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => window.App.ui.app.store.state.hoverWait)).toBe(6);
});
