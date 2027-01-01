// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, EDT-008, EDT-009. The Pro grid's keys
// (docs/design/pro-grid.md, section 3) in a real browser, from a folder and
// from a web address: each key pressed as a user would and the song, the
// cursor and the readouts looked at afterwards.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const note = (page, row, channel) => page.locator(`#cell-${row}-${channel} .f-note`);
const cell = (page, row, channel) => page.locator(`#cell-${row}-${channel}`);
const status = (page) => page.getByRole('contentinfo');
const state = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store.state;
  return { row: s.row, channel: s.channel, octave: s.octave, step: s.step, playing: s.playing, playRow: s.playRow, anchor: s.anchor };
});
// The notes of one channel of the pattern on screen, as numbers, null where empty.
const notes = (page, channel) => page.evaluate((c) => window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])[c].map((x) => (x ? x.note === undefined ? 'x' : x.note : null)), channel);
// A number-pad digit with Num Lock on: the digit itself, from the pad.
const numpad = (page, digit) => grid(page).dispatchEvent('keydown', { key: String(digit), code: 'Numpad' + digit, location: 3, bubbles: true, cancelable: true });

// One 8-row pattern: C-4 up to G-4 on rows 0 to 4 of channel A, a note on
// rows 1 and 6 of B.
async function openSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ rows: 8, speed: 6 });
    const ch = window.App.core.positionCells(song.patterns[0]);
    [60, 62, 64, 65, 67].forEach((n, r) => { ch[0][r] = { note: n, sample: 0, volume: 15 }; });
    ch[1][1] = { note: 48, sample: 0 };
    ch[1][6] = { note: 50, sample: 0 };
    App.ui.app.store.setSong(song);
  });
  await chooseKeys(page, 'write');
  await grid(page).focus();
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await openSong(page);
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

test('the comma and I are the C above; Shift with a note key is an octave higher', async ({ page }) => {
  await page.keyboard.press('End');
  await page.keyboard.press(',');                          // row 7, then the cursor stays on the last row
  await expect(note(page, 7, 0)).toHaveText('C-5');
  await page.keyboard.press('i');
  await expect(note(page, 7, 0)).toHaveText('C-6');
  await page.keyboard.press('Shift+KeyZ');
  await expect(note(page, 7, 0)).toHaveText('C-5');
  await page.keyboard.press('Shift+Digit2');               // the black key above Q, an octave up
  await expect(note(page, 7, 0)).toHaveText('C#6');
  await page.keyboard.press('Shift+Comma');
  await expect(note(page, 7, 0)).toHaveText('C-6');
});

test('K takes the note away and leaves the instrument and volume', async ({ page }) => {
  await page.keyboard.press('k');
  await expect(note(page, 0, 0)).toHaveText('···');
  expect(await page.evaluate(() => { const song = window.App.ui.app.store.state.song; return window.App.core.cellBySample(song, song.patterns[0].channels['1A'][0]); })).toEqual({ sample: 0, volume: 15 });
});

test('Delete empties the chosen rows as one step; Ctrl+Delete empties the row in every channel', async ({ page }) => {
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Delete');
  expect(await notes(page, 0)).toEqual([null, null, null, 65, 67, null, null, null]);
  await page.keyboard.press('Control+z');
  expect(await notes(page, 0)).toEqual([60, 62, 64, 65, 67, null, null, null]);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');                  // row 1: a note in A and in B
  await page.keyboard.press('Control+Delete');
  expect(await notes(page, 0)).toEqual([60, null, 64, 65, 67, null, null, null]);
  expect(await notes(page, 1)).toEqual([null, null, null, null, null, null, 50, null]);
});

// Shift+Backspace is every channel's key (interaction.md 1.4); Ctrl+Backspace still does it.
test('Backspace takes the row out of this channel; Shift+Backspace out of every channel', async ({ page }) => {
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Backspace');
  expect(await notes(page, 0)).toEqual([60, 64, 65, 67, null, null, null, null]);
  expect(await notes(page, 1)).toEqual([null, 48, null, null, null, null, 50, null]);
  await page.keyboard.press('Shift+Backspace');
  expect(await notes(page, 0)).toEqual([60, 65, 67, null, null, null, null, null]);
  expect(await notes(page, 1)).toEqual([null, null, null, null, null, 50, null, null]);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await notes(page, 0)).toEqual([60, 62, 64, 65, 67, null, null, null]);
  expect(await notes(page, 1)).toEqual([null, 48, null, null, null, null, 50, null]);
});

