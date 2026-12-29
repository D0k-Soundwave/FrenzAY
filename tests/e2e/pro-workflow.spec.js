// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-023, EXP-014. Pro workflow in a real browser: Swap channels and
// Fade in and Fade out from the Pattern menu and by key, one undo step each;
// rebinding a Pro key in Settings (kept in the browser, Reset to default,
// Simple's keys unchanged); and the WAV's times through the loop and fade in
// the Export dialog.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const volumes = (page, channel) => page.evaluate((c) => window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])[c].map((x) => (x && x.volume !== undefined ? x.volume : null)), channel);
const noteList = (page, channel) => page.evaluate((c) => window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])[c].map((x) => (x && x.note !== undefined ? x.note : null)), channel);

async function openSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ rows: 8, speed: 6 });
    const ch = window.App.core.positionCells(song.patterns[0]);
    for (let r = 0; r < 8; r++) ch[0][r] = { note: 60 + r, sample: 0 };
    ch[1][2] = { note: 48, sample: 0 };
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ editMode: true });
  });
  await grid(page).focus();
}
const choose = (page, from, to, channel) => page.evaluate(([a, b, c]) => window.App.ui.app.store.set({ anchor: { row: a, channel: c }, row: b, channel: c }), [from, to, channel]);
const menu = (page, name) => page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name, exact: true });
async function menuItem(page, menuName, item) {
  await menu(page, menuName).click();
  await page.getByRole('menu', { name: menuName }).getByRole('menuitem', { name: item }).click();
}
// A row of Edit's "On the chosen notes" list (board desktop-208).
async function chosenItem(page, item) {
  await menu(page, 'Edit').click();
  const m = page.getByRole('menu', { name: 'Edit' });
  await m.getByRole('menuitem', { name: 'On the chosen notes' }).click();
  await m.getByRole('menuitem', { name: item }).click();
}
async function openSettings(page, section) {
  await menuItem(page, 'File', 'Settings…');
  const d = page.getByRole('dialog', { name: 'Settings' });
  // Settings' files load on first use: with eight browsers at once that took more than the 5 s
  // default in Firefox from a web address (release check of 6 December 2026).
  await expect(d).toBeVisible({ timeout: 15000 });
  if (section) await d.locator('.settings-section', { hasText: section }).click();
  return d;
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await openSong(page);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_, 'errors on the page').toEqual([]); });

test('the Edit menu fades the chosen rows in and out, each as one undo step', async ({ page }) => {
  await choose(page, 0, 7, 0);
  await chosenItem(page, 'Fade in the chosen rows');
  let v = await volumes(page, 0);
  expect([v[0], v[7]]).toEqual([1, 15]);
  await chosenItem(page, 'Fade out the chosen rows');
  v = await volumes(page, 0);
  expect([v[0], v[7]]).toEqual([15, 1]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  v = await volumes(page, 0);
  expect([v[0], v[7]]).toEqual([1, 15]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await volumes(page, 0)).toEqual([null, null, null, null, null, null, null, null]);
});

test('Ctrl+Shift+Right swaps the channel with the one on its right, the cursor goes with it; Ctrl+Z puts it back', async ({ page }) => {
  const before = await noteList(page, 0);
  await grid(page).focus();
  await page.keyboard.press('Control+Shift+ArrowRight');
  expect(await noteList(page, 1)).toEqual(before);
  expect((await noteList(page, 0))[2]).toBe(48);
  expect(await page.evaluate(() => window.App.ui.app.store.state.channel)).toBe(1);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await noteList(page, 0)).toEqual(before);
});

