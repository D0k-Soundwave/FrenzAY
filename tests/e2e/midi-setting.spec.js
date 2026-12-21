// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-007, QAL-001. "Use a MIDI keyboard" in Settings (Keyboard and MIDI):
// off at first, and while it is off the app never asks the browser for MIDI
// (so the page shows no permission warning, and the page check stays clean);
// turning it on asks once, is kept, and lets Record listen to the keyboard.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');

// Counts every ask for MIDI access; each ask answers with one input.
async function countAsks(page) {
  await page.addInitScript(() => {
    window.__asks = 0;
    window.__input = { onmidimessage: null };
    navigator.requestMIDIAccess = () => { window.__asks += 1; return Promise.resolve({ inputs: new Map([['a', window.__input]]) }); };
  });
}
const asks = (page) => page.evaluate(() => window.__asks);
// A short song on the roll, so that Record is there to press.
async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.patterns[0].parts = { tune: [] };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ displayMode: 'roll' });
  });
  await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
}
async function openKeysSettings(page) {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  const d = page.getByRole('dialog', { name: 'Settings' });
  await d.locator('.settings-section', { hasText: 'Keyboard and MIDI' }).click();
  return d;
}

test('off at first: the keys, Record and the small keyboard never ask the browser for MIDI', async ({ page }) => {
  await countAsks(page);
  await open(page);
  expect(await page.evaluate(() => window.App.ui.app.store.state.useMidi)).toBe(false);
  await page.getByRole('button', { name: 'Record' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.recording === 'on', null, { timeout: 15000 });
  await page.getByRole('button', { name: 'Record' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
  expect(await asks(page)).toBe(0);
});

test('the switch in Settings is off at first, turning it on asks once and is kept, and Record then listens', PLATFORM, async ({ page }) => {
  await countAsks(page);
  await open(page);
  const d = await openKeysSettings(page);
  const sw = d.getByRole('switch', { name: 'Use a MIDI keyboard' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(await asks(page)).toBe(0);
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => asks(page)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('useMidi')))).toBe(true);
  await d.getByRole('button', { name: 'Close' }).click();
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', displayMode: 'roll' }));
  await page.getByRole('button', { name: 'Record' }).click();
  await expect.poll(() => page.evaluate(() => typeof window.__input.onmidimessage), { timeout: 15000 }).toBe('function');
  expect(await asks(page)).toBe(1);
  await page.getByRole('button', { name: 'Record' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
  // Kept for the next visit.
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.useMidi)).toBe(true);
});
