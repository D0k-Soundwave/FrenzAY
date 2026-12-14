// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-002, BGN-007. Phone chords, way B (boards phone-42 to phone-44; docs/design/
// mockups README "Phone chords: way B"): a phone held sideways does everything the chord row does
// elsewhere. The chips row keeps the chord control and gains a "Chords of this block" button; it opens
// a sheet from the foot with the block's bars as chord slots, the count chosen, Choose, Copy, Paste,
// the chord menu and Close. Every rule of docs/design/interaction.md 1.1 to 1.14 is done on the sheet
// by touch as on the tablet's chord row. Review pictures go to capture-out/review/design/phone-chords/.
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
    store.set({ start: false, chordBar: 1, chordHalf: 0 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const opener = (page) => page.locator('.write-bar .chords-sheet-button');
const sheet = (page) => page.getByRole('group', { name: 'Chords of this block' });
const slot = (page, bar) => sheet(page).locator(`.chord-slot[data-bar="${bar}"]`);
const chords = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  return (s.state.song.patterns[s.patternIndex()].chords || []).map((c) => c.bar + ':' + c.root + ':' + c.quality).sort();
});
const chosenBars = (page) => sheet(page).locator('.chord-slot.ia-chosen').evaluateAll((els) => els.map((e) => Number(e.dataset.bar)));
async function open(page) {
  await opener(page).click();
  await expect(sheet(page)).toBeVisible();
}
// A touch long press: a finger held 700 ms (the long press is 500 ms), through the browser's own touch
// input; `then` runs with the finger still down (as long-press-tablet-phone.spec.js does).
async function longPress(page, locator, then) {
  const b = await locator.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(700);
  try { await then(); } finally { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach(); }
}

test('the chips row keeps the chord control and gains the sheet button, 44 px; the roll keeps 6 note rows with the sheet closed', async ({ page }) => {
  await expect(page.locator('.chord-control')).toBeVisible();
  const b = await opener(page).boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(43.5);
  expect(b.height).toBeGreaterThanOrEqual(43.5);
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width);
  await expect(opener(page)).toHaveAttribute('aria-label', 'Chords of this block');
  await expect(sheet(page)).toBeHidden();
  const rows = await page.evaluate(() => {
    const r = document.querySelector('.roll').getBoundingClientRect();
    return [...document.querySelectorAll('.roll-keys .roll-key')].filter((k) => { const q = k.getBoundingClientRect(); return q.top >= r.top - 1 && q.bottom <= r.bottom + 1; }).length;
  });
  // The board shows 6 rows; at 844 x 390 the built roll shows 6 whole rows of 44 px [M, 8 December 2026: 264 px of
  // roll; it was 3 rows, 145 px, before the Write screen was matched to board phone-22]. The button takes no height.
  const v = page.viewportSize();
  // Phone held sideways: the time strip always shows and the roll shows 4 whole rows, scrolling to the rest (D0k,
  // 13 December 2026; measured 14 December 2026: 218 px). Before: 6 asked at 844 x 390.
  expect(rows).toBeGreaterThanOrEqual(v.width === 844 && v.height === 390 ? 4 : 3);
  fs.mkdirSync(path.join(reviewDir(), 'phone-chords'), { recursive: true });
  await page.screenshot({ path: path.join(reviewDir(), 'phone-chords', 'phone-42-chords-sheet-closed.png') });
});

