// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-046, UIX-026, UIX-040. The front page (docs/design/front-page.md; board desktop-221): two cards, Straight to the
// tracker and Choices, and the Remember my choice tick. The restore offer comes first; File > Start page always brings the page
// back; Choices is the Start screen with "How do you like to work?" as its top row. Every other browser test starts as a user
// who has Remember my choice on with Choices picked (tests/helpers/start-choice-answered.js); these open the app at
// "#first-start", which that set-up leaves alone.
'use strict';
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
const front = (page) => page.locator('.dialog.front-page');
const tracker = (page) => front(page).locator('.front-card[data-card="tracker"]');
const choices = (page) => front(page).locator('.front-card[data-card="choices"]');
const tick = (page) => front(page).locator('#front-remember');
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const noDialog = (page) => expect(page.locator('.dialog-backdrop')).toHaveCount(0);

test('a first visit sees the front page: the title, two cards, the tick off, nothing else', async ({ page }) => {
  await first(page);
  await expect(front(page)).toBeVisible();
  await expect(front(page).locator('.dialog-title')).toHaveText('Welcome to ' + (await page.evaluate(() => window.App.identity.name)));
  await expect(front(page).locator('.dialog-head svg.logo')).toHaveCount(1);
  await expect(tracker(page)).toContainText('Straight to the tracker');
  await expect(tracker(page)).toContainText('Opens your last song, or an empty one');
  await expect(choices(page)).toContainText('Choices');
  await expect(choices(page)).toContainText('How you like to work, styles, examples, opening a song, bringing music in');
  await expect(front(page).locator('button.front-card')).toHaveCount(2);
  await expect(front(page).getByRole('button', { name: 'Skip' })).toHaveCount(0);
  await expect(tick(page)).not.toBeChecked();
  await expect(front(page)).toContainText('Remember my choice');
  const box = await tick(page).boundingBox();
  expect(Math.round(box.width)).toBe(18);
  expect(Math.round(box.height)).toBe(18);
  expect(await state(page, 'frontRemember')).toBe(false);
});

test('keyboard: Tab goes tracker, Choices, tick; Enter on a card picks it', async ({ page }) => {
  await first(page);
  await expect(tracker(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(choices(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tick(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(choices(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(front(page)).toHaveCount(0);
  await expect(page.locator('.start-stage')).toBeVisible();
});

test('Straight to the tracker opens Pro in the Classic layout with an empty song, and the front page comes back next visit', PLATFORM, async ({ page }) => {
  await first(page);
  await tracker(page).click();
  await expect(front(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('classic');
  await expect(page.locator('.tracker-ch-virtual')).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.revision())).toBe(0);
  // The tick was off: the next visit shows the front page again.
  await reopen(page);
  await expect(front(page)).toBeVisible();
});

test('Choices is the Start screen with how you like to work as its top row, and no Skip', async ({ page }) => {
  await first(page);
  await choices(page).click();
  await expect(front(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('simple');
  await expect(page.locator('.start-stage')).toBeVisible();
  const ways = page.locator('.start-ways .start-way');
  await expect(page.locator('.start-ways h3')).toHaveText('How do you like to work?');
  await expect(ways).toHaveCount(3);
  await expect(ways.nth(0)).toContainText("I'm new to music tools");
  await expect(ways.nth(1)).toContainText('I use a DAW');
  await expect(ways.nth(2)).toContainText('I use trackers');
  await expect(ways.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);
  // The top row is above the rest of the screen.
  const top = await page.locator('.start-ways').boundingBox();
  const demo = await page.locator('.start-demo').boundingBox();
  expect(top.y).toBeLessThan(demo.y);
  // A way opens Pro in its layout; the first-visit question is not a page of its own.
  await ways.nth(1).click();
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('timeline');
  await noDialog(page);
});

test('Remember my choice: on, the next visit goes straight to the card picked last; off, the front page returns', PLATFORM, async ({ page }) => {
  await first(page);
  await tick(page).check();
  await tracker(page).click();
  expect(await state(page, 'frontRemember')).toBe(true);
  await reopen(page);
  await noDialog(page);
  expect(await state(page, 'view')).toBe('pro');
  expect(await state(page, 'proLayout')).toBe('classic');
  // File > Start page always shows the front page, with the tick as it is.
  await page.evaluate(() => window.App.ui.app.showFront());
  await expect(front(page)).toBeVisible();
  await expect(tick(page)).toBeChecked();
  await choices(page).click();
  await expect(page.locator('.start-stage')).toBeVisible();
  await reopen(page);
  await noDialog(page);
  await expect(page.locator('.start-stage')).toBeVisible();
  // Untick it (front page from the menu, then Choices): the next visit shows the front page.
  await page.evaluate(() => window.App.ui.app.showFront());
  await tick(page).uncheck();
  await choices(page).click();
  await reopen(page);
  await expect(front(page)).toBeVisible();
  await expect(tick(page)).not.toBeChecked();
});

test('File > Start page shows the front page from the menu, and Escape leaves the song as it is', async ({ page }) => {
  await first(page);
  await choices(page).click();
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.getByRole('button', { name: 'File', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Start page' }).click();
  await expect(front(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(front(page)).toHaveCount(0);
  expect(await state(page, 'view')).toBe('pro');
});

test('Settings > Look has the same tick, and the front page shows it', async ({ page }) => {
  await first(page);
  await choices(page).click();
  await page.evaluate(() => window.App.ui.app.showSettings());
  await page.locator('.settings-nav button', { hasText: 'Look' }).click();
  const box = page.locator('.settings-row[data-help="settings.front.remember"] input[type="checkbox"]');
  await expect(box).toBeVisible();
  await expect(page.locator('.settings-row[data-help="settings.front.remember"]')).toContainText('Remember my choice on the front page');
  await expect(box).not.toBeChecked();
  await box.check();
  expect(await state(page, 'frontRemember')).toBe(true);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.showFront());
  await expect(tick(page)).toBeChecked();
});

test('the restore offer comes first, before Remember my choice and the front page', PLATFORM, async ({ page }) => {
  await first(page);
  await tick(page).check();
  await choices(page).click();
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', keys: 'write', row: 0, channel: 0, field: 'note' }));
  await page.getByRole('grid', { name: /pattern/i }).focus();
  await page.keyboard.press('z');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => window.App.platform.ready().then((a) => a.listRecent()).then((l) => l.length))).toBeGreaterThan(0);
  await reopen(page);
  await expect(page.getByRole('dialog', { name: 'Restore your work' })).toBeVisible();
  await expect(front(page)).toHaveCount(0);
  // The front page waits for no one: declining the offer leaves the app at the way remembered.
});

test('a complete reset turns Remember my choice off', PLATFORM, async ({ page }) => {
  await first(page);
  await tick(page).check();
  await choices(page).click();
  const key = await page.evaluate(() => { const n = window.App.platform.STORAGE_NAMES; return n.keyPrefix + n.stores.SETTINGS + '/frontRemember'; });
  expect(await page.evaluate((k) => window.localStorage.getItem(k), key)).toContain('true');
  // The wipe the fresh start runs, without the reload that would let the test set-up answer again.
  await page.evaluate(() => window.App.platform.wipe({
    setTimeout: (fn, ms) => window.setTimeout(fn, ms), location: { replace() {} }, indexedDB: window.indexedDB, localStorage: window.localStorage, sessionStorage: window.sessionStorage, caches: window.caches
  }));
  expect(await page.evaluate((k) => window.localStorage.getItem(k), key)).toBe(null);
});
