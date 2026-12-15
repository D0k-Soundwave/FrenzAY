// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, NOT-002, UIX-023, UIX-026, UIX-027. The song that opens on a
// first visit (the demo song, written in Simple's parts) seen in Pro, from a
// folder and from a web address, as a tester met it on the desktop:
// - every display (Tracker, Piano roll, Notation, Tab, Split) in the
//   Standard and Classic layouts, and the Timeline's tracks and roll, shows
//   the song's notes, after any sequence of track and display changes (the
//   Tracker, the Piano roll and the Timeline once showed none: they read only
//   a block's cells, and a song written in parts keeps its notes in its
//   parts; they now draw each note on the channel the planner plays it on);
// - a display switch fully replaces the display before it: after Notation,
//   no lifeless score is left beside the next display (the score's own
//   display rule once outranked the hidden mark), and Split alone shows two.
// Review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('@playwright/test');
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

// What each display shows on screen now: the views in the display area that
// can be seen, and the notes each kind of view draws that can be seen.
function shown(page) {
  return page.evaluate(() => {
    const seen = (el) => !!el && el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;
    const count = (sel, test) => Array.from(document.querySelectorAll(sel)).filter((el) => seen(el) && (!test || test(el))).length;
    const area = document.querySelector('.display-modes');
    const views = Array.from(area.querySelectorAll(':scope > .mode-main > *, :scope .pane-body > *')).filter(seen).map((el) => el.className.split(' ')[0]);
    return {
      mode: window.App.ui.app.store.state.displayMode,
      views,
      tracker: count('.tracker-cell .f-note', (el) => /[A-G]/.test(el.textContent || '')),
      roll: count('.proroll-note'),
      score: count('svg [data-staff]:not([data-tab])'),
      tab: count('svg [data-tab]'),
    };
  });
}

async function choose(page, label) {
  await page.getByRole('radiogroup', { name: 'Display mode' }).getByRole('radio', { name: label, exact: true }).click();
}

// What a display must show: its own view or views and its notes, nothing else.
async function expectShows(page, mode) {
  await expect.poll(async () => {
    const s = await shown(page);
    if (s.mode !== mode) return 'mode ' + s.mode;
    if (mode === 'tracker') return s.views.join() === 'tracker' && s.tracker > 0 && s.score === 0 && s.roll === 0 ? 'ok' : JSON.stringify(s);
    if (mode === 'roll') return s.views.join() === 'proroll' && s.roll > 0 && s.score === 0 && s.tracker === 0 ? 'ok' : JSON.stringify(s);
    if (mode === 'notation') return s.views.length === 1 && s.score > 0 && s.tab === 0 && s.tracker === 0 && s.roll === 0 ? 'ok' : JSON.stringify(s);
    if (mode === 'tab') return s.views.length === 1 && s.tab > 0 && s.tracker === 0 && s.roll === 0 ? 'ok' : JSON.stringify(s);
    // Split: the two panes it is set to, by default the Tracker over the score
    return s.views.length === 2 && s.tracker > 0 && s.score > 0 ? 'ok' : JSON.stringify(s);
  }, { timeout: 15000 }).toBe('ok');
}

test('the demo song\'s notes show in every display of Standard and Classic, after track and display changes', async ({ page }, testInfo) => {
  test.setTimeout(180000);
  await demoInPro(page);
  for (const layout of ['standard', 'classic']) {
    await page.locator('.toolbar [data-layout="' + layout + '"]').first().click();
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.proLayout)).toBe(layout);
    for (const [mode, label] of MODES) {
      await choose(page, label);
      await expectShows(page, mode);
      if (testInfo.project.name === 'folder-chromium') await page.screenshot({ path: path.join(REVIEW, 'demo-song-' + layout + '-' + mode + '.png') });
    }
    // Tracks clicked between the displays, as the tester did: channel C, then B, then A, each followed by every display.
    for (const channel of [2, 1, 0]) {
      await choose(page, 'Tracker');
      await page.locator('.tracker-cell[data-row="0"][data-channel="' + channel + '"]').first().click();
      await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.channel)).toBe(channel);
      for (const [mode, label] of MODES.slice().reverse()) {
        await choose(page, label);
        await expectShows(page, mode);
      }
    }
  }
});

test('the Tracker shows the parts\' notes on the channels the planner plays them on, the song unchanged', async ({ page }) => {
  await demoInPro(page);
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  await choose(page, 'Tracker');
  await expectShows(page, 'tracker');
  const grid = await page.evaluate(() => {
    const s = window.App.ui.app.store.state;
    const view = window.App.ui.gridPattern(window.App.ui.app.store);
    const p = s.song.patterns[s.song.positions[s.position]];
    const tune = p.parts.tune.filter((n) => n.row < p.rows).map((n) => [n.row, n.note]);
    const bass = p.parts.bass.filter((n) => n.row < p.rows).map((n) => [n.row, n.note]);
    const on = (c) => view.channels[c].map((cell, r) => (cell && typeof cell.note === 'number' ? [r, cell.note] : null)).filter(Boolean);
    const chan = window.App.ui.channelModel.forBlock(s.song, s.song.positions[s.position]);
    return { tune, bass, tuneOn: on(chan.part('tune')), bassOn: on(chan.part('bass')), marked: document.querySelectorAll('.tracker-cell.from-part').length };
  });
  // Every Tune and Bass note of the block on screen is in the grid at its step, on its part's channel.
  for (const n of grid.tune) expect(grid.tuneOn).toContainEqual(n);
  for (const n of grid.bass) expect(grid.bassOn).toContainEqual(n);
  expect(grid.marked).toBeGreaterThan(0);
  // Drawn, never written: the song is as it was.
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(before);
});

test('every display switch replaces the display before it; only Split shows two', async ({ page }) => {
  test.setTimeout(180000);
  await demoInPro(page);
  for (const [from, fromLabel] of MODES) {
    for (const [to, toLabel] of MODES) {
      if (from === to) continue;
      await choose(page, fromLabel);
      await expectShows(page, from);
      await choose(page, toLabel);
      await expectShows(page, to);
    }
  }
});

test('the Timeline\'s tracks and roll show the demo song\'s notes, track after track', async ({ page }, testInfo) => {
  test.setTimeout(120000);
  await demoInPro(page);
  await page.locator('.toolbar [data-layout="timeline"]').first().click();
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.proLayout)).toBe('timeline');
  // The clips carry their notes' marks on the tracks the planner plays them on.
  await expect.poll(() => page.locator('.timeline-lane[data-track="A"] .timeline-clip .timeline-clip-marks > *').count()).toBeGreaterThan(0);
  // The second block (the Theme) has the Tune on A, the Chords on B and the Bass on C.
  for (const track of ['C', 'B', 'A', 'B', 'C']) {
    await page.locator('.timeline-lane[data-track="' + track + '"] .timeline-clip[data-block="1"]').click();
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.channel)).toBe(track.charCodeAt(0) - 65);
    await expect.poll(() => page.locator('.timeline-roll-note:not(.virtual)').count()).toBeGreaterThan(0);
  }
  if (testInfo.project.name === 'folder-chromium') await page.screenshot({ path: path.join(REVIEW, 'demo-song-timeline.png') });
});
