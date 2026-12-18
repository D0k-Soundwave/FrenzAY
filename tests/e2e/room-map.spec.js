// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-009, VCH-010, BGN-005. The room map on the drum grid (docs/design/four-parts.md 3):
// each box dotted where a hit fits by a trick, hatched where it cannot; in Simple view nothing is
// placed on a hatched box, and the smallest changes are offered.
'use strict';
// The songs built here were written with the earlier part defaults and Rock kit: a part with no
// sound named keeps them (core.keepEarlierSounds), as a song saved before the re-voice does.
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function band(page, ways) {
  await page.evaluate((w) => {
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.patterns[0].parts = {
      bass: [{ row: 0, length: 16, note: 33 }],
      chords: [{ row: 8, length: 4, note: 60 }, { row: 8, length: 4, note: 64 }],
      drums: [{ row: 4, drum: 'snare' }],
    };
    if (w) song.planner = { ways: w };
    window.App.ui.app.store.setSong(window.App.core.keepEarlierSounds(song));
    window.App.ui.app.store.set({ start: false, stage: 'write', part: 'drums' });
  }, ways || null);
  await expect(page.locator('.drum-grid')).toBeVisible();
}
const box = (page, drum, step) => page.locator(`.drum-box[data-drum="${drum}"][data-step="${step}"]`);
const drumsOf = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  return s.state.song.patterns[s.patternIndex()].parts.drums || [];
});

test('a box over a held chord is dotted: the drum takes turns with the chord', async ({ page }) => {
  await band(page);
  await expect(box(page, 'kick', 9)).toHaveAttribute('data-room', 'trick');
  await expect(box(page, 'kick', 1)).not.toHaveAttribute('data-room', /.+/);
  await expect(page.locator('.drum-key')).toBeVisible();
  await box(page, 'kick', 9).click();
  expect((await drumsOf(page)).some((h) => h.row === 9 && h.drum === 'kick')).toBe(true);
});

test('a hatched box places nothing in Simple view and offers the smallest changes', async ({ page }) => {
  await band(page, { hissOnBass: true });
  await expect(box(page, 'hat', 5)).toHaveAttribute('data-room', 'none');
  await box(page, 'hat', 5).click();
  expect((await drumsOf(page)).some((h) => h.drum === 'hat')).toBe(false);
  const why = page.getByRole('dialog', { name: /No room for hi-hat here/i });
  await expect(why).toBeVisible();
  await why.getByRole('button', { name: /later|earlier/ }).first().click();
  expect((await drumsOf(page)).some((h) => h.drum === 'hat' && h.row !== 5)).toBe(true);
  await expect(why).toBeHidden();
});

// ---- the Pro lane view (board desktop-06-arrange)
async function arrange(page) {
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 6;
    const block = () => ({
      tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }],
      chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
    });
    song.patterns[0].parts = block();
    window.App.ui.app.store.setSong(window.App.core.keepEarlierSounds(song));
    window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'arrange' });
  });
  await expect(page.locator('.lanes')).toBeVisible();
}

test('Pro Arrange shows a row for each part, the free space for the fourth part and how much of it is placed', async ({ page }) => {
  await arrange(page);
  await expect(page.locator('.lane[data-part="tune"] .lane-cell.full')).toHaveCount(1);
  await expect(page.locator('.lane.fourth')).toBeVisible();
  await expect(page.locator('.lane-free-row .lane-cell.free')).toHaveCount(1);
  await expect(page.locator('.lane-placed')).toContainText('% placed');
  const stage = page.locator('.stage-tab[data-stage="arrange"]');
  await expect(stage).toBeEnabled();
});

test('Ways to make room: the chosen part\'s ways, each a switch kept in the song for that part, one undo step each', async ({ page }) => {
  await arrange(page);
  await page.locator('.lane[data-part="drums"] .lane-pick').click();
  await expect(page.locator('.lane[data-part="drums"] .lane-pick')).toHaveAttribute('aria-pressed', 'true');
  const ways = await page.evaluate(() => window.App.core.PLANNER_WAYS.filter((w) => w.parts.indexOf('drums') !== -1).length);
  await expect(page.locator('.lane-way-box')).toHaveCount(ways);
  const hiss = page.locator('.lane-way-box[data-way="hissOnBass"]');
  await expect(hiss).not.toBeChecked();
  await hiss.check();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.planner)).toEqual({ partWays: { drums: { hissOnBass: true } } });
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.planner)).toBe(undefined);
  await expect(page.locator('.lane-way-box[data-way="hissOnBass"]')).not.toBeChecked();
  await page.locator('.lane[data-part="chords"] .lane-pick').click();
  await expect(page.locator('.lane-way-box[data-way="sharedChordNotes"]')).toBeChecked();
  await expect(page.locator('.lane-way-box[data-way="hissOnBass"]')).toHaveCount(0);
  await expect(page.locator('.lane-order li')).toHaveText(['1. Tune', '2. Bass', '3. Drums', '4. Chords']);
});

