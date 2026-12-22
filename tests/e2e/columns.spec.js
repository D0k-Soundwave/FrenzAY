// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, UIX-009. The Pro grid's columns as approved
// (docs/design/pro-grid.md, sections 1 and 4), in a real browser, from a
// folder and from a web address: the two columns of the whole row, the six
// parts of a cell, the columns switch, and the grid fitting its space.
// Every part of a cell is typed in, and the row's own two columns.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);

const grid = (page) => page.getByRole('grid', { name: /pattern/i });
const cell = (page, row, channel) => page.locator(`#cell-${row}-${channel}`);
const part = (page, row, channel, name) => page.locator(`#cell-${row}-${channel} .f-${name}`);
const wide = (page, row, name) => page.locator(`.tracker-row[data-row="${row}"] .w-${name}`);
const columns = (page, name) => page.getByRole('button', { name, exact: true });
const field = (page) => page.evaluate(() => window.App.ui.app.store.state.field);

// One 8-row pattern with something in every column.
async function openSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => {
    const App = window.App;
    const song = App.core.createSong({ rows: 8 });
    song.samples.push(JSON.parse(JSON.stringify(song.samples[0]))); window.App.core.storeInstruments(song);
    song.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] }, { name: '', loop: 0, steps: [0, 12] });
    const ch = window.App.core.positionCells(song.patterns[0]);
    // The design's example row: C-4 01 E 2 F 1105.
    ch[0][0] = { note: 60, sample: 0, envelope: { shape: 14, period: 0xfc }, ornament: 2, volume: 15, effects: [{ type: 'slide', delay: 1, step: -5 }] };
    ch[1][0] = { note: 45, sample: 1, noise: 2 };
    ch[1][1] = { note: 45, sample: 1, envelope: 'off', effects: [{ type: 'speed', frames: 6 }, { type: 'slide', delay: 1, step: 2 }] };
    // Two channels set the envelope and the noise on one row, as an imported file can.
    ch[0][2] = { note: 60, sample: 0, envelope: { shape: 8, period: 0x1234 }, noise: 0x1f };
    ch[2][2] = { note: 48, sample: 0, envelope: { shape: 10, period: 0xd4 }, noise: 8 };
    // Event markers on rows 0 and 2 (game-extras.md section 3).
    song.patterns[0].events = [{ row: 0, value: 1 }, { row: 2, value: 0x0a }];
    const check = App.core.validateSong(song);
    if (!check.ok) throw new Error(check.errors[0]);
    App.ui.app.store.setSong(song);
    // These tests read the period in numbers; the note names have their own tests below.
    App.ui.app.store.set({ envPeriod: 'hex' });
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

test('a cell shows note, instrument, envelope, ornament, volume and a four-character effect, in that order', async ({ page }) => {
  const parts = await cell(page, 0, 0).locator('.f').evaluateAll((els) => els.map((el) => el.getAttribute('data-field') + '=' + el.textContent));
  expect(parts).toEqual(['note=C-4', 'instrument=01', 'envelope=E', 'ornament=2', 'volume=F', 'effect=1105']);
  // The instrument is the list's number: the first is 01, the second 02.
  await expect(part(page, 0, 1, 'instrument')).toHaveText('02');
  await expect(page.locator('.list-item .list-num').first()).toHaveText('01');
  // Envelope off is F; a second effect shows + after the first.
  await expect(part(page, 1, 1, 'envelope')).toHaveText('F');
  await expect(part(page, 1, 1, 'effect')).toHaveText('B.06+');
  // An empty cell: dots, one for each place.
  const empty = await cell(page, 5, 0).locator('.f').evaluateAll((els) => els.map((el) => el.textContent));
  expect(empty).toEqual(['···', '··', '·', '·', '·', '····']);
});

test('the row\'s own columns sit left of channel A and show the envelope period and the noise for the row', async ({ page }) => {
  await expect(wide(page, 0, 'period')).toHaveText('00FC');
  await expect(wide(page, 0, 'noise')).toHaveText('02');
  // More than one channel sets it: the last channel's value, then +.
  await expect(wide(page, 2, 'period')).toHaveText('00D4+');
  await expect(wide(page, 2, 'noise')).toHaveText('08+');
  // Envelope off sets no period; an empty row shows dots.
  await expect(wide(page, 1, 'period')).toHaveText('····');
  await expect(wide(page, 5, 'noise')).toHaveText('··');
  // The event marker, the last of the row's own columns (boards desktop-29 and desktop-30).
  await expect(wide(page, 0, 'event')).toHaveText('01');
  await expect(wide(page, 2, 'event')).toHaveText('0A');
  await expect(wide(page, 5, 'event')).toHaveText('··');
  expect(await page.locator('.tracker-row[data-row="0"] .tracker-wide .w').evaluateAll((els) => els.map((el) => el.getAttribute('data-field')))).toEqual(['period', 'noise', 'event']);
  const order = await page.locator('.tracker-row[data-row="0"]').evaluate((row) => Array.from(row.children).map((el) => el.className.split(' ')[0]));
  expect(order).toEqual(['tracker-num', 'tracker-wide', 'tracker-cell', 'tracker-cell', 'tracker-cell']);
  const a = await cell(page, 0, 0).boundingBox();
  const w = await page.locator('.tracker-row[data-row="0"] .tracker-wide').boundingBox();
  expect(w.x + w.width).toBeLessThanOrEqual(a.x + 0.5);
});

