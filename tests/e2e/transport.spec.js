// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-008, UIX-012, UIX-015. Playing while editing, in a real browser
// with real sound, from a folder and from a web address: play, stop, pause,
// play from the cursor, one row, a pattern round and round, a block of
// rows, and the sound of a note as it is typed.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chooseKeys } = require('../helpers/keys-choice.js');
const { loudest } = require('../helpers/loudest.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

// The floor for "it sounds". One full-volume tone peaked at about 0.17 before
// the machine's output stage (a 10,000 Hz first-order low-pass, machines.js)
// took the ringing off the edges; the same tone now peaks at 0.075 [M, 3
// December 2026, this test]. 0.05 is two thirds of that and ten times the
// silence limit of 0.005 used below.
const SOUNDS = 0.05;
const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const cell = (page, row, channel) => page.locator(`#cell-${row}-${channel}`);
const state = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store.state;
  return { playing: s.playing, playPosition: s.playPosition, playRow: s.playRow, position: s.position, row: s.row, notice: s.notice };
});

// A song of two positions: a steady note on A in the first, on B in the second.
async function openSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ rows: 16, speed: 6 });
    const pattern = (channel, note) => {
      const lists = [0, 1, 2].map(() => new Array(16).fill(null));
      for (let r = 0; r < 16; r += 4) lists[channel][r] = { note, sample: 0, volume: 15 };
      return { rows: 16, channels: window.App.core.songChips.cellsFrom(lists) };
    };
    song.patterns = [pattern(0, 69), pattern(1, 57)];
    song.positions = [0, 1];
    App.ui.app.store.setSong(song);
  });
  await chooseKeys(page, 'write');
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await openSong(page);
});
test.afterEach(async ({}, testInfo) => { if (testInfo.errors_) expect(testInfo.errors_).toEqual([]); });

test('Play makes sound, turns green, and the playhead moves down the rows; Stop silences it', async ({ page }) => {
  const play = page.getByRole('button', { name: /^Play/ });
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await play.click();
  const playing = page.getByRole('button', { name: 'Playing (Space)' });
  await expect(playing).toHaveAttribute('aria-pressed', 'true');
  // Green means playing (UIX-012): the token's colour, #6FD08C.
  await expect(playing).toHaveCSS('background-color', 'rgb(111, 208, 140)');
  await expect(grid(page).locator('.tracker-row.playing')).toHaveCount(1);
  const first = (await state(page)).playRow;
  await page.waitForFunction((r) => window.App.ui.app.store.state.playRow > r, first);
  expect(await loudest(page, 400)).toBeGreaterThan(SOUNDS);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByRole('button', { name: /^Play/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(grid(page).locator('.tracker-row.playing')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await loudest(page, 200)).toBeLessThan(0.005);
  expect((await state(page)).notice).toBe('');
});

test('the song plays on into the next position and loops; the position readout shows where the music is', async ({ page }) => {
  // Follow is on at first start: off here, so the screen stays where it is.
  await page.getByRole('button', { name: 'Follow playback' }).click();
  await expect(page.getByRole('button', { name: 'Follow playback' })).toHaveAttribute('aria-pressed', 'false');
  await grid(page).focus();
  await page.keyboard.press(' ');
  // 16 rows at 6 frames is 1.92 s a position [C: 96 / 50].
  await page.waitForFunction(() => window.App.ui.app.store.state.playPosition === 1, null, { timeout: 6000 });
  await expect(page.locator('.readout.position .readout-value')).toHaveText(/^Bar \d+\.\d+\s+01 · P01 · /);
  // The screen stays on the first pattern, so no row there is marked.
  expect((await state(page)).position).toBe(0);
  await expect(grid(page).locator('.tracker-row.playing')).toHaveCount(0);
  await page.waitForFunction(() => window.App.ui.app.store.state.playPosition === 0, null, { timeout: 6000 });   // round the loop
  await page.getByRole('button', { name: 'Stop' }).click();
});

test('with Follow on, the screen keeps up with the music', async ({ page }) => {
  // Follow is on at first start.
  await expect(page.getByRole('button', { name: 'Follow playback' })).toHaveAttribute('aria-pressed', 'true');
  await grid(page).focus();
  await page.keyboard.press(' ');
  await page.waitForFunction(() => window.App.ui.app.store.state.playPosition === 1, null, { timeout: 6000 });
  await expect(grid(page)).toHaveAttribute('aria-label', 'Pattern 01');
  await expect(grid(page).locator('.tracker-row.playing')).toHaveCount(1);
  await page.getByRole('button', { name: 'Stop' }).click();
  // Stop goes back to where play began.
  await expect(grid(page)).toHaveAttribute('aria-label', 'Pattern 00');
});

test('Space pauses on the row that was sounding; Shift+Space plays on from the cursor', async ({ page }) => {
  await grid(page).focus();
  await page.keyboard.press(' ');
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 3);
  await page.keyboard.press(' ');
  const paused = await state(page);
  expect(paused.playing).toBe(false);
  expect(paused.row).toBeGreaterThanOrEqual(3);
  await expect(cell(page, paused.row, 0)).toHaveClass(/cursor/);
  await page.keyboard.press('Shift+ ');
  await page.waitForFunction((r) => window.App.ui.app.store.state.playRow > r, paused.row);
  const rows = await page.evaluate(() => window.App.ui.app.store.state.playRow);
  expect(rows).toBeGreaterThan(paused.row);           // it did not go back to the top
  await page.getByRole('button', { name: 'Stop' }).click();
});

test('with Loop on, Play goes round the pattern on screen and never leaves it', async ({ page }) => {
  await page.getByRole('button', { name: 'Loop pattern' }).click();
  await expect(page.getByRole('button', { name: 'Loop pattern' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Play/ }).click();
  const seen = await page.evaluate(() => new Promise((resolve) => {
    const store = window.App.ui.app.store;
    const positions = new Set();
    let wraps = 0, last = -1;
    const off = store.subscribe((s) => {
      if (s.playRow === null) return;
      positions.add(s.playPosition);
      if (s.playRow < last) wraps += 1;
      last = s.playRow;
      if (wraps >= 2) { off(); resolve({ positions: [...positions], wraps }); }
    });
  }));
  expect(seen).toEqual({ positions: [0], wraps: 2 });
  await page.getByRole('button', { name: 'Stop' }).click();
});

test('rows chosen with Shift and the arrows are played alone', async ({ page }) => {
  await cell(page, 4, 0).locator('.f-note').click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(grid(page).locator('.tracker-cell.selected')).toHaveCount(3);
  await expect(cell(page, 5, 0)).toHaveAttribute('aria-selected', 'true');
  // The rows are watched from before Space is pressed: a row lasts about
  // 100 ms, and a watcher set up after the press can start a row late on a
  // busy machine (it saw only 5 and 6 on the GitHub runner).
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const seen = [];
    window.__blockRows = new Promise((resolve) => {
      const off = store.subscribe((s) => {
        if (s.playRow !== null && seen[seen.length - 1] !== s.playRow) seen.push(s.playRow);
        if (!s.playing && seen.length) { off(); resolve(seen); }
      });
    });
  });
  await page.keyboard.press(' ');
  const rows = await page.evaluate(() => window.__blockRows);
  expect(rows).toEqual([4, 5, 6]);                   // those rows, once, then it stops by itself
  expect((await state(page)).playing).toBe(false);
  // A plain move lets go of the block.
  await page.keyboard.press('ArrowDown');
  await expect(grid(page).locator('.tracker-cell.selected')).toHaveCount(0);
});

