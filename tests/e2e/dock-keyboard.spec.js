// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-024, UIX-042, UIX-002, NFR-011. The one keyboard dock on a desktop (board desktop-215b): the bottom dock's
// Keyboard tab, switched on and off by the Keys box's keyboard button, Alt+K and its own Hide. Octave with the range
// its keys cover, Size, the line naming what the Keys choice does, two octaves and the top C, Rest, Delete and Hide.
// A click on a key does what its computer key does: it plays the note and, in edit mode where the computer key
// writes a note, writes it at the cursor and moves on by Step, as one step of undo. On the Sound stage it plays and
// sets the Test note. In Simple view the same dock sits under the work area; while recording its line says so.
// Review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { reviewDir } = require('../helpers/review-dir.js');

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
const dockKeys = (page) => page.locator('.dock-keys .touch-dock');

async function openKeys(page) {
  await page.getByRole('tab', { name: 'Keyboard' }).click();
  await expect(dockKeys(page).locator('.key').first()).toBeVisible({ timeout: 10000 });
}

test('in edit mode a click on a dock key writes its note at the cursor, moves by Step, and is one undo step', async ({ page }) => {
  const set = (patch) => page.evaluate((p) => window.App.ui.app.store.set(p), patch);
  await set({ editMode: true, channel: 1, row: 4, field: 'note', step: 2, octave: 3, instrument: null });
  await openKeys(page);
  // Z is the lowest key of the keyboard: the note the computer key Z writes.
  const expected = await page.evaluate(() => window.App.ui.tracker.keyToNote('z', window.App.ui.app.store.state.octave, false));
  const before = await page.evaluate(() => window.App.ui.app.store.canUndo());
  await dockKeys(page).locator('.key-white').first().dispatchEvent('pointerdown', { button: 0 });
  expect(await noteAt(page, 1, 4)).toBe(expected);
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(6);
  // The upper row too: the key for Q is an octave above Z's.
  await dockKeys(page).locator('.key[data-note="' + (expected + 12) + '"]').dispatchEvent('pointerdown', { button: 0 });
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
  await dockKeys(page).locator('.key-white').first().dispatchEvent('pointerdown', { button: 0 });
  expect(await noteAt(page, 0, 0)).toBe(null);
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(0);
  expect(await page.evaluate(() => window.App.ui.app.store.canUndo())).toBe(false);
});

test('on the Sound stage a click on a dock key sets the Test note and writes nothing', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, channel: 0, row: 0, field: 'note', octave: 3 }));
  await page.locator('.stage-tab[data-stage="sound"]').click();
  await expect(page.locator('section.studio')).toBeVisible();
  await page.getByRole('tab', { name: 'Keyboard' }).click();
  const key = dockKeys(page).locator('.key-white').nth(2);
  const note = await key.getAttribute('data-note');
  await key.dispatchEvent('pointerdown', { button: 0 });
  await expect(key).toHaveClass(/lit/);
  await expect(page.locator('section.studio .studio-test')).toContainText(await key.getAttribute('aria-label'));
  expect(await noteAt(page, 0, 0)).toBe(null);
  expect(Number(note)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.App.ui.app.store.canUndo())).toBe(false);
  // The line says the keys only play here.
  await expect(dockKeys(page).locator('.key-dock-does')).toHaveText('Plays the sound \u00b7 writes nothing');
});

test('the dock\'s pieces: Octave and its range, Size, the Keys line, two octaves and the top C, Rest, Delete and Hide', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ octave: 4, keys: 'write' }));
  await openKeys(page);
  const d = dockKeys(page);
  await expect(d.locator('.key-white')).toHaveCount(15);
  await expect(d.locator('.key-dock-range')).toHaveText('C-4 to C-6');
  await d.getByRole('button', { name: 'Octave up', exact: true }).click();
  await expect(d.locator('.key-dock-range')).toHaveText('C-5 to C-7');
  expect(await page.evaluate(() => window.App.ui.app.store.state.octave)).toBe(5);
  // The Note names setting's other form follows.
  await page.evaluate(() => window.App.ui.app.store.set({ noteNames: 'music' }));
  const form = await page.evaluate(() => window.App.ui.tracker.noteName(72));
  await expect(d.locator('.key-dock-range')).toContainText(form);
  // The line names the Keys choice and what it does.
  await expect(d.locator('.key-dock-choice')).toHaveText('Write');
  await expect(d.locator('.key-dock-does')).toHaveText('keys write notes at the cursor, then move it on by Step');
  await expect(d.locator('.key-dock-computer')).toHaveText('your computer keys play these keys too');
  for (const name of ['Rest', 'Delete', 'Hide']) await expect(d.getByRole('button', { name, exact: true })).toBeVisible();
  // Size: the keys grow to the next height, and the dock with them.
  const before = await d.locator('.keyboard').evaluate((e) => e.getBoundingClientRect().height);
  const name = await d.locator('.key-dock-size-name').textContent();
  await d.getByRole('button', { name: 'Larger', exact: true }).click();
  await expect(d.locator('.key-dock-size-name')).not.toHaveText(name);
  const after = await d.locator('.keyboard').evaluate((e) => e.getBoundingClientRect().height);
  expect(after).toBeGreaterThan(before + 10);
  // Hide: the keyboard goes; the mixer comes back on the dock.
  await d.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(d).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Mixer' })).toHaveAttribute('aria-selected', 'true');
});

