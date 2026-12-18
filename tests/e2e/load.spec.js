// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-008, PLT-014, PLT-016, PLT-019. Roadmap M4.17. Files that load on
// first use, in a real browser, from a folder and from a web address: none of
// them has run when the page opens, each group loads by script tags when asked
// for, and nothing is asked of any other address.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('the importers and exporters are not loaded at start-up, and load on first use', async ({ page, baseURL }) => {
  const elsewhere = [];
  page.on('request', (r) => { if (!r.url().startsWith(baseURL)) elsewhere.push(r.url()); });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => !!(window.App.formats && window.App.formats.importPT3))).toBe(false);
  expect(await page.evaluate(() => window.App.loaded('formats'))).toBe(false);

  await page.evaluate(() => window.App.load('formats'));
  expect(await page.evaluate(() => ['importPT3', 'exportPT3', 'exportPSG', 'exportYM', 'exportVGM', 'exportWAV']
    .filter((f) => typeof window.App.formats[f] !== 'function'))).toEqual([]);
  expect(await page.evaluate(() => window.App.loaded('formats'))).toBe(true);
  // Asked for again, nothing more is added.
  const tags = await page.evaluate(() => document.querySelectorAll('script[src]').length);
  await page.evaluate(() => window.App.load('formats'));
  expect(await page.evaluate(() => document.querySelectorAll('script[src]').length)).toBe(tags);
  expect(elsewhere).toEqual([]);
});

test('every group of files loads, from a folder as from a web address', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const groups = await page.evaluate(() => Object.keys(window.App.files.onDemand));
  for (const g of groups) await page.evaluate((name) => window.App.load(name), g);
  expect(await page.evaluate((list) => list.filter((g) => !window.App.loaded(g)), groups)).toEqual([]);
});

// The start-up review's small wins: the dialogs and the lesson wait for their
// first use; installing as an app loads only on a web address.
test('the dialogs, the lesson and installing wait for their first use', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const at = await page.evaluate(() => ({
    site: window.App.runningFrom() === 'site',
    dialogs: [window.App.loaded('dialogs'), typeof window.App.ui.openDialog],
    lesson: [window.App.loaded('lesson'), typeof window.App.ui.createLesson],
    install: !!document.querySelector('script[src$="platform/install.js"]'),
  }));
  expect(at.dialogs).toEqual([false, 'undefined']);
  expect(at.lesson).toEqual([false, 'undefined']);
  expect(at.install).toBe(at.site);
  await page.evaluate(() => window.App.load('dialogs'));
  expect(await page.evaluate(() => typeof window.App.ui.openDialog)).toBe('function');
});

test('the Export dialog brings its own styles and wording the first time it opens', async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => [!!document.querySelector('link[href$="export.css"]'), window.App.ui.hasString('export.go')])).toEqual([false, false]);
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Save as…' }).click();
  const dialog = page.locator('.dialog.export');
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => [!!document.querySelector('link[href$="export.css"]'), window.App.ui.hasString('export.go')])).toEqual([true, true]);
  // Styled when first seen: the board's width (1,080 and its border), not the plain dialog's 570.
  expect(await dialog.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBeGreaterThan(1000);
});

// Start-up time and first-use delay (NFR-002, NFR-008). Printed every run,
// never a failure on its own: the page must be ready inside NFR-002's 3 s;
// a group's first-use delay is judged against the 0.3 s planning figure
// [A, assumed: the point where a click starts to feel slow], which only
// warns, because a CI machine is not the reference laptop.
const NFR_START_MS = 3000;
const FIRST_USE_MS = 300;
test('start-up time and the first-use delay of every group are measured', async ({ page, baseURL }) => {
  const t0 = Date.now();
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const startMs = Date.now() - t0;
  const rows = [];
  const groups = await page.evaluate(() => Object.keys(window.App.files.onDemand));
  for (const g of groups) {
    const ms = await page.evaluate(async (name) => {
      const a = performance.now();
      await window.App.load(name);
      return performance.now() - a;
    }, g);
    rows.push(g + ' ' + Math.round(ms) + ' ms');
    if (ms > FIRST_USE_MS) console.log('WARNING: first use of ' + g + ' took ' + Math.round(ms) + ' ms, above ' + FIRST_USE_MS + ' ms [A] (' + baseURL + ')');
  }
  console.log('start-up time: ' + startMs + ' ms to ready (' + baseURL + '); first-use delay per group: ' + rows.join(', '));
  expect(startMs).toBeLessThan(NFR_START_MS);
});