test('the row\'s own columns follow a change made in a channel', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');                 // the envelope part of row 0, channel A
  expect(await field(page)).toBe('envelope');
  await page.keyboard.press('Delete');
  await expect(part(page, 0, 0, 'envelope')).toHaveText('·');
  await expect(wide(page, 0, 'period')).toHaveText('····');
  await page.keyboard.press('Control+z');
  await expect(wide(page, 0, 'period')).toHaveText('00FC');
});

// A cell naming its instrument by `sample` (core.cellBySample: the song lists its instruments, FMT-033).
const cellAt = (page, row, channel) => page.evaluate(([r, c]) => { const song = window.App.ui.app.store.state.song; return window.App.core.cellBySample(song, window.App.core.positionCells(song.patterns[0])[c][r]); }, [row, channel]);
const hint = (page) => page.locator('.status-hint');

// Left from channel A's note first reached the noise. The event marker
// column now sits between them (boards desktop-29 and desktop-30), so the
// walk passes through it both ways; every other step is as before.
test('the row\'s own columns are reached by the arrow keys from channel A, and by a click', async ({ page }) => {
  await page.keyboard.press('ArrowLeft');
  expect(await field(page)).toBe('event');
  await expect(page.locator('#wide-0')).toHaveClass(/cursor/);
  await expect(wide(page, 0, 'event')).toHaveClass(/\bat\b/);
  await expect(grid(page)).toHaveAttribute('aria-activedescendant', 'wide-0');
  await page.keyboard.press('ArrowLeft');
  expect(await field(page)).toBe('noise');
  await expect(wide(page, 0, 'noise')).toHaveClass(/\bat\b/);
  await page.keyboard.press('ArrowLeft');
  expect(await field(page)).toBe('period');
  await page.keyboard.press('ArrowLeft');                  // the left edge
  expect(await field(page)).toBe('period');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await field(page)).toBe('note');
  await expect(cell(page, 0, 0)).toHaveClass(/cursor/);
  await wide(page, 4, 'noise').click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.row, s.channel, s.field]; })).toEqual([4, 0, 'noise']);
  await wide(page, 6, 'period').click();
  expect(await field(page)).toBe('period');
  await wide(page, 3, 'event').click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.row, s.channel, s.field]; })).toEqual([3, 0, 'event']);
  // With Effects off they are hidden: the cursor leaves them, and left from
  // channel A's note stays there.
  await columns(page, 'Effects').click();
  expect(await field(page)).toBe('note');
  await grid(page).focus();
  await page.keyboard.press('ArrowLeft');
  expect(await field(page)).toBe('note');
});

test('a period typed in the row\'s own column changes every shape on that row, one undo step', async ({ page }) => {
  // Row 2: channels A and C both have a shape; 00D4+ is shown.
  await wide(page, 2, 'period').click();
  for (const k of ['1', '2', '3', '4']) await page.keyboard.press(k);
  await expect(wide(page, 2, 'period')).toHaveText('1234+');
  expect((await cellAt(page, 2, 0)).envelope).toEqual({ shape: 8, period: 0x1234 });
  expect((await cellAt(page, 2, 2)).envelope).toEqual({ shape: 10, period: 0x1234 });
  await page.keyboard.press('Control+z');
  await expect(wide(page, 2, 'period')).toHaveText('4123+');
  // On a row with no shape, nothing is stored and the status bar says why.
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]));
  await wide(page, 1, 'period').click();                   // row 1: channel B has the envelope off
  await page.keyboard.press('5');
  await expect(hint(page)).toHaveText('Give a channel an envelope shape on this row first.');
  await expect(wide(page, 1, 'period')).toHaveText('····');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]))).toBe(before);
});

test('noise typed in the row\'s own column, on a row with no noise, goes to the first channel with a note, channel A if none', async ({ page }) => {
  // Row 1: channel A empty, channel B has a note: B takes it.
  await wide(page, 1, 'noise').click();
  await page.keyboard.press('1');
  await page.keyboard.press('a');
  await expect(wide(page, 1, 'noise')).toHaveText('1A');
  expect((await cellAt(page, 1, 1)).noise).toBe(0x1a);
  await page.keyboard.press('7');                          // A7 is above 1F: 07
  await expect(wide(page, 1, 'noise')).toHaveText('07');
  // An empty row: channel A.
  await wide(page, 6, 'noise').click();
  await page.keyboard.press('3');
  expect(await cellAt(page, 6, 0)).toEqual({ noise: 3 });
  // Delete takes the noise off the whole row; a key that is not a digit does nothing.
  await page.keyboard.press('Delete');
  expect(await cellAt(page, 6, 0)).toBe(null);
  await expect(wide(page, 6, 'noise')).toHaveText('··');
  await page.keyboard.press('q');
  expect(await cellAt(page, 6, 0)).toBe(null);
});

