// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, EDT-009. Undo and redo, and moving notes higher and lower,
// in a real browser, from a folder and from a web address, with the keys
// and the buttons a user has.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const note = (page, row, channel) => page.locator(`#cell-${row}-${channel} .f-note`);
const undo = (page) => page.getByRole('button', { name: /^Undo/ });
const redo = (page) => page.getByRole('button', { name: /^Redo/ });
const status = (page) => page.getByRole('contentinfo');

// An empty song of one 16-row pattern, so every test starts from the same place.
async function openSong(page, change) {
  await page.goto('index.html');
  await page.evaluate((extra) => {
    const App = window.App;
    const song = App.core.createSong({ rows: 16 });
    if (extra === 'top') song.patterns[0].channels['1A'][2] = { note: 119, sample: 0 };
    if (extra === 'locked') song.scaleLock = true;
    App.ui.app.store.setSong(song);
  }, change || '');
  await chooseKeys(page, 'write');
  await grid(page).focus();
}

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

test('Undo and Redo are off until there is something to take back or put back', async ({ page }) => {
  await openSong(page);
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeDisabled();
  await page.keyboard.press('z');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await expect(undo(page)).toBeEnabled();
  await expect(redo(page)).toBeDisabled();
});

test('Ctrl+Z takes back a typed note and Ctrl+Y puts it back', async ({ page }) => {
  await openSong(page);
  await page.keyboard.press('z');
  await page.keyboard.press('x');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await expect(note(page, 1, 0)).toHaveText('D-4');

  await page.keyboard.press('Control+z');
  await expect(note(page, 1, 0)).not.toHaveText('D-4');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  // The cursor is back on the row the note was typed on.
  await expect(page.locator('#cell-1-0')).toHaveClass(/cursor/);
  await page.keyboard.press('Control+z');
  await expect(note(page, 0, 0)).not.toHaveText('C-4');
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeEnabled();

  await page.keyboard.press('Control+y');
  await page.keyboard.press('Control+y');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await expect(note(page, 1, 0)).toHaveText('D-4');
  await expect(redo(page)).toBeDisabled();
});

test('the Undo and Redo buttons do the same', async ({ page }) => {
  await openSong(page);
  await page.keyboard.press('z');
  await undo(page).click();
  await expect(note(page, 0, 0)).not.toHaveText('C-4');
  await redo(page).click();
  await expect(note(page, 0, 0)).toHaveText('C-4');
});

test('Alt+Up and Alt+Down move the note under the cursor; with Shift, an octave', async ({ page }) => {
  await openSong(page);
  await page.keyboard.press('z');                  // C-4 on row 0; the cursor steps to row 1
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(note(page, 0, 0)).toHaveText('C#4');
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Alt+ArrowDown');
  await expect(note(page, 0, 0)).toHaveText('B-3');
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect(note(page, 0, 0)).toHaveText('B-4');
  await page.keyboard.press('Control+z');
  await expect(note(page, 0, 0)).toHaveText('B-3');
});

test('with rows chosen, every chosen note moves, and one Undo brings them all back', async ({ page }) => {
  await openSong(page);
  for (const key of ['z', 'c', 'b']) await page.keyboard.press(key);     // C-4, E-4, G-4 on rows 0 to 2
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(note(page, 0, 0)).toHaveText('C#4');
  await expect(note(page, 1, 0)).toHaveText('F-4');
  await expect(note(page, 2, 0)).toHaveText('G#4');
  await page.keyboard.press('Control+z');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await expect(note(page, 1, 0)).toHaveText('E-4');
  await expect(note(page, 2, 0)).toHaveText('G-4');
  await expect(page.locator('.tracker-cell.selected')).toHaveCount(3);
});

test('with scale lock on, a moved note stays in the key', async ({ page }) => {
  await openSong(page, 'locked');
  await page.keyboard.press('c');                  // E-4
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(note(page, 0, 0)).toHaveText('F-4');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(note(page, 0, 0)).toHaveText('G-4');
});

test('a note that cannot go higher stays, and the status bar says so', async ({ page }) => {
  await openSong(page, 'top');
  await expect(note(page, 2, 0)).toHaveText('B-8');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(note(page, 2, 0)).toHaveText('B-8');
  await expect(status(page)).toContainText('1 note out of range');
  await expect(undo(page)).toBeDisabled();
});

// ---- copy, cut and paste for chosen rows (EDT-002)

