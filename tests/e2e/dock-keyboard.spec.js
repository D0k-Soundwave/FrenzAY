// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-024. A click on an on-screen piano key does what its computer key
// does: it plays the note and, in edit mode where the computer key writes a
// note, writes it at the cursor and moves on by Step, as one step of undo.
// On the Sound stage it plays and sets the Test note, as before.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write', panels: { bottom: 'dock' } }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const noteAt = (page, channel, row) => page.evaluate(([c, r]) => {
  const cell = window.App.core.positionCells(window.App.ui.app.store.pattern())[c][r];
  return cell && cell.note !== undefined ? cell.note : null;
}, [channel, row]);

async function openKeys(page) {
  await page.getByRole('tab', { name: 'Keyboard' }).click();
  await expect(page.locator('.dock-keys .studio-keys .key').first()).toBeVisible({ timeout: 10000 });
}

test('in edit mode a click on a dock key writes its note at the cursor, moves by Step, and is one undo step', async ({ page }) => {
  const set = (patch) => page.evaluate((p) => window.App.ui.app.store.set(p), patch);
  await set({ editMode: true, channel: 1, row: 4, field: 'note', step: 2, octave: 3, instrument: null });
  await openKeys(page);
  // Z is the lowest key of the keyboard: the note the computer key Z writes.
  const expected = await page.evaluate(() => window.App.ui.tracker.keyToNote('z', window.App.ui.app.store.state.octave, false));
  const before = await page.evaluate(() => window.App.ui.app.store.canUndo());
  await page.locator('.dock-keys .studio-keys .key-white').first().dispatchEvent('pointerdown', { button: 0 });
  expect(await noteAt(page, 1, 4)).toBe(expected);
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(6);
  // The upper row too: the key for Q is an octave above Z's.
  await page.locator('.dock-keys .studio-keys .key[data-note="' + (expected + 12) + '"]').dispatchEvent('pointerdown', { button: 0 });
  expect(await noteAt(page, 1, 6)).toBe(expected + 12);
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(8);
  // One undo takes back one note.
  expect(before).toBe(false);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await noteAt(page, 1, 6)).toBe(null);
  expect(await noteAt(page, 1, 4)).toBe(expected);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await noteAt(page, 1, 4)).toBe(null);
});

test('with edit mode off a click on a dock key only sounds the note, as its computer key does', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false, channel: 0, row: 0, field: 'note', octave: 3 }));
  await openKeys(page);
  await page.locator('.dock-keys .studio-keys .key-white').first().dispatchEvent('pointerdown', { button: 0 });
  expect(await noteAt(page, 0, 0)).toBe(null);
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(0);
  expect(await page.evaluate(() => window.App.ui.app.store.canUndo())).toBe(false);
});

test('on the Sound stage a click on a dock key sets the Test note and writes nothing', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, channel: 0, row: 0, field: 'note', octave: 3 }));
  await page.locator('.stage-tab[data-stage="sound"]').click();
  await expect(page.locator('section.studio')).toBeVisible();
  await page.getByRole('tab', { name: 'Keyboard' }).click();
  const key = page.locator('.dock-keys .studio-keys .key-white').nth(2);
  const note = await key.getAttribute('data-note');
  await key.dispatchEvent('pointerdown', { button: 0 });
  await expect(key).toHaveClass(/lit/);
  expect(await noteAt(page, 0, 0)).toBe(null);
  expect(Number(note)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.App.ui.app.store.canUndo())).toBe(false);
});
