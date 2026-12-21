// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-009, UIX-002, UIX-027, NOT-001. The Pro roll writes notes by the interaction standard
// (docs/design/interaction.md 1.1 to 1.14 and section 2, "Pro piano roll"), one test a rule: a click on
// empty space adds a note in the cursor's channel and a drag draws its length; click, Ctrl, Shift,
// Shift+drag, Ctrl+A and Esc choose; a drag moves (carrying the note's sound, volume and effect), Ctrl
// copies, Esc cancels; the right end changes length; cut, copy, paste, duplicate, delete, nudge and
// transpose by the keys; a double click removes; each note's menu, with Effect and Sound and ornament;
// the virtual channel takes notes; one undo step each. Its rows are board desktop-67's, 18 px a
// semitone at the default zoom, so a virtual note's channel mark sits inside its note. Desktop projects
// only (the file is not a responsive one). At the default zoom the block fills the pane, with a
// pitch-name column and names inside notes (board desktop-67). Review pictures: capture-out/review/design/pro-roll/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { reviewDir } = require('../helpers/review-dir.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.stack));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // A 32-row block: A plays C4 at row 0 (sound 2, volume 12) and E4 at row 8, B plays G4 at row 4 with an
  // on-off effect; the cursor on A.
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    const one = song.samples[0];
    song.samples = [0, 1, 2].map((i) => Object.assign(JSON.parse(JSON.stringify(one)), { name: 'S' + i })); window.App.core.storeInstruments(song);
    const p = song.patterns[0];
    p.channels['1A'][0] = { note: 60, sample: 2, volume: 12 };
    p.channels['1A'][4] = { note: 'off' };
    p.channels['1A'][8] = { note: 64 };
    p.channels['1A'][10] = { note: 'off' };
    p.channels['1B'][4] = { note: 67, sample: 1, effects: [{ type: 'onOff', on: 2, off: 3 }] };
    p.channels['1B'][6] = { note: 'off' };
    s.setSong(song);
    await App.load('pro');
    s.set({ start: false, view: 'pro', proLayout: 'standard', displayMode: 'roll', position: 0, row: 0, channel: 0, instrument: 0, snap: 'step' });
  });
  await expect(page.locator('[data-ia-view="pro-roll"] [data-ia-item="0:8"]')).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { if (testInfo.errors_) expect(testInfo.errors_).toEqual([]); });

const item = (page, id) => page.locator(`[data-ia-view="pro-roll"] [data-ia-item="${id}"]`);
const probe = (page) => page.evaluate(() => window.App.ui.interact.probe('pro-roll'));
const chosen = async (page) => (await probe(page)).chosen.slice().sort();
// Each cell as JSON, naming its instrument by `sample` (core.cellBySample: the song lists its instruments, FMT-033).
const cells = (page, ch) => page.evaluate((c) => window.App.core.positionCells(window.App.ui.app.store.pattern())[c].map((x) => x && JSON.stringify(window.App.core.cellBySample(window.App.ui.app.store.state.song, x))), ch);
const undo = (page) => page.evaluate(() => window.App.ui.app.store.undo());
// The middle of a row and a pitch, from the seed note C4 at row 0 on A and the ruler's steps.
async function at(page, row, note) {
  const ref = await item(page, '0:0').boundingBox();
  const step = await page.locator(`.proroll-step[data-row="${row}"]`).boundingBox();
  return { x: step.x + step.width / 2, y: ref.y + ref.height / 2 + (60 - note) * 18 };
}
async function dragFrom(page, from, to, keys) {
  for (const k of keys || []) await page.keyboard.down(k);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  for (const k of (keys || []).slice().reverse()) await page.keyboard.up(k);
}
async function middle(page, id, dx) {
  const b = await item(page, id).boundingBox();
  return { x: b.x + (dx === undefined ? Math.min(8, b.width / 3) : dx), y: b.y + b.height / 2 };
}

test('rows are the board\'s: 18 px a semitone at the default zoom, a note 16 px tall', async ({ page }) => {
  const c4 = await item(page, '0:0').boundingBox();
  const e4 = await item(page, '0:8').boundingBox();
  expect(Math.round(c4.height)).toBe(16);
  expect(Math.round(c4.y - e4.y)).toBe(4 * 18);
});

