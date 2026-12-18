// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-002, EDT-020 (D0k, 7 December 2026: tablet rows). A 1024 x 768 tablet shows 6 note rows of the Simple
// roll (the 44 px touch ruler takes the rest); the roll scrolls up and down so every row of the range can be reached:
// a touch drag on the note names, two fingers on the roll, the wheel and the keys. The top and the bottom rows can be
// written, and the place (the note at the top of the view and the bar) is kept when the song changes.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => !window.matchMedia('(pointer: coarse)').matches), 'a touch tablet');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.setSong(window.App.core.createSong({ rows: 16 }));
    st.set({ start: false, view: 'simple', stage: 'write', part: 'tune', position: 0, row: 0, tool: 'draw' });
  });
  await expect(page.locator('.roll-key').first()).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const roll = (page) => page.locator('#app .roll').first();
const scrollTop = (page) => page.evaluate(() => document.querySelector('#app .roll').scrollTop);
const maxScroll = (page) => page.evaluate(() => { const r = document.querySelector('#app .roll'); return r.scrollHeight - r.clientHeight; });
// The rows whole in the roll's view, by their note names.
const seen = (page) => page.evaluate(() => {
  const view = document.querySelector('#app .roll').getBoundingClientRect();
  return Array.from(document.querySelectorAll('#app .roll-key')).filter((k) => { const b = k.getBoundingClientRect(); return b.top >= view.top - 0.5 && b.bottom <= view.bottom + 0.5; }).map((k) => k.getAttribute('data-note'));
});
const keyRect = (page, which) => page.evaluate((w) => { const keys = Array.from(document.querySelectorAll('#app .roll-key')); const k = w === 'first' ? keys[0] : keys[keys.length - 1]; const b = k.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height, note: k.getAttribute('data-note') }; }, which);
const notes = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#app .roll-note')).map((n) => { const b = n.getBoundingClientRect(); return { y: b.top, height: b.height }; }));

async function drag(page, from, to, pointsAt) {
  const client = await page.context().newCDPSession(page);
  const send = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: i })) });
  const lanes = pointsAt || [{ dx: 0 }];
  await send('touchStart', lanes.map((l) => ({ x: from.x + l.dx, y: from.y })));
  for (let i = 1; i <= 10; i++) await send('touchMove', lanes.map((l) => ({ x: from.x + l.dx + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10 })));
  await send('touchEnd', []);
  await page.waitForTimeout(300);
}

// A tap on a step of the row where the key is, writing a note there; true when a note stands in that row.
async function writeIn(page, key) {
  const grid = await page.locator('#app .roll-grid').boundingBox();
  const before = (await notes(page)).length;
  await page.touchscreen.tap(grid.x + grid.width * 0.3, key.y + key.height / 2);
  await expect.poll(async () => (await notes(page)).length).toBe(before + 1);
  const all = await notes(page);
  return all.some((n) => n.y >= key.y - 1 && n.y + n.height <= key.y + key.height + 1);
}

test('the roll shows 6 or more whole rows and has more to scroll to', async ({ page }) => {
  expect((await seen(page)).length).toBeGreaterThanOrEqual(6);
  expect(await maxScroll(page)).toBeGreaterThan(44);
});

test('the wheel reaches the top and the bottom rows, and a note can be written in each', async ({ page }) => {
  const box = await roll(page).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -6000);
  await expect.poll(() => scrollTop(page)).toBe(0);
  const top = await keyRect(page, 'first');
  expect(await seen(page)).toContain(top.note);
  expect(await writeIn(page, top)).toBe(true);
  await page.mouse.wheel(0, 6000);
  await expect.poll(async () => (await scrollTop(page)) >= (await maxScroll(page)) - 1).toBe(true);
  const bottom = await keyRect(page, 'last');
  expect(await seen(page)).toContain(bottom.note);
  expect(await writeIn(page, bottom)).toBe(true);
});

