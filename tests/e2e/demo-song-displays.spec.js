// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, NOT-002, UIX-023. The song that opens on a first visit (the
// demo song) seen in Pro, from a folder and from a web address, as a tester
// met it on the desktop: a display switch fully replaces the display before
// it. After Notation or Tab, no lifeless score is left beside the next
// display (the score's own display rule once outranked the hidden mark), and
// Split alone shows two views. Every pair of displays is tried, both ways.
// Review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

const MODES = [['tracker', 'Tracker'], ['roll', 'Piano roll'], ['notation', 'Notation'], ['tab', 'Tab'], ['split', 'Split']];

// A fresh browser opens the demo song in Simple; Pro is chosen from the top bar, as the tester did.
async function demoInPro(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('In the Hall of the Mountain King');
  await page.getByRole('radiogroup', { name: 'Interface level' }).getByRole('radio', { name: 'Pro' }).click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.view)).toBe('pro');
}

// What the display area shows now: the views in it that can be seen, and the score's and the tab's notes that
// can be seen anywhere on the page.
function shown(page) {
  return page.evaluate(() => {
    const seen = (el) => !!el && el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;
    const count = (sel) => Array.from(document.querySelectorAll(sel)).filter(seen).length;
    const area = document.querySelector('.display-modes');
    const views = Array.from(area.querySelectorAll(':scope > .mode-main > *, :scope .pane-body > *')).filter(seen).map((el) => el.className.split(' ')[0]);
    return { mode: window.App.ui.app.store.state.displayMode, views, score: count('svg [data-staff]:not([data-tab])'), tab: count('svg [data-tab]') };
  });
}

async function choose(page, label) {
  await page.getByRole('radiogroup', { name: 'Display mode' }).getByRole('radio', { name: label, exact: true }).click();
}

// What a display must show: its own view, or Split's two, and nothing else.
async function expectShows(page, mode) {
  await expect.poll(async () => {
    const s = await shown(page);
    if (s.mode !== mode) return 'mode ' + s.mode;
    if (mode === 'tracker') return s.views.join() === 'tracker' && s.score === 0 && s.tab === 0 ? 'ok' : JSON.stringify(s);
    if (mode === 'roll') return s.views.join() === 'proroll' && s.score === 0 && s.tab === 0 ? 'ok' : JSON.stringify(s);
    if (mode === 'notation') return s.views.length === 1 && s.score > 0 && s.tab === 0 ? 'ok' : JSON.stringify(s);
    if (mode === 'tab') return s.views.length === 1 && s.tab > 0 ? 'ok' : JSON.stringify(s);
    // Split: the two panes it is set to, by default the Tracker over the score
    return s.views.length === 2 && s.views.indexOf('tracker') !== -1 && s.score > 0 ? 'ok' : JSON.stringify(s);
  }, { timeout: 15000 }).toBe('ok');
}

test('every display switch replaces the display before it; only Split shows two', async ({ page }, testInfo) => {
  test.setTimeout(180000);
  await demoInPro(page);
  for (const [from, fromLabel] of MODES) {
    for (const [to, toLabel] of MODES) {
      if (from === to) continue;
      await choose(page, fromLabel);
      await expectShows(page, from);
      await choose(page, toLabel);
      await expectShows(page, to);
      if (testInfo.project.name === 'folder-chromium' && from === 'notation') await page.screenshot({ path: path.join(REVIEW, 'display-after-notation-' + to + '.png') });
    }
  }
});
