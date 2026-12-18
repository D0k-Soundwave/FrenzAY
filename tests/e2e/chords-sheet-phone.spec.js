// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-002, BGN-007, EDT-027. Phone chords (boards phone-244 to phone-247, rewritten 15 December 2026 from
// the old sheet from the foot, which the Chords pages replaced): a phone held sideways does everything the chord row
// does elsewhere, on the Backing chords page (the block's bars as big tiles, the choice's buttons) and the chord's menu
// page. The chips row keeps the bar chip and no chord control. Review pictures go to capture-out/review/c549.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');
const { openEdge, backToSong } = require('../helpers/phone-nav.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c549');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layouts only');
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 64 });
    song.key = { fifths: 0, mode: 'minor' };
    const p = song.patterns[0];
    const m = window.App.ui.chordModel;
    m.setChord(p, 0, { root: 9, quality: 'minor' }, 0);
    m.setChord(p, 1, { root: 5, quality: 'major' }, 0);
    m.setChord(p, 2, { root: 0, quality: 'major' }, 0);
    m.setChord(p, 3, { root: 7, quality: 'major' }, 0);
    const store = window.App.ui.app.store;
    store.setSong(song);
    store.set({ start: false, chordBar: 1, chordHalf: 0 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const body = (page) => page.locator('.pp-body');
const tile = (page, bar) => body(page).locator(`.pp-tile[data-bar="${bar}"]`);
const chords = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  return (s.state.song.patterns[s.patternIndex()].chords || []).map((c) => c.bar + ':' + c.root + ':' + c.quality).sort();
});
const chosenBars = (page) => body(page).locator('.pp-tile.chosen').evaluateAll((els) => els.map((e) => Number(e.dataset.bar)));
async function open(page) {
  await backToSong(page);
  await openEdge(page, 'chords');
  await page.locator('.pp-list .pp-item', { hasText: 'Backing chords' }).click();
  await expect(body(page)).toBeVisible();
}
async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

test('phone-201: the chips row holds the bar chip and no chord control; the roll keeps its note rows', async ({ page }) => {
  await expect(page.locator('.chord-control')).toBeHidden();
  await expect(page.locator('.pp-bar-chip')).toBeVisible();
  await expect(page.locator('.chords-sheet')).toHaveCount(0);
  const rows = await page.evaluate(() => {
    const r = document.querySelector('.roll').getBoundingClientRect();
    return [...document.querySelectorAll('.roll-keys .roll-key')].filter((k) => { const q = k.getBoundingClientRect(); return q.top >= r.top - 1 && q.bottom <= r.bottom + 1; }).length;
  });
  // Phone held sideways: the time strip always shows and the roll shows 4 whole rows, scrolling to the rest (D0k,
  // 13 December 2026; measured 14 December 2026: 218 px).
  const v = page.viewportSize();
  expect(rows).toBeGreaterThanOrEqual(v.width === 844 && v.height === 390 ? 4 : 3);
});

