// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, NOT-002, NOT-003, NOT-004, NOT-005; roadmap M4.8 and M4.9.
// Spec: docs/15-notation-and-tab.md sections 1 and 3; boards
// desktop-15-notation, desktop-17-split, phone-07-notation. Pro view's
// display modes in a real browser, from a folder and from a web address:
// the switch, the score drawn by the drawing library (loaded only when a
// score is first shown), the shared cursor, selection and playhead, Split
// with its panes and Link selection, the keys, triplet grids as tuplets.
// Review pictures go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { chooseKeys } = require('../helpers/keys-choice.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

const REVIEW = reviewDir();

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo.errors_, 'errors on the page').toEqual([]);
});

// A song of two 32-row patterns written in cells: a tune on A, a bass on B,
// hits on C, in A minor, each channel with its own named sound. With
// empty: true the cells are left empty.
async function openSong(page, opts) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((o) => {
    const App = window.App;
    const rpb = o.rowsPerBeat || 4;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    song.title = 'Notation test';
    song.rowsPerBeat = rpb;
    song.key = { fifths: 0, mode: 'minor' };
    ['Lead square', 'Buzz bass', 'Drum kit'].forEach((name, i) => { song.samples[i + 1] = Object.assign(JSON.parse(JSON.stringify(song.samples[0])), { name }); });
    const p2 = JSON.parse(JSON.stringify(song.patterns[0]));
    song.patterns.push(p2);
    song.positions = [0, 1];
    const tune = [69, 65, 72, 67, 69, 65, 64, 62];
    if (!o.empty) song.patterns.forEach((p, pi) => {
      for (let r = 0; r < 32; r += rpb) p.channels['1A'][r] = { note: tune[(r / rpb + pi) % tune.length] + (pi ? 2 : 0), sample: 1 };
      for (let r = 0; r < 32; r += rpb) p.channels['1B'][r] = { note: 45 + ((r / rpb) % 2 ? 7 : 0), sample: 2 };
      for (let r = 0; r < 32; r += rpb) p.channels['1C'][r] = { note: 36 + ((r / rpb) % 2 ? 26 : 0), sample: 3 };
    });
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ position: 0, row: 0, channel: 0 });
  }, opts || {});
}

// The demo song: a real song written in parts.
async function openPartsSong(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.load('start').then(() => {
    const made = window.App.ui.startModel.buildSong(window.App.presets.songs.demo);
    const store = window.App.ui.app.store;
    store.setSong(made.song || made);
    store.set({ position: 0, row: 0, channel: 0 });
  }));
}

const modeSwitch = (page) => page.getByRole('radiogroup', { name: 'Display mode' });
const score = (page) => page.getByRole('region', { name: 'Notation' }).first();
const state = (page) => page.evaluate(() => { const s = window.App.ui.app.store.state; return { mode: s.displayMode, position: s.position, row: s.row, channel: s.channel, top: s.splitTop, bottom: s.splitBottom, link: s.linkSelection }; });

