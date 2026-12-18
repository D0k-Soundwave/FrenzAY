// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-015, UIX-026. The tempo box is live (D0k, 15 December 2026): while
// the song plays, the top bar's tempo shows the tempo in force at the place
// playing and changes where the song changes tempo, as the position does;
// stopped, it shows the tempo at the cursor. Simple and Pro, every screen
// size, with the demo song (its blocks play at 94, 107, 125, 150 and 188
// beats a minute), from a folder and from a web address.
// Review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.title)).toBe('In the Hall of the Mountain King');
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => window.App.ui.app.transport.stop());
  expect(testInfo.errors_).toEqual([]);
});

// The top bar's tempo on screen, whichever the screen size and view show: Pro's box, Simple's, or the phone's
// button. The sideways phone's Pro top bar has no tempo box on its board: there the view's own box is read.
const tempoShown = (page) => page.evaluate(() => {
  const seen = (el) => !!el && el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;
  const own = window.App.ui.app.store.state.view === 'pro' ? '#app .readout.tempo .readout-value' : '#app .readout.simple-tempo .readout-value';
  const el = ['#app .readout.tempo .readout-value', '#app .readout.simple-tempo .readout-value', '#app .pp-tempo']
    .map((s) => Array.from(document.querySelectorAll(s)).find(seen)).find(Boolean) || document.querySelector(own);
  const m = el ? /(\d+) bpm/.exec(el.textContent || '') : null;
  return m ? Number(m[1]) : null;
});
// The tempo the song holds at a place, by the song model.
const tempoAt = (page, position, row) => page.evaluate(([p, r]) => window.App.ui.writeTools.tempoAt(window.App.ui.app.store.state.song, p, r), [position, row]);

for (const view of ['simple', 'pro']) {
  test(view + ': the tempo box follows the place playing, changing with the song\'s tempo, and the cursor when stopped', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.evaluate((v) => window.App.ui.app.store.set({ start: false, view: v, stage: 'write', loop: false, position: 0, row: 0 }), view);
    // stopped: the tempo at the cursor, block by block
    for (const [position, bpm] of [[0, 94], [1, 107], [2, 125], [3, 150], [4, 188]]) {
      await page.evaluate((p) => window.App.ui.app.store.set({ position: p, row: 0 }), position);
      expect(await tempoAt(page, position, 0)).toBe(bpm);
      await expect.poll(() => tempoShown(page)).toBe(bpm);
    }
    // playing from near the end of the Intro into the Theme: the box changes there, with the cursor left where it was
    await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 60 }));
    await expect.poll(() => tempoShown(page)).toBe(94);
    await page.evaluate(() => window.App.ui.app.transport.playFromCursor());
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.playPosition), { timeout: 15000 }).toBe(1);
    await expect.poll(() => tempoShown(page)).toBe(107);
    if (testInfo.project.name.startsWith('folder-') && testInfo.project.name !== 'folder-firefox') await page.screenshot({ path: path.join(REVIEW, 'tempo-live-' + view + '-' + testInfo.project.name.slice(7) + '.png') });
    // every reading while it plays is the tempo at the place playing
    for (let i = 0; i < 6; i++) {
      const at = await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.playPosition, s.playRow, s.position]; });
      const shown = await tempoShown(page);
      const after = await page.evaluate(() => window.App.ui.app.store.state.playPosition);
      if (at[0] !== null && after === at[0]) expect(shown).toBe(await tempoAt(page, at[0], at[1]));
      await page.waitForTimeout(150);
    }
    // stopped again: the tempo at the cursor
    await page.evaluate(() => window.App.ui.app.transport.stop());
    await page.evaluate(() => window.App.ui.app.store.set({ position: 3, row: 0 }));
    await expect.poll(() => tempoShown(page)).toBe(150);
  });
}