test('phone-245: the page shows the block\'s four bars as big tiles, each with its seconds and bar, five finger-sized buttons, nothing off screen', async ({ page }) => {
  await open(page);
  const vp = page.viewportSize();
  await expect(body(page).locator('.pp-tile')).toHaveCount(4);
  const tiles = await body(page).locator('.pp-tile').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  tiles.forEach(([x, y, w, h]) => { expect(h).toBeGreaterThanOrEqual(43.5); expect(w).toBeGreaterThanOrEqual(43.5); expect(x + w).toBeLessThanOrEqual(vp.width + 1); expect(y + h).toBeLessThanOrEqual(vp.height); });
  await expect(tile(page, 0)).toContainText('Bar 1');
  await expect(tile(page, 1)).toContainText('F');
  for (const name of ['Choose several', 'Copy', 'Paste', 'Chord menu', 'Fill for me']) {
    const b = await body(page).getByRole('button', { name, exact: true }).boundingBox();
    expect(b.height, name).toBeGreaterThanOrEqual(43.5);
    expect(b.x + b.width, name).toBeLessThanOrEqual(vp.width);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await shot(page, 'phone-245-chords-backing-tiles');
});

test('phone-246: a tap chooses one; Choose several adds and takes out; the header says how many (1.1)', async ({ page }) => {
  await open(page);
  await tile(page, 1).tap();
  expect(await chosenBars(page)).toEqual([1]);
  await tile(page, 2).tap();
  expect(await chosenBars(page)).toEqual([2]);
  const several = body(page).getByRole('button', { name: 'Choose several', exact: true });
  await several.tap();
  await expect(several).toHaveAttribute('aria-pressed', 'true');
  await tile(page, 0).tap();
  expect(await chosenBars(page)).toEqual([0, 2]);
  await expect(page.locator('.pp-header .pp-sub')).toHaveText('2 bars chosen');
  await tile(page, 2).tap();
  expect(await chosenBars(page)).toEqual([0]);
  await body(page).getByRole('button', { name: 'Choose several', exact: true }).tap();
  await expect(body(page).getByRole('button', { name: 'Choose several', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('phone-246: Copy and Paste on the page; Paste goes on after the chosen bar and shows in the tiles (1.2)', async ({ page }) => {
  await open(page);
  await tile(page, 0).click();
  await body(page).getByRole('button', { name: 'Copy', exact: true }).click();
  await tile(page, 2).click();
  await body(page).getByRole('button', { name: 'Paste', exact: true }).click();
  expect(await chords(page)).toEqual(['0:9:minor', '1:5:major', '2:0:major', '3:9:minor']);
  await expect(tile(page, 3)).toContainText('Am');
});

test('phone-246: with several chosen, Duplicate copies them after the choice and Remove takes them out (1.3)', async ({ page }) => {
  await open(page);
  await body(page).getByRole('button', { name: 'Choose several', exact: true }).click();
  await tile(page, 0).click();
  await tile(page, 1).click();
  await body(page).getByRole('button', { name: 'Remove', exact: true }).click();
  expect(await chords(page)).toEqual(['2:0:major', '3:7:major']);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await tile(page, 0).click();
  await tile(page, 1).click();
  await body(page).getByRole('button', { name: 'Duplicate', exact: true }).click();
  expect(await chords(page)).toEqual(['0:9:minor', '1:5:major', '2:9:minor', '3:5:major']);
});

test('phone-247: a second tap on the chosen chord opens its menu; the rows are 44 px and all on screen; its rows work (1.5)', async ({ page }) => {
  await open(page);
  await tile(page, 1).click();
  await tile(page, 1).click();
  await expect(page.locator('.pp-header .pp-title')).toContainText('bar 2');
  const vp = page.viewportSize();
  const rows = await body(page).locator('.pp-menu-item').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width, r.height]; }));
  rows.forEach(([right, h]) => { expect(h).toBeGreaterThanOrEqual(43.5); expect(right).toBeLessThanOrEqual(vp.width); });
  await body(page).locator('.pp-m-kind-minor').click();
  expect(await chords(page)).toContain('1:5:minor');
  await body(page).locator('.pp-m-split').click();
  await page.locator('.pp-header .pp-up').click();
  await page.locator('.pp-list .pp-item', { hasText: 'Backing chords' }).click();
  await expect(body(page).locator('.pp-tile')).toHaveCount(5);
  await shot(page, 'phone-247-chords-menu-split');
});

test('phone-248: Change chord... in the menu opens the full selector for that bar, and Use it puts the chord in', async ({ page }) => {
  await open(page);
  await tile(page, 1).click();
  await tile(page, 1).click();
  await body(page).locator('.pp-m-change').click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Choose a chord');
  await body(page).locator('.pp-root[data-root="4"]').click();
  await body(page).locator('.pp-select-use').click();
  expect((await chords(page)).filter((c) => c.startsWith('1:'))).toEqual(['1:4:major']);
});

test('phone-245: a block of more than four bars scrolls its tiles sideways, the page itself does not', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 128 });
    song.key = { fifths: 0, mode: 'minor' };
    const m = window.App.ui.chordModel;
    for (let b = 0; b < 8; b++) m.setChord(song.patterns[0], b, { root: [9, 5, 0, 7][b % 4], quality: b % 4 === 0 ? 'minor' : 'major' }, 0);
    store.setSong(song);
    store.set({ chordBar: 0, chordHalf: 0 });
  });
  await open(page);
  await expect(body(page).locator('.pp-tile')).toHaveCount(8);
  const m = await page.evaluate(() => { const t = document.querySelector('.pp-tiles'); return { across: t.scrollWidth - t.clientWidth, page: document.documentElement.scrollWidth - innerWidth }; });
  expect(m.across).toBeGreaterThan(0);
  expect(m.page).toBeLessThanOrEqual(0);
});

test('Back to the song leaves the page, and the Chords button above it returns to the Chords list; the Drums page reaches Chords too', async ({ page }) => {
  await open(page);
  await page.locator('.pp-header .pp-up').click();
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(6);
  await backToSong(page);
  await expect(page.locator('.pp-header')).toBeHidden();
  await page.locator('.part-chip[data-part="drums"]').tap();
  await open(page);
  await expect(body(page).locator('.pp-tile')).toHaveCount(4);
});