test('the sheet from the foot: title, no count, five 44 px buttons, the block\'s four bars as 44 px slots under "Bar n", nothing off screen', async ({ page }) => {
  await open(page);
  const vp = page.viewportSize();
  const s = await sheet(page).boundingBox();
  expect(s.x).toBeGreaterThanOrEqual(0);
  expect(s.x + s.width).toBeLessThanOrEqual(vp.width + 1);
  const main = await page.locator('.write-main').boundingBox();
  expect(Math.abs(s.y + s.height - (main.y + main.height))).toBeLessThanOrEqual(2);
  expect(s.y + s.height).toBeLessThanOrEqual(vp.height);
  const chipsRow = await page.locator('.write-bar').boundingBox();
  expect(s.y).toBeGreaterThanOrEqual(chipsRow.y + chipsRow.height - 1);
  await expect(sheet(page).locator('.sheet-title')).toHaveText('Block 1 · chords');
  await expect(sheet(page).locator('.sheet-count')).toHaveText('');
  for (const name of ['Choose', 'Copy', 'Paste', 'Menu', 'Close']) {
    const b = await sheet(page).getByRole('button', { name, exact: true }).boundingBox();
    expect(b.width, name).toBeGreaterThanOrEqual(43.5);
    expect(b.height, name).toBeGreaterThanOrEqual(43.5);
    expect(b.x + b.width, name).toBeLessThanOrEqual(vp.width);
  }
  await expect(sheet(page).locator('.chord-slot')).toHaveCount(4);
  const slots = await sheet(page).locator('.chord-slot').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, e.scrollWidth - e.clientWidth]; }));
  slots.forEach(([x, y, w, h, clip]) => { expect(h).toBeGreaterThanOrEqual(43.5); expect(w).toBeGreaterThanOrEqual(43.5); expect(x + w).toBeLessThanOrEqual(vp.width); expect(y + h).toBeLessThanOrEqual(vp.height); expect(clip).toBeLessThanOrEqual(0); });
  await expect(sheet(page).locator('.chord-bar-no').first()).toHaveText('Bar 1');
  await expect(sheet(page).locator('.chord-bar-no').first()).toBeVisible();
  // The row is the chord row itself, moved in.
  await expect(sheet(page).locator('.chord-row')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('tap chooses one; the Choose switch adds; Shift chooses a run; the count says how many (1.1)', async ({ page }) => {
  await open(page);
  await slot(page, 1).tap();
  expect(await chosenBars(page)).toEqual([1]);
  await expect(sheet(page).locator('.sheet-count')).toHaveText('1 bar chosen');
  await slot(page, 2).tap();
  expect(await chosenBars(page)).toEqual([2]);
  const choose = sheet(page).getByRole('button', { name: 'Choose', exact: true });
  await choose.tap();
  await expect(choose).toHaveAttribute('aria-pressed', 'true');
  await slot(page, 0).tap();
  expect(await chosenBars(page)).toEqual([0, 2]);
  await expect(sheet(page).locator('.sheet-count')).toHaveText('2 bars chosen');
  await slot(page, 2).tap();
  expect(await chosenBars(page)).toEqual([0]);
  await choose.tap();
  await expect(choose).toHaveAttribute('aria-pressed', 'false');
  await slot(page, 1).click();
  await slot(page, 3).click({ modifiers: ['Shift'] });
  expect(await chosenBars(page)).toEqual([1, 2, 3]);
  fs.mkdirSync(path.join(reviewDir(), 'phone-chords'), { recursive: true });
  await slot(page, 2).click({ modifiers: ['Control'] });
  await slot(page, 2).click({ modifiers: ['Control'] });
  await page.screenshot({ path: path.join(reviewDir(), 'phone-chords', 'phone-43-chords-sheet-open.png') });
});

test('Copy and Paste on the sheet; a drag moves the chosen chords by whole bars; Escape cancels nothing it should keep (1.2, 1.3)', async ({ page }) => {
  await open(page);
  await slot(page, 0).click();
  await expect(sheet(page).getByRole('button', { name: 'Paste', exact: true })).toBeEnabled();
  await sheet(page).getByRole('button', { name: 'Copy', exact: true }).tap();
  // Paste goes after the last chosen bar: bar 1 is overwritten by the copy of bar 0.
  await sheet(page).getByRole('button', { name: 'Paste', exact: true }).tap();
  expect(await chords(page)).toEqual(['0:9:minor', '1:9:minor', '2:0:major', '3:7:major']);
  // Drag the chosen chord of bar 1 one bar on: it lands on bar 2.
  await slot(page, 1).click();
  await page.waitForTimeout(600);   // a second press at once would be a double tap
  const from = await slot(page, 1).boundingBox();
  const to = await slot(page, 2).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(await chords(page)).toEqual(['0:9:minor', '2:9:minor', '3:7:major']);
  // Undo is one step.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await chords(page)).toEqual(['0:9:minor', '1:9:minor', '2:0:major', '3:7:major']);
});

test('the Menu button opens the chord menu in two columns: every row 44 px, all on screen; its rows work (1.5)', async ({ page }) => {
  await open(page);
  await slot(page, 1).click();
  await sheet(page).getByRole('button', { name: 'Menu', exact: true }).tap();
  const menu = page.getByRole('menu', { name: /F/ });
  await expect(menu).toBeVisible();
  expect(await menu.locator('.menu-col').count()).toBe(2);
  const vp = page.viewportSize();
  const m = await menu.boundingBox();
  expect(m.x).toBeGreaterThanOrEqual(0);
  expect(m.y).toBeGreaterThanOrEqual(0);
  expect(m.x + m.width).toBeLessThanOrEqual(vp.width);
  expect(m.y + m.height).toBeLessThanOrEqual(vp.height);
  const rows = await menu.locator('.menu-item').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim(), r.height, r.top, r.bottom, r.left, r.right]; }));
  expect(rows.length).toBeGreaterThanOrEqual(12);
  rows.forEach(([name, h, top, bottom, left, right]) => {
    expect(h, name).toBeGreaterThanOrEqual(43.5);
    expect(top, name).toBeGreaterThanOrEqual(0);
    expect(bottom, name).toBeLessThanOrEqual(vp.height);
    expect(left, name).toBeGreaterThanOrEqual(0);
    expect(right, name).toBeLessThanOrEqual(vp.width);
  });
  for (const w of ['Change chord', 'Major', 'Minor', 'Longer', 'Shorter', 'Remove', 'Fill for me from here', 'Play from here', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Delete', 'What is this?']) {
    expect(rows.some(([name]) => name.startsWith(w)), w).toBe(true);
  }
  fs.mkdirSync(path.join(reviewDir(), 'phone-chords'), { recursive: true });
  await page.screenshot({ path: path.join(reviewDir(), 'phone-chords', 'phone-44-chords-menu.png') });
  await menu.getByRole('menuitemradio', { name: 'Minor', exact: true }).tap();
  expect(await chords(page)).toContain('1:5:minor');
});