test('Delete in the period column removes the envelope from every channel on the row that has one, one undo step', async ({ page }) => {
  // Row 2: A has shape 8 at 1234, C has shape 10 at 00D4.
  await wide(page, 2, 'period').click();
  await page.keyboard.press('Delete');
  await expect(wide(page, 2, 'period')).toHaveText('····');
  await expect(part(page, 2, 0, 'envelope')).toHaveText('·');
  await expect(part(page, 2, 2, 'envelope')).toHaveText('·');
  expect(await cellAt(page, 2, 0)).toEqual({ note: 60, sample: 0, noise: 0x1f });
  await page.keyboard.press('Control+z');
  await expect(wide(page, 2, 'period')).toHaveText('00D4+');
  expect((await cellAt(page, 2, 0)).envelope).toEqual({ shape: 8, period: 0x1234 });
  expect((await cellAt(page, 2, 2)).envelope).toEqual({ shape: 10, period: 0xd4 });
});

test('noise typed on a row where more than one channel has noise goes to all of them, one undo step', async ({ page }) => {
  // Row 2: A has 1F, C has 08; 08+ is shown. 83 is above 1F: 03.
  await wide(page, 2, 'noise').click();
  await page.keyboard.press('3');
  await expect(wide(page, 2, 'noise')).toHaveText('03+');
  expect((await cellAt(page, 2, 0)).noise).toBe(3);
  expect((await cellAt(page, 2, 2)).noise).toBe(3);
  await page.keyboard.press('Control+z');
  expect((await cellAt(page, 2, 0)).noise).toBe(0x1f);
  expect((await cellAt(page, 2, 2)).noise).toBe(8);
});

test('the move-a-note keys do nothing while the cursor is on the row\'s own columns', async ({ page }) => {
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]));
  for (const name of ['period', 'noise', 'event']) {
    await wide(page, 0, name).click();
    for (const key of ['Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+Shift+ArrowUp', 'NumpadAdd', 'NumpadSubtract', 'Control+NumpadAdd']) await page.keyboard.press(key);
    expect(await field(page)).toBe(name);
  }
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]))).toBe(before);
  // On channel A's note the same key still moves it.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(part(page, 0, 0, 'note')).toHaveText('C#4');
});

test('with edit mode off, the row\'s own columns change nothing', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false }));
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]));
  await wide(page, 0, 'noise').click();
  await page.keyboard.press('5');
  await wide(page, 0, 'period').click();
  await page.keyboard.press('5');
  await wide(page, 0, 'event').click();
  await page.keyboard.press('5');
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]))).toBe(before);
});

// These two tests once said the effect part was not typed in, and that a
// click on it went to the note. Section 2 of pro-grid.md now has it typed.
test('an effect is typed a place at a time: the number, then x, y and z; one undo step a key', async ({ page }) => {
  // The arrow keys reach each part.
  await page.keyboard.press('ArrowRight');
  for (const name of ['envelope', 'ornament', 'volume', 'effect']) {
    await page.keyboard.press('ArrowRight');
    expect(await field(page)).toBe(name);
  }
  // Row 0, channel A holds 1105. A new number keeps the digits shown.
  await page.keyboard.press('2');
  await expect(part(page, 0, 0, 'effect')).toHaveText('2105');
  for (const k of ['3', '1', 'f']) await page.keyboard.press(k);
  await expect(part(page, 0, 0, 'effect')).toHaveText('231F');
  expect((await cellAt(page, 0, 0)).effects).toEqual([{ type: 'slide', delay: 3, step: 0x1f }]);
  await page.keyboard.press('Control+z');
  await expect(part(page, 0, 0, 'effect')).toHaveText('2315');
  // The cursor did not move, and the next key starts the number again.
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.row, s.channel, s.field]; })).toEqual([0, 0, 'effect']);
  // On an empty cell: 0, E, F and other keys type nothing, nor C and D in
  // a song with no moves (pro-grid.md section 6).
  await part(page, 6, 2, 'effect').click();
  expect(await field(page)).toBe('effect');
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]));
  for (const key of ['0', 'c', 'd', 'e', 'f', 'q']) await page.keyboard.press(key);
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]))).toBe(before);
  // B.yz: the dot is skipped, so B then 0 6 is speed 6.
  for (const key of ['b', '0', '6']) await page.keyboard.press(key);
  await expect(part(page, 6, 2, 'effect')).toHaveText('B.06');
  expect(await cellAt(page, 6, 2)).toEqual({ effects: [{ type: 'speed', frames: 6 }] });
  // Delete takes the effect away.
  await page.keyboard.press('Delete');
  await expect(part(page, 6, 2, 'effect')).toHaveText('····');
  // With two effects, Delete removes the first only and the next one shows
  // (pro-grid.md section 5); one undo step brings it back.
  await part(page, 1, 1, 'effect').click();
  await expect(part(page, 1, 1, 'effect')).toHaveText('B.06+');
  await page.keyboard.press('Delete');
  await expect(part(page, 1, 1, 'effect')).toHaveText('2102');
  expect((await cellAt(page, 1, 1)).effects).toEqual([{ type: 'slide', delay: 1, step: 2 }]);
  await page.keyboard.press('Control+z');
  await expect(part(page, 1, 1, 'effect')).toHaveText('B.06+');
});

