// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Every display edits every song, build job 5
// (docs/design/every-view.md 2.3, section 10): Pro's tracker reads a block of
// parts, in the app opened from the folder, on the desktop, tablet and phone
// sizes. In Standard and in Classic the demo song shows the Tune on A, the
// Chords and the drums on B and the Bass on C; one note cell per head; R--
// where a written end leaves the channel silent; drawing stores nothing.
// Review pictures go to the review folder (tests/helpers/review-dir.js).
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
    if (!(App.presets && App.presets.songs && App.presets.songs.demo && App.ui.startModel)) await App.load('start');
    s.setSong(App.ui.startModel.buildSong(App.presets.songs.demo));
    await App.load('pro');
    s.set({ start: false, view: 'pro', proLayout: 'standard', displayMode: 'grid', position: 0, row: 0, channel: 0 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_, 'errors on the page').toEqual([]); });

// The drawn cells of the grid on screen, and what core says the block holds.
const read = (page) => page.evaluate(() => {
  const App = window.App, store = App.ui.app.store, song = store.state.song, pi = store.patternIndex();
  const cells = Array.from(document.querySelectorAll('.tracker .tracker-cell.drawn[data-role]')).map((el) => ({
    role: el.getAttribute('data-role'), part: el.getAttribute('data-part'), channel: Number(el.getAttribute('data-channel')), row: Number(el.getAttribute('data-row')),
    note: el.querySelector('.f-note').textContent
  }));
  const d = App.core.partCells.drawn(song, pi);
  let heads = 0, offs = 0;
  d.channels.forEach((col) => col.forEach((x) => { if (x && x.role === 'head') heads++; if (x && x.role === 'off') offs++; }));
  return { cells, heads, offs, kind: App.core.blockKind(song, pi) };
});

for (const layout of ['standard', 'classic']) {
  test('the demo song in ' + layout + ': the Tune on A, the Chords and the drums on B, the Bass on C', async ({ page }, testInfo) => {
    await page.evaluate((l) => window.App.ui.app.store.set({ proLayout: l }), layout);
    const song = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
    const where = {};
    const positions = await page.evaluate(() => window.App.ui.app.store.state.song.positions.length);
    for (let at = 0; at < positions; at++) {
      await page.evaluate((a) => window.App.ui.app.store.set({ position: a, row: 0 }), at);
      await expect(page.locator('.tracker .tracker-row').first()).toBeAttached();
      const r = await read(page);
      if (r.kind !== 'parts') continue;
      // One note cell per head; every R-- shows R--.
      expect(r.cells.filter((c) => c.role === 'head').length, 'block at ' + at).toBe(r.heads);
      expect(r.cells.filter((c) => c.role === 'off').length, 'block at ' + at).toBe(r.offs);
      r.cells.filter((c) => c.role === 'off').forEach((c) => expect(c.note).toBe('R--'));
      r.cells.forEach((c) => {
        if (!c.part || c.role === 'off' || c.role === 'tempo' || c.role === 'echo' || c.role === 'thicken') return;
        (where[c.part] = where[c.part] || {})[c.channel] = true;
      });
    }
    expect(Object.keys(where.tune || {})).toEqual(['0']);
    expect(Object.keys(where.chords || {})).toEqual(['1']);
    expect(Object.keys(where.drums || {})).toEqual(['1']);
    expect(Object.keys(where.bass || {})).toEqual(['2']);
    // Drawing stores nothing.
    expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(song);
    await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
    await page.screenshot({ path: path.join(REVIEW, 'every-view-job5-' + layout + '-' + testInfo.project.name + '.png') });
  });
}

test('a drum hit shows its short name; a chord its lowest heard note with * in the ornament', async ({ page }) => {
  const found = await page.evaluate(() => {
    const App = window.App, store = App.ui.app.store, song = store.state.song;
    for (let at = 0; at < song.positions.length; at++) {
      const d = App.core.partCells.drawn(song, song.positions[at]);
      for (const col of d.channels) for (let r = 0; r < col.length; r++) if (col[r] && col[r].role === 'head' && col[r].chord) return { at, row: r };
    }
    return null;
  });
  expect(found).not.toBe(null);
  await page.evaluate((f) => window.App.ui.app.store.set({ position: f.at, row: f.row, channel: 1 }), found);
  const chord = page.locator(`.tracker .tracker-cell.drawn[data-row="${found.row}"][data-channel="1"]`);
  await expect(chord.locator('.f-ornament')).toHaveText('*');
  await expect(chord.locator('.f-instrument')).toHaveText('C1');
  const drum = page.locator('.tracker .tracker-cell.drawn[data-role="drum"]').first();
  if (await drum.count()) {
    await expect(drum.locator('.f-instrument')).toHaveText('D1');
    expect((await drum.locator('.f-note').textContent()).length).toBe(3);
  }
});
