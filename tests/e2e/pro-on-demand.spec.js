// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-002, NFR-008, UIX-001. The Pro grid loads when Pro is first
// opened or a Pro song is restored, and never for a user who stays in
// Simple view; from a folder as from a web address.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
const gridFiles = ['tracker-model.js', 'tracker.js', 'pro-touch.js'];
const scripts = (page) => page.evaluate(() => Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src')));

test.describe('a new user in Simple view', () => {
  test('never loads the Pro grid, and has what the first screen needs', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => window.App.loaded('pro'))).toBe(false);
    const list = await scripts(page);
    for (const f of gridFiles) expect(list.some((s) => s.endsWith(f)), f).toBe(false);
    expect(await page.evaluate(() => typeof window.App.ui.createTracker)).toBe('undefined');
    expect(await page.evaluate(() => window.App.ui.tracker.full)).toBe(false);
    expect(await page.evaluate(() => window.App.ui.app.store.state.view)).toBe('simple');
  });

  // The Pro files run one by one, and the page can redraw between two of them: with only the grid's
  // model run (tracker-model.js), the panels and status line must wait for the rest, not call into
  // tracker.js before it has run.
  test('a redraw between the Pro files, with only the grid model run, waits for the rest without an error', async ({ page }) => {
    await open(page);
    await page.evaluate(() => new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'src/ui/tracker-model.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    }));
    expect(await page.evaluate(() => window.App.ui.tracker.full)).toBe(true);
    expect(await page.evaluate(() => typeof window.App.ui.gridPattern)).toBe('undefined');
    for (const stage of ['write', 'arrange']) {
      await page.evaluate((st) => window.App.ui.app.store.set({ view: 'pro', stage: st, start: false, field: 'effect' }), stage);
    }
    await page.waitForFunction(() => window.App.loaded('pro'));
    await expect(page.getByRole('grid', { name: /pattern/i })).toHaveCount(0);
    await page.evaluate(() => window.App.ui.app.store.set({ stage: 'write' }));
    await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  });

  test('loads it when Pro is first chosen, and the grid is drawn', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', start: false }));
    await page.waitForFunction(() => window.App.loaded('pro'));
    const list = await scripts(page);
    for (const f of gridFiles) expect(list.some((s) => s.endsWith(f)), f).toBe(true);
    await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
    expect(await page.evaluate(() => window.App.ui.tracker.full)).toBe(true);
    // The inspector and the effect list were waiting for the rules.
    await expect(page.locator('.fx-help .fx-line')).toHaveCount(13);   // 9, plus 7, 8, C and D since the moves (EDT-021)
    await expect(page.locator('.inspector .card-summary')).not.toHaveText('');
  });
});

test.describe('a user who chose Pro', () => {
  startInPro(test);
  test('has the grid at once on restoring, with the group loaded', async ({ page }) => {
    await open(page);
    await page.waitForFunction(() => window.App.loaded('pro'));
    await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
    await expect(page.locator('.fx-help .fx-line')).toHaveCount(13);   // 9, plus 7, 8, C and D since the moves (EDT-021)
  });
});