test('Ctrl+C and Ctrl+V copy chosen rows to the cursor, and one Undo takes the paste back', async ({ page }) => {
  await openSong(page);
  for (const key of ['z', 'c', 'b']) await page.keyboard.press(key);     // C-4, E-4, G-4 on rows 0 to 2
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+c');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');    // to row 8; the rows are let go
  await page.keyboard.press('Control+v');
  await expect(note(page, 8, 0)).toHaveText('C-4');
  await expect(note(page, 9, 0)).toHaveText('E-4');
  await expect(note(page, 10, 0)).toHaveText('G-4');
  // The rows copied from are as they were.
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await page.keyboard.press('Control+z');
  await expect(note(page, 8, 0)).not.toHaveText('C-4');
  await expect(note(page, 9, 0)).not.toHaveText('E-4');
  await expect(note(page, 10, 0)).not.toHaveText('G-4');
  await expect(note(page, 2, 0)).toHaveText('G-4');
});

test('Ctrl+X takes the chosen rows away and Ctrl+V puts them down in another channel', async ({ page }) => {
  await openSong(page);
  for (const key of ['z', 'c']) await page.keyboard.press(key);          // C-4, E-4 on rows 0 and 1
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+x');
  await expect(note(page, 0, 0)).not.toHaveText('C-4');
  await expect(note(page, 1, 0)).not.toHaveText('E-4');
  await page.keyboard.press('Tab');                                      // channel B, row 1
  await page.keyboard.press('Control+v');
  await expect(note(page, 1, 1)).toHaveText('C-4');
  await expect(note(page, 2, 1)).toHaveText('E-4');
  // Two steps: the paste, then the cut.
  await page.keyboard.press('Control+z');
  await expect(note(page, 1, 1)).not.toHaveText('C-4');
  await page.keyboard.press('Control+z');
  await expect(note(page, 0, 0)).toHaveText('C-4');
  await expect(note(page, 1, 0)).toHaveText('E-4');
});

test('with rows chosen, Ctrl+V lands at the top of the chosen rows, not at the cursor below them', async ({ page }) => {
  await openSong(page);
  for (const key of ['z', 'c']) await page.keyboard.press(key);          // C-4, E-4 on rows 0 and 1
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+c');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');    // to row 5; the rows are let go
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown'); // rows 5 to 8 chosen, cursor on row 8
  await page.keyboard.press('Control+v');
  await expect(note(page, 5, 0)).toHaveText('C-4');
  await expect(note(page, 6, 0)).toHaveText('E-4');
  await expect(note(page, 8, 0)).not.toHaveText('C-4');
  await expect(note(page, 9, 0)).not.toHaveText('E-4');
});

test('with no rows chosen, Ctrl+C takes the note under the cursor', async ({ page }) => {
  await openSong(page);
  await page.keyboard.press('z');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('End');
  await page.keyboard.press('Control+v');
  await expect(note(page, 15, 0)).toHaveText('C-4');
});

test('a paste too long for the pattern stops at its end and the status bar says so', async ({ page }) => {
  await openSong(page);
  for (const key of ['z', 'c', 'b']) await page.keyboard.press(key);
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('End');
  await page.keyboard.press('Control+v');
  await expect(note(page, 15, 0)).toHaveText('C-4');
  await expect(status(page)).toContainText('Pasted 1 of 3 rows. The rest would run past the end of the pattern.');
});

test('rows copied in one window paste into another, and other text is refused with a word in the status bar', async ({ page, context }) => {
  await openSong(page);
  for (const key of ['z', 'c']) await page.keyboard.press(key);
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+c');

  const other = await context.newPage();
  await openSong(other);
  await other.keyboard.press('ArrowDown');
  await other.keyboard.press('Control+v');
  await expect(note(other, 1, 0)).toHaveText('C-4');
  await expect(note(other, 2, 0)).toHaveText('E-4');

  // Text that is not rows: ordinary words copied from a text box, which
  // the grid leaves to the browser, then pasted on the grid.
  await other.evaluate(() => {
    const box = document.createElement('textarea');
    box.id = 'words';
    box.value = 'just some words';
    document.body.appendChild(box);
    box.select();
  });
  await other.keyboard.press('Control+c');
  await other.evaluate(() => document.getElementById('words').remove());
  await grid(other).focus();
  await other.keyboard.press('ArrowDown');
  await other.keyboard.press('Control+v');
  await expect(status(other)).toContainText('The clipboard does not hold rows from a pattern. Nothing was pasted.');
  await expect(note(other, 1, 0)).toHaveText('C-4');
  await expect(note(other, 2, 0)).toHaveText('E-4');
  await other.close();
});