test('the place the next key goes to is marked, and goes back to the number when the cursor moves', async ({ page }) => {
  const place = () => part(page, 0, 0, 'effect').getAttribute('data-place');
  await part(page, 0, 0, 'effect').click();
  expect(await place()).toBe('0');
  await page.keyboard.press('1');
  expect(await place()).toBe('1');
  await page.keyboard.press('2');
  expect(await place()).toBe('2');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  expect(await place()).toBe('0');
  // A second effect and a value too large: the first is typed over, the
  // others stay, as the + says.
  await part(page, 1, 1, 'effect').click();
  await page.keyboard.press('1');
  await expect(part(page, 1, 1, 'effect')).toHaveText('1106+');
  expect((await cellAt(page, 1, 1)).effects).toEqual([{ type: 'slide', delay: 1, step: -6 }, { type: 'slide', delay: 1, step: 2 }]);
});

test('7, 8, C and D type the moves; the inspector names the move a C or D effect plays (pro-grid.md section 6)', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((song) => { song.moves = [{ name: 'Bend', steps: [0, 4, 8], loop: 0 }, { name: 'Wobble', steps: [3, -3], loop: 0 }]; return true; });
  });
  await part(page, 6, 2, 'effect').click();
  for (const key of ['7', '2', '1', '8']) await page.keyboard.press(key);
  await expect(part(page, 6, 2, 'effect')).toHaveText('7218');
  expect(await cellAt(page, 6, 2)).toEqual({ effects: [{ type: 'vibrato', frames: 2, depth: 0x18 }] });
  // C over it: yz 18 names no move of the two, so it starts again at 01.
  await page.keyboard.press('c');
  await expect(part(page, 6, 2, 'effect')).toHaveText('C201');
  for (const key of ['3', '0', '2']) await page.keyboard.press(key);
  await expect(part(page, 6, 2, 'effect')).toHaveText('C302');
  expect(await cellAt(page, 6, 2)).toEqual({ effects: [{ type: 'move', frames: 3, move: 2 }] });
  const block = inspector(page).locator('.fx-edit');
  await expect(block.locator('.fx-name')).toHaveText('Note move');
  await expect(block.locator('.fx-move')).toHaveText('Move 02 · Wobble');
  await expect(inspector(page).getByRole('textbox', { name: 'Note move: frames per step' })).toHaveValue('03');
  // A move the list does not hold cannot be typed: 3 at z would name move 03.
  await page.keyboard.press('d');
  await page.keyboard.press('1');
  await page.keyboard.press('0');
  await page.keyboard.press('3');
  await expect(part(page, 6, 2, 'effect')).toHaveText('D102');
  await expect(block.locator('.fx-move')).toHaveText('Move 02 · Wobble');
});

test('with edit mode off a key in the effect part changes nothing', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false }));
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]));
  await part(page, 0, 0, 'effect').click();
  for (const key of ['2', '3', '1', 'Delete']) await page.keyboard.press(key);
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]))).toBe(before);
});

test('every part of a cell is typed where it is clicked', async ({ page }) => {
  for (const name of ['note', 'instrument', 'envelope', 'ornament', 'volume', 'effect']) {
    await part(page, 6, 2, name).click();
    expect(await field(page)).toBe(name);
    await expect(cell(page, 6, 2)).toHaveClass(/cursor/);
  }
});

test('an envelope shape typed in a channel takes the period shown on its row, else the last one above, else 0000; F is off', async ({ page }) => {
  const at = (row, channel) => page.evaluate(([r, c]) => window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])[c][r], [row, channel]);
  // Row 0 shows 00FC: a shape typed in channel C there takes it.
  await part(page, 0, 2, 'envelope').click();
  await page.keyboard.press('c');
  await expect(part(page, 0, 2, 'envelope')).toHaveText('C');
  expect(await at(0, 2)).toEqual({ envelope: { shape: 12, period: 0xfc } });
  await expect(wide(page, 0, 'period')).toHaveText('00FC+');
  // Row 5 shows none: the last above is row 2's 00D4.
  await part(page, 5, 1, 'envelope').click();
  await page.keyboard.press('8');
  expect(await at(5, 1)).toEqual({ envelope: { shape: 8, period: 0xd4 } });
  await expect(wide(page, 5, 'period')).toHaveText('00D4');
  // 0 is not a shape; F turns the envelope off, and the row's period goes.
  await page.keyboard.press('0');
  await expect(part(page, 5, 1, 'envelope')).toHaveText('8');
  await page.keyboard.press('f');
  await expect(part(page, 5, 1, 'envelope')).toHaveText('F');
  expect(await at(5, 1)).toEqual({ envelope: 'off' });
  await expect(wide(page, 5, 'period')).toHaveText('····');
  // No period anywhere above: 0000. Undo goes back a step at a time.
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.setSong(window.App.core.createSong({ rows: 8 }));
  });
  await grid(page).focus();
  await part(page, 3, 0, 'envelope').click();
  await page.keyboard.press('a');
  expect(await at(3, 0)).toEqual({ envelope: { shape: 10, period: 0 } });
  await expect(wide(page, 3, 'period')).toHaveText('0000');
  await page.keyboard.press('Control+z');
  expect(await at(3, 0)).toBe(null);
});

