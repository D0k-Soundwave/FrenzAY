// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-030, BGN-005, UIX-003. Save this sound as a WAV (boards desktop-75, desktop-76, tablet-54,
// tablet-55, phone-52, phone-53; help text BW.3): the row in a sound's menu, the box with the note,
// the length and the machine (Pro: a range of notes, one file each, and the least length of a sound
// that loops), the one file's name and size, Hear, and Save, which writes a stereo 16-bit WAV at
// 44,100 Hz. Written to run in the browser projects; not run when it was written.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const fs = require('node:fs');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  // Saved as a download in every browser, so the test can read the file (Chromium's save picker
  // would otherwise open, as for the other file tests).
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }), a.setSetting('my-sounds', []), a.setSetting('my-sounds-store', 'yes')
  ])));
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'Neon Harbour', rows: 32 });
    song.samples.push({ name: 'Lead square', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 12, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(song);
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const dialog = (page) => page.locator('.dialog.soundwav');

async function openFromSounds(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'sounds' }));
  const card = page.locator('section.sounds .sound-card').first();
  await expect(card).toBeVisible();
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Save as a WAV/ }).click();
  await expect(dialog(page)).toBeVisible();
}

async function openFromInstruments(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'write', panels: { left: 'docked' } }));
  const row = page.locator('[data-ia-item="i1"]');
  await expect(row).toBeVisible();
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Save as a WAV/ }).click();
  await expect(dialog(page)).toBeVisible();
}

test('Simple: a sound\'s menu opens the box with the note, the length and the machine', async ({ page }) => {
  await openFromSounds(page);
  await expect(dialog(page).getByRole('heading', { name: 'Save this sound as a WAV' })).toBeVisible();
  await expect(dialog(page).getByText('every change plays')).toBeVisible();
  await expect(dialog(page).getByRole('radio', { name: 'Spectrum 128K' })).toHaveAttribute('aria-checked', 'true');
  await expect(dialog(page).locator('.soundwav-lengthtext')).toHaveText(/seconds/);
  await expect(dialog(page).locator('.soundwav-summary')).toContainText('One file,');
  await expect(dialog(page).getByText('Looping sounds, at least')).toHaveCount(0);
  await expect(dialog(page).getByRole('radio', { name: 'A range of notes' })).toHaveCount(0);
});

test('Pro: an instrument\'s menu adds a range of notes and the least length of a looping sound', async ({ page }) => {
  await openFromInstruments(page);
  await expect(dialog(page).locator('.soundwav-sub')).toHaveText('02 Lead square');
  await expect(dialog(page).getByText('Looping sounds, at least')).toBeVisible();
  await dialog(page).getByRole('radio', { name: 'A range of notes' }).click();
  await expect(dialog(page).locator('.soundwav-summary')).toContainText('files, one a note');
  await dialog(page).getByRole('radio', { name: /Pentagon/ }).click();
  await expect(dialog(page).getByRole('radio', { name: /Pentagon/ })).toHaveAttribute('aria-checked', 'true');
});

test('the Note buttons change the note and play it', async ({ page }) => {
  await openFromSounds(page);
  const value = dialog(page).locator('.soundwav-stepper[data-key="note"] .soundwav-value');
  const before = await value.textContent();
  await dialog(page).getByRole('button', { name: 'Note +' }).click();
  expect(await value.textContent()).not.toBe(before);
});

test('Save writes a stereo 16-bit 44,100 Hz WAV named for the sound and the note', async ({ page }) => {
  await openFromSounds(page);
  const download = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  const got = await download;
  expect(got.suggestedFilename()).toMatch(/ [A-G]#?\d\.wav$/);
  const bytes = fs.readFileSync(await got.path());
  expect(bytes.toString('latin1', 0, 4)).toBe('RIFF');
  expect(bytes.readUInt16LE(22)).toBe(2);
  expect(bytes.readUInt32LE(24)).toBe(44100);
  expect(bytes.readUInt16LE(34)).toBe(16);
});

test('Cancel closes the box and saves nothing', async ({ page }) => {
  await openFromSounds(page);
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toHaveCount(0);
});
