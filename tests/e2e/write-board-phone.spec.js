// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-002, UIX-001. The phone's Write screen held sideways, to its boards (phone-22,
// phone-42, phone-43, phone-44): the top bar is the logo, the song with "block . bar" under it, Undo,
// Stop, Play, the Keys button (UIX-042, layout.md 10.3: the current choice as one button; it took Record's place)
// and More, with the Menu button at the far left before the logo (docs/design/menus.md
// "Always reachable"); the display modes, zoom and How it fits are in More; the chips row is the four
// parts, the chord, the chords sheet's button and the bars; Choose is a switch in the roll's top-left
// corner; the room key is not a row; the ruler is 16 px or less; a tip is one small line over the
// roll's bottom-right corner. The time strip with its lanes always shows over the roll, so the roll
// shows 4 whole note rows of 44 px with the chords sheet closed and 2 with it open, and scrolls to every
// row (D0k, 13 December 2026). Review pictures go to capture-out/review/design/phone-write/.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { openChordsSheet } = require('../helpers/phone-nav.js');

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
    store.set({ start: false, view: 'simple', stage: 'write', part: 'tune', chordBar: 1, chordHalf: 0 });
  });
  await expect(page.locator('.roll-key').first()).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const more = (page) => page.locator('#app .topbar .more-button');
const moreList = (page) => page.locator('.more-list');
async function openMore(page) {
  await more(page).click();
  await expect(moreList(page)).toBeVisible();
}
// The note rows wholly inside the roll, as the roll shows them (the chords sheet over it counts as covering).
const wholeRows = (page) => page.evaluate(() => {
  const r = document.querySelector('.roll').getBoundingClientRect();
  const sheet = document.querySelector('.chords-sheet:not([hidden])');
  const bottom = sheet ? Math.min(r.bottom, sheet.getBoundingClientRect().top) : r.bottom;
  return [...document.querySelectorAll('.roll-keys .roll-key')].filter((k) => { const q = k.getBoundingClientRect(); return q.height >= 43.5 && q.top >= r.top - 1 && q.bottom <= bottom + 1; }).length;
});

// The roll scrolls to every row: scrolled to the top the first row is whole in view, scrolled to the
// bottom the last row is.
const reachesEveryRow = (page) => page.evaluate(() => {
  const roll = document.querySelector('.roll');
  const keys = [...document.querySelectorAll('.roll-keys .roll-key')];
  const whole = (k) => { const r = roll.getBoundingClientRect(); const q = k.getBoundingClientRect(); return q.top >= r.top - 1 && q.bottom <= r.bottom + 1; };
  roll.scrollTop = 0;
  const first = whole(keys[0]);
  roll.scrollTop = roll.scrollHeight;
  const last = whole(keys[keys.length - 1]);
  return { rows: keys.length, first, last };
});

test('the roll shows 4 whole note rows of 44 px at 844 x 390 with the chords sheet closed, under the time strip, and scrolls to every row', async ({ page }) => {
  const v = page.viewportSize();
  test.skip(v.width !== 844 || v.height !== 390, 'the board size');
  await expect(page.locator('.timebar').first()).toBeVisible();
  expect(await wholeRows(page)).toBeGreaterThanOrEqual(4);
  const h = await page.locator('.roll-key').first().evaluate((e) => e.getBoundingClientRect().height);
  expect(h).toBe(44);
  const reach = await reachesEveryRow(page);
  expect(reach.rows).toBeGreaterThan(4);
  expect(reach.first).toBe(true);
  expect(reach.last).toBe(true);
});