// The board's look (D0k, 8 December 2026): at the default zoom the block fills the pane's width (Fit), a
// column of pitch names at the left (C4, D#4 ...), each note's name inside it where it fits.
test('the board\'s look: the block across the pane, a pitch-name column, names inside notes', async ({ page }) => {
  const pane = await page.locator('.proroll').evaluate((el) => el.clientWidth);
  const keys = await page.locator('.proroll-keys-col').boundingBox();
  expect(Math.round(keys.width)).toBe(72);
  const first = await page.locator('.proroll-step[data-row="0"]').boundingBox();
  const last = await page.locator('.proroll-step[data-row="31"]').boundingBox();
  // The 32 steps run from the names' column to the pane's right edge.
  expect(Math.abs(first.x - (keys.x + keys.width))).toBeLessThanOrEqual(2);
  expect(Math.abs((last.x + last.width) - (keys.x + pane))).toBeLessThanOrEqual(3);
  expect(Math.abs(last.width - (pane - 72) / 32)).toBeLessThanOrEqual(1);
  // The names: C4 and D#4 on the rows of their pitches, level with a note of that pitch.
  await expect(page.locator('.proroll-key[data-note="60"]')).toHaveText('C4');
  await expect(page.locator('.proroll-key[data-note="63"]')).toHaveText('D#4');
  await expect(page.locator('.proroll-key[data-note="60"]')).toHaveClass(/\bc\b/);
  const k = await page.locator('.proroll-key[data-note="60"]').boundingBox();
  const n = await item(page, '0:0').boundingBox();
  expect(Math.abs((k.y + k.height / 2) - (n.y + n.height / 2))).toBeLessThanOrEqual(2);
  // C4's note is four steps long: its name fits inside it.
  const name = item(page, '0:0').locator('.proroll-name');
  await expect(name).toHaveText('C4');
  const nb = await name.boundingBox();
  expect(nb.x).toBeGreaterThanOrEqual(n.x);
  expect(nb.x + nb.width).toBeLessThanOrEqual(n.x + n.width);
  // Zoom in widens the steps past the pane; Fit brings the block back across it.
  await page.locator('[data-ia-zoom="pro-roll"] .ia-zoom-in').click();
  expect((await page.locator('.proroll-step[data-row="31"]').boundingBox()).width).toBeGreaterThan(last.width + 1);
  await page.locator('[data-ia-zoom="pro-roll"] .ia-fit').click();
  await expect.poll(async () => Math.round((await page.locator('.proroll-step[data-row="31"]').boundingBox()).width)).toBe(Math.round(last.width));
});

// The virtual channel's chip is always on the strip (D0k, 8 December 2026): a first virtual note is written there.
test('the virtual channel is always on the strip: a first virtual note is written from it', async ({ page }) => {
  expect(await page.evaluate(() => window.App.core.hasVirtualNotes(window.App.ui.app.store.state.song))).toBe(false);
  const chip = page.locator('.proroll-channel-chip.virtual');
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(chip).toHaveClass(/current/);
  const p = await at(page, 16, 72);
  await page.mouse.click(p.x, p.y);
  await expect(item(page, 'v:16')).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.pattern().channels.v1[16].note)).toBe(72);
  await undo(page);
  await expect(item(page, 'v:16')).toHaveCount(0);
});

// Alt+click a note takes its sound for the next notes (1.10).
test('Alt+click a note: its sound is the one for new notes', async ({ page }) => {
  await item(page, '1:4').click({ modifiers: ['Alt'] });
  expect(await page.evaluate(() => window.App.ui.app.store.state.instrument)).toBe(1);
  const p = await at(page, 20, 62);
  await page.mouse.click(p.x, p.y);
  // The cursor went to the note, on B: the new note is there, with sound 2.
  expect(JSON.parse((await cells(page, 1))[20]).sample).toBe(1);
});

test('a click on empty space adds a note in the cursor\'s channel with its sound; a drag draws its length; one undo each', async ({ page }) => {
  const p = await at(page, 16, 62);
  await page.mouse.click(p.x, p.y);
  await expect(item(page, '0:16')).toBeVisible();
  expect(await chosen(page)).toEqual(['0:16']);
  expect(JSON.parse((await cells(page, 0))[16])).toEqual({ note: 62, sample: 0 });
  await undo(page);
  await expect(item(page, '0:16')).toHaveCount(0);
  // The cursor on B: a drag from row 20 to row 24 draws a note five steps long there.
  await page.evaluate(() => window.App.ui.app.store.set({ channel: 1 }));
  await dragFrom(page, await at(page, 20, 70), await at(page, 24, 70));
  await expect(item(page, '1:20')).toBeVisible();
  const n = (await probe(page)).items.find((x) => x.id === '1:20');
  expect(n).toEqual({ id: '1:20', t: 20, p: 70, len: 5 });
  // The next click adds a note of the length last drawn.
  await page.mouse.click((await at(page, 26, 72)).x, (await at(page, 26, 72)).y);
  expect((await probe(page)).items.find((x) => x.id === '1:26').len).toBe(5);
});

