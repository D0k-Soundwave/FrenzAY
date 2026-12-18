// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-027. Every display edits every song, build job 4
// (docs/design/every-view.md 2.2, 5, section 10): Pro's piano roll on a
// block of parts, in the app opened from the folder, on the desktop, tablet
// and phone sizes. Every block of parts of the demo song shows its heard
// notes; a note added on empty space goes into the channel's home part
// (what Simple's roll and notation read), one undo step; a note taken out
// with a double click leaves its part, one undo step. Review pictures go to
// the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { reviewDir } = require('../helpers/review-dir.js');

const REVIEW = reviewDir();
startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    // The demo song, a song of parts.
    if (!(App.presets && App.presets.songs && App.presets.songs.demo && App.ui.startModel)) await App.load('start');
    s.setSong(App.ui.startModel.buildSong(App.presets.songs.demo));
    await App.load('pro');
    s.set({ start: false, view: 'pro', proLayout: 'standard', displayMode: 'roll', position: 0, row: 0, channel: 0, snap: 'step' });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_, 'errors on the page').toEqual([]); });

const partsPositions = (page) => page.evaluate(() => {
  const App = window.App, song = App.ui.app.store.state.song;
  return song.positions.map((pi, at) => ({ at, pi })).filter((x) => App.core.blockKind(song, x.pi) === 'parts');
});

test('every block of parts of the demo song shows its notes in the Pro roll', async ({ page }, testInfo) => {
  const list = await partsPositions(page);
  expect(list.length > 0).toBe(true);
  const seen = new Set();
  for (const x of list) {
    if (seen.has(x.pi)) continue;
    seen.add(x.pi);
    await page.evaluate((at) => window.App.ui.app.store.set({ position: at, row: 0 }), x.at);
    await expect(page.locator('[data-ia-view="pro-roll"] .proroll-piece').first(), 'block ' + x.pi).toBeVisible();
    const heads = await page.locator('[data-ia-view="pro-roll"] .proroll-piece[data-role="head"]').count();
    expect(heads > 0, 'block ' + x.pi).toBe(true);
  }
  await page.evaluate((at) => window.App.ui.app.store.set({ position: at, row: 0 }), list[0].at);
  await page.screenshot({ path: path.join(REVIEW, 'every-view-job4-' + testInfo.project.name + '.png') });
});

test('a note added and one taken out in the Pro roll change the parts, one undo step each', async ({ page }) => {
  const list = await partsPositions(page);
  await page.evaluate((at) => window.App.ui.app.store.set({ position: at, row: 0, channel: 0 }), list[0].at);
  await expect(page.locator('[data-ia-view="pro-roll"] .proroll-piece').first()).toBeVisible();
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern()));
  // An empty step of channel A at a pitch nothing plays: the roll adds a note there.
  const spot = await page.evaluate(() => {
    const App = window.App, store = App.ui.app.store, song = store.state.song;
    const pi = store.patternIndex();
    const pieces = App.core.partColumns.heard(song, pi).pieces;
    for (let row = 1; row < store.pattern().rows; row++) if (!pieces.some((p) => p.channel === 0 && p.row <= row && p.rowEnd > row)) return { row, note: 79 };
    return { row: 1, note: 79 };
  });
  const step = await page.locator(`[data-ia-view="pro-roll"] .proroll-step[data-row="${spot.row}"]`).boundingBox();
  // The roll opens on the block's notes (job 5): the empty pitch's row is brought into view first.
  await page.locator(`[data-ia-view="pro-roll"] .proroll-key[data-note="${spot.note}"]`).evaluate((k) => k.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const key = await page.locator(`[data-ia-view="pro-roll"] .proroll-key[data-note="${spot.note}"]`).boundingBox();
  await page.mouse.click(step.x + step.width / 2, key.y + key.height / 2);
  const added = await page.evaluate((sp) => {
    const store = window.App.ui.app.store, p = store.pattern();
    const all = Object.keys(p.parts || {}).flatMap((k) => (p.parts[k] || []).map((n) => Object.assign({ part: k }, n)));
    const n = all.find((x) => x.row === sp.row && x.note === sp.note);
    return { part: n ? n.part : null, mainCells: window.App.core.positionCells(p).every((list) => list.every((c) => !c || c.note === undefined)) };
  }, spot);
  expect(added.part).not.toBe(null);
  // No main-channel cell is written into a block of parts.
  expect(added.mainCells).toBe(true);
  await expect(page.locator(`[data-ia-view="pro-roll"] .proroll-piece[data-row="${spot.row}"][data-note="${spot.note}"]`).first()).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern()))).toBe(before);
  // A head taken out with a double click: gone from its part; one undo puts it back.
  const head = page.locator('[data-ia-view="pro-roll"] .proroll-piece[data-role="head"][data-part="tune"]').first();
  await expect(head).toBeVisible();
  const row = Number(await head.getAttribute('data-row'));
  const count = await page.evaluate(() => (window.App.ui.app.store.pattern().parts.tune || []).length);
  await head.dblclick();
  await expect.poll(() => page.evaluate(() => (window.App.ui.app.store.pattern().parts.tune || []).length)).toBe(count - 1);
  expect(await page.evaluate((r) => (window.App.ui.app.store.pattern().parts.tune || []).some((n) => n.row === r), row)).toBe(false);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.pattern()))).toBe(before);
});