test('the switch offers Tracker, Piano roll, Notation and Split; the drawing library loads only when a score is first shown', async ({ page }) => {
  await openSong(page);
  const sw = modeSwitch(page);
  for (const name of ['Tracker', 'Piano roll', 'Notation', 'Split']) await expect(sw.getByRole('radio', { name, exact: true })).toBeEnabled();
  await expect(sw.getByRole('radio', { name: 'Tracker', exact: true })).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => typeof window.VexFlow)).toBe('undefined');
  await sw.getByRole('radio', { name: 'Notation', exact: true }).click();
  await expect(sw.getByRole('radio', { name: 'Notation', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(score(page).locator('svg')).toBeVisible();
  expect(await page.evaluate(() => typeof window.VexFlow)).not.toBe('undefined');
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeHidden();
  // Three staves (A, B, C), two bars, every note drawn.
  const drawn = await page.evaluate(() => {
    const svg = document.querySelector('.score-host svg');
    return { notes: svg.querySelectorAll('[data-staff]').length, staves: Array.from(new Set(Array.from(svg.querySelectorAll('[data-staff]'), (e) => e.getAttribute('data-staff')))) };
  });
  expect(drawn.staves).toEqual(['A', 'B', 'C']);
  expect(drawn.notes).toBeGreaterThan(30);
  await expect(page.locator('.notation-timing')).toHaveText('4 rows = 1 beat · 4/4 · A minor');
  await sw.getByRole('radio', { name: 'Tracker', exact: true }).click();
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
});

test('one cursor: the tracker\'s note is the score\'s selected note, and picking a note in the score moves the cursor to it', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 8, channel: 0, displayMode: 'notation' }));
  await expect(page.locator('.score-host .vf-stavenote.selected')).toHaveCount(1);
  const sel = page.locator('.score-host .vf-stavenote.selected');
  await expect(sel).toHaveAttribute('data-staff', 'A');
  await expect(sel).toHaveAttribute('data-measure', '2');
  await expect(sel).toHaveAttribute('data-row', '8');
  // Pick B's note at the second bar's first beat.
  await page.locator('.score-host [data-staff="B"][data-measure="1"][data-row="0"]').first().click();
  expect(await state(page)).toMatchObject({ position: 0, row: 16, channel: 1 });
  await expect(page.locator('.score-host .vf-stavenote.selected')).toHaveAttribute('data-staff', 'B');
});

test('the playhead follows the playing step, and stands at the cursor when stopped', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation' }));
  const head = page.locator('.score-playhead');
  await expect(head).toBeVisible();
  const at = () => head.evaluate((el) => parseFloat(el.style.left));
  const x0 = await at();
  await page.evaluate(() => window.App.ui.app.store.set({ playPosition: 0, playRow: 12 }));
  await expect(head).toHaveClass(/playing/);
  const x1 = await at();
  expect(x1).toBeGreaterThan(x0);
  await page.evaluate(() => window.App.ui.app.store.set({ playPosition: null, playRow: null }));
  await expect(head).not.toHaveClass(/playing/);
  expect(await at()).toBe(x0);
});

test('Piano roll shows the pattern\'s notes in their channels\' colours; picking one moves the cursor', async ({ page }) => {
  await openSong(page);
  await modeSwitch(page).getByRole('radio', { name: 'Piano roll', exact: true }).click();
  const roll = page.getByRole('region', { name: 'Piano roll' });
  await expect(roll).toBeVisible();
  expect(await roll.locator('.proroll-note').count()).toBe(8 + 8 + 8);
  await roll.locator('.proroll-note[data-channel="2"][data-row="12"]').click();
  expect(await state(page)).toMatchObject({ row: 12, channel: 2 });
  await expect(roll.locator('.proroll-note.selected')).toHaveAttribute('data-row', '12');
});

