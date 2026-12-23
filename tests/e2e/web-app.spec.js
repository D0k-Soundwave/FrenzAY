// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-003, PLT-007, PLT-016, PLT-020, QAL-001. Nothing installs: from a
// folder or at a web address the page links no manifest, registers no service
// worker, keeps no offline copy, and names the four tab icons and no others.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('the page links no manifest and registers no service worker', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => document.querySelectorAll('link[rel="manifest"]').length)).toBe(0);
  expect(await page.evaluate(async () => (navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations().then((r) => r.length, () => 0)) : 0))).toBe(0);
  expect(await page.evaluate(() => !(navigator.serviceWorker && navigator.serviceWorker.controller))).toBe(true);
  // A second visit changes nothing: still no worker in charge, no offline copy kept.
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => !(navigator.serviceWorker && navigator.serviceWorker.controller))).toBe(true);
  expect(await page.evaluate(async () => (window.caches ? (await caches.keys()).filter((k) => k.indexOf('app-') === 0).length : 0))).toBe(0);
});

test('the tab names the four icons, each of which loads at its own size', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const icons = await page.evaluate(() => Array.from(document.querySelectorAll('link[rel="icon"]'), (l) => ({ href: l.getAttribute('href'), sizes: l.sizes.value })));
  expect(icons.map((i) => i.sizes)).toEqual(['16x16', '32x32', '48x48', '192x192']);
  for (const i of icons) {
    const size = Number(i.sizes.split('x')[0]);
    const got = await page.evaluate((href) => new Promise((resolve) => {
      const img = document.createElement('img');
      img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
      img.onerror = () => resolve(null);
      img.src = href;
    }), i.href);
    expect(got, i.href).toEqual([size, size]);
  }
});