// ---- the Arrange stage as its board draws it (desktop-06-arrange)
test('rows are named as the board: channel letter, then the part; the fourth is virtual and dashed', async ({ page }) => {
  await arrange(page);
  await expect(page.locator('.lane[data-part="tune"] .lane-name .lane-pick')).toHaveText('A · Tune');
  await expect(page.locator('.lane[data-part="bass"] .lane-name .lane-pick')).toHaveText('B · Bass');
  await expect(page.locator('.lane[data-part="drums"] .lane-name .lane-pick')).toHaveText('C · Drums');
  const fourth = page.locator('.lane.fourth .lane-name');
  await expect(fourth.locator('.lane-pick')).toHaveText('D · Chords · virtual');
  expect(await fourth.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('dashed');
});

test('every box has a small activity graph', async ({ page }) => {
  await arrange(page);
  await expect(page.locator('.lane[data-part="tune"] .lane-cell.full .lane-activity i')).toHaveCount(8);
});

test('the toolbar: Add section puts a named stretch over the positions; Duplicate adds a position', async ({ page }) => {
  await arrange(page);
  await expect(page.locator('.lane-sections .lane-section.named')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add section' }).click();
  await expect(page.locator('.lane-sections .lane-section.named')).toHaveCount(1);
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.sections.length)).toBe(1);
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.locator('.lane-pos')).toHaveCount(2);
});

test('the playhead line stands on the position being played, and at the cursor when stopped', async ({ page }) => {
  await arrange(page);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.positions = [0, 0, 0]; return true; }));
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 0, playing: false }));
  const line = page.locator('.lane-playhead');
  await expect(line).toBeVisible();
  const left = async (sel) => page.evaluate((q) => {
    const board = document.querySelector('.lanes-board').getBoundingClientRect();
    return document.querySelector(q).getBoundingClientRect().left - board.left;
  }, sel);
  const at = async () => left('.lane-playhead');
  const cell = await left('.lane-pos:nth-child(2)');
  expect(Math.abs(await at() - cell)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.App.ui.app.store.set({ playing: true, playPosition: 2, playRow: 8 }));
  const wide = await page.evaluate(() => document.querySelector('.lane-pos').getBoundingClientRect().width);
  const third = await left('.lane-pos:nth-child(3)');
  expect(Math.abs(await at() - (third + wide / 2))).toBeLessThanOrEqual(1.5);
  await page.evaluate(() => window.App.ui.app.store.set({ playing: false }));
  await expect(line).toBeVisible();
});

test('the position cells grow to fill the lane, at most 46 px and at least 40 px', async ({ page }) => {
  await arrange(page);
  // Found and measured in one go: the board is drawn again when a part of the app finishes loading,
  // and a cell found before that and measured after it is no longer on the page.
  const width = () => page.evaluate(() => document.querySelector('.lane-pos').getBoundingClientRect().width);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.positions = [0, 0, 0]; return true; }));
  expect(await width()).toBe(46);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.positions = Array.from({ length: 60 }, () => 0); return true; }));
  expect(await width()).toBe(40);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.positions = Array.from({ length: 16 }, () => 0); return true; }));
  const w = await width();
  expect(w).toBeGreaterThanOrEqual(40);
  expect(w).toBeLessThanOrEqual(46);
  const scroll = await page.evaluate(() => { const e = document.querySelector('.lanes-scroll'); return e.scrollWidth - e.clientWidth; });
  if (w > 40) expect(scroll).toBeLessThanOrEqual(0);
});

test('the Sections row shows the blocks names over their positions', async ({ page }) => {
  await arrange(page);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => {
    song.patterns = [0, 1, 2].map((i) => Object.assign({}, song.patterns[0], { name: ['Intro', 'Theme', 'Outro'][i] }));
    song.positions = [0, 1, 1, 2];
    return true;
  }));
  await expect(page.locator('.lane-sections .lane-section.named')).toHaveText(['Intro', 'Theme', 'Outro']);
  const widths = await page.locator('.lane-sections .lane-section').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  const w = await page.evaluate(() => document.querySelector('.lane-pos').getBoundingClientRect().width);
  expect(widths[1]).toBe(Math.round(w * 2 + 2));
});

test('Show dropped notes marks where the planner left notes out and goes to the first', async ({ page }) => {
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.patterns[0].parts = { bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] };
    song.planner = { ways: { hissOnBass: true } };
    window.App.ui.app.store.setSong(window.App.core.keepEarlierSounds(song));
    window.App.ui.app.store.set({ start: false, view: 'pro', stage: 'arrange' });
  });
  await expect(page.locator('.lane-card.fourth-card')).toContainText('1 of 2 notes dropped');
  const button = page.getByRole('button', { name: 'Show dropped notes' });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lane-cell[data-dropped="true"]').first()).toBeVisible();
});