test('Split: the score over the grid by default, each pane chosen from its header, the same choice swaps, Link selection, Ctrl+\\ swaps', async ({ page }) => {
  await openSong(page);
  await modeSwitch(page).getByRole('radio', { name: 'Split', exact: true }).click();
  const top = page.getByRole('region', { name: 'Top pane' });
  const bottom = page.getByRole('region', { name: 'Bottom pane' });
  await expect(top.locator('.score-host svg')).toBeVisible();
  await expect(bottom.getByRole('grid', { name: /pattern/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Link selection' })).toHaveAttribute('aria-pressed', 'true');
  // Linked: picking in the score moves the grid's cursor.
  await top.locator('.score-host [data-staff="A"][data-measure="0"][data-row="8"]').first().click();
  expect(await state(page)).toMatchObject({ row: 8, channel: 0 });
  // Unlinked: the pick stays in the score.
  await page.getByRole('button', { name: 'Link selection' }).click();
  // A tall note low under the staff: picked by its own click (the mouse is
  // proved on A above; Firefox's test driver will not scroll the score to it).
  await top.locator('.score-host [data-staff="C"][data-measure="0"][data-row="4"]').first().dispatchEvent('click');
  expect(await state(page)).toMatchObject({ row: 8, channel: 0, link: false });
  await expect(top.locator('.vf-stavenote.selected')).toHaveAttribute('data-staff', 'C');
  // Choosing the other pane's mode swaps the two.
  await top.getByRole('radio', { name: 'Tracker', exact: true }).click();
  expect(await state(page)).toMatchObject({ top: 'tracker', bottom: 'notation' });
  await expect(top.getByRole('grid', { name: /pattern/i })).toBeVisible();
  await expect(bottom.locator('.score-host svg')).toBeVisible();
  await page.keyboard.press('Control+Backslash');
  expect(await state(page)).toMatchObject({ top: 'notation', bottom: 'tracker' });
  await bottom.getByRole('radio', { name: 'Piano roll', exact: true }).click();
  await expect(bottom.locator('.proroll')).toBeVisible();
});

test('Alt+1, 2, 3 and 4 choose Tracker, Piano roll, Notation and Split; Ctrl and a digit are left to the browser', async ({ page }) => {
  await openSong(page);
  await page.getByRole('grid', { name: /pattern/i }).focus();
  for (const [key, mode] of [['3', 'notation'], ['2', 'roll'], ['4', 'split'], ['1', 'tracker']]) {
    await page.keyboard.press('Alt+' + key);
    expect((await state(page)).mode, key).toBe(mode);
  }
  await page.keyboard.press('Control+3');
  expect((await state(page)).mode).toBe('tracker');
});

test('a triplet grid (3 rows a beat) is drawn with tuplets', async ({ page }) => {
  await openSong(page, { rowsPerBeat: 3 });
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((song) => { const c = song.patterns[0].channels['1A']; c[1] = { note: 71, sample: 0 }; c[2] = { note: 72, sample: 0 }; return true; });
    store.set({ displayMode: 'notation' });
  });
  await expect(page.locator('.score-host svg')).toBeVisible();
  expect(await page.locator('.score-host svg .vf-tuplet').count()).toBeGreaterThan(0);
  await expect(page.locator('.notation-timing')).toHaveText('3 rows = 1 beat · 4/4 · A minor');
});

// What a drawn note's head and stem are filled and stroked with.
const noteColours = (page, selector) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  const head = el.querySelector('.vf-notehead text, .vf-notehead path');
  const stem = el.querySelector('.vf-stem path, .vf-stem');
  return { head: getComputedStyle(head).fill, stem: getComputedStyle(stem).stroke };
}, selector);
const scoreColour = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.score')).color);

test('the score as the board draws it: notes coloured whole, staves named by their sounds, measures with their blocks, the selected note ringed', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', position: 0, row: 12, channel: 0 }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  const plain = '.score-host [data-staff="A"][data-measure="0"][data-row="0"]';
  const c = await noteColours(page, plain);
  expect(c.head).toBe(c.stem);
  expect(c.head).not.toBe(await scoreColour(page));
  const names = await page.locator('.score-host .vf-staff-name text').allTextContents();
  expect(names.slice(0, 3)).toEqual(['Lead square', 'Buzz bass', 'Drum kit']);
  const labels = await page.locator('.score-host .vf-measure-label text').allTextContents();
  expect(labels[0]).toBe('1  P00');
  expect(labels).toContain('3  P01');
  await expect(page.locator('.score-ring')).toBeVisible();
  await expect(page.locator('.score-host .vf-stavenote.selected')).toHaveAttribute('data-row', '12');
  // Colour notes by channel off: heads and stems in the score's own colour.
  await page.getByLabel('Colour notes by channel').uncheck();
  const own = await scoreColour(page);
  await expect.poll(async () => (await noteColours(page, plain)).head).toBe(own);
});