test('choosing: a click, Ctrl+click, Shift+click, Shift+drag box, Ctrl+A and Esc', async ({ page }) => {
  await item(page, '0:8').click();
  expect(await chosen(page)).toEqual(['0:8']);
  await item(page, '1:4').click({ modifiers: ['Control'] });
  expect(await chosen(page)).toEqual(['0:8', '1:4']);
  await item(page, '0:8').click({ modifiers: ['Control'] });
  expect(await chosen(page)).toEqual(['1:4']);
  await item(page, '0:8').click();
  await item(page, '0:0').click({ modifiers: ['Shift'] });
  expect(await chosen(page)).toEqual(['0:0', '0:8', '1:4']);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
  // A box from an empty place above and before G4 to below E4: G4 and E4.
  await dragFrom(page, await at(page, 3, 70), await at(page, 9, 63), ['Shift']);
  expect(await chosen(page)).toEqual(['0:8', '1:4']);
  await page.keyboard.press('Control+a');
  expect(await chosen(page)).toEqual(['0:0', '0:8', '1:4']);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
});

test('a drag moves the chosen notes with their sound, volume and effect; Ctrl copies; Esc cancels; one undo step', async ({ page }) => {
  const before = await cells(page, 1);
  // G4 on B two rows later and two semitones up.
  const from = await middle(page, '1:4');
  await dragFrom(page, from, { x: from.x + 2 * (await probe(page)).step, y: from.y - 2 * 18 });
  await expect(item(page, '1:6')).toBeVisible();
  const now = await cells(page, 1);
  expect(now[4]).toBe(null);
  expect(JSON.parse(now[6])).toEqual({ note: 69, sample: 1, effects: [{ type: 'onOff', on: 2, off: 3 }] });
  expect(await chosen(page)).toEqual(['1:6']);
  await undo(page);
  expect(await cells(page, 1)).toEqual(before);
  // Ctrl+drag: a copy at row 12 with the same sound and volume; the original stays.
  const c4 = await middle(page, '0:0');
  await dragFrom(page, c4, { x: c4.x + 12 * (await probe(page)).step, y: c4.y }, ['Control']);
  await expect(item(page, '0:12')).toBeVisible();
  await expect(item(page, '0:0')).toBeVisible();
  expect(JSON.parse((await cells(page, 0))[12])).toMatchObject({ note: 60, sample: 2, volume: 12 });
  // Esc while dragging: nothing changes.
  const was = await cells(page, 0);
  const e4 = await middle(page, '0:8');
  await page.mouse.move(e4.x, e4.y);
  await page.mouse.down();
  await page.mouse.move(e4.x + 40, e4.y - 40, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await cells(page, 0)).toEqual(was);
});

test('a drag of a note\'s right end changes its length; the tracker\'s off follows', async ({ page }) => {
  const b = await item(page, '0:0').boundingBox();
  const step = (await probe(page)).step;
  await dragFrom(page, { x: b.x + b.width - 2, y: b.y + b.height / 2 }, { x: b.x + b.width - 2 + 2 * step, y: b.y + b.height / 2 });
  expect((await probe(page)).items.find((x) => x.id === '0:0').len).toBe(6);
  const c = await cells(page, 0);
  expect(c[4]).toBe(null);
  expect(JSON.parse(c[6])).toEqual({ note: 'off' });
});

