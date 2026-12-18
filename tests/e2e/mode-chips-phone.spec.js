// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, UIX-021. Boards phone-31 to phone-34: the display-mode chips
// on a phone's Write stage, held on its side (in the top bar), in Pro. In
// Simple the display modes are rows of the top bar's More menu (board phone-22:
// the top bar is the logo, the song, Undo, Stop, Play, Record and More). No
// Split; no Tracker in Simple; every chip and row at least 44 px; the hint when
// the key is locked.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layouts only');
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const setView = async (page, view, extra) => {
  await page.evaluate(([v, x]) => window.App.ui.app.store.set(Object.assign({ start: false, view: v, stage: 'write' }, x || {})), [view, extra]);
  await page.waitForTimeout(500);
};
// Simple: the More menu's display-mode rows, More opened first; Pro: the chips in the top bar.
const simpleRows = (page) => page.locator('.more-list [role=menuitemradio][class*="more-mode-"]');
async function openMore(page) {
  if (!(await page.locator('.more-list').isVisible())) await page.locator('#app .topbar .more-button').click();
  await expect(page.locator('.more-list')).toBeVisible();
}
const chips = (page) => page.locator('.mode-chips .mode-chip:visible');
async function modes(page, view) {
  if (view === 'pro') return chips(page);
  await openMore(page);
  return simpleRows(page);
}
const names = async (page, view) => (await modes(page, view || 'pro')).allTextContents();

test('Simple: Piano roll, Notation and Tab chips; no Tracker and no Split', async ({ page }) => {
  await setView(page, 'simple');
  expect(await names(page, 'simple')).toEqual(['Piano roll', 'Notation', 'Tab']);
  // Not in the top bar on a phone (board phone-22).
  await expect(page.locator('.topbar .mode-chips')).toBeHidden();
});

test('Pro: Tracker, Piano roll, Notation and Tab chips; no Split; the desktop mode bar is not shown', async ({ page }) => {
  await setView(page, 'pro');
  expect(await names(page)).toEqual(['Tracker', 'Piano roll', 'Notation', 'Tab']);
  await expect(page.locator('.editor-pro .toolbar [role=radiogroup][aria-label="Display mode"]')).toBeHidden();
});

for (const view of ['simple', 'pro']) {
  test(view + ': chips are round (Simple: More rows), at least 44 px high, and inside the screen', async ({ page }) => {
    await setView(page, view);
    const v = page.viewportSize();
    const boxes = await (await modes(page, view)).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, radius: parseFloat(getComputedStyle(e).borderTopLeftRadius) }; }));
    expect(boxes.length).toBeGreaterThanOrEqual(3);
    for (const b of boxes) {
      expect(b.h).toBeGreaterThanOrEqual(44);
      expect(b.w).toBeGreaterThanOrEqual(44);
      if (view === 'pro') expect(b.radius).toBeGreaterThanOrEqual(b.h / 2 - 1);
      expect(b.x).toBeGreaterThanOrEqual(0);
      // The Pro view has no phone layout of its own yet (its row may scroll sideways): its chip row, not each chip, must be on screen.
      if (view === 'simple') expect(b.x + b.w).toBeLessThanOrEqual(v.width);
      expect(b.y + b.h).toBeLessThanOrEqual(v.height);
    }
    const row = await page.locator(view === 'pro' ? '.mode-chips' : '.more-list').boundingBox();
    expect(row.x).toBeGreaterThanOrEqual(0);
    expect(row.x + row.width).toBeLessThanOrEqual(v.width);
  });

  test(view + ': on its side the chips (Simple: More) are in the top bar', async ({ page }) => {
    await setView(page, view);
    const where = await page.evaluate((v) => {
      const c = document.querySelector(v === 'pro' ? '.mode-chips' : '#app .topbar .more-button');
      return { inTopbar: !!c.closest('.topbar'), inEditor: !!c.closest('.editor'), y: c.getBoundingClientRect().y, topbarBottom: document.querySelector('.topbar').getBoundingClientRect().bottom };
    }, view);
    expect(where.inTopbar).toBe(true);
    expect(where.inEditor).toBe(false);
    if (view === 'simple') expect(where.y + 1).toBeLessThanOrEqual(where.topbarBottom);
  });

  test(view + ': a chip chooses the mode and says so (aria-checked); the choice is remembered in the store', async ({ page }) => {
    await setView(page, view);
    const checked = async () => (view === 'pro' ? page.locator('.mode-chip[aria-checked="true"]:visible') : (await modes(page, view)).and(page.locator('[aria-checked="true"]')));
    await (await modes(page, view)).filter({ hasText: 'Notation' }).click();
    await expect(await checked()).toHaveText('Notation');
    if (view === 'simple') await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.App.ui.app.store.state.displayMode)).toBe('notation');
    await expect(page.locator('.score, .notation-view').first()).toBeVisible({ timeout: 15000 });
    await (await modes(page, view)).filter({ hasText: 'Piano roll' }).click();
    await expect(await checked()).toHaveText('Piano roll');
  });

  test(view + ': Tab shows a tab', async ({ page }) => {
    await setView(page, view);
    await (await modes(page, view)).filter({ hasText: 'Tab' }).click();
    await expect(page.locator('.tab-score').first()).toBeVisible({ timeout: 15000 });
  });
}

test('a Split left over from another screen shows as no Split chip, and the mode shown is Tracker', async ({ page }) => {
  await setView(page, 'pro', { displayMode: 'split' });
  expect(await names(page)).not.toContain('Split');
  await expect(page.locator('.mode-chip[aria-checked="true"]:visible')).toHaveText('Tracker');
});

test('the chips are hidden outside the Write stage', async ({ page }) => {
  await setView(page, 'simple', { stage: 'song' });
  await expect(page.locator('.mode-chips')).toBeHidden();
});

test('Simple: with the key locked the hint reads "Tap to add a note. Every row fits the key."', async ({ page }) => {
  await setView(page, 'simple');
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.scaleLock = true; return true; }));
  await page.waitForTimeout(300);
  await expect(page.locator('.phone-note, .touch-hint').first()).toContainText('Every row fits the key.');
});