test('the Keys box\'s keyboard button and Alt+K switch the dock on and off', async ({ page }) => {
  const button = page.locator('.keys-box .keys-keyboard');
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(dockKeys(page)).toBeVisible();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('tab', { name: 'Keyboard' })).toHaveAttribute('aria-selected', 'true');
  await button.click();
  await expect(dockKeys(page)).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  // Alt+K, from a folded dock too: the dock opens on its Keyboard tab.
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' } }));
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Alt+KeyK');
  await expect(dockKeys(page)).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.state.panels.bottom)).toBe('dock');
  await page.keyboard.press('Alt+KeyK');
  await expect(dockKeys(page)).toBeHidden();
  // The status line names the computer keys Q to I.
  await expect(page.locator('.status-hint')).toContainText('Q\u2013I');
});

test('every button of the dock is at least 44 px, and so is a white key (UIX-002)', async ({ page }) => {
  await openKeys(page);
  const small = await dockKeys(page).locator('button:visible, select:visible').evaluateAll((els) => els
    .filter((e) => !e.classList.contains('key'))
    .map((e) => [e.getAttribute('aria-label') || e.textContent.trim().slice(0, 12), e.getBoundingClientRect()])
    .filter(([, r]) => Math.min(r.width, r.height) < 43.5)
    .map(([n, r]) => n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)));
  expect(small).toEqual([]);
  const key = await dockKeys(page).locator('.key-white').first().evaluate((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  expect(key.h).toBeGreaterThanOrEqual(44);
  // At the board's size a white key is never under 44 px wide (board desktop-215b).
  if (page.viewportSize().width >= 1440) expect(key.w).toBeGreaterThanOrEqual(44);
});

test('Simple view: the keyboard under the work area; while recording the line says Record and where the notes go', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'write', start: false }));
  const host = page.locator('.simple-keys');
  await expect(host).toBeHidden();
  await page.locator('.keys-box .keys-keyboard').click();
  await expect(host.locator('.touch-dock')).toBeVisible();
  await expect(host.locator('.key-white')).toHaveCount(15);
  // No grid in Simple: no Size, Rest or Delete.
  for (const sel of ['.key-dock-size', '.touch-rest', '.touch-delete']) await expect(host.locator(sel)).toBeHidden();
  await page.evaluate(() => window.App.ui.app.store.set({ recording: 'on' }));
  await expect(host.locator('.key-dock-choice')).toHaveText('Record');
  await expect(host.locator('.key-dock-does')).toHaveText('play along after the one-bar count-in; notes go into Tune');
  await expect(host.locator('.key-dock-foot')).toHaveText('Notes go into the chosen part');
  await page.evaluate(() => window.App.ui.app.store.set({ recording: null }));
  await page.keyboard.press('Alt+KeyK');
  await expect(host).toBeHidden();
});

test('review pictures: the desktop dock and the Simple Record inset (board desktop-215b)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.indexOf('chromium') === -1, 'one picture, at the board size');
  const out = reviewDir();
  await page.evaluate(() => window.App.ui.app.store.set({ octave: 4, keys: 'write', editMode: true }));
  await openKeys(page);
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-215b-dock.png') });
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'write', start: false }));
  await page.locator('.keys-box .keys-keyboard').click();
  await page.evaluate(() => window.App.ui.app.store.set({ recording: 'on' }));
  await expect(page.locator('.simple-keys .key-dock-foot')).toBeVisible();
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-215b-simple-record.png') });
  await page.evaluate(() => window.App.ui.app.store.set({ recording: null }));
});