test('a touch drag on the note names scrolls the roll to the bottom and back to the top', async ({ page }) => {
  const names = await keyRect(page, 'first');
  const view = await roll(page).boundingBox();
  const x = names.x + names.width / 2;
  for (let i = 0; i < 12 && (await scrollTop(page)) < (await maxScroll(page)) - 1; i++) await drag(page, { x, y: view.y + view.height - 20 }, { x, y: view.y + 20 });
  expect(await scrollTop(page)).toBeGreaterThanOrEqual((await maxScroll(page)) - 1);
  const bottom = await keyRect(page, 'last');
  expect(await seen(page)).toContain(bottom.note);
  for (let i = 0; i < 12 && (await scrollTop(page)) > 0; i++) await drag(page, { x, y: view.y + 20 }, { x, y: view.y + view.height - 20 });
  expect(await scrollTop(page)).toBe(0);
  expect(await seen(page)).toContain((await keyRect(page, 'first')).note);
});

test('two fingers dragging on the roll scroll it up and down without writing a note', async ({ page }) => {
  const view = await roll(page).boundingBox();
  const grid = await page.locator('#app .roll-grid').boundingBox();
  const x = Math.max(grid.x, view.x) + 200;
  const start = await scrollTop(page);
  const count = (await notes(page)).length;
  await drag(page, { x, y: view.y + view.height - 20 }, { x, y: view.y + 20 }, [{ dx: 0 }, { dx: 60 }]);
  expect(await scrollTop(page)).toBeGreaterThan(start);
  const mid = await scrollTop(page);
  await drag(page, { x, y: view.y + 20 }, { x, y: view.y + view.height - 20 }, [{ dx: 0 }, { dx: 60 }]);
  expect(await scrollTop(page)).toBeLessThan(mid);
  expect((await notes(page)).length).toBe(count);
});

test('the keys reach the top and the bottom rows of the range, and Enter writes a note in each', async ({ page }) => {
  // The note cursor goes up and down the rows with the arrow keys and keeps itself in view.
  await page.locator('#app .roll-grid').focus();
  for (let i = 0; i < 70; i++) await page.keyboard.press('ArrowUp');
  const top = await keyRect(page, 'first');
  await expect.poll(async () => (await seen(page)).includes(top.note)).toBe(true);
  let count = (await notes(page)).length;
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await notes(page)).length).toBe(count + 1);
  // The note written is the one chosen: Escape lets it go, so the arrows move the cursor again.
  await page.keyboard.press('Escape');
  await page.locator('#app .roll-grid').focus();
  for (let i = 0; i < 140; i++) await page.keyboard.press('ArrowDown');
  const bottom = await keyRect(page, 'last');
  await expect.poll(async () => (await seen(page)).includes(bottom.note)).toBe(true);
  count = (await notes(page)).length;
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await notes(page)).length).toBe(count + 1);
});

test('the place is kept when the song changes: the same note at the top of the view, and the same bar', async ({ page }) => {
  // A song whose rows change (the scale lock takes the notes outside the key away) must not throw the view elsewhere.
  const topNote = () => page.evaluate(() => {
    const view = document.querySelector('#app .roll').getBoundingClientRect();
    const k = Array.from(document.querySelectorAll('#app .roll-key')).find((x) => x.getBoundingClientRect().bottom > view.top + 1);
    return Number(k.getAttribute('data-note'));
  });
  const rows = () => page.locator('#app .roll-key').count();
  await page.evaluate(() => {
    const roll = document.querySelector('#app .roll');
    const keys = Array.from(document.querySelectorAll('#app .roll-key'));
    const at = keys.findIndex((k) => k.getAttribute('data-note') === '72');
    roll.scrollTop = at * keys[0].getBoundingClientRect().height;
  });
  await expect.poll(topNote).toBe(72);
  const before = { rows: await rows(), position: await page.evaluate(() => window.App.ui.app.store.state.position) };
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.setSong(Object.assign(JSON.parse(JSON.stringify(st.state.song)), { scaleLock: true }));
  });
  await expect.poll(rows).toBeLessThan(before.rows);
  await page.waitForTimeout(300);
  expect(await topNote()).toBe(72);
  expect(await page.evaluate(() => window.App.ui.app.store.state.position)).toBe(before.position);
  // And back again.
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.setSong(Object.assign(JSON.parse(JSON.stringify(st.state.song)), { scaleLock: false }));
  });
  await expect.poll(rows).toBe(before.rows);
  await page.waitForTimeout(300);
  expect(await topNote()).toBe(72);
});