test('an ornament is typed as one digit, 0 for none, and only one the song has', async ({ page }) => {
  await part(page, 4, 0, 'ornament').click();
  await page.keyboard.press('2');
  await expect(part(page, 4, 0, 'ornament')).toHaveText('2');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][4])).toEqual({ ornament: 2 });
  await page.keyboard.press('3');                          // the song has ornaments 0 to 2
  await expect(part(page, 4, 0, 'ornament')).toHaveText('2');
  await page.keyboard.press('0');
  await expect(part(page, 4, 0, 'ornament')).toHaveText('0');
  await page.keyboard.press('Delete');
  await expect(part(page, 4, 0, 'ornament')).toHaveText('·');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][4])).toBe(null);
});

test('the instrument is typed as it is shown: 02 is the second instrument', async ({ page }) => {
  await part(page, 5, 0, 'instrument').click();
  await page.keyboard.press('2');
  await expect(part(page, 5, 0, 'instrument')).toHaveText('02');
  expect(await page.evaluate(() => { const song = window.App.ui.app.store.state.song; return window.App.core.cellBySample(song, song.patterns[0].channels['1A'][5]); })).toEqual({ sample: 1 });
  await page.keyboard.press('0');                          // 20: the song has no such instrument, and none numbered 00
  await expect(part(page, 5, 0, 'instrument')).toHaveText('02');
});

test('the columns switch is three on/off buttons, all on; Notes stays on', async ({ page }) => {
  for (const name of ['Notes', 'Volumes', 'Effects']) await expect(columns(page, name)).toHaveAttribute('aria-pressed', 'true');
  // Notes says it cannot be changed, and a click on it changes nothing.
  await expect(columns(page, 'Notes')).toHaveAttribute('aria-disabled', 'true');
  await columns(page, 'Notes').click({ force: true });
  await expect(columns(page, 'Notes')).toHaveAttribute('aria-pressed', 'true');
  await expect(part(page, 0, 0, 'note')).toBeVisible();
  await expect(part(page, 0, 0, 'instrument')).toBeVisible();
});

test('Effects hides the envelope, the ornament, the effect and the row\'s own columns; Volumes hides the volume', async ({ page }) => {
  await columns(page, 'Effects').click();
  await expect(columns(page, 'Effects')).toHaveAttribute('aria-pressed', 'false');
  for (const name of ['envelope', 'ornament', 'effect']) await expect(part(page, 0, 0, name)).toBeHidden();
  await expect(page.locator('.tracker-row[data-row="0"] .tracker-wide')).toBeHidden();
  await expect(page.locator('.tracker-wide-head')).toBeHidden();
  await expect(part(page, 0, 0, 'volume')).toBeVisible();
  // The channels close up: channel A starts where the row's own columns were.
  const num = await page.locator('.tracker-row[data-row="0"] .tracker-num').boundingBox();
  const a = await cell(page, 0, 0).boundingBox();
  expect(Math.abs(a.x - (num.x + num.width))).toBeLessThanOrEqual(1);
  await columns(page, 'Volumes').click();
  await expect(part(page, 0, 0, 'volume')).toBeHidden();
  await expect(part(page, 0, 0, 'note')).toBeVisible();
  await columns(page, 'Effects').click();
  await columns(page, 'Volumes').click();
  for (const name of ['envelope', 'ornament', 'volume', 'effect']) await expect(part(page, 0, 0, name)).toBeVisible();
  await expect(page.locator('.tracker-row[data-row="0"] .tracker-wide')).toBeVisible();
});

test('the arrow keys walk the parts that are shown and pass over the hidden ones', async ({ page }) => {
  const walk = async (presses) => { const seen = []; for (let i = 0; i < presses; i++) { await page.keyboard.press('ArrowRight'); seen.push(await field(page)); } return seen; };
  expect(await walk(6)).toEqual(['instrument', 'envelope', 'ornament', 'volume', 'effect', 'note']);     // and on into channel B
  await page.keyboard.press('Home');
  await page.keyboard.press('Control+ArrowLeft');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  expect(await field(page)).toBe('effect');
  await columns(page, 'Effects').click();                  // the cursor's part has just been hidden
  expect(await field(page)).toBe('note');
  await grid(page).focus();
  expect(await walk(3)).toEqual(['instrument', 'volume', 'note']);
});