test('the list of what is kept when space runs out: dragged or moved by its arrows in Pro, one undo step a move; the rows follow', async ({ page }) => {
  await arrange(page);
  await expect(page.getByText('When space runs out, keep', { exact: false })).toBeVisible();
  await expect(page.locator('.lane-order li')).toHaveCount(4);
  const order = () => page.evaluate(() => window.App.ui.app.store.state.song.planner && window.App.ui.app.store.state.song.planner.order);
  await page.locator('.lane-order li[data-part="chords"] .lane-order-move[data-move="up"]').click();
  expect(await order()).toEqual(['tune', 'bass', 'chords', 'drums']);
  await expect(page.locator('.lane-order li')).toHaveText(['1. Tune', '2. Bass', '3. Chords', '4. Drums']);
  await expect(page.locator('.lane.fourth')).toHaveAttribute('data-part', 'drums');
  await expect(page.locator('.lane-free-row .lane-name')).toContainText('Drums');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await order()).toBe(undefined);
  await page.locator('.lane-order li[data-part="tune"]').dragTo(page.locator('.lane-order li[data-part="chords"]'));
  expect(await order()).toEqual(['bass', 'drums', 'chords', 'tune']);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await order()).toBe(undefined);
});

test('mute and solo under each part\'s name: a setting of the screen, heard through the planner; Give its room to others', async ({ page }) => {
  await arrange(page);
  const listening = () => page.evaluate(() => window.App.ui.app.store.state.partListening);
  const mute = page.locator('.lane[data-part="drums"] .lane-mute');
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  // Each has a hover row of its own (help text W.22).
  await expect(mute).toHaveAttribute('data-help', 'lane.mute');
  await expect(page.locator('.lane[data-part="drums"] .lane-solo')).toHaveAttribute('data-help', 'lane.solo');
  await expect(page.locator('.lane[data-part="drums"] .lane-pick')).toHaveAttribute('data-help', 'lane.name');
  await expect(page.locator('.lane-give-room')).toHaveAttribute('data-help', 'lane.give-room');
  await mute.click();
  await expect(page.locator('.lane[data-part="drums"] .lane-mute')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lane[data-part="drums"]')).toHaveClass(/silenced/);
  expect((await listening()).mute).toEqual(['drums']);
  // The song is not changed: nothing to undo, nothing saved.
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.planner)).toBe(undefined);
  await page.locator('.lane[data-part="tune"] .lane-solo').click();
  expect((await listening()).solo).toEqual(['tune']);
  await expect(page.locator('.lane[data-part="bass"]')).toHaveClass(/silenced/);
  await page.locator('.lane-give-room-box').check();
  expect((await listening()).giveRoom).toBe(true);
  // What plays: only the Tune.
  const heard = await page.evaluate(() => {
    const s = window.App.ui.app.store.state;
    return window.App.core.sequenceSong(s.song, { listen: s.partListening }).lanes.flat().filter(Boolean);
  });
  expect(heard.length).toBeGreaterThan(0);
  expect(heard.every((x) => x === 'tune')).toBe(true);
});

test('right-click on a box: the menu, Open in editor, Duplicate, Make unique copy and Delete', async ({ page }) => {
  await arrange(page);
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.positions = [0, 0]; return true; });
  });
  await page.locator('.lane[data-part="bass"] .lane-cell[data-position="1"]').click({ button: 'right' });
  const menu = page.getByRole('menu');
  // In section 2's order (interaction.md 1.5): its own rows, the Play rows (1.6: Play this, Play the choice, Play from
  // here), the Edit menu's five, What is this? The rows' words; each Edit row shows its key beside them (1.13).
  await expect(menu.getByRole('menuitem').locator('.menu-label')).toHaveText(['Open in editor', 'Make unique copy', 'Play this', 'Play the choice', 'Play from here', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Delete', 'What is this?']);
  await menu.getByRole('menuitem', { name: 'Make unique copy' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.positions.join())).toBe('0,1');
  await page.locator('.lane[data-part="bass"] .lane-cell[data-position="1"]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Open in editor' }).click();
  expect(await page.evaluate(() => { const st = window.App.ui.app.store.state; return [st.stage, st.part, st.position]; })).toEqual(['write', 'bass', 1]);
});

test('the boxes are drawn at once and the marks follow a moment later, ending the same', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.set({ start: false, view: 'simple', stage: 'write', part: 'drums' });
  });
  await expect(page.locator('.drum-grid')).toBeVisible();
  const result = await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.patterns[0].parts = {
      bass: [{ row: 0, length: 16, note: 33 }],
      chords: [{ row: 8, length: 4, note: 60 }, { row: 8, length: 4, note: 64 }],
      drums: [{ row: 4, drum: 'snare' }],
    };
    song.planner = { ways: { hissOnBass: true } };
    store.setSong(window.App.core.keepEarlierSounds(song));
    // Read in the same turn the song was set: the boxes are there, none marked yet.
    return { boxes: document.querySelectorAll('.drum-box').length, marked: document.querySelectorAll('.drum-box[data-room]').length };
  });
  expect(result.boxes).toBeGreaterThan(0);
  expect(result.marked).toBe(0);
  await expect(box(page, 'hat', 5)).toHaveAttribute('data-room', 'none');
  await expect(box(page, 'kick', 9)).toHaveAttribute('data-room', 'trick');
  await expect(page.locator('.drum-key')).toBeVisible();
});