// Shift+Insert is every channel's key (interaction.md 1.4); Ctrl+I interpolates now.
test('Insert puts an empty row in this channel; Shift+Insert in every channel', async ({ page }) => {
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Insert');
  expect(await notes(page, 0)).toEqual([60, null, 62, 64, 65, 67, null, null]);
  expect(await notes(page, 1)).toEqual([null, 48, null, null, null, null, 50, null]);
  await page.keyboard.press('Shift+Insert');
  expect(await notes(page, 0)).toEqual([60, null, null, 62, 64, 65, 67, null]);
  expect(await notes(page, 1)).toEqual([null, null, 48, null, null, null, null, 50]);
});

test('the number pad\'s 1 to 8 choose the octave; Shift+Page Up and Down step it; the main row\'s digits do not', async ({ page }) => {
  await numpad(page, 6);
  expect((await state(page)).octave).toBe(6);
  await expect(page.getByRole('toolbar', { name: 'Transport' }).locator('[data-help="transport.octave"]')).toContainText('6');
  await numpad(page, 9);                                   // not an octave
  expect((await state(page)).octave).toBe(6);
  await page.keyboard.press('Shift+PageUp');
  await page.keyboard.press('Shift+PageUp');
  await page.keyboard.press('Shift+PageUp');               // stops at 8
  expect((await state(page)).octave).toBe(8);
  await page.keyboard.press('Shift+PageDown');
  expect((await state(page)).octave).toBe(7);
  expect((await state(page)).anchor).toBe(null);           // no rows were chosen by it
  await page.keyboard.press('Digit2');                     // main row: a note key
  expect((await state(page)).octave).toBe(7);
  // With Num Lock off the pad's 1 is End: the cursor moves, the octave stays.
  await page.keyboard.press('Home');
  await page.keyboard.press('Numpad1');
  expect(await state(page)).toMatchObject({ row: 7, octave: 7 });
});

test('Ctrl+Right and Ctrl+Left go to the next and the previous channel; Ctrl+Up and Ctrl+Down change the step', async ({ page }) => {
  await page.keyboard.press('Control+ArrowRight');
  expect((await state(page)).channel).toBe(1);
  await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('Control+ArrowRight');         // stops at the last
  expect((await state(page)).channel).toBe(2);
  await page.keyboard.press('Control+ArrowLeft');
  expect((await state(page)).channel).toBe(1);
  await page.keyboard.press('Control+ArrowUp');
  expect((await state(page)).step).toBe(2);
  await expect(page.locator('[data-help="transport.step"]')).toContainText('2');
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Control+ArrowDown');          // stops at 0
  expect((await state(page)).step).toBe(0);
});

test('Ctrl+A chooses the whole pattern and nothing else on the page', async ({ page }) => {
  await page.keyboard.press('Control+KeyA');
  await expect(grid(page).locator('.tracker-cell.selected')).toHaveCount(24);     // [C: 8 rows x 3 channels]
  expect(await page.evaluate(() => String(window.getSelection()))).toBe('');
  await page.keyboard.press('Escape');
  await expect(grid(page).locator('.tracker-cell.selected')).toHaveCount(0);
});

test('the number pad\'s + and - move the note a note; with Ctrl, an octave', async ({ page }) => {
  await page.keyboard.press('NumpadAdd');
  await expect(note(page, 0, 0)).toHaveText('C#4');
  await page.keyboard.press('NumpadSubtract');
  await page.keyboard.press('NumpadSubtract');
  await expect(note(page, 0, 0)).toHaveText('B-3');
  await page.keyboard.press('Control+NumpadAdd');
  await expect(note(page, 0, 0)).toHaveText('B-4');
  await page.keyboard.press('Control+NumpadSubtract');
  await expect(note(page, 0, 0)).toHaveText('B-3');
});

