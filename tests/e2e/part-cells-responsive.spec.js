// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Every display edits every song, build job 3 (docs/design/
// every-view.md 3.3, section 10): the parts lens writes back, in the app
// opened from the folder, on the desktop, tablet and phone sizes. The demo
// song is a song of parts: a note typed on a channel of one of its blocks
// through App.core.partCells goes into the home part of that channel, is
// heard there, is one undo step, and the song still passes the checks; the
// same edit on a block of cells writes a cell. Review pictures go to the
// review folder (tests/helpers/review-dir.js).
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

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await expect.poll(() => page.evaluate(() => !!(window.App.core.partCells && window.App.ui.app.store.state.song))).toBe(true);
}

test('a note typed on a channel of a block of parts goes into its home part, heard there, one undo step', async ({ page }, testInfo) => {
  await ready(page);
  const r = await page.evaluate(() => {
    const App = window.App;
    const core = App.core;
    const store = App.ui.app.store;
    const song = store.state.song;
    const pi = song.patterns.findIndex((p, i) => core.blockKind(song, i) === 'parts');
    const before = JSON.stringify(song.patterns[pi]);
    // An empty step of the Tune's channel: no heard piece starts there.
    const home = core.partCells.homes(song, pi).tune;
    const pieces = core.partColumns.heard(song, pi).pieces;
    let row = -1;
    for (let k = 1; k < song.patterns[pi].rows; k++) if (!pieces.some((p) => p.channel === home && p.row === k)) { row = k; break; }
    let result = null;
    store.edit((s) => { result = core.partCells.edit(s, pi, { channel: home, row }, { kind: 'note', note: 84 }); return result.changed.length > 0; }, { patterns: [pi] });
    const after = store.state.song;
    const typed = (after.patterns[pi].parts[result.landed.part] || []).some((n) => n.row === row && n.note === 84);
    const errors = core.validateSong(after).errors;
    const mainCells = window.App.core.positionCells(after.patterns[pi]).every((list, c) => list.every((cell, k) => JSON.stringify(cell) === JSON.stringify(window.App.core.positionCells(JSON.parse(before))[c][k])));
    store.undo();
    const undone = JSON.stringify(store.state.song.patterns[pi]) === before;
    return { pi, row, home, kind: result.kind, part: result.landed.part, channel: result.landed.channel, typed, errors, mainCells, undone };
  });
  expect(r.row > 0).toBe(true);
  expect(r.kind).toBe('parts');
  expect(r.part).toBe('tune');
  expect(r.channel).toBe(r.home);
  expect(r.typed).toBe(true);
  expect(r.errors).toEqual([]);
  // No main-channel cell is written into a block of parts.
  expect(r.mainCells).toBe(true);
  expect(r.undone).toBe(true);
  await page.screenshot({ path: path.join(REVIEW, 'every-view-job3-' + testInfo.project.name + '.png') });
});

test('the same edit on a block of cells writes a cell', async ({ page }) => {
  await ready(page);
  const r = await page.evaluate(() => {
    const core = window.App.core;
    const s = core.createSong({ rows: 16 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
    const out = core.partCells.edit(s, 0, { channel: 0, row: 4 }, { kind: 'note', note: 64 });
    return { kind: out.kind, cell: s.patterns[0].channels['1A'][4], parts: s.patterns[0].parts || null, errors: core.validateSong(s).errors };
  });
  expect(r.kind).toBe('cells');
  expect(r.cell).toEqual({ note: 64 });
  expect(r.errors).toEqual([]);
});