// The row's own columns were 82 px for Env and Ns. With Ev they are 108 px,
// as the approved boards desktop-29 and desktop-30 draw them
// [P: docs/design/canvas/ProEvents.dc.html, 25 November 2026].
test('the grid fits: the row\'s own columns are 108 px, a channel at least 168 px, and nothing scrolls sideways', async ({ page }) => {
  // The channel width is the approved board's [P: docs/design/pro-grid.md and the two board pictures, 15 November 2026].
  const w = await page.locator('.tracker-row[data-row="0"] .tracker-wide').boundingBox();
  expect(Math.round(w.width)).toBe(108);
  for (const c of [0, 1, 2]) expect((await cell(page, 0, c).boundingBox()).width).toBeGreaterThanOrEqual(168);
  const fits = await grid(page).evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
  // Every part of the fullest cell is inside its channel.
  const box = await cell(page, 1, 1).boundingBox();
  const last = await part(page, 1, 1, 'effect').boundingBox();
  expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width);
});

// ---- the event marker column, Ev (game-extras.md section 3; boards desktop-29 and desktop-30)

const events = (page) => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].events || []);

test('Ev is headed Ev after Env and Ns, and each marker has the hover help grid.event', async ({ page }) => {
  const head = page.locator('.tracker-wide-head .w');
  expect(await head.allTextContents()).toEqual(['Env', 'Ns', 'Ev']);
  await expect(page.locator('.tracker-wide-head .w-event')).toHaveAttribute('data-help-tip', 'Event marker');
  await expect(page.locator('.tracker-wide-head .w-event')).toHaveAttribute('data-help', 'grid.event');
  await expect(wide(page, 0, 'event')).toHaveAttribute('data-help', 'grid.event');
  await expect(wide(page, 5, 'event')).toHaveAttribute('data-help', 'grid.event');
  // Each of the three sits over its own column.
  for (const name of ['period', 'noise', 'event']) {
    const h = await page.locator('.tracker-wide-head .w-' + name).boundingBox();
    const r = await wide(page, 0, name).boundingBox();
    expect(Math.abs(h.x - r.x), name).toBeLessThanOrEqual(1);
  }
});

test('a marker is typed like the noise, two hex digits 01 to FF; Delete clears it; one undo step a key', async ({ page }) => {
  await wide(page, 4, 'event').click();
  await page.keyboard.press('0');                          // 00 is not a marker: nothing stored
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
  await page.keyboard.press('7');
  await expect(wide(page, 4, 'event')).toHaveText('07');
  await page.keyboard.press('f');
  await expect(wide(page, 4, 'event')).toHaveText('7F');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }, { row: 4, value: 0x7f }]);
  // No cell changed: a marker belongs to the whole row.
  expect(await cellAt(page, 4, 0)).toBe(null);
  await page.keyboard.press('Control+z');
  await expect(wide(page, 4, 'event')).toHaveText('07');
  await page.keyboard.press('Delete');
  await expect(wide(page, 4, 'event')).toHaveText('··');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
  await page.keyboard.press('q');
  await expect(wide(page, 4, 'event')).toHaveText('··');
  await page.keyboard.press('Control+z');
  await expect(wide(page, 4, 'event')).toHaveText('07');
  // Ctrl+Y redoes the Delete.
  await page.keyboard.press('Control+y');
  await expect(wide(page, 4, 'event')).toHaveText('··');
});

test('rows chosen from channel A carry their markers through copy and paste, and a cut takes them', async ({ page }) => {
  // Rows 0 to 2 of every channel: the markers 01 and 0A come too.
  await cell(page, 0, 0).click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Escape');
  await part(page, 4, 0, 'note').click();
  await page.keyboard.press('Control+v');
  await expect(wide(page, 4, 'event')).toHaveText('01');
  await expect(wide(page, 6, 'event')).toHaveText('0A');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }, { row: 4, value: 1 }, { row: 6, value: 0x0a }]);
  await page.keyboard.press('Control+z');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
  // Cut: the markers go with the rows, and undo brings them back.
  await cell(page, 0, 0).click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+x');
  expect(await events(page)).toEqual([{ row: 2, value: 0x0a }]);
  await page.keyboard.press('Control+z');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
  // Rows of channel B only carry none, and leave the markers where they land.
  await cell(page, 0, 1).click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Escape');
  await part(page, 2, 1, 'note').click();
  await page.keyboard.press('Control+v');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
});

test('a row put in or taken out across every channel moves the markers with it', async ({ page }) => {
  await cell(page, 1, 1).click();
  await page.keyboard.press('Shift+Insert');     // every channel's key (interaction.md 1.4)
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 3, value: 0x0a }]);
  await page.keyboard.press('Control+Backspace');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
  // In one channel only, the markers stay.
  await page.keyboard.press('Insert');
  expect(await events(page)).toEqual([{ row: 0, value: 1 }, { row: 2, value: 0x0a }]);
});

