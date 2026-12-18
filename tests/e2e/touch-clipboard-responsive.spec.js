// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, UIX-002. On a touch screen a long press on an item opens its menu, and the menu's Copy, Cut and
// Paste rows work: a note copied by touch pastes by touch, a cut note comes back, and Paste is off until something
// is held. (The mouse and keys are tested in edit-menu-views and interaction-rules-responsive; this is the finger's
// route, the only one a tablet or a phone has.)
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { ready } = require('../helpers/edit-views.js');

const menu = (page) => page.locator('.ia-menu[role="menu"]');
const notes = (page) => page.evaluate(() => window.App.ui.interact.probe('simple-roll').items.length);
const noteItem = (page, i) => page.locator('[data-ia-view="simple-roll"] [data-ia-item]').nth(i);

async function open(page) {
  await ready(page);
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.set({ view: 'simple', stage: 'write', part: 'tune' });
    const song = window.App.core.createSong({ rows: 32 });
    song.speed = 6;
    song.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 }, { row: 8, length: 2, note: 69 }] };
    s.setSong(song);
  });
  await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
}

// A finger held on the item until its menu is open, then lifted; the menu stays open.
async function longPress(page, el) {
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  const client = await page.context().newCDPSession(page);
  const point = [{ x: Math.round(b.x + Math.min(8, b.width / 3)), y: Math.round(b.y + b.height / 2) }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point });
  await page.waitForTimeout(800);
  try { await expect(menu(page)).toBeVisible(); } finally { await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
}
const row = (page, cmd) => menu(page).locator('[data-ia-cmd="' + cmd + '"]');

test.describe('touch routes to Cut, Copy and Paste', () => {
  test.beforeEach(async ({}, info) => { test.skip(!info.project.use.hasTouch, 'touch projects'); });

  test('long press a note, Copy; long press another, Paste: the copy lands after it', async ({ page }) => {
    await open(page);
    expect(await notes(page)).toBe(3);
    await longPress(page, noteItem(page, 0));
    await expect(row(page, 'copy')).toBeEnabled();
    await row(page, 'copy').tap();
    await expect(menu(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.App.ui.interact.latest().kind)).toBe('notes');
    await longPress(page, noteItem(page, 2));
    await expect(row(page, 'paste')).toBeEnabled();
    await row(page, 'paste').tap();
    await expect.poll(() => notes(page)).toBe(4);
    const pitches = await page.evaluate(() => window.App.ui.interact.probe('simple-roll').items.map((i) => i.p).sort((a, b) => a - b));
    expect(pitches).toEqual([69, 71, 72, 72]);
  });

  test('long press a note, Cut: it goes; Paste from another note\'s menu brings it back', async ({ page }) => {
    await open(page);
    await longPress(page, noteItem(page, 1));
    await row(page, 'cut').tap();
    await expect.poll(() => notes(page)).toBe(2);
    await expect(menu(page)).toHaveCount(0);
    await longPress(page, noteItem(page, 0));
    await row(page, 'paste').tap();
    await expect.poll(() => notes(page)).toBe(3);
    const pitches = await page.evaluate(() => window.App.ui.interact.probe('simple-roll').items.map((i) => i.p).sort((a, b) => a - b));
    expect(pitches).toEqual([69, 71, 72]);
  });

  test('Paste is shown off when the menu is opened with nothing held', async ({ page }) => {
    await open(page);
    // Nothing copied here, and a browser that will not let the page read the system clipboard.
    await page.evaluate(() => { window.App.ui.interact.clearClipboard(); Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); });
    await longPress(page, noteItem(page, 0));
    await expect(row(page, 'copy')).toBeEnabled();
    await expect(row(page, 'paste')).toBeDisabled();
  });
});
