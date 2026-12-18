// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-009, VCH-010, UIX-021. The room map on a tablet and a phone (boards tablet-22,
// tablet-23, phone-29, phone-30): the key stays on its row with "How it fits" as a button; a tap
// on a hatched place shows why and the fixes (beside the place on a tablet, in a sheet at the foot
// with Close on a phone), with a dashed ring round the place tapped.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const layout = await page.evaluate(() => document.getElementById('app').dataset.layout);
  test.skip(layout !== 'tablet' && layout !== 'phone', 'touch layouts only');
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 2;
    const drums = [];
    for (let row = 0; row < 16; row++) if (row < 10 || row > 11) drums.push({ row, drum: 'kick' });
    song.patterns[0].parts = {
      tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }], drums,
      chords: [{ row: 10, length: 1, note: 60 }],
    };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ start: false, stage: 'write', part: 'chords', noteLength: 1 });
  });
  await expect(page.locator('.roll-grid')).toBeVisible();
  // The first-run tip is not what these tests are about.
  const skip = page.getByRole('button', { name: 'Skip tips' });
  if (await skip.isVisible()) await skip.click();
  else await page.evaluate(() => { document.querySelectorAll('.tip-card').forEach((e) => e.remove()); });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// The middle of the part of a hatched mark that shows on the roll.
async function hatched(page) {
  await expect(page.locator('.room-mark.none[data-row="8"]').first()).toBeAttached();
  const found = await page.evaluate(() => {
    const roll = document.querySelector('.roll').getBoundingClientRect();
    for (const m of document.querySelectorAll('.room-mark.none[data-row="8"]')) {
      const b = m.getBoundingClientRect();
      const top = Math.max(b.top, roll.top + 4), bottom = Math.min(b.bottom, roll.bottom - 4);
      if (bottom - top > 20 && b.width > 10) return { x: b.left + b.width / 2, y: (top + bottom) / 2 };
    }
    return null;
  });
  expect(found, 'a hatched place on the roll').not.toBeNull();
  return found;
}
const layoutOf = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);

test('the key stays on its row, with How it fits as a button of at least 44 px', async ({ page }) => {
  // On a phone the key has no row (board phone-22, D0k 8 December 2026): How it fits is in More (below).
  test.skip(await layoutOf(page) === 'phone', 'a phone has no key row: How it fits from More is tested below');
  const legend = page.locator('.room-legend');
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Room for Chords');
  await expect(legend).toContainText('No room');
  const button = legend.getByRole('button', { name: 'How it fits' });
  await expect(button).toBeVisible();
  expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await button.click();
  const card = page.getByRole('dialog', { name: 'How it fits' });
  await expect(card).toBeVisible();
  await button.click();
  await expect(card).toBeHidden();
});

test('a tap on a hatched place shows why and the fixes, and rings the place', async ({ page }) => {
  const at = await hatched(page);
  await page.touchscreen.tap(at.x, at.y);
  const why = page.getByRole('dialog', { name: /No room for Chords/ });
  await expect(why).toBeVisible();
  await expect(why.getByRole('button', { name: /Start \d+ steps? later/ })).toBeVisible();
  await expect(page.locator('.room-pick')).toHaveCount(1);
  const w = await why.boundingBox();
  const vp = page.viewportSize();
  expect(w.x).toBeGreaterThanOrEqual(0);
  expect(w.x + w.width).toBeLessThanOrEqual(vp.width + 1);
  expect(w.y + w.height).toBeLessThanOrEqual(vp.height + 1);
  const close = why.getByRole('button', { name: 'Close' });
  if (await layoutOf(page) === 'phone') {
    // A sheet at the foot, as wide as the room beside the stage bar, with Close (its place against the bar is
    // tested below).
    // (the room is what the edge buttons, 80 px down the right, leave: board phone-204)
    expect(w.x + w.width).toBeGreaterThan(vp.width - 84);
    expect(w.width).toBeGreaterThan(vp.width / 2);
    expect((await close.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await close.click();
    await expect(why).toBeHidden();
    await expect(page.locator('.room-pick')).toHaveCount(0);
  } else {
    await expect(close).toBeHidden();
    // Beside the place tapped, not over it.
    const ring = await page.locator('.room-pick').boundingBox();
    expect(w.x >= ring.x + ring.width - 1 || w.x + w.width <= ring.x + 1).toBe(true);
  }
});

test('a fix in the sheet places the note', async ({ page }) => {
  const at = await hatched(page);
  await page.touchscreen.tap(at.x, at.y);
  const why = page.getByRole('dialog', { name: /No room for Chords/ });
  // A click sent by the touch itself, just after the tap, is ignored.
  await page.waitForTimeout(450);
  await why.getByRole('button', { name: /Start \d+ steps? later/ }).first().tap();
  await expect(why).toBeHidden();
  const added = await page.evaluate(() => {
    const s = window.App.ui.app.store;
    return (s.state.song.patterns[s.patternIndex()].parts.chords || []).length;
  });
  expect(added).toBe(2);
});

// ---- the phone, as boards phone-29 and phone-30 draw it
// Board phone-22 (D0k, 8 December 2026: menus.md "Always reachable") replaced the key row of phone-29: on a phone
// the key is not shown over the roll, and How it fits, from More, holds the key's words and the always-room line.
test('phone: no key row over the roll; How it fits from More, a 44 px item, shows the always-room line', async ({ page }) => {
  test.skip(await layoutOf(page) !== 'phone', 'phone only');
  await expect(page.locator('.room-legend')).toBeHidden();
  await page.locator('#app .topbar .more-button').click();
  const item = page.locator('.more-list').getByRole('menuitem', { name: 'How it fits', exact: true });
  await expect(item).toBeVisible();
  expect((await item.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await item.click();
  const card = page.getByRole('dialog', { name: 'How it fits' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Tune, Bass and Drums always have room');
});

test('phone: the sheet stands above the stage bar and the fixes sit side by side, Close under them', async ({ page }) => {
  test.skip(await layoutOf(page) !== 'phone', 'phone only');
  const at = await hatched(page);
  await page.touchscreen.tap(at.x, at.y);
  const why = page.getByRole('dialog', { name: /No room for Chords/ });
  await expect(why).toBeVisible();
  const sheet = await why.boundingBox();
  const bar = await page.locator('.stages').boundingBox();
  const vp = page.viewportSize();
  if (bar.width > bar.height) expect(sheet.y + sheet.height).toBeLessThanOrEqual(bar.y + 1);
  // The edge buttons are down the right of a phone held sideways (board phone-204): the sheet stands left of them.
  else if (bar.x > vp.width / 2) expect(sheet.x + sheet.width).toBeLessThanOrEqual(bar.x + 1);
  else expect(sheet.x).toBeGreaterThanOrEqual(bar.x + bar.width - 1);
  await expect(page.locator('.stages .edge-button').first()).toBeVisible();
  const fixes = await why.locator('.room-fix').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width }; }));
  expect(fixes.length).toBeGreaterThanOrEqual(1);
  if (fixes.length > 1) {
    expect(Math.abs(fixes[0].y - fixes[1].y)).toBeLessThan(2);
    expect(fixes[1].x).toBeGreaterThan(fixes[0].x);
  }
  const close = await why.getByRole('button', { name: 'Close' }).boundingBox();
  expect(close.width).toBeGreaterThan(sheet.width - 40);
  expect(close.y).toBeGreaterThan(fixes[0].y);
  expect(vp.width).toBeGreaterThan(0);
});
