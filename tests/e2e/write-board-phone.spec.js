// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-002, UIX-001. The phone's Write screen held sideways, to its boards (phone-22,
// phone-42, phone-43, phone-44): the top bar is the logo, the song with "block . bar" under it, Undo,
// Stop, Play, Record and More, with the Menu button at the far left before the logo (docs/design/menus.md
// "Always reachable"); the display modes, zoom and How it fits are in More; the chips row is the four
// parts, the chord, the chords sheet's button and the bars; Choose is a switch in the roll's top-left
// corner; the room key is not a row; the ruler is 16 px or less; a tip is one small line over the
// roll's bottom-right corner. The time strip with its lanes always shows over the roll, so the roll
// shows 4 whole note rows of 44 px with the chords sheet closed and 2 with it open, and scrolls to every
// row (D0k, 13 December 2026). Review pictures go to capture-out/review/design/phone-write/.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { reviewDir } = require('../helpers/review-dir.js');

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

test('the top bar: logo, the song with where under it, Undo, Stop, Play, Record and More, the Menu button at the far left; no display-mode chips', async ({ page }) => {
  const shown = await page.evaluate(() => [...document.querySelectorAll('#app > .topbar button, #app > .topbar [role=radiogroup]')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => ({ x: e.getBoundingClientRect().x, name: (e.getAttribute('aria-label') || e.textContent.trim()).replace(/ \(.*\)$/, '') }))
    .sort((a, b) => a.x - b.x).map((e) => e.name));
  expect(shown).toEqual(['Menu', 'Undo', 'Stop', 'Play', 'Record', 'More']);
  await expect(page.locator('#app .topbar .logo')).toBeVisible();
  await expect(page.locator('#app .topbar .song-title')).toBeVisible();
  await expect(page.locator('#app .topbar .simple-where')).toBeVisible();
  const title = await page.locator('#app .topbar .song-title').boundingBox();
  const where = await page.locator('#app .topbar .simple-where').boundingBox();
  expect(where.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
  // The Menu button: icon and the word (the word goes only below 400 px), before the logo, at the far left.
  const menu = page.locator('#app .menubar .menu-button');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Menu');
  await expect(menu.locator('svg')).toHaveCount(1);
  const mb = await menu.boundingBox();
  const logo = await page.locator('#app .topbar .logo').boundingBox();
  expect(mb.x).toBeLessThan(logo.x);
  // The top bar starts right of the rail of stages: the button is at its far left.
  expect(mb.x - (await page.locator('#app > .topbar').boundingBox()).x).toBeLessThanOrEqual(12);
  await expect(page.locator('#app .topbar .mode-chips')).toBeHidden();
  for (const b of await page.locator('#app > .topbar button:visible').all()) {
    const r = await b.boundingBox();
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.5);
    expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize().width);
  }
});

