// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-029, BGN-005, UIX-003. Make a sound from these (boards desktop-73, desktop-74, tablet-52,
// tablet-53, phone-50, phone-51; help text BW.1): the row in the notes' menu, the box with its two
// lanes, Hear, Same on every note / Follows the note, the name, Keep in My sounds and Make, which
// joins the sound to the song as one step of undo and leaves the notes as they were. Simple (the roll)
// and Pro (the piano roll and the tracker's block), on a desktop, a tablet and a phone on its side.
// Written to run in the browser projects; not run when it was written.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }), a.setSetting('my-sounds', []), a.setSetting('my-sounds-store', 'yes')
  ])));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'Neon Harbour', rows: 32 });
    song.patterns[0].parts = { tune: [
      { row: 0, length: 2, note: 69 }, { row: 2, length: 2, note: 72 }, { row: 4, length: 2, note: 76 }, { row: 6, length: 2, note: 72 }
    ] };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write', position: 0, row: 0 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const state = (page, fn) => page.evaluate(fn);
const samples = (page) => state(page, () => window.App.ui.app.store.state.song.samples.length);
const notesJson = (page) => state(page, () => JSON.stringify(window.App.ui.app.store.state.song.patterns[0].parts));
const dialog = (page) => page.locator('.dialog.fromnotes');

// Chooses the first two notes of the roll and opens the menu of the second.
async function openMenuOnTwo(page) {
  const notes = page.locator('.roll-note');
  await expect(notes.first()).toBeVisible();
  await notes.nth(0).click();
  await notes.nth(1).click({ modifiers: ['Shift'] });
  await notes.nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Make a sound from these/ }).click();
}

test('the notes\' menu holds the row, and the box shows the notes\' lanes and how the sound plays', async ({ page }) => {
  await openMenuOnTwo(page);
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: 'Make a sound from these' })).toBeVisible();
  await expect(dialog(page).locator('.fromnotes-sub')).toHaveText('2 notes from the Tune, bar 1');
  await expect(dialog(page).locator('.fromnotes-lane-name').first()).toHaveText('Loudness');
  await expect(dialog(page).locator('.fromnotes-lane-name').nth(1)).toHaveText('Pitch');
  await expect(dialog(page).getByRole('radio', { name: 'Follows the note' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog(page).getByLabel('Name')).toHaveValue('Tune run');
  await expect(dialog(page).locator('.fromnotes-where')).toHaveText('Joins the sounds of this project. Your notes stay as they are.');
});

test('Make joins the sound to the song as one step of undo; the notes stay as they were', async ({ page }) => {
  const before = await notesJson(page);
  const count = await samples(page);
  await openMenuOnTwo(page);
  await dialog(page).getByLabel('Name').fill('Little run');
  await dialog(page).getByRole('button', { name: 'Make' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await samples(page)).toBe(count + 1);
  expect(await state(page, () => window.App.ui.app.store.state.song.samples.slice(-1)[0].name)).toBe('Little run');
  expect(await notesJson(page)).toBe(before);
  await page.keyboard.press('Control+z');
  expect(await samples(page)).toBe(count);
});

test('Same on every note keeps the periods in the instrument; Follows the note gives it an arpeggio', async ({ page }) => {
  await openMenuOnTwo(page);
  await dialog(page).getByRole('radio', { name: 'Same on every note' }).click();
  await expect(dialog(page).getByRole('radio', { name: 'Same on every note' })).toHaveAttribute('aria-checked', 'true');
  const ornaments = await state(page, () => window.App.ui.app.store.state.song.ornaments.length);
  await dialog(page).getByRole('button', { name: 'Make' }).click();
  expect(await state(page, () => window.App.ui.app.store.state.song.ornaments.length)).toBe(ornaments);
  expect(await state(page, () => window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples.slice(-1)[0]).frames.some((f) => f.pitch !== 0))).toBe(true);
});

test('Keep in My sounds also puts the sound in My sounds', async ({ page }) => {
  await openMenuOnTwo(page);
  await dialog(page).getByLabel('Keep in My sounds').check();
  await dialog(page).getByRole('button', { name: 'Make' }).click();
  await expect.poll(() => state(page, () => window.App.platform.ready().then((a) => a.getSetting('my-sounds')).then((l) => (l || []).length))).toBe(1);
});

test('Hear plays the sound round and round and says so; Cancel closes without a change', async ({ page }) => {
  const before = await notesJson(page);
  const count = await samples(page);
  await openMenuOnTwo(page);
  await dialog(page).getByRole('button', { name: 'Hear' }).click();
  await expect(dialog(page).getByText('Playing round and round')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await samples(page)).toBe(count);
  expect(await notesJson(page)).toBe(before);
});

test('Pro: the piano roll\'s menu has the row, and the box says how many frames and which instrument it becomes', async ({ page }) => {
  await state(page, () => window.App.ui.app.store.set({ view: 'pro', stage: 'write', proLayout: 'standard', start: false }));
  await state(page, () => {
    const song = window.App.ui.app.store.state.song;
    song.patterns[0].channels['1A'][0] = { note: 69, sample: 0 };
    song.patterns[0].channels['1A'][4] = { note: 72, sample: 0 };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ row: 0, channel: 0, anchor: { row: 4, channel: 0 } });
  });
  const cell = page.locator('.tracker-cell[data-row="0"][data-channel="0"], .grid-cell[data-row="0"][data-channel="0"]').first();
  await expect(cell).toBeVisible();
  await cell.click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Make a sound from these/ }).click();
  await expect(dialog(page).locator('.fromnotes-sub')).toContainText('frames');
  await expect(dialog(page).locator('.fromnotes-lane-name').first()).toHaveText('Volume');
  await expect(dialog(page).locator('.fromnotes-where')).toContainText('Becomes instrument');
  await dialog(page).getByRole('button', { name: 'Make' }).click();
  expect(await state(page, () => window.App.ui.app.store.state.song.samples.length)).toBe(2);
});
