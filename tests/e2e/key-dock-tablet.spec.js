// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, EDT-024, UIX-002, NFR-011. The one keyboard dock on a tablet (board desktop-215b, its tablet inset;
// the top C as ruled for it): under the grid on the Write stage and under the Instrument Studio on the Sound stage,
// the same dock as the desktop's. Two octaves and the top C; Octave, Rest, Delete, Choose and Hide; every button and
// every white key at least 44 px to a finger. The Keys box's keyboard button hides it and brings it back.
// The review picture goes to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { reviewDir } = require('../helpers/review-dir.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'write', octave: 4 }));
  await expect(page.locator('.editor-pro > .touch-dock')).toBeVisible({ timeout: 10000 });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const dock = (page) => page.locator('.editor-pro > .touch-dock');
async function smallOnes(locator) {
  return locator.locator('button:visible, select:visible').evaluateAll((els) => els
    // A white key is never under 44 px wide (board desktop-215b); a black key is drawn over the seam at the board's
    // share of a white key, as a piano's, and is not a target of its own size.
    .filter((e) => !e.classList.contains('key-black'))
    .map((e) => [e.getAttribute('aria-label') || e.textContent.trim().slice(0, 12), e.getBoundingClientRect()])
    .filter(([, r]) => Math.min(r.width, r.height) < 43.5)
    .map(([n, r]) => n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)));
}

test('under the grid: two octaves and the top C, with Octave, Rest, Delete, Choose and Hide', async ({ page }) => {
  const d = dock(page);
  await expect(d.locator('.key-white')).toHaveCount(15);
  await expect(d.locator('.key[data-note="84"] .key-cap')).toHaveText('I');
  for (const name of ['Octave down', 'Octave up', 'Rest', 'Delete', 'Hide']) await expect(d.getByRole('button', { name, exact: true })).toBeVisible();
  await expect(d.locator('.ia-choose')).toBeVisible();
  // The desktop's Size stays on the desktop.
  await expect(d.locator('.key-dock-size')).toBeHidden();
});

test('the line follows the Keys choice as the desktop\'s does: Try out names only the choice, Write says what it does (UIX-042)', async ({ page }) => {
  const line = dock(page).locator('.key-dock-line');
  await page.evaluate(() => window.App.ui.app.store.set({ keys: 'try' }));
  await expect(line).toBeVisible();
  await expect(line).toHaveAttribute('data-keys', 'try');
  await expect(line.locator('.key-dock-choice')).toHaveText('Try out');
  await expect(line.locator('.key-dock-does')).toBeHidden();
  // No fixed hint that a tap and hold adds a note while the keys only sound.
  await expect(dock(page)).not.toContainText('tap and hold');
  await page.evaluate(() => window.App.ui.app.store.set({ keys: 'write', editMode: true }));
  await expect(line).toHaveAttribute('data-keys', 'write');
  await expect(line.locator('.key-dock-does')).toHaveText('keys write notes at the cursor, then move it on by Step');
});

test('every button and white key of the dock is at least 44 px to a finger (UIX-002)', async ({ page }) => {
  expect(await smallOnes(dock(page))).toEqual([]);
  await page.locator('.stage-tab[data-stage="sound"]').click();
  const studioDock = page.locator('section.studio > .touch-dock');
  await expect(studioDock).toBeVisible({ timeout: 10000 });
  expect(await smallOnes(studioDock)).toEqual([]);
});

test('the Keys box\'s keyboard button hides the dock and brings it back; Hide does the same', async ({ page }) => {
  const button = page.locator('.keys-box .keys-keyboard');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await button.click();
  await expect(dock(page)).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(dock(page)).toBeVisible();
  await dock(page).getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(dock(page)).toBeHidden();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(dock(page)).toBeVisible();
});

test('one dock: the Sound stage shows the same keyboard under the Instrument Studio', async ({ page }) => {
  const id = await dock(page).evaluate((e) => { e.dataset.mark = 'one'; return e.dataset.mark; });
  await page.locator('.stage-tab[data-stage="sound"]').click();
  const studioDock = page.locator('section.studio > .touch-dock');
  await expect(studioDock).toBeVisible({ timeout: 10000 });
  expect(await studioDock.getAttribute('data-mark')).toBe(id);
  await expect(page.locator('.touch-dock')).toHaveCount(1);
  // No Rest or Delete where no grid takes the keys.
  await expect(studioDock.locator('.touch-rest')).toBeHidden();
});

test('review picture: the tablet dock (board desktop-215b)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.indexOf('tablet-wide-landscape') === -1, 'one picture, at the tablet review size');
  await page.screenshot({ path: path.join(reviewDir(), testInfo.project.name + '-desktop-215b-tablet-dock.png') });
});