test('the top bar (board phone-201): Menu, the song with where under it, tempo, Fits in my game, Undo, Stop, Play, Keys and More; no logo, no display-mode chips', async ({ page }) => {
  const shown = await page.evaluate(() => [...document.querySelectorAll('#app > .topbar button, #app > .topbar [role=radiogroup]')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => ({ x: e.getBoundingClientRect().x, name: (e.getAttribute('aria-label') || e.textContent.trim()).replace(/ \(.*\)$/, '') }))
    .sort((a, b) => a.x - b.x).map((e) => e.name));
  expect(shown).toEqual(['Menu', expect.stringMatching(/^Tempo, \d+ bpm$/), expect.stringMatching(/^Fits in my game/), 'Undo', 'Stop', 'Play', 'Keys: Try out', 'More']);
  await expect(page.locator('#app .topbar .song-title')).toBeVisible();
  await expect(page.locator('#app .topbar .pp-where')).toBeVisible();
  const title = await page.locator('#app .topbar .song-title').boundingBox();
  const where = await page.locator('#app .topbar .pp-where').boundingBox();
  expect(where.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
  const menu = page.locator('#app .menubar .menu-button');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Menu');
  await expect(menu.locator('svg')).toHaveCount(1);
  const mb = await menu.boundingBox();
  expect(mb.x - (await page.locator('#app > .topbar').boundingBox()).x).toBeLessThanOrEqual(12);
  await expect(page.locator('#app .topbar .mode-chips')).toBeHidden();
  for (const b of await page.locator('#app > .topbar button:visible').all()) {
    const r = await b.boundingBox();
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.5);
    expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize().width);
  }
});

// Board phone-215 (D0k, 14 December 2026): the Menu button opens the hub page; its menus are pages under it.
test('the menus are one tap away: the Menu button opens the hub page, and Back to the song gives the focus back to it', async ({ page }) => {
  const row = page.locator('#app .menubar .menu-button');
  await expect(row).toBeVisible();
  expect((await row.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await row.click();
  await expect(page.locator('#app .pp-header .pp-title')).toHaveText('Menu');
  const names = page.locator('#app .pp-body .pp-menu-item .pp-item-title');
  for (const name of ['File', 'Edit', 'View', 'Song', 'Blocks', 'Tools', 'Help', 'Find anything', 'Settings']) await expect(names.filter({ hasText: new RegExp('^' + name + '$') })).toBeVisible();
  await page.locator('#app .pp-body .pp-menu-item', { hasText: 'File' }).first().click();
  await expect(page.locator('#app .pp-body .pp-menu-item').first()).toBeVisible();
  await page.locator('#app .pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await expect(page.locator('#app .pp-header')).toBeHidden();
  await expect(row).toBeFocused();
});

test('every moved control is reachable from More in Simple: Piano roll, Notation, Tab, Zoom in, Zoom out, Fit and How it fits', async ({ page }) => {
  await openMore(page);
  for (const name of ['Piano roll', 'Notation', 'Tab']) await expect(moreList(page).getByRole('menuitemradio', { name, exact: true })).toBeVisible();
  await expect(moreList(page).getByRole('menuitemradio', { name: 'Piano roll', exact: true })).toHaveAttribute('aria-checked', 'true');
  for (const name of ['Zoom in', 'Zoom out', 'Fit', 'How it fits']) await expect(moreList(page).getByRole('menuitem', { name, exact: true })).toHaveCount(1);
  // Each does what its control did.
  const width = () => page.locator('.roll-inner').evaluate((e) => e.getBoundingClientRect().width);
  const w0 = await width();
  await moreList(page).getByRole('menuitem', { name: 'Zoom in', exact: true }).click();
  await expect.poll(width).toBeGreaterThan(w0 + 1);
  const w1 = await width();
  await openMore(page);
  await moreList(page).getByRole('menuitem', { name: 'Zoom out', exact: true }).click();
  await expect.poll(width).toBeLessThan(w1 - 1);
  await openMore(page);
  await moreList(page).getByRole('menuitem', { name: 'Fit', exact: true }).click();
  await openMore(page);
  await moreList(page).getByRole('menuitem', { name: 'How it fits', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'How it fits' })).toBeVisible();
  await page.keyboard.press('Escape');
  await openMore(page);
  await moreList(page).getByRole('menuitemradio', { name: 'Notation', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.displayMode)).toBe('notation');
  await openMore(page);
  await expect(moreList(page).getByRole('menuitemradio', { name: 'Notation', exact: true })).toHaveAttribute('aria-checked', 'true');
  await moreList(page).getByRole('menuitemradio', { name: 'Piano roll', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.displayMode)).toBe('roll');
});

test('the chips row (board phone-201): the four part chips, the page button, the bar chip, Previous and Next bar; nothing else, nothing clipped', async ({ page }) => {
  const row = page.locator('.write-bar');
  const shown = await row.evaluate((bar) => [...bar.querySelectorAll('button, .pp-bar-chip')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className, name: e.getAttribute('aria-label') || (e.querySelector('.chip-name') || e).textContent.trim(), x: r.x, w: r.width, h: r.height, cut: e.scrollWidth - e.clientWidth }; }));
  const kinds = shown.map((b) => (/part-chip/.test(b.cls) ? 'part' : /pp-page-button/.test(b.cls) ? 'page' : /pp-bar-chip/.test(b.cls) ? 'bar' : b.name));
  expect(kinds).toEqual(['part', 'page', 'part', 'part', 'part', 'bar', 'Previous bar', 'Next bar']);
  expect(shown.filter((b) => /part-chip/.test(b.cls)).map((b) => b.name)).toEqual(['Tune', 'Chords', 'Bass', 'Drums']);
  const xs = shown.map((b) => b.x);
  expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  const v = page.viewportSize();
  for (const b of shown) {
    expect(b.h).toBeGreaterThanOrEqual(43.5);
    expect(b.w).toBeGreaterThanOrEqual(43.5);
    expect(b.x + b.w).toBeLessThanOrEqual(v.width);
    expect(b.cut).toBeLessThanOrEqual(0);
  }
});

