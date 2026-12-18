// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, BGN-001. The first-start choice "How do you like to work?" (docs/design/pro-grid.md
// section 9 point 1; boards desktop-55, tablet-39, tablet-40): three cards, the first chosen;
// Start opens the chosen way (Simple view, the Timeline layout or the Classic layout), Skip and
// Escape open Simple; it shows once and Settings has the same choice later. Every other browser
// test starts as a user who has answered (tests/helpers/start-choice-answered.js); these open the
// app at "#first-start", which that set-up leaves alone. Review pictures at the boards' sizes go
// to capture-out/review/start-choice/.
'use strict';
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { MARK } = require('../helpers/start-choice-answered.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function first(page) {
  await page.goto('index.html' + MARK);
  await page.evaluate(() => window.App.ui.app.ready);
}
async function reopen(page) {
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
}
const dialog = (page) => page.locator('.dialog.start-choice');
const cards = (page) => dialog(page).locator('.start-choice-card');
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);

test('the first start asks how you like to work: three cards, the first chosen, Skip and Start', async ({ page }) => {
  await first(page);
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('.dialog-title')).toHaveText('How do you like to work?');
  await expect(dialog(page)).toContainText('change it any time in Settings');
  await expect(cards(page)).toHaveCount(3);
  await expect(cards(page).nth(0)).toContainText("I'm new to music tools");
  await expect(cards(page).nth(0)).toContainText('Simple view');
  await expect(cards(page).nth(1)).toContainText('I use a DAW');
  await expect(cards(page).nth(1)).toContainText('Timeline layout');
  await expect(cards(page).nth(2)).toContainText('I use trackers');
  await expect(cards(page).nth(2)).toContainText('Classic layout');
  await expect(cards(page).nth(0)).toHaveAttribute('aria-checked', 'true');
  await expect(cards(page).nth(1)).toHaveAttribute('aria-checked', 'false');
  await expect(dialog(page).getByRole('button', { name: 'Skip' })).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(dialog(page)).toContainText('Skip opens Simple view.');
  // Arrow keys move the choice, as a radio group does.
  await cards(page).nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(cards(page).nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(cards(page).nth(0)).toHaveAttribute('aria-checked', 'false');
});

test('the first card and Start open Simple view, and the question is not asked again', PLATFORM, async ({ page }) => {
  await first(page);
  await dialog(page).getByRole('button', { name: 'Start' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('simple');
  await reopen(page);
  await expect(page.locator('.dialog-backdrop')).toHaveCount(0);
  expect(await state(page, 'view')).toBe('simple');
});

test('I use a DAW opens Pro in the Timeline layout, kept for the next visit', PLATFORM, async ({ page }) => {
  await first(page);
  await cards(page).nth(1).click();
  await expect(cards(page).nth(1)).toHaveAttribute('aria-checked', 'true');
  await dialog(page).getByRole('button', { name: 'Start' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('timeline');
  await expect(page.locator('.timeline')).toBeVisible();
  await reopen(page);
  await expect(page.locator('.dialog-backdrop')).toHaveCount(0);
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('timeline');
});

test('I use trackers opens Pro in the Classic layout', async ({ page }) => {
  await first(page);
  await cards(page).nth(2).click();
  await dialog(page).getByRole('button', { name: 'Start' }).click();
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('classic');
  await expect(page.locator('.tracker-ch-virtual')).toBeVisible();
});

test('Skip opens Simple whatever card is chosen; Escape does the same; neither asks again', PLATFORM, async ({ page }) => {
  await first(page);
  await cards(page).nth(2).click();
  await dialog(page).getByRole('button', { name: 'Skip' }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('simple');
  await reopen(page);
  await expect(page.locator('.dialog-backdrop')).toHaveCount(0);

  // A fresh browser: the quick copy and the record in the settings both gone.
  await page.evaluate(() => { window.localStorage.clear(); return window.App.platform.ready().then((a) => a.setSetting('startChoice', null)); });
  await reopen(page);
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('simple');
  await reopen(page);
  await expect(page.locator('.dialog-backdrop')).toHaveCount(0);
});

test('where only the database keeps things, the answer kept there is not asked again', PLATFORM, async ({ page }) => {
  // The quick copy refused (it throws), the database working: the answer's record is the settings.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { const e = new Error('storage refused'); e.name = 'SecurityError'; throw e; } });
  });
  await first(page);
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Skip' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('startChoice')))).toBe('skip');
  await reopen(page);
  // The app reads the same record; once this read is answered, the question would be up.
  expect(await page.evaluate(() => window.App.platform.ready().then((a) => a.getSetting('startChoice')))).toBe('skip');
  await page.waitForTimeout(500);
  await expect(page.locator('.dialog-backdrop')).toHaveCount(0);
});

test('Settings has the same choice later: it shows the way in use and changes view and layout at once', async ({ page }) => {
  await first(page);
  await dialog(page).getByRole('button', { name: 'Skip' }).click();
  await page.evaluate(() => window.App.ui.app.showSettings());
  await page.locator('.settings-nav button', { hasText: 'Look' }).click();
  const row = page.locator('.settings-row[data-help="settings.work-way"]');
  await expect(row).toBeVisible();
  const options = row.locator('[role="radio"]');
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toHaveAttribute('aria-checked', 'true');
  await options.nth(1).click();
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('timeline');
  await expect(options.nth(1)).toHaveAttribute('aria-checked', 'true');
  await options.nth(2).click();
  expect(await state(page, 'proLayout')).toBe('classic');
  await options.nth(0).click();
  expect(await state(page, 'view')).toBe('simple');
});

test('tablet: cards side by side, inside the screen, 44 px to touch', PLATFORM, async ({ page }, testInfo) => {
  test.skip(/phone/.test(testInfo.project.name), 'the tablet sizes');
  for (const [w, h, row] of [[1024, 768, true]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('index.html' + MARK);
    await page.evaluate(() => window.localStorage.clear());
    await reopen(page);
    await expect(dialog(page)).toBeVisible();
    const boxes = await cards(page).evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
    if (row) expect(boxes[1].t).toBeCloseTo(boxes[0].t, 0); else expect(boxes[1].t).toBeGreaterThan(boxes[0].b - 1);
    for (const b of boxes) { expect(b.l).toBeGreaterThanOrEqual(0); expect(b.r).toBeLessThanOrEqual(w); expect(b.b).toBeLessThanOrEqual(h); }
    for (const name of ['Skip', 'Start']) {
      const bb = await dialog(page).getByRole('button', { name }).boundingBox();
      expect(bb.height).toBeGreaterThanOrEqual(44);
      expect(bb.width).toBeGreaterThanOrEqual(44);
    }
    await expect(cards(page).nth(0)).toContainText('every tap makes a sound');
  }
});

test('review pictures: the first-start choice at the boards\' sizes', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'one set of pictures');
  const dir = path.join(__dirname, '..', '..', 'capture-out', 'review', 'start-choice');
  for (const [w, h, name] of [[1440, 900, 'desktop-55-how-do-you-work'], [1024, 768, 'tablet-39-how-do-you-work']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('index.html' + MARK);
    await page.evaluate(() => window.localStorage.clear());
    await reopen(page);
    await expect(dialog(page)).toBeVisible();
    await page.mouse.move(w - 2, h - 2);
    await page.screenshot({ path: path.join(dir, name + '.png') });
  }
});