test('Notation and Split keep the toolbar and inspector to the boards\' items, and the status line says each mode\'s keys', async ({ page }) => {
  await openSong(page);
  const toolbar = page.locator('.editor-pro .toolbar');
  const hint = page.locator('.status-hint');
  await expect(hint).toHaveText(await page.evaluate(() => window.App.ui.t('status.hint.write-tracker')));
  await expect(toolbar.locator('.toggles')).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', position: 0, row: 12, channel: 0 }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await expect(toolbar.locator('.toggles')).toBeHidden();
  // The pattern tools do not apply to a score: More is on the row only for what the row has folded, and then it
  // lists no pattern tool (layout.md section 3).
  if (await toolbar.locator('[data-help="fold.more"]').isVisible()) {
    await toolbar.locator('[data-help="fold.more"]').click();
    await expect(page.locator('.pattern-tools')).toBeVisible();
    await expect(page.locator('.pattern-tools').getByRole('menuitem', { name: 'Copy pattern' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(toolbar.locator('[data-help="write.pattern.new"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Link selection' })).toBeHidden();
  await expect(page.locator('.notation-bar .notation-follow')).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Note entry' })).toBeVisible();
  await expect(hint).toHaveText(/^Type A to G to enter a note/);
  // The inspector's three cards.
  const insp = page.locator('.inspector');
  await expect(insp.locator('.notation-selected .card-title')).toHaveText('Selected note');
  const name = await page.evaluate(() => window.App.ui.tracker.noteName(67));
  await expect(insp.locator('.notation-selected .note-summary')).toHaveText(name + ' · quarter');
  await expect(insp.locator('[data-help="notation.bar-beat"] .value')).toHaveText('1 · 4');
  await expect(insp.locator('[data-help="notation.tracker-ref"] .value')).toHaveText('row 0C · A');
  await expect(insp.locator('.notation-selected [data-help="inspector.instrument"] .value')).toHaveText('01 Lead square');
  await expect(insp.locator('[data-help="notation.time-signature"] input')).toHaveValue('4');
  await expect(insp.locator('[data-help="notation.time-signature"] select')).toHaveValue('4');
  await expect(insp.locator('[data-help="notation.rows-per-beat"] input')).toHaveValue('4');
  await expect(insp.locator('[data-help="notation.key"] select option:checked')).toHaveText('A minor');
  await expect(insp.getByText('Show effects as ornaments')).toHaveCount(0);
  await expect(insp.locator('.fx-help')).toBeHidden();
  const staves = insp.locator('.staff-list .tick-line');
  await expect(staves).toHaveCount(3);
  await expect(staves.nth(0)).toContainText('A · Lead square');
  await expect(staves.nth(0)).toContainText('Treble');
  await expect(staves.nth(1)).toContainText('Bass');
  // A staff ticked off is not drawn.
  await staves.nth(1).locator('input').uncheck();
  await expect(page.locator('.score-host [data-staff="B"]')).toHaveCount(0);
  await expect(page.locator('.score-host [data-staff="A"]').first()).toBeVisible();
  // Split: Link selection and New; the note's place in each mode and what Split does.
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'split' }));
  await expect(page.getByRole('button', { name: 'Link selection' })).toBeVisible();
  await expect(toolbar.locator('.toggles')).toBeHidden();
  await expect(toolbar.locator('[data-help="write.pattern.new"]')).toBeVisible();
  await expect(insp.locator('.split-help')).toContainText('Both panes show the same song.');
  await expect(insp.locator('.notation-selected [data-help="split.ref"] .value').first()).toHaveText('bar 1, beat 4');
  await expect(insp.locator('.notation-selected [data-help="split.ref"] .value').nth(1)).toHaveText('row 0C · A');
  await expect(insp.locator('.notation-score')).toBeHidden();
  await expect(page.getByRole('region', { name: 'Top pane' }).locator('.notation-bar')).toBeHidden();
  await expect(hint).toHaveText(/^Alt\+1 to 5 switch the display/);
});