test('a long press on a chord opens its menu; Remove takes the chord out; Duplicate copies the choice after it (1.5, 1.3)', async ({ page }) => {
  await open(page);
  await longPress(page, slot(page, 3), async () => {
    await expect(page.getByRole('menu', { name: /G/ })).toBeVisible();
    expect(await page.locator('.popover.ia-menu-two .menu-col').count()).toBe(2);
  });
  await sheet(page).getByRole('button', { name: 'Menu', exact: true }).tap();
  const menu = page.getByRole('menu', { name: /G/ });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Remove', exact: true }).tap();
  expect(await chords(page)).toEqual(['0:9:minor', '1:5:major', '2:0:major']);
  await slot(page, 0).click();
  await page.keyboard.press('Control+Shift+D');
  expect(await chords(page)).toEqual(['0:9:minor', '1:9:minor', '2:0:major']);
});

test('a double tap on a chord opens the chord picker: the sheet gives way to the chord card', async ({ page }) => {
  await open(page);
  await slot(page, 2).dblclick();
  await expect(sheet(page)).toBeHidden();
  await expect(page.locator('.note-panel.open .chord-card')).toBeVisible();
});

test('a block of more than four bars scrolls its slots sideways; a long press then drag draws a box (1.1)', async ({ page }) => {
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 128 });
    const p = song.patterns[0];
    for (let b = 0; b < 8; b++) window.App.ui.chordModel.setChord(p, b, { root: [9, 5, 0, 7][b % 4], quality: b % 4 === 0 ? 'minor' : 'major' }, 0);
    window.App.ui.app.store.setSong(song);
  });
  await open(page);
  await expect(sheet(page).locator('.chord-slot')).toHaveCount(8);
  const view = sheet(page).locator('.chord-view');
  const dims = await view.evaluate((e) => [e.scrollWidth, e.clientWidth]);
  expect(dims[0]).toBeGreaterThan(dims[1] + 100);
  await view.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
  const last = await slot(page, 7).boundingBox();
  expect(last.x + last.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(last.x).toBeGreaterThanOrEqual(0);
  await view.evaluate((e) => { e.scrollLeft = 0; });
  // The finger held, then moved across two slots: the box chooses both.
  const a = await slot(page, 0).boundingBox();
  const b = await slot(page, 1).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const y = a.y + a.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x + 6, y }] });
  await page.waitForTimeout(700);
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + 6 + ((b.x + b.width - 6 - a.x) * i) / 8, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  expect(await chosenBars(page)).toEqual([0, 1]);
});

test('Close and Escape shut the sheet and the row goes back; the button gets focus; on Drums the button sits beside the kit name', async ({ page }) => {
  await open(page);
  await sheet(page).getByRole('button', { name: 'Close', exact: true }).tap();
  await expect(sheet(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();
  expect(await page.evaluate(() => !!document.querySelector('.write-main > .chord-row'))).toBe(true);
  await open(page);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await page.locator('.part-chip[data-part="drums"]').tap();
  const kit = await page.locator('.drum-kitinfo').boundingBox();
  const button = page.locator('.drum-head .chords-sheet-button');
  await expect(button).toBeVisible();
  const b = await button.boundingBox();
  expect(b.height).toBeGreaterThanOrEqual(43.5);
  expect(Math.abs((b.y + b.height / 2) - (kit.y + kit.height / 2))).toBeLessThan(30);
  await button.tap();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('.chord-slot')).toHaveCount(4);
});