// The same edit seen in Simple's roll and in notation: a note added in Pro's roll is in the Tune of Simple's
// roll and changes the score; one undo puts both back. The drum strip and the tie lines are drawn.
test('Pro roll edits on a block of parts show in the Simple roll and in notation; the drum strip and tie lines are drawn', async ({ page }) => {
  const list = await partsPositions(page);
  await page.evaluate((at) => window.App.ui.app.store.set({ position: at, row: 0, channel: 0 }), list[0].at);
  await expect(page.locator('[data-ia-view="pro-roll"] .proroll-piece').first()).toBeVisible();
  // The drum strip: one mark for every drum hit of the block; a tie line for every rest piece that has a note before it.
  const hits = await page.evaluate(() => (window.App.ui.app.store.pattern().parts.drums || []).length);
  await expect(page.locator('[data-ia-view="pro-roll"] .proroll-drums')).toBeVisible();
  if (hits > 0) expect(await page.locator('[data-ia-view="pro-roll"] .proroll-drum').count()).toBeGreaterThan(0);
  const rests = await page.locator('[data-ia-view="pro-roll"] .proroll-piece[data-role="rest"]').count();
  const ties = await page.locator('[data-ia-view="pro-roll"] .proroll-tie').count();
  expect(ties).toBeLessThanOrEqual(rests);
  if (rests > 0) expect(ties).toBeGreaterThan(0);
  const seen = async (mode) => {
    await page.evaluate((m) => window.App.ui.app.store.set(m === 'roll' ? { view: 'simple', displayMode: 'roll' } : { view: 'pro', displayMode: 'notation' }), mode);
    if (mode === 'roll') {
      await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
      return page.locator('.roll-note').evaluateAll((els) => els.map((e) => e.getAttribute('data-ia-item')).sort().join('|'));
    }
    await expect(page.locator('.score-host .vf-stavenote').first()).toBeVisible();
    return page.locator('.score-host .vf-stavenote').evaluateAll((els) => els.map((e) => [e.getAttribute('data-staff'), e.getAttribute('data-measure'), e.getAttribute('data-row'), e.getAttribute('class')].join(':')).join('|'));
  };
  const back = () => page.evaluate((at) => window.App.ui.app.store.set({ view: 'pro', displayMode: 'roll', position: at, row: 0 }), list[0].at);
  const roll0 = await seen('roll');
  const score0 = await seen('notation');
  await back();
  const spot = await page.evaluate(() => {
    const App = window.App, store = App.ui.app.store;
    const pieces = App.core.partColumns.heard(store.state.song, store.patternIndex()).pieces;
    for (let row = 1; row < store.pattern().rows; row++) if (!pieces.some((q) => q.channel === 0 && q.row <= row && q.rowEnd > row)) return { row, note: 79 };
    return { row: 1, note: 79 };
  });
  const step = await page.locator(`[data-ia-view="pro-roll"] .proroll-step[data-row="${spot.row}"]`).boundingBox();
  // The roll opens on the block's notes (job 5): the empty pitch's row is brought into view first.
  await page.locator(`[data-ia-view="pro-roll"] .proroll-key[data-note="${spot.note}"]`).evaluate((k) => k.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const key = await page.locator(`[data-ia-view="pro-roll"] .proroll-key[data-note="${spot.note}"]`).boundingBox();
  await page.mouse.click(step.x + step.width / 2, key.y + key.height / 2);
  await expect(page.locator(`[data-ia-view="pro-roll"] .proroll-piece[data-row="${spot.row}"][data-note="${spot.note}"]`).first()).toBeVisible();
  const roll1 = await seen('roll');
  const score1 = await seen('notation');
  expect(roll1).not.toBe(roll0);
  expect(score1).not.toBe(score0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await seen('roll')).toBe(roll0);
  expect(await seen('notation')).toBe(score0);
});