test('the Score card sets the time signature, rows per beat and key, each an undoable edit of the song', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', editMode: true }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  const card = page.locator('.inspector .notation-score');
  const song = () => page.evaluate(() => { const s = window.App.ui.app.store.state.song; return { ts: s.timeSignature, rpb: s.rowsPerBeat, key: s.key }; });
  const beats = card.locator('[data-help="notation.time-signature"] input');
  const perBeat = card.locator('[data-help="notation.rows-per-beat"] input');
  await beats.fill('3');
  await beats.press('Enter');
  await expect.poll(async () => (await song()).ts).toEqual({ beats: 3, unit: 4 });
  await expect(page.locator('.notation-timing')).toHaveText('4 rows = 1 beat · 3/4 · A minor');
  await card.locator('[data-help="notation.time-signature"] select').selectOption('8');
  await expect.poll(async () => (await song()).ts).toEqual({ beats: 3, unit: 8 });
  await perBeat.fill('2');
  await perBeat.press('Enter');
  await expect.poll(async () => (await song()).rpb).toBe(2);
  await card.locator('[data-help="notation.key"] select').selectOption({ label: 'D major' });
  await expect.poll(async () => (await song()).key).toEqual({ fifths: 2, mode: 'major' });
  await expect(page.locator('.notation-timing')).toHaveText('2 rows = 1 beat · 3/8 · D major');
  // A value the song cannot take changes nothing, and the box shows the song's again.
  await perBeat.fill('99');
  await perBeat.press('Enter');
  await expect(perBeat).toHaveValue('2');
  // Each was one step of undo.
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await song()).toEqual({ ts: { beats: 4, unit: 4 }, rpb: 4, key: { fifths: 0, mode: 'minor' } });
  await expect(beats).toHaveValue('4');
  await expect(card.locator('[data-help="notation.key"] select option:checked')).toHaveText('A minor');
});

test('Split\'s score pane shows only whole staves: made smaller to fit when it must, scrolling a line at a time', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'split' }));
  const top = page.getByRole('region', { name: 'Top pane' });
  await expect(top.locator('.score-host svg')).toBeVisible();
  const cut = () => page.evaluate(() => {
    const box = document.querySelector('.split-pane .score-fit').getBoundingClientRect();
    let whole = 0, halves = 0;
    document.querySelectorAll('.split-pane .score-fit .vf-stave').forEach((s) => {
      const r = s.getBoundingClientRect();
      if (r.top >= box.top - 1 && r.bottom <= box.bottom + 1) whole += 1;
      else if (r.bottom > box.top + 1 && r.top < box.bottom - 1) halves += 1;
    });
    return { whole, halves };
  });
  await expect.poll(async () => (await cut()).whole).toBeGreaterThan(0);
  expect((await cut()).halves).toBe(0);
  // A short window: the staves made smaller, still never cut.
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect.poll(async () => (await cut()).halves).toBe(0);
  expect((await cut()).whole).toBeGreaterThan(0);
});

