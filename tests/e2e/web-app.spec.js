// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-003, PLT-007, NFR-004, PLT-016. The web app (docs/12-roadmap.md
// M7.1, M7.2): at a web address the service worker keeps the whole app, so it
// starts and every part of it loads with the network off; a new version is
// offered and waits for the user's Reload; from a folder none of it is done.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const atSite = (baseURL) => /^https?:/.test(baseURL || '');

// Waits until a service worker is in charge of the page.
async function inCharge(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(() => window.App.ui.app.ready);
}

test('from a folder the page adds no manifest and registers no worker', PLATFORM, async ({ page, baseURL }) => {
  test.skip(atSite(baseURL), 'a folder run only');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => document.querySelectorAll('link[rel="manifest"]').length)).toBe(0);
  // No worker is in charge (a page opened from a folder cannot ask for its registrations).
  expect(await page.evaluate(() => !(navigator.serviceWorker && navigator.serviceWorker.controller))).toBe(true);
});

test('at a web address the page links its manifest, which names the app and its icons', PLATFORM, async ({ page, baseURL }) => {
  test.skip(!atSite(baseURL), 'a web address run only');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const href = await page.evaluate(() => document.querySelector('link[rel="manifest"]').href);
  const manifest = await (await page.request.get(href)).json();
  expect(manifest.name).toBe(await page.evaluate(() => window.App.identity.name));
  for (const icon of manifest.icons) {
    const r = await page.request.get(new URL(icon.src, href).href);
    expect(r.ok(), icon.src).toBe(true);
  }
});

test('with the network off the app starts, and every part of it loads', PLATFORM, async ({ page, context, baseURL }) => {
  test.skip(!atSite(baseURL), 'a web address run only');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await inCharge(page);
  await context.setOffline(true);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(page.getByRole('application')).toBeVisible();
  // Every group of files the app loads on first use, from the copy.
  const failed = await page.evaluate(async () => {
    const bad = [];
    for (const group of Object.keys(window.App.files.onDemand)) {
      try { await window.App.load(group); } catch (e) { bad.push(group + ': ' + e.message); }
    }
    return bad;
  });
  expect(failed).toEqual([]);
  // The fonts, the manifest and the icons are in the copy too.
  const missing = await page.evaluate(async () => {
    const bad = [];
    for (const f of window.App.files.shell) { if (!(await caches.match(f, { ignoreSearch: true }))) bad.push(f); }
    return bad;
  });
  expect(missing).toEqual([]);
  await context.setOffline(false);
});

test('a new version waits: the status bar says so, and Reload brings it in', PLATFORM, async ({ page, context, baseURL }) => {
  test.skip(!atSite(baseURL), 'a web address run only');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await inCharge(page);
  // From now on the test server gives the worker file with one more line, as a new version's would differ.
  await context.addCookies([{ name: 'newerVersion', value: '1', url: baseURL }]);
  // The page's own registration: the one the app listens to.
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => { window.__registration = r; return r.update(); }));
  // The new version copies the whole app before it waits, as the first did
  // (inCharge waits for that with no limit of its own): under the load of the
  // whole matrix that took Firefox over 5 s [M, 4 Dec 2026]. The words are
  // looked for once the page's own registration says it waits. A fresh
  // getRegistration() in Firefox said so 3 to 6 s before the page's own objects
  // were told (the worker's statechange), and the words came 1 to 17 ms after
  // those [M, web Firefox, 8 runs, 4 Dec 2026]: timed from the fresh one, the
  // 5 s for the words included Firefox's delay in telling the page.
  await page.waitForFunction(() => !!window.__registration.waiting, null, { polling: 100 });
  const status = page.locator('.status-hint');
  await expect(status).toHaveText('Update ready.');
  const reload = page.locator('.status-save');
  await expect(reload).toHaveText('Reload');
  // Waiting: the page is still the old version's until the button is pressed.
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!r.waiting))).toBe(true);
  await Promise.all([page.waitForEvent('load'), reload.click()]);
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !r.waiting))).toBe(true);
});

// An update never mixes two versions: while the next version waits, the page
// is given only the old version's files, even one it had not loaded yet; after
// Reload it is given only the next version's, and the old copy is gone whole.
test('a new version replaces the old cached copy whole, never part by part', PLATFORM, async ({ page, context, baseURL }) => {
  test.skip(!atSite(baseURL), 'a web address run only');
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await inCharge(page);
  const old = await page.evaluate(() => window.App.version);
  expect(await page.evaluate(() => caches.keys())).toEqual(['app-' + old]);
  // From now on the test server gives the next version: a new version number,
  // a new worker, and one on-demand file marked as the next version's.
  await context.addCookies([{ name: 'nextVersion', value: '1', url: baseURL }]);
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => { window.__registration = r; return r.update(); }));
  await page.waitForFunction(() => !!window.__registration.waiting, null, { polling: 100 });
  expect((await page.evaluate(() => caches.keys())).sort()).toEqual(['app-' + old, 'app-' + old + '-next'].sort());
  // Waiting: a file loaded now, for the first time, is still the old version's.
  await page.evaluate(() => window.App.load('midi'));
  expect(await page.evaluate(() => [window.App.version, !!window.__fromNextVersion])).toEqual([old, false]);
  await Promise.all([page.waitForEvent('load'), page.locator('.status-save').click()]);
  await page.evaluate(() => window.App.ui.app.ready);
  // After Reload: every file is the next version's, and only its copy is kept.
  await page.evaluate(() => window.App.load('midi'));
  expect(await page.evaluate(() => [window.App.version, !!window.__fromNextVersion])).toEqual([old + '-next', true]);
  expect(await page.evaluate(() => caches.keys())).toEqual(['app-' + old + '-next']);
});