test('the menus are one tap away: the Menu button opens the menu sheet, and Escape gives the focus back to it', async ({ page }) => {
  const row = page.locator('#app .menubar .menu-button');
  await expect(row).toBeVisible();
  expect((await row.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await row.click();
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await expect(names).toBeVisible();
  for (const name of ['File', 'Edit', 'View', 'Song', 'Blocks', 'Sounds', 'Tools', 'Help']) await expect(names.getByRole('menuitem', { name, exact: true })).toBeVisible();
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(page.getByRole('menu', { name: 'File', exact: true }).locator('[role^=menuitem]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(names).toBeHidden();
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

test('the chips row: the four part chips, the chord control, the chords sheet\'s button, Previous and Next bar, the Palette button; nothing else, nothing clipped', async ({ page }) => {
  const row = page.locator('.write-bar');
  const shown = await row.evaluate((bar) => [...bar.querySelectorAll('button')]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className, name: e.getAttribute('aria-label') || (e.querySelector('.chip-name') || e).textContent.trim(), x: r.x, w: r.width, h: r.height, cut: e.scrollWidth - e.clientWidth }; }));
  const kinds = shown.map((b) => (/part-chip/.test(b.cls) ? 'part' : /chord-control/.test(b.cls) ? 'chord' : /chords-sheet-button/.test(b.cls) ? 'sheet' : b.name));
  // The palette's button sits at the end of the bar (phone boards 126 and 128).
  expect(kinds).toEqual(['part', 'part', 'part', 'part', 'chord', 'sheet', 'Previous bar', 'Next bar', 'Palette']);
  expect(shown.slice(0, 4).map((b) => b.name)).toEqual(['Tune', 'Chords', 'Bass', 'Drums']);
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
  const ruler = await page.locator('.roll-ruler').boundingBox();
  expect(c.width).toBeGreaterThanOrEqual(43.5);
  expect(c.height).toBeGreaterThanOrEqual(43.5);
  expect(Math.abs(c.x - keys.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.x - roll.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.y - ruler.y)).toBeLessThanOrEqual(1);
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

test('the room key is not shown as rows; the ruler is 16 px or less', async ({ page }) => {
  await expect(page.locator('.write .room-legend')).toBeHidden();
  for (const part of ['tune', 'chords']) {
    await page.evaluate((p) => window.App.ui.app.store.set({ part: p }), part);
    await expect(page.locator('.write .room-legend')).toBeHidden();
  }
  const r = await page.locator('.roll-ruler').boundingBox();
  expect(r.height).toBeLessThanOrEqual(16);
  expect(r.height).toBeGreaterThan(0);
});

const sheet = (page) => page.getByRole('group', { name: 'Chords of this block' });
async function openSheet(page) {
  await page.locator('.write-bar .chords-sheet-button').click();
  await expect(sheet(page)).toBeVisible();
}
async function chordMenu(page, bar) {
  await sheet(page).locator(`.chord-slot[data-bar="${bar}"]`).first().click();
  await sheet(page).getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.locator('.popover.ia-menu-two');
  await expect(menu).toBeVisible();
  return menu;
}

test('with the chords sheet open 2 whole note rows stay uncovered', async ({ page }) => {
  await openSheet(page);
  expect(await wholeRows(page)).toBeGreaterThanOrEqual(2);
});

test('the sheet\'s slots have no Split or Join buttons; Split this bar and Join are rows of the chord menu', async ({ page }) => {
  await openSheet(page);
  for (const bar of [0, 1, 2, 3]) {
    await sheet(page).locator(`.chord-slot[data-bar="${bar}"]`).click();
    await expect(sheet(page).locator('.chord-act:visible')).toHaveCount(0);
  }
  let menu = await chordMenu(page, 1);
  const split = menu.getByRole('menuitem', { name: 'Split', exact: true });
  await expect(split).toBeVisible();
  expect((await split.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await split.click();
  expect(await page.evaluate(() => window.App.ui.chordModel.isSplit(window.App.ui.app.store.pattern(), 1))).toBe(true);
  await expect(sheet(page).locator('.chord-act:visible')).toHaveCount(0);
  menu = await chordMenu(page, 1);
  await expect(menu.getByRole('menuitem', { name: 'Split', exact: true })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Join', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.chordModel.isSplit(window.App.ui.app.store.pattern(), 1))).toBe(false);
  // One undo step each.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.chordModel.isSplit(window.App.ui.app.store.pattern(), 1))).toBe(true);
});

test('the chord menu: the Kind heading lines up with the rows; the kind in force has a tick and looks enabled; every row inside the screen', async ({ page }) => {
  await openSheet(page);
  const menu = await chordMenu(page, 1);
  const heading = menu.locator('.menu-heading');
  await expect(heading).toHaveText(/kind/i);
  const label = async (loc) => loc.locator('.menu-label').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; });
  const headLeft = await heading.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; });
  expect(Math.abs(headLeft - (await label(menu.getByRole('menuitem', { name: /^Change chord/ }))))).toBeLessThanOrEqual(1);
  expect(Math.abs(headLeft - (await label(menu.getByRole('menuitem', { name: 'Longer', exact: true }))))).toBeLessThanOrEqual(1);
  const major = menu.getByRole('menuitemradio', { name: 'Major', exact: true });
  const minor = menu.getByRole('menuitemradio', { name: 'Minor', exact: true });
  await expect(major).toHaveAttribute('aria-checked', 'true');
  await expect(minor).toHaveAttribute('aria-checked', 'false');
  await expect(major).toBeEnabled();
  const look = (loc) => loc.evaluate((e) => getComputedStyle(e).color);
  expect(await look(major)).toBe(await look(minor));
  const tick = (loc) => loc.locator('.menu-tick').evaluate((e) => { const b = getComputedStyle(e, '::before'); return b.content !== 'none' && b.content !== '' && parseFloat(b.width) > 0; });
  expect(await tick(major)).toBe(true);
  expect(await tick(minor)).toBe(false);
  // The two kinds' words line up with each other.
  expect(Math.abs((await label(major)) - (await label(minor)))).toBeLessThanOrEqual(1);
  const vp = page.viewportSize();
  for (const r of await menu.locator('.menu-item').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    expect(r.height).toBeGreaterThanOrEqual(43.5);
    expect(r.top).toBeGreaterThanOrEqual(0);
    expect(r.bottom).toBeLessThanOrEqual(vp.height);
  }
  // The kind in force chosen again changes nothing.
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern().chords));
  await major.click();
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern().chords))).toBe(before);
});

test('review pictures: the chords sheet closed and open, and the chord menu (boards phone-42 to phone-44)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.startsWith('web-'), 'pictures from one project');
  const dir = path.join(reviewDir(), 'phone-chords');
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, 'phone-42-chords-sheet-closed.png') });
  await openSheet(page);
  await page.screenshot({ path: path.join(dir, 'phone-43-chords-sheet-open.png') });
  await chordMenu(page, 1);
  await page.screenshot({ path: path.join(dir, 'phone-44-chords-menu.png') });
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