test('note entry in Notation: letters, lengths, dot, sharp and flat, octave, rest and tie, each an undoable edit of the song', async ({ page }) => {
  await openSong(page, { empty: true });
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', position: 0, row: 0, channel: 0 }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await chooseKeys(page, 'write');
  await score(page).focus();
  const col = () => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].slice(0, 20).map((c) => (c && c.note !== undefined ? c.note : null)));
  await page.keyboard.press('3');
  await page.keyboard.press('c');
  expect((await col()).slice(0, 5)).toEqual([60, null, null, null, 'off']);
  expect(await state(page)).toMatchObject({ row: 4, channel: 0 });
  await page.keyboard.press('d');
  await page.keyboard.press('.');
  await expect(page.getByRole('button', { name: 'Dot (.)' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('e');
  await page.keyboard.press('.');
  expect((await col()).slice(0, 15)).toEqual([60, null, null, null, 62, null, null, null, 64, null, null, null, null, null, 'off']);
  expect((await state(page)).row).toBe(14);
  // An eighth tied on: the note before holds to row 16.
  await page.keyboard.press('4');
  await expect(page.getByRole('button', { name: 'Eighth note (4)' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('t');
  expect((await col()).slice(14, 17)).toEqual([null, null, 'off']);
  expect((await state(page)).row).toBe(16);
  await page.keyboard.press('+');
  expect((await col())[8]).toBe(65);
  await page.keyboard.press('Control+z');
  expect((await col())[8]).toBe(64);
  await score(page).focus();
  await page.keyboard.press('Control+ArrowUp');
  expect((await col())[8]).toBe(76);
  await page.keyboard.press('-');
  expect((await col())[8]).toBe(75);
  // A minor spells 75 as D sharp: the natural makes it D.
  await page.getByRole('button', { name: 'Natural' }).click();
  expect((await col())[8]).toBe(74);
  // A rest moves on; Left goes back by the length.
  await page.keyboard.press('0');
  expect((await state(page)).row).toBe(18);
  await page.keyboard.press('ArrowLeft');
  expect((await state(page)).row).toBe(16);
  // The score shows the channel's staff with its notes.
  await expect(page.locator('.score-host [data-staff="A"]')).toHaveCount(3);
  // Typing needs Edit mode, as the grid does.
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false }));
  await page.keyboard.press('g');
  expect((await col())[16]).toBe('off');
});

test('note entry with the mouse: a click on a staff places a note of the chosen length; a note dragged takes the line it is let go on', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', position: 0, row: 0, channel: 0 }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await chooseKeys(page, 'write');
  await page.getByRole('button', { name: 'Half note (2)' }).click();
  // Over the third beat of bar 1 on A's staff, on its top line (F5), clear of the note there.
  const at = await page.evaluate(() => {
    const host = document.querySelector('.notation-view .score-host');
    const third = host.querySelector('[data-staff="A"][data-measure="0"][data-row="8"] .vf-notehead').getBoundingClientRect();
    const staff = host.querySelector('.vf-stave').getBoundingClientRect();
    return { x: third.left + third.width / 2 + 3, y: staff.top };
  });
  const before = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0].channels['1A']));
  await page.mouse.click(at.x, at.y);
  const cells = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].slice(8, 17).map((c) => (c && c.note !== undefined ? c.note : null)));
  expect(cells[0]).toBe(77);
  expect(cells.slice(1, 8)).toEqual([null, null, null, null, null, null, null]);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns[0].channels['1A']))).toBe(before);
  // Drag the first note of bar 1 up two staff spaces: A4 (69) to E5 (76).
  const head = page.locator('.score-host [data-staff="A"][data-measure="0"][data-row="0"] .vf-notehead').first();
  const hb = await head.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 - 20, { steps: 4 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0].note)).toBe(76);
});

test('a song written in parts: its staves named by part, notes typed into the Tune', async ({ page }) => {
  await openPartsSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation' }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await chooseKeys(page, 'write');
  const names = await page.locator('.score-host .vf-staff-name text').allTextContents();
  expect(names).toContain('Tune');
  expect(names).toContain('Drums');
  await score(page).focus();
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
  await page.keyboard.press('3');
  await page.keyboard.press('e');
  const first = await page.evaluate(() => { const s = window.App.ui.app.store.state.song; return s.patterns[s.positions[0]].parts.tune.filter((n) => n.row === 0); });
  expect(first.length).toBe(1);
  expect(first[0].note % 12).toBe(4);
  expect(first[0].length).toBe(await page.evaluate(() => window.App.notation.entryRows(window.App.ui.app.store.state.song, 'quarter', false)));
});

test('review pictures: Notation and Split at 1440 x 900 with a song of channels and a song of parts, Notation on a phone', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'pictures from one browser');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', position: 0, row: 12, channel: 0 }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await page.screenshot({ path: path.join(REVIEW, 'desktop-15-notation.png') });
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'split' }));
  await expect(page.getByRole('region', { name: 'Top pane' }).locator('.score-host svg')).toBeVisible();
  await page.screenshot({ path: path.join(REVIEW, 'desktop-17-split.png') });
  await page.setViewportSize({ width: 640, height: 360 });
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(REVIEW, 'phone-07-notation.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPartsSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'notation', position: 0, row: 12 }));
  await expect(page.locator('.score-host svg')).toBeVisible();
  await page.screenshot({ path: path.join(REVIEW, 'desktop-15-notation-parts.png') });
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'split' }));
  await expect(page.getByRole('region', { name: 'Top pane' }).locator('.score-host svg')).toBeVisible();
  await page.screenshot({ path: path.join(REVIEW, 'desktop-17-split-parts.png') });
});