for (const [width, height] of [[1440, 900], [1366, 768]]) {
  test(`with Ev the grid still fits without sideways scrolling at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSong(page);
    await expect(wide(page, 0, 'event')).toBeVisible();
    expect(await grid(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const box = await page.locator('.tracker-row[data-row="0"] .tracker-wide').boundingBox();
    const ev = await wide(page, 0, 'event').boundingBox();
    expect(ev.x + ev.width).toBeLessThanOrEqual(box.x + box.width);
  });
}

test('Simple view does not show the event markers', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await expect(page.locator('.w-event:visible')).toHaveCount(0);
});

// ---- the inspector's cell card and effects (pro-grid.md section 2, help text C.6 and C.7)
const inspector = (page) => page.getByRole('complementary', { name: 'Inspector' });
const line = (page, label) => inspector(page).locator('.value-line', { has: page.locator('.value-label', { hasText: new RegExp('^' + label + '$') }) }).locator('.value');

test('the cell card shows the envelope, shape and period, and the ornament, as the board has them', async ({ page }) => {
  // Row 0, channel A: shape E at 00FC, ornament 2.
  await expect(line(page, 'Envelope')).toHaveText('E · 00FC');
  await expect(line(page, 'Ornament')).toHaveText('2');
  // Their own hover help ids (help text C.6), not the grid's.
  await expect(inspector(page).locator('.value-line', { hasText: 'Envelope' })).toHaveAttribute('data-help', 'inspector.envelope');
  await expect(inspector(page).locator('.value-line', { hasText: 'Ornament' })).toHaveAttribute('data-help', 'inspector.ornament');
  // Envelope off, and nothing.
  await part(page, 1, 1, 'note').click();
  await expect(line(page, 'Envelope')).toHaveText('F');
  await expect(line(page, 'Ornament')).toHaveText('·');
  // The order of the card: note, instrument, envelope and ornament, volume, effect.
  const labels = await inspector(page).locator('.card').first().locator('.value-label').allTextContents();
  expect(labels).toEqual(['Note', 'Instrument', 'Envelope', 'Ornament', 'Volume', 'Effect']);
});

test('on the row-wide columns the inspector lists each channel that sets the envelope or the noise, A then B then C (inspector.row-shared)', async ({ page }) => {
  const shared = inspector(page).locator('.row-shared');
  // On a cell, no list.
  await part(page, 2, 0, 'note').click();
  await expect(shared).toHaveCount(0);
  // Row 2: channels A and C both set the envelope and the noise.
  await wide(page, 2, 'period').click();
  await expect(shared).toHaveCount(2);
  await expect(shared.nth(0).locator('.card-heading')).toHaveText('On this row · envelope');
  await expect(shared.nth(0)).toHaveAttribute('data-help', 'inspector.row-shared');
  expect(await shared.nth(0).locator('.value-label').allTextContents()).toEqual(['A', 'C']);
  expect(await shared.nth(0).locator('.value').allTextContents()).toEqual(['8 · 1234', 'A · 00D4']);
  await expect(shared.nth(1).locator('.card-heading')).toHaveText('On this row · noise');
  expect(await shared.nth(1).locator('.value').allTextContents()).toEqual(['1F', '08']);
  // The noise column shows the same list.
  await wide(page, 2, 'noise').click();
  await expect(shared).toHaveCount(2);
  // Row 0: one channel sets each, so there is nothing to list.
  await wide(page, 0, 'period').click();
  await expect(shared).toHaveCount(0);
  // It follows edits: take C's envelope away and only the noise list stays.
  await page.evaluate(() => {
    window.App.ui.app.store.edit((song) => { delete song.patterns[0].channels['1C'][2].envelope; return true; }, { patterns: [0] });
  });
  await wide(page, 2, 'period').click();
  await expect(shared).toHaveCount(1);
  await expect(shared.locator('.card-heading')).toHaveText('On this row · noise');
});

test('Effect help lists the thirteen effects of help text C.7 and pro-grid.md section 6, each with its hover help', async ({ page }) => {
  const lines = inspector(page).locator('.fx-help .fx-line');
  await expect(lines).toHaveCount(13);
  expect(await lines.locator('.fx-code').allTextContents()).toEqual(['1xyz', '2xyz', '3xyz', '4.yz', '5.yz', '6.yz', '7xyz', '8xyz', '9xyz', 'Axyz', 'B.yz', 'Cxyz', 'Dxyz']);
  expect(await lines.locator('.fx-name').allTextContents()).toEqual(['Slide up', 'Slide down', 'Glide to note', 'Sample position',
    'Ornament position', 'On/off', 'Vibrato', 'Buzz vibrato', 'Envelope slide up', 'Envelope slide down', 'Speed', 'Note move', 'Buzz move']);
  expect(await lines.evaluateAll((els) => els.map((el) => el.getAttribute('data-help')))).toEqual(['fx.1', 'fx.2', 'fx.3', 'fx.4', 'fx.5', 'fx.6', 'fx.7', 'fx.8', 'fx.9', 'fx.A', 'fx.B', 'fx.C', 'fx.D']);
});

test('the inspector shows every effect of the cell with its full values, and a second effect is edited there', async ({ page }) => {
  await part(page, 1, 1, 'effect').click();
  await expect(line(page, 'Effect')).toHaveText('B.06 2102');
  const effects = inspector(page).locator('.fx-edit');
  await expect(effects).toHaveCount(2);
  await expect(effects.nth(0).locator('.fx-line')).toHaveAttribute('data-help', 'fx.B');
  await expect(effects.nth(1).locator('.fx-name')).toHaveText('Slide down');
  const yz = inspector(page).getByRole('textbox', { name: 'Slide down: size of each step' });
  await expect(yz).toHaveValue('0002');
  // The place's name is also its hover text, and the short letter stays beside the box.
  await expect(yz).toHaveAttribute('data-help-tip', 'Slide down: size of each step');
  await expect(effects.nth(1).locator('.fx-place-name')).toHaveText(['x', 'yz']);
  await expect(effects.nth(0).getByRole('textbox')).toHaveAccessibleName('Speed: frames for each row');
  await yz.fill('123');
  await yz.press('Enter');
  expect((await cellAt(page, 1, 1)).effects).toEqual([{ type: 'speed', frames: 6 }, { type: 'slide', delay: 1, step: 0x123 }]);
  await expect(part(page, 1, 1, 'effect')).toHaveText('B.06+');
  await expect(line(page, 'Effect')).toHaveText('B.06 21++');
  await expect(yz).toHaveValue('0123');
  // One undo step.
  await grid(page).focus();
  await page.keyboard.press('Control+z');
  expect((await cellAt(page, 1, 1)).effects[1]).toEqual({ type: 'slide', delay: 1, step: 2 });
  await expect(yz).toHaveValue('0002');
});

test('a value too large for the grid is shown whole in the inspector and edited there; a value out of range is not taken', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((song) => { song.patterns[0].channels['1C'][4] = { note: 60, effects: [{ type: 'slide', delay: 20, step: -300 }] }; return true; }, { patterns: [0] });
  });
  await part(page, 4, 2, 'effect').click();
  await expect(part(page, 4, 2, 'effect')).toHaveText('1+++');
  const x = inspector(page).getByRole('textbox', { name: 'Slide up: frames between steps' });
  const yz = inspector(page).getByRole('textbox', { name: 'Slide up: size of each step' });
  await expect(x).toHaveValue('14');
  await expect(yz).toHaveValue('012C');
  await x.fill('3');
  await x.press('Enter');
  await expect(part(page, 4, 2, 'effect')).toHaveText('13++');
  expect((await cellAt(page, 4, 2)).effects).toEqual([{ type: 'slide', delay: 3, step: -300 }]);
  // Not hex, or above the range: nothing changes and the value shown goes back.
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]));
  for (const bad of ['zz', '-1', '']) {
    await x.fill(bad);
    await x.press('Enter');
    await expect(x).toHaveValue('03');
  }
  await yz.fill('8001');
  await yz.press('Enter');
  await expect(yz).toHaveValue('012C');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0]))).toBe(before);
});

test('with edit mode off the inspector\'s effect values cannot be changed', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false }));
  await part(page, 0, 0, 'effect').click();
  await expect(inspector(page).getByRole('textbox', { name: 'Slide up: frames between steps' })).toHaveAttribute('readonly', '');
});

// The buzz period as a note, and the row's follow switch (the buzz-as-note rule of 3 December 2026).
test('with the period shown as notes, a period that is a note is shown as that note, and others stay in numbers', async ({ page }) => {
  const p = await page.evaluate(() => {
    const App = window.App, store = App.ui.app.store, song = store.state.song;
    const period = App.core.buzzPeriodForNote(App.core.songPeriodLookup(song)(48), 8);
    song.patterns[0].channels['1A'][4] = { note: 48, sample: 0, envelope: { shape: 8, period } };
    store.setSong(song);
    store.set({ envPeriod: 'note' });
    return period;
  });
  await expect(wide(page, 4, 'period')).toHaveText('C-3');
  await expect(wide(page, 4, 'period')).toHaveAttribute('data-help-tip', /cents/);
  await expect(wide(page, 2, 'period')).toHaveText('00D4+');
  await page.evaluate(() => window.App.ui.app.store.set({ envPeriod: 'hex' }));
  await expect(wide(page, 4, 'period')).toHaveText(p.toString(16).toUpperCase().padStart(4, '0'));
});

test('a note key typed in the period column sets the buzz to that note; = makes the row follow its note', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ envPeriod: 'note', octave: 4 }));
  await wide(page, 2, 'period').click();
  await page.keyboard.press('z');
  await expect(wide(page, 2, 'period')).toHaveText('C-4+');
  const want = await page.evaluate(() => {
    const App = window.App, song = App.ui.app.store.state.song;
    return App.core.buzzPeriodForNote(App.core.songPeriodLookup(song)(60), 8);
  });
  expect((await cellAt(page, 2, 0)).envelope.period).toBe(want);
  await page.keyboard.press('=');
  expect((await cellAt(page, 2, 0)).envelope.follow).toBe(0);
  await expect(wide(page, 2, 'period')).toHaveClass(/follows/);
  // The note on that row changes: the buzz goes with it.
  await page.evaluate(() => window.App.ui.app.store.set({ row: 2, channel: 0, field: 'note' }));
  await grid(page).focus();
  await page.keyboard.press('x');
  const moved = await page.evaluate(() => {
    const App = window.App, song = App.ui.app.store.state.song, c = song.patterns[0].channels['1A'][2];
    return { note: c.note, period: c.envelope.period, want: App.core.buzzPeriodForNote(App.core.songPeriodLookup(song)(c.note), 8) };
  });
  expect(moved.note).not.toBe(60);
  expect(moved.period).toBe(moved.want);
});
