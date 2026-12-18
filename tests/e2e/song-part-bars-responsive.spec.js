// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026. The Song stage's part bars (one part of one block): chosen with Ctrl+click and Shift+click, then
// Copy, Cut, Paste and Delete (Clear this part in this block) by keys and the bar's menu on the desktop, and by the
// long press's menu on a tablet and a phone held sideways. A paste goes into the part chosen; each change is one
// undo step; a plain click still opens the part in Write.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, info) => {
  info.errors_ = [];
  page.on('pageerror', (e) => info.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 16 });
    const base = song.patterns[0];
    song.patterns = [0, 1].map((i) => { const p = JSON.parse(JSON.stringify(base)); p.name = 'B' + i; p.parts = {}; return p; });
    song.patterns[0].parts.tune = [{ row: 0, length: 4, note: 60 }, { row: 8, length: 4, note: 64 }];
    song.patterns[0].parts.drums = [{ row: 0, drum: 'kick' }];
    song.positions = [0, 1];
    s.setSong(song);
    s.set({ start: false, view: 'simple', stage: 'song' });
  });
  await expect(page.locator('section.song-stage .song-bar[data-ia-item]').first()).toBeVisible();
});
test.afterEach(async ({}, info) => { expect(info.errors_).toEqual([]); });

const bar = (page, id) => page.locator('.song-bar[data-ia-item="' + id + '"]');
const part = (page, i, p) => page.evaluate(([k, q]) => (window.App.ui.app.store.state.song.patterns[k].parts[q] || []).map((n) => n.note === undefined ? n.drum : n.note), [i, p]);
const chosen = (page) => page.evaluate(() => window.App.ui.interact.probe('song-parts').chosen);
const menu = (page) => page.getByRole('menu');
const isTouch = (info) => !!info.project.use.hasTouch;

async function longPress(page, locator) {
  const b = await locator.boundingBox();
  const x = b.x + Math.min(12, b.width / 2), y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('Ctrl+click chooses a bar; Ctrl+C then Ctrl+V into the bass of the next block; Ctrl+Z puts it back', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await bar(page, 'tune:0').click({ modifiers: ['Control'] });
  expect(await chosen(page)).toEqual(['tune:0']);
  await page.keyboard.press('Control+c');
  await bar(page, 'bass:1').click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+v');
  expect(await part(page, 1, 'bass')).toEqual([60, 64]);
  await page.keyboard.press('Control+z');
  expect(await part(page, 1, 'bass')).toEqual([]);
});

test('Shift+click widens; Delete clears every part chosen in one undo step; Ctrl+X cuts', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await bar(page, 'tune:0').click({ modifiers: ['Control'] });
  await bar(page, 'drums:0').click({ modifiers: ['Shift'] });
  expect(await chosen(page)).toEqual(['tune:0', 'chords:0', 'bass:0', 'drums:0']);
  await page.keyboard.press('Delete');
  expect(await part(page, 0, 'tune')).toEqual([]);
  expect(await part(page, 0, 'drums')).toEqual([]);
  await page.keyboard.press('Control+z');
  expect(await part(page, 0, 'drums')).toEqual(['kick']);
  // The four bars are still chosen, and Ctrl+click takes a chosen item out (interaction.md 1.1): Esc first.
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
  await bar(page, 'drums:0').click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+x');
  expect(await part(page, 0, 'drums')).toEqual([]);
  await bar(page, 'drums:1').click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+v');
  expect(await part(page, 1, 'drums')).toEqual(['kick']);
});

test('the bar\'s right-click menu has Cut, Copy, Paste and Clear this part in this block', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  await bar(page, 'tune:0').click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  for (const name of ['Cut', 'Copy', 'Paste', 'Clear this part in this block']) await expect(menu(page).getByRole('menuitem', { name: new RegExp('^' + name) })).toBeVisible();
  await menu(page).getByRole('menuitem', { name: /^Copy/ }).click();
  await bar(page, 'chords:1').click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: /^Paste/ }).click();
  expect(await part(page, 1, 'chords')).toEqual([60, 64]);
});

test('the menu of a bar: Clear this part in this block, Sound..., Mute, Solo, then the Edit rows; each does what it says', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  const listening = () => page.evaluate(() => window.App.ui.app.store.state.partListening);
  await bar(page, 'bass:1').click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  const own = await menu(page).locator('[data-ia-row="own"]').allTextContents();
  expect(own).toEqual(['Clear this part in this block', 'Sound...', 'Mute', 'Solo']);
  await menu(page).getByRole('menuitem', { name: /^Mute/ }).click();
  expect((await listening()).mute).toEqual(['bass']);
  await bar(page, 'bass:1').click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: /^Mute/ }).click();
  expect((await listening()).mute).toEqual([]);
  await bar(page, 'tune:0').click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: /^Solo/ }).click();
  expect((await listening()).solo).toEqual(['tune']);
  await bar(page, 'bass:1').click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: /^Sound/ }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.stage)).toBe('sounds');
  expect(await page.evaluate(() => window.App.ui.app.store.state.part)).toBe('bass');
});

test('a plain click on a bar that plays still opens that part in Write', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  await bar(page, 'tune:0').click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.stage)).toBe('write');
});

test('touch: a long press on a bar opens its menu; Copy, then Paste from an empty bar\'s menu', async ({ page }, info) => {
  test.skip(!isTouch(info), 'touch: tablet and phone projects');
  if (!(await bar(page, 'tune:0').isVisible())) test.skip(true, 'the part bars are not shown at this size');
  await longPress(page, bar(page, 'tune:0'));
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('menuitem', { name: /^Copy/ }).click();
  await longPress(page, bar(page, 'bass:1'));
  await expect(menu(page)).toBeVisible();
  await menu(page).getByRole('menuitem', { name: /^Paste/ }).click();
  expect(await part(page, 1, 'bass')).toEqual([60, 64]);
  expect(await page.evaluate(() => window.App.ui.app.store.state.stage)).toBe('song');
});