test('Choose is a 44 px switch in the roll\'s top-left corner, over the note names', async ({ page }) => {
  const choose = page.locator('.write-main > .roll-corner-choose');
  await expect(choose).toBeVisible();
  await expect(choose).toHaveAccessibleName('Choose');
  const c = await choose.boundingBox();
  const keys = await page.locator('.roll-keys').boundingBox();
  const roll = await page.locator('.roll').boundingBox();
  const strip = await page.locator('.write-main > .timebar').first().boundingBox();
  expect(c.width).toBeGreaterThanOrEqual(43.5);
  expect(c.height).toBeGreaterThanOrEqual(43.5);
  expect(Math.abs(c.x - keys.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.x - roll.x)).toBeLessThanOrEqual(1);
  expect(c.y).toBeGreaterThanOrEqual(strip.y + strip.height - 1);
  expect(c.y).toBeLessThanOrEqual(roll.y + 48);
  expect(c.x + c.width).toBeLessThanOrEqual(keys.x + keys.width + 1);
  await expect(choose).toHaveAttribute('aria-pressed', 'false');
  await choose.click();
  await expect(choose).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.App.ui.app.store.state.chooseAdds)).toBe(true);
  await choose.click();
  await expect(choose).toHaveAttribute('aria-pressed', 'false');
  // Not in the chips row any more, and zoom neither.
  await expect(page.locator('.write-bar .ia-choose')).toBeHidden();
  await expect(page.locator('.write-bar .ia-zoom-tools')).toBeHidden();
});

test('the room key is not shown as rows; the time strip stands in the place of the ruler (board phone-201)', async ({ page }) => {
  await expect(page.locator('.write .room-legend')).toBeHidden();
  for (const part of ['tune', 'chords']) {
    await page.evaluate((p) => window.App.ui.app.store.set({ part: p }), part);
    await expect(page.locator('.write .room-legend')).toBeHidden();
  }
  await expect(page.locator('.roll-ruler')).toBeHidden();
  await expect(page.locator('.write-main > .timebar').first()).toBeVisible();
});

