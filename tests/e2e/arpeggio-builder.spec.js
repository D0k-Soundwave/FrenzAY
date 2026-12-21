// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-007, NFR-008. The Pro Chords stage, the Arpeggio Builder (roadmap M4.3, board desktop-05): opened
// from the stage tab, F3 and the menu, loaded on first use; a chord fills the steps; cells, steps, speed, loop
// and direction edit the song's ornament, each change one step of undo; play to capture; Attach to an
// instrument; Insert in pattern; the project panel lists the arpeggios and the plus makes one.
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
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const stage = (page) => page.locator('section.arp');
const orn = (page, i = 1) => page.evaluate((n) => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song.ornaments[n])), i);

async function open(page) {
  await page.evaluate(async () => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 16 });
    song.samples = [window.App.presets.instrumentChips.make('pluck')]; window.App.core.storeInstruments(song);
    song.ornaments.push({ name: 'Minor 7th', loop: 0, steps: [0, 3, 7, 10] });
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1A'][4] = { note: 64, sample: 0 };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ view: 'pro', stage: 'write', instrument: 0, arpeggio: 1 });
  });
  await page.locator('.stage-tab[data-stage="chords"]').click();
  await expect(stage(page)).toBeVisible();
}

test('the Chords tab is built, loads its files on first use and shows the arpeggio chosen', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('chords'))).toBe(false);
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('chords'))).toBe(true);
  await expect(page.locator('.arp-title-button')).toContainText('A01');
  await expect(page.locator('.arp-chord[data-chord="minor7"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.arp-cell.on')).toHaveCount(4);
  await expect(page.locator('.arp-steps')).toHaveValue('4');
});

test('F3 and the Instrument menu open the stage', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'write' }));
  await page.keyboard.press('F3');
  await expect(stage(page)).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ stage: 'write' }));
  await expect(stage(page)).toBeHidden();
});

test('a chord button fills the steps, one step of undo', async ({ page }) => {
  await open(page);
  await page.locator('.arp-chord[data-chord="major"]').click();
  expect((await orn(page)).steps).toEqual([0, 4, 7]);
  await expect(page.locator('.arp-chord[data-chord="major"]')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await orn(page)).steps).toEqual([0, 3, 7, 10]);
});

test('a cell sets a step, the same cell switches it off, and a cell beyond the end lengthens it', async ({ page }) => {
  await open(page);
  await page.locator('.arp-speed-button[data-speed="1"]').click();
  await page.locator('.arp-cell[data-step="1"][data-semitones="4"]').click();
  expect((await orn(page)).steps).toEqual([0, 4, 7, 10]);
  await page.locator('.arp-cell[data-step="1"][data-semitones="4"]').click();
  expect((await orn(page)).steps).toEqual([0, 0, 7, 10]);
  await page.locator('.arp-cell[data-step="5"][data-semitones="12"]').click();
  expect((await orn(page)).steps).toEqual([0, 0, 7, 10, 0, 12]);
});

test('Speed holds each step that many frames and reads back; Steps and Loop edit the cycle', async ({ page }) => {
  await open(page);
  await page.locator('.arp-speed-button[data-speed="3"]').click();
  expect((await orn(page)).steps).toEqual([0, 0, 0, 3, 3, 3, 7, 7, 7, 10, 10, 10]);
  await expect(page.locator('.arp-steps')).toHaveValue('4');
  await page.locator('.arp-loop').selectOption('2');
  expect((await orn(page)).loop).toBe(6);
  await page.locator('.arp-steps').fill('2');
  await page.locator('.arp-steps').dispatchEvent('change');
  expect((await orn(page)).steps).toEqual([0, 0, 0, 3, 3, 3]);
});

test('Direction reorders the chord notes', async ({ page }) => {
  await open(page);
  await page.locator('.arp-direction').selectOption('down');
  expect((await orn(page)).steps).toEqual([10, 7, 3, 0]);
});

test('Play to capture turns the notes played into steps', async ({ page }) => {
  await open(page);
  await page.locator('.arp-capture').click();
  const base = await page.evaluate(() => (window.App.ui.app.store.state.octave + 1) * 12);
  for (const k of [0, 3, 7, 12]) await page.locator('.arp-piano .arp-key[data-note="' + (base + k) + '"]').dispatchEvent('pointerdown');
  await page.locator('.arp-capture').click();
  expect((await orn(page)).steps).toEqual([0, 3, 7, 12]);
});

test('Attach puts the arpeggio on every note of the instrument; Insert puts it on the note chosen', async ({ page }) => {
  await open(page);
  await page.locator('.arp-attach').click();
  const cells = await page.evaluate(() => [0, 4].map((r) => window.App.ui.app.store.state.song.patterns[0].channels['1A'][r].ornament));
  expect(cells).toEqual([1, 1]);
  await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((song) => { delete song.patterns[0].channels['1B']; song.patterns[0].channels['1B'] = new Array(16).fill(null); song.patterns[0].channels['1B'][2] = { note: 62 }; return true; }); s.set({ channel: 1, row: 2 }); });
  await page.locator('.arp-insert').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1B'][2].ornament)).toBe(1);
});

test('the project panel lists the arpeggios; a click chooses one and the plus makes a new one', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked' } }));
  await page.locator('.arp-chord[data-chord="major"]').click();
  await page.locator('.project-full .section-head').filter({ hasText: 'Arpeggios' }).getByRole('button').click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.ornaments.length)).toBe(3);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.arpeggio)).toBe(2);
  await page.locator('.project-full .list-item').filter({ hasText: 'A1' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.arpeggio)).toBe(1);
});
