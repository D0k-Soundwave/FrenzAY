// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-039. Pro's tracker shows the ornament column in two characters in
// a song holding ornaments past F (up to 255, the song's own limit), every
// cell of the column alike, an empty place included; one character while
// every ornament number is 0 to F. In the app opened from the folder.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.load('pro'));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_, 'errors on the page').toEqual([]); });

// A song of cells holding `count` ornaments, channel A naming `named` on rows 0, 1, ... and row 3 empty.
const open = (page, count, named) => page.evaluate(({ count, named }) => {
  const App = window.App, store = App.ui.app.store;
  const s = App.core.createSong({ title: 'Ornaments', rows: 16 });
  while (s.ornaments.length < count) s.ornaments.push({ name: '', loop: 0, steps: [0, 3, 7] });
  const a = App.core.songChips.cellsAt(s.patterns[0], App.core.songChips.addressesFor(1)[0]);
  named.forEach((n, row) => { a[row] = { note: 60, sample: App.core.instrumentIdAt(s, 0), ornament: n }; });
  store.setSong(s);
  store.set({ start: false, view: 'pro', proLayout: 'standard', displayMode: 'grid', position: 0, row: 0, channel: 0 });
}, { count, named });

const column = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.tracker .tracker-cell[data-channel="0"]')).slice(0, 4).map((el) => {
  const f = el.querySelector('.f-ornament');
  return { text: f.textContent, width: Math.round(f.getBoundingClientRect().width * 10) / 10 };
}));

test('past F the ornament column is two characters, every cell alike; up to F it is one', async ({ page }) => {
  expect(await page.evaluate(() => window.App.core.SONG_LIMITS.ornaments)).toBe(255);
  await open(page, 255, [254, 39, 3]);
  await expect(page.locator('.tracker .tracker-cell[data-channel="0"][data-row="0"] .f-ornament')).toHaveText('FE');
  const wide = await column(page);
  expect(wide.map((c) => c.text)).toEqual(['FE', '27', '03', wide[3].text]);
  expect(wide.every((c) => c.width === wide[0].width), JSON.stringify(wide)).toBe(true);

  await open(page, 16, [15, 3]);
  await expect(page.locator('.tracker .tracker-cell[data-channel="0"][data-row="0"] .f-ornament')).toHaveText('F');
  const narrow = await column(page);
  expect(narrow[1].text).toBe('3');
  expect(narrow[0].width).toBeLessThan(wide[0].width);
});