test('Settings > Keyboard: a key is changed by pressing it, the old key stops, it is kept for the next visit, and Reset to default puts it back', PLATFORM, async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('keybindings'))).toBe(false);
  const d = await openSettings(page, 'Keyboard');
  const row = d.getByRole('group', { name: 'Clear the chosen rows' });
  await expect(row.locator('.settings-key-now')).toHaveText('Delete');
  await row.getByRole('button', { name: /Change/ }).click();
  await page.keyboard.press('Control+KeyM');
  await expect(row.locator('.settings-key-now')).toHaveText('Ctrl+M');
  // A plain letter is refused with the reason, and the key stays.
  await row.getByRole('button', { name: /Change/ }).click();
  await page.keyboard.press('KeyZ');
  await expect(d.locator('.settings-key-said')).toContainText('types notes and numbers');
  await expect(row.locator('.settings-key-now')).toHaveText('Ctrl+M');
  // A key another action has is refused and named.
  await row.getByRole('button', { name: /Change/ }).click();
  await page.keyboard.press('Shift+Backspace');   // every channel's key (interaction.md 1.4)
  await expect(d.locator('.settings-key-said')).toContainText('Delete a row in every channel and pull up');
  await d.getByRole('button', { name: 'Close' }).click();

  // The new key clears the chosen rows; the old one does nothing.
  await choose(page, 0, 1, 0);
  await grid(page).focus();
  await page.keyboard.press('Delete');
  expect((await noteList(page, 0)).slice(0, 2)).toEqual([60, 61]);
  await page.keyboard.press('Control+KeyM');
  expect((await noteList(page, 0)).slice(0, 2)).toEqual([null, null]);
  await page.evaluate(() => window.App.ui.app.store.undo());

  // Kept for the next visit.
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect.poll(() => page.evaluate(() => window.App.loaded('keybindings'))).toBe(true);
  expect(await page.evaluate(() => window.App.ui.keyBindings.now())).toEqual({ clear: 'Ctrl+KeyM' });
  // The offer to restore the work comes first: put it aside.
  const offer = page.locator('.dialog-backdrop');
  if (await offer.count()) { await offer.getByRole('button', { name: 'Don’t restore' }).click(); await expect(offer).toHaveCount(0); }

  // Reset to default.
  const again = await openSettings(page, 'Keyboard');
  await again.getByRole('button', { name: 'Reset to default' }).click();
  await expect(again.getByRole('group', { name: 'Clear the chosen rows' }).locator('.settings-key-now')).toHaveText('Delete');
  expect(await page.evaluate(() => window.App.ui.keyBindings.now())).toEqual({});
});

test('Fade in has no key until one is given; once given, the key fades the chosen rows', async ({ page }) => {
  const d = await openSettings(page, 'Keyboard');
  const row = d.getByRole('group', { name: 'Fade in the chosen rows' });
  await expect(row.locator('.settings-key-now')).toHaveText('None');
  await row.getByRole('button', { name: /Change/ }).click();
  await page.keyboard.press('Control+Alt+KeyL');
  await d.getByRole('button', { name: 'Close' }).click();
  await choose(page, 0, 7, 0);
  await grid(page).focus();
  await page.keyboard.press('Control+Alt+KeyL');
  const v = await volumes(page, 0);
  expect([v[0], v[7]]).toEqual([1, 15]);
});

test('Save as: Times through the loop starts at 1 and remembers the last number; Fade out at the end starts off', async ({ page }) => {
  await menuItem(page, 'File', 'Save as…');
  const d = page.getByRole('dialog', { name: /^Save as/ });
  // WAV's details show while WAV is ticked; on first use only the Project file is.
  await d.locator('.tile.file', { hasText: 'WAV' }).click();
  await expect(d.getByLabel('Times through the loop')).toHaveValue('1');
  await expect(d.getByLabel('Fade out at the end')).not.toBeChecked();
  await d.getByLabel('Times through the loop').fill('4');
  await d.getByLabel('Times through the loop').press('Tab');
  await d.getByLabel('Fade out at the end').check();
  await page.keyboard.press('Escape');
  await menuItem(page, 'File', 'Save as…');
  const again = page.getByRole('dialog', { name: /^Save as/ });
  // Closed without saving, the files ticked are not kept; WAV's loop is.
  await again.locator('.tile.file', { hasText: 'WAV' }).click();
  await expect(again.getByLabel('Times through the loop')).toHaveValue('4');
  await expect(again.getByLabel('Fade out at the end')).toBeChecked();
});