// Enter used to play the cursor's row and stop. The approved keys give it
// to "play the pattern from the cursor until another key is pressed"
// (docs/design/pro-grid.md, section 3); playing one row has no key now.
test('Enter plays the pattern from the cursor\'s row, with sound, until a key is pressed', async ({ page }) => {
  await cell(page, 4, 0).locator('.f-note').click();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow === 4);
  expect(await loudest(page, 100)).toBeGreaterThan(SOUNDS);
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow > 4);
  expect((await state(page)).playPosition).toBe(0);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === false);
  await expect(cell(page, 4, 0)).toHaveClass(/cursor/);
});

test('a note is heard as it is typed, and with Try out chosen it is heard but not written', async ({ page }) => {
  await cell(page, 1, 2).locator('.f-note').click();
  await page.keyboard.press('q');
  await expect(cell(page, 1, 2)).toHaveText(/^C-5/);
  expect(await loudest(page, 300)).toBeGreaterThan(SOUNDS);
  // Half a second later it has ended by itself.
  await page.waitForTimeout(700);
  expect(await loudest(page, 150)).toBeLessThan(0.005);
  await chooseKeys(page, 'try');
  await grid(page).focus();
  await page.keyboard.press('w');
  expect(await loudest(page, 300)).toBeGreaterThan(SOUNDS);
  await expect(cell(page, 2, 2).locator('.f-note')).toHaveClass(/empty/);
  expect((await state(page)).playing).toBe(false);
});

test('a change made to the song is heard the next time Play is pressed', async ({ page }) => {
  // Empty the first pattern: silence. Then put one note back: sound.
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((song) => { song.patterns[0].channels['1A'] = new Array(16).fill(null); return true; });
  });
  await page.getByRole('button', { name: 'Loop pattern' }).click();
  await page.getByRole('button', { name: /^Play/ }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 1);
  expect(await loudest(page, 300)).toBeLessThan(0.005);
  await page.getByRole('button', { name: 'Stop' }).click();
  await cell(page, 0, 0).locator('.f-note').click();
  await page.keyboard.press('z');
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: /^Play/ }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 1);
  expect(await loudest(page, 300)).toBeGreaterThan(SOUNDS);
  await page.getByRole('button', { name: 'Stop' }).click();
});