test('the keys: Delete, Ctrl+C and Ctrl+V at the cursor, Ctrl+X, Ctrl+Shift+D, arrows nudge and transpose, Shift+arrows length and octave', async ({ page }) => {
  await item(page, '0:8').click();
  await page.keyboard.press('ArrowRight');
  expect((await probe(page)).items.find((x) => x.id === '0:9')).toMatchObject({ t: 9, p: 64, len: 2 });
  await page.keyboard.press('ArrowUp');
  expect((await probe(page)).items.find((x) => x.id === '0:9').p).toBe(65);
  await page.keyboard.press('Shift+ArrowDown');
  expect((await probe(page)).items.find((x) => x.id === '0:9').p).toBe(53);
  await page.keyboard.press('Shift+ArrowRight');
  expect((await probe(page)).items.find((x) => x.id === '0:9').len).toBe(3);
  // Duplicate: straight after.
  await page.keyboard.press('Control+Shift+D');
  expect(await chosen(page)).toEqual(['0:12']);
  // Copy, then paste at the cursor (row 20 on B): the note goes into the column chosen, not the one it was
  // copied from (EDT-026, where a paste lands).
  await page.keyboard.press('Control+c');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 20, channel: 1 }));
  await page.keyboard.press('Control+v');
  await expect(item(page, '1:20')).toBeVisible();
  // Cut takes the note away; Delete too.
  await page.keyboard.press('Control+x');
  await expect(item(page, '1:20')).toHaveCount(0);
  await item(page, '1:4').click();
  await page.keyboard.press('Delete');
  await expect(item(page, '1:4')).toHaveCount(0);
  // B has no note left (an off before its first note stays: it may stop a note held from the block before).
  expect((await cells(page, 1)).filter((c) => c && typeof JSON.parse(c).note === 'number')).toEqual([]);
});

test('a double click on a note removes it; on an empty step it adds one', async ({ page }) => {
  await item(page, '0:8').dblclick();
  await expect(item(page, '0:8')).toHaveCount(0);
  const p = await at(page, 20, 65);
  await page.mouse.dblclick(p.x, p.y);
  await expect(item(page, '0:20')).toBeVisible();
});

test('the note\'s menu: Pro rows, Effect and Sound and ornament open the inspector there; the Menu key opens it', async ({ page }) => {
  await item(page, '1:4').click({ button: 'right' });
  const menu = page.locator('.ia-menu');
  await expect(menu).toBeVisible();
  for (const words of ['Shorter', 'Longer', 'Use this sound for new notes', 'Effect...', 'Sound and ornament...', 'Play from here', 'Copy', 'Delete']) {
    await expect(menu.getByRole('menuitem', { name: words, exact: true })).toBeVisible();
  }
  await picture(page, 'menu');
  await menu.getByRole('menuitem', { name: 'Effect...', exact: true }).click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.row, s.channel, s.field, s.panels.right]; })).toEqual([4, 1, 'effect', 'docked']);
  await item(page, '0:0').click();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Sound and ornament...', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.field)).toBe('instrument');
});

test('the virtual channel takes notes: its chip chooses it, a click adds there, its mark sits inside its note', async ({ page }) => {
  // A song that uses the virtual channel (one note at row 0, as written in Classic): its chip is in the strip.
  await page.evaluate(() => {
    const App = window.App;
    App.ui.app.store.edit((sg) => { App.core.ensureVirtualList(sg.patterns[0])[0] = { note: 79, sample: 0 }; return true; }, null);
  });
  await page.locator('.proroll-channel-chip.virtual').click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store; return s.state.channel === window.App.core.gridColumns(s.state.song).length; })).toBe(true);
  // A long note at row 16 goes to the virtual channel.
  await dragFrom(page, await at(page, 16, 72), await at(page, 27, 72));
  await expect(item(page, 'v:16')).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.pattern().channels.v1[16].note)).toBe(72);
  await expect(page.locator('.proroll-channel-chip.virtual')).toHaveClass(/current/);
  const note = await item(page, 'v:16').boundingBox();
  const mark = await item(page, 'v:16').locator('.proroll-channel').boundingBox();
  expect(mark.y).toBeGreaterThanOrEqual(note.y);
  expect(mark.y + mark.height).toBeLessThanOrEqual(note.y + note.height);
  // A click on channel A's chip: new notes go there again.
  await page.locator('.proroll-channel-chip[data-channel="0"]').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.channel)).toBe(0);
});

async function picture(page, name) {
  await page.screenshot({ path: path.join(reviewDir(), 'pro-roll', name + '-' + test.info().project.name + '.png') });
}

test('review pictures of the Pro roll at the default zoom: empty, with chosen notes', async ({ page }) => {
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((sg) => { sg.patterns[0].channels = window.App.core.songChips.cellsFrom(window.App.core.positionCells(sg.patterns[0]).map((l) => l.map(() => null))); return true; }, null);
  });
  await expect(page.locator('[data-ia-view="pro-roll"] [data-ia-item]')).toHaveCount(0);
  await picture(page, 'empty');
  await undo(page);
  await page.keyboard.press('Escape');
  await item(page, '0:0').click();
  await item(page, '1:4').click({ modifiers: ['Control'] });
  await picture(page, 'chosen');
});