// Shift+Insert adds a row in every channel now (interaction.md 1.4): paste is Ctrl+V.
test('Ctrl+Insert copies, Shift+Delete cuts and Ctrl+V pastes, and the keyboard stays in the grid', async ({ page }) => {
  await page.keyboard.press('Shift+ArrowDown');            // rows 0 and 1 of A
  await page.keyboard.press('Control+Insert');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowUp');                    // row 6
  await page.keyboard.press('Control+V');
  await expect(note(page, 6, 0)).toHaveText('C-4');
  await expect(note(page, 7, 0)).toHaveText('D-4');
  await expect(grid(page)).toBeFocused();
  // Cut rows 2 and 3 and put them down in channel C.
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+Delete');
  expect(await notes(page, 0)).toEqual([60, 62, null, null, 67, null, 60, 62]);
  await page.keyboard.press('Home');
  await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('Control+V');
  expect(await notes(page, 2)).toEqual([64, 65, null, null, null, null, null, null]);
  await expect(grid(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');                  // and the grid still has the keys
  expect((await state(page)).row).toBe(1);
});

test('Ctrl+Alt+V pastes and merges: an empty copied cell leaves the note it lands on', async ({ page }) => {
  await page.keyboard.press('Control+ArrowRight');         // channel B, rows 0 to 2: nothing, a note, nothing
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+KeyC');
  await page.keyboard.press('Home');
  await page.keyboard.press('Control+ArrowLeft');
  await page.keyboard.press('Control+Alt+KeyV');
  expect(await notes(page, 0)).toEqual([60, 48, 64, 65, 67, null, null, null]);
  await page.keyboard.press('Control+z');
  expect(await notes(page, 0)).toEqual([60, 62, 64, 65, 67, null, null, null]);
});

test('Ctrl+Alt+V with nothing copied in this window changes nothing and says why', async ({ page }) => {
  await page.keyboard.press('Control+Alt+KeyV');
  expect(await notes(page, 0)).toEqual([60, 62, 64, 65, 67, null, null, null]);
  await expect(status(page)).toContainText('Nothing has been copied in this window yet');
});

test('Alt+Backspace takes back the last change and Alt+Enter puts it back', async ({ page }) => {
  await page.keyboard.press('k');
  await expect(note(page, 0, 0)).toHaveText('···');
  await page.keyboard.press('Alt+Backspace');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await page.keyboard.press('Alt+Enter');
  await expect(note(page, 0, 0)).toHaveText('···');
  expect((await state(page)).playing).toBe(false);         // Alt+Enter did not start the music
});

test('Enter plays the pattern from the cursor, round and round, until another key is pressed; that key only stops it', async ({ page }) => {
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');                  // row 3
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 5);
  // Round to the top of the same pattern: a row above where it began.
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow !== null && window.App.ui.app.store.state.playRow < 3);
  expect((await state(page)).playing).toBe(true);
  await page.keyboard.press('z');                          // a note key: it stops the music and types nothing
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === false);
  expect(await notes(page, 0)).toEqual([60, 62, 64, 65, 67, null, null, null]);
  await expect(cell(page, 3, 0)).toHaveClass(/cursor/);    // back where play began
  await page.keyboard.press('z');                          // the next key is an ordinary key again
  await expect(note(page, 3, 0)).toHaveText('C-4');
});

// A choice takes Escape before Stop (interaction.md 5). Loop is on, so the music plays until it is stopped:
// the two chosen rows alone play for about a third of a second [M: 328 to 353 ms, Firefox, 1 January 2027],
// and on a busy CI runner they had ended by themselves before the first Escape was read [M, GitHub run
// 53184284105], which is not the Escape stopping them.
test('Escape lets go of the chosen rows; with none chosen it stops the music', async ({ page }) => {
  await page.getByRole('button', { name: 'Loop pattern' }).click();
  await grid(page).focus();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press(' ');
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === true);
  await page.keyboard.press('Escape');
  await expect(grid(page).locator('.tracker-cell.selected')).toHaveCount(0);
  expect(await page.evaluate(() => window.App.ui.app.store.state.playing)).toBe(true);   // still playing
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.App.ui.app.store.state.playing === false);
});

test('with edit mode off the keys that change the song change nothing', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false }));
  for (const key of ['k', 'Backspace', 'Insert', 'Control+Backspace', 'Control+KeyI', 'Control+Delete', 'NumpadAdd']) await page.keyboard.press(key);
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Delete');
  expect(await notes(page, 0)).toEqual([60, 62, 64, 65, 67, null, null, null]);
  expect(await notes(page, 1)).toEqual([null, 48, null, null, null, null, 50, null]);
});
