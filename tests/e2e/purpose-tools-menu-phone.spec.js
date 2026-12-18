// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021. On a phone held sideways the Draw and Select tools are rows of the Menu's Edit page, and Snap
// and Zoom in / Zoom out rows of its View page, like the other menu rows, so the tools keep a phone route.
// Review pictures go to capture-out/review/c553.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { backToSong } = require('../helpers/phone-nav.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c553');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => { window.App.ui.app.store.set({ view: 'simple', stage: 'write', start: false }); });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
  const layout = await page.evaluate(() => document.getElementById('app').dataset.layout);
  test.skip(layout !== 'phone', 'the rows are the phone\'s');
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const state = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);
const body = (page) => page.locator('.pp-body');
const item = (page, id) => body(page).locator('.pp-menu-item[data-item="' + id + '"]');
async function menu(page, name) {
  await page.locator('.topbar .menu-button').click();
  await body(page).locator('.pp-menu-item', { hasText: name }).first().click();
}

test('Edit has Draw and Select rows that set the tool and show it', async ({ page }) => {
  await menu(page, 'Edit');
  await expect(item(page, 'tool-draw')).toBeVisible();
  await expect(item(page, 'tool-select')).toBeVisible();
  expect((await item(page, 'tool-draw').boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect(item(page, 'tool-draw')).toHaveAttribute('aria-pressed', 'true');
  await item(page, 'tool-select').click();
  expect(await state(page, 'tool')).toBe('select');
  await expect(item(page, 'tool-select')).toHaveAttribute('aria-pressed', 'true');
  await expect(item(page, 'tool-draw')).toHaveAttribute('aria-pressed', 'false');
  await item(page, 'tool-draw').click();
  expect(await state(page, 'tool')).toBe('draw');
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, 'phone-217-menu-edit.png') });
});

test('View has Snap, Zoom in and Zoom out rows', async ({ page }) => {
  await menu(page, 'View');
  await expect(item(page, 'snap')).toBeVisible();
  await expect(item(page, 'zoom-in')).toBeVisible();
  await expect(item(page, 'zoom-out')).toBeVisible();
  await expect(item(page, 'snap')).toContainText('Step');
  await item(page, 'snap').click();
  expect(await state(page, 'snap')).toBe('beat');
  await expect(item(page, 'snap')).toContainText('Beat');
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, 'phone-218-menu-view.png') });
  // Zoom in comes back to the music page and zooms the view.
  const before = await page.evaluate(() => { const ia = window.App.ui.interact; const n = ia.viewInUse(document); return n ? ia.zoomOf(n).get() : 1; });
  await item(page, 'zoom-in').click();
  await expect(page.locator('.pp-header')).toBeHidden();
  await expect.poll(() => page.evaluate(() => { const ia = window.App.ui.interact; const n = ia.viewInUse(document); return n ? ia.zoomOf(n).get() : 1; })).toBeGreaterThan(before);
  await backToSong(page).catch(() => {});
});