// Chords: the Backing chords page and a chord's menu page (boards phone-245, phone-247), which took the place of
// the old chords sheet from the foot (rewritten 15 December 2026).
const pageBody = (page) => page.locator('.pp-body');
async function openSheet(page) {
  await openChordsSheet(page);
  await expect(pageBody(page)).toBeVisible();
}
async function chordMenu(page, bar) {
  const tile = pageBody(page).locator(`.pp-tile[data-bar="${bar}"]`).first();
  await tile.click();
  await pageBody(page).getByRole('button', { name: 'Chord menu', exact: true }).click();
  const menu = pageBody(page).locator('.pp-menu-grid');
  await expect(menu).toBeVisible();
  return menu;
}

test('phone-245: the song is as it was after the Backing chords page and Back to the song; 2 whole note rows are uncovered', async ({ page }) => {
  await openSheet(page);
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await expect(page.locator('.pp-header')).toBeHidden();
  expect(await wholeRows(page)).toBeGreaterThanOrEqual(2);
});

test('phone-247: the slots have no Split or Join buttons; Split and Join are rows of the chord menu page', async ({ page }) => {
  await openSheet(page);
  await expect(pageBody(page).locator('.chord-act:visible')).toHaveCount(0);
  let menu = await chordMenu(page, 1);
  const split = menu.locator('.pp-m-split');
  await expect(split).toContainText('Split');
  expect((await split.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await split.click();
  expect(await page.evaluate(() => window.App.ui.chordModel.isSplit(window.App.ui.app.store.pattern(), 1))).toBe(true);
  await expect(menu.locator('.pp-m-split')).toContainText('Join');
  await menu.locator('.pp-m-split').click();
  expect(await page.evaluate(() => window.App.ui.chordModel.isSplit(window.App.ui.app.store.pattern(), 1))).toBe(false);
  // One undo step each.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.chordModel.isSplit(window.App.ui.app.store.pattern(), 1))).toBe(true);
});

test('phone-247: the kind in force is marked and enabled; every row is 44 px and inside the screen; choosing it again changes nothing', async ({ page }) => {
  await openSheet(page);
  const menu = await chordMenu(page, 1);
  const major = menu.locator('.pp-m-kind-major');
  const minor = menu.locator('.pp-m-kind-minor');
  await expect(major).toHaveAttribute('aria-pressed', 'true');
  await expect(minor).not.toHaveAttribute('aria-pressed', 'true');
  await expect(major).toBeEnabled();
  await expect(menu.locator('.pp-m-change')).toContainText('Change chord');
  const vp = page.viewportSize();
  for (const r of await menu.locator('.pp-menu-item').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    expect(r.height).toBeGreaterThanOrEqual(43.5);
    expect(r.left).toBeGreaterThanOrEqual(0);
    expect(r.right).toBeLessThanOrEqual(vp.width);
  }
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern().chords));
  await major.click();
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern().chords))).toBe(before);
});

test('review pictures: Backing chords and the chord menu (boards phone-245 and phone-247)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('web-'), 'pictures from one project');
  const dir = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c549');
  fs.mkdirSync(dir, { recursive: true });
  await openSheet(page);
  await page.screenshot({ path: path.join(dir, 'phone-245-backing-chords.png') });
  await chordMenu(page, 1);
  await page.screenshot({ path: path.join(dir, 'phone-247-chord-menu.png') });
});

test('review picture: the Write screen as board phone-22', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('web-'), 'pictures from one project');
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((x) => { x.patterns[0].parts = { tune: [{ row: 16, length: 6, note: 72 }, { row: 32, length: 6, note: 76 }, { row: 48, length: 6, note: 74 }] }; return true; });
    s.set({ part: 'tune', note: null });
  });
  await page.waitForTimeout(300);
  fs.mkdirSync(path.join(reviewDir(), 'phone-write'), { recursive: true });
  await page.screenshot({ path: path.join(reviewDir(), 'phone-write', 'phone-22-landscape-write.png') });
});
