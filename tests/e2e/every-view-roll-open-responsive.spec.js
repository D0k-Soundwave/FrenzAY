// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Every display edits every song, build job 5 part A: every
// roll (Pro roll, Timeline roll, Simple roll) opens scrolled so the block's
// notes are in view, on the desktop, tablet and phone sizes. With the demo
// song's first block on screen, at least one of its notes is inside the
// roll's visible area (below the sticky strip and ruler) without any scroll
// by hand. An empty block opens on the octave in use.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    if (!(App.presets && App.presets.songs && App.presets.songs.demo && App.ui.startModel)) await App.load('start');
    s.setSong(App.ui.startModel.buildSong(App.presets.songs.demo));
    await App.load('pro');
    await App.load('timeline');
    s.set({ start: false, position: 0, row: 0, channel: 0, part: 'tune' });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_, 'errors on the page').toEqual([]); });

// The notes wholly inside the scroller's view, vertically, below any sticky header it names, and at least
// partly inside it across.
const notesInView = (page, scroller, note, headers) => page.evaluate(([sc, nt, hd]) => {
  const box = Array.from(document.querySelectorAll(sc)).find((e) => e.offsetParent !== null && e.clientHeight > 0);
  if (!box) return { notes: -1, inView: 0 };
  const r = box.getBoundingClientRect();
  let top = r.top;
  hd.forEach((sel) => box.querySelectorAll(sel).forEach((e) => { const b = e.getBoundingClientRect(); if (b.height > 0 && b.bottom <= r.top + r.height / 2) top = Math.max(top, b.bottom); }));
  const bottom = r.top + box.clientHeight;
  const right = r.left + box.clientWidth;
  const all = Array.from(box.querySelectorAll(nt));
  const inView = all.filter((e) => {
    const b = e.getBoundingClientRect();
    return b.height > 0 && b.top >= top - 1 && b.bottom <= bottom + 1 && b.right > r.left && b.left < right;
  }).length;
  return { notes: all.length, inView };
}, [scroller, note, headers || []]);

test('the Pro roll opens on the first block\'s notes', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', proLayout: 'standard', displayMode: 'roll' }));
  await expect(page.locator('[data-ia-view="pro-roll"] .proroll-piece').first()).toBeAttached();
  await expect.poll(async () => (await notesInView(page, '.proroll', '.proroll-piece:not(.proroll-unheard):not(.proroll-shared)', ['.proroll-channels', '.proroll-ruler'])).inView).toBeGreaterThan(0);
});

test('the Timeline roll opens on the first block\'s notes', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', proLayout: 'timeline' }));
  await expect(page.locator('.timeline-roll-note').first()).toBeAttached();
  await expect.poll(async () => (await notesInView(page, '.timeline-roll-body', '.timeline-roll-note')).inView).toBeGreaterThan(0);
});

test('the Simple roll opens on the first block\'s notes', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', displayMode: 'roll' }));
  await expect(page.locator('.roll .roll-note').first()).toBeAttached();
  await expect.poll(async () => (await notesInView(page, '.roll', '.roll-note')).inView).toBeGreaterThan(0);
});

test('an empty block opens the Pro roll on the octave in use', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = JSON.parse(JSON.stringify(store.state.song));
    const empty = JSON.parse(JSON.stringify(song.patterns[song.positions[0]]));
    empty.parts = {};
    empty.channels = window.App.core.songChips.cellsFrom(window.App.core.positionCells(empty).map((col) => col.map(() => null)));
    song.patterns.push(empty);
    song.positions.push(song.patterns.length - 1);
    store.setSong(song);
    store.set({ view: 'pro', proLayout: 'standard', displayMode: 'roll', position: song.positions.length - 1, row: 0, octave: 3 });
  });
  await expect(page.locator('[data-ia-view="pro-roll"] .proroll-key[data-note="54"]')).toBeAttached();
  // F#3, the middle of octave 3, is inside the roll's view.
  await expect.poll(async () => (await notesInView(page, '.proroll', '.proroll-key[data-note="54"]', ['.proroll-channels', '.proroll-ruler'])).inView).toBe(1);
});
