// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-009, UIX-002, UIX-026, UIX-027. The Timeline layout's roll writes notes by the interaction
// standard (docs/design/interaction.md 1.1 to 1.14 and section 2, "Pro piano roll, Timeline roll") through
// the editing it shares with the Pro roll, one test a rule: a click on empty space adds a note on the
// track's channel and a drag draws its length; click, Ctrl, Shift, Shift+drag, Ctrl+A and Esc choose; a drag
// moves (carrying the note's sound and volume), Ctrl copies, Esc cancels; the right end changes length; cut,
// copy, paste, duplicate, delete, nudge and transpose by the keys; a double click removes; each note's menu,
// with Effect and Sound and ornament; the virtual track takes notes; one undo step each. The roll keeps one
// column (the track chosen, with the virtual channel's notes) and shows the Pro roll's rows, C2 to C6 and two
// past any note beyond them, scrolled to the block's notes when it opens.
// Desktop projects only (the file is not a responsive one). Review pictures:
// capture-out/review/design/timeline-roll/.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { reviewDir } = require('../helpers/review-dir.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!!testInfo.project.use.hasTouch, 'mouse and keys: desktop projects');
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.stack));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // A 32-row block: A plays C4 at row 0 (sound 2, volume 12) and E4 at row 8; B plays G4 at row 4; the
  // virtual channel F4 at row 16. The Timeline on track A.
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
    p.channels['1B'][4] = { note: 67, sample: 1 };
    p.channels['1B'][6] = { note: 'off' };
    App.core.ensureVirtualList(p)[16] = { note: 65, sample: 0 };
    p.channels.v1[18] = { note: 'off' };
    s.setSong(song);
    await App.load('pro');
    s.set({ start: false, view: 'pro', stage: 'write', position: 0, row: 0, channel: 0, instrument: 0, snap: 'step' });
    App.ui.chooseLayout(s, 'timeline');
  });
  await expect(page.locator('[data-ia-view="timeline-roll"] [data-ia-item="0:8"]')).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { if (testInfo.errors_) expect(testInfo.errors_).toEqual([]); });

const item = (page, id) => page.locator(`[data-ia-view="timeline-roll"] [data-ia-item="${id}"]`);
const probe = (page) => page.evaluate(() => window.App.ui.interact.probe('timeline-roll'));
const chosen = async (page) => (await probe(page)).chosen.slice().sort();
// Each cell as JSON, naming its instrument by `sample` (core.cellBySample: the song lists its instruments, FMT-033).
const cells = (page, ch) => page.evaluate((c) => window.App.core.positionCells(window.App.ui.app.store.pattern())[c].map((x) => x && JSON.stringify(window.App.core.cellBySample(window.App.ui.app.store.state.song, x))), ch);
const undo = (page) => page.evaluate(() => window.App.ui.app.store.undo());
// A pitch row's height in the roll.
const lane = (page) => page.evaluate(() => {
  const g = document.querySelector('.timeline-roll-grid');
  return g.getBoundingClientRect().height / g.querySelectorAll('.timeline-roll-lane').length;
});
// The middle of a row and a pitch, from the seed note C4 at row 0 and the roll's steps.
async function at(page, row, note) {
  const ref = await item(page, '0:0').boundingBox();
  const step = await page.locator(`.timeline-roll-step[data-row="${row}"]`).boundingBox();
  return { x: step.x + step.width / 2, y: ref.y + ref.height / 2 + (60 - note) * (await lane(page)) };
}
async function dragFrom(page, from, to, keys) {
  for (const k of keys || []) await page.keyboard.down(k);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  for (const k of (keys || []).slice().reverse()) await page.keyboard.up(k);
}
async function middle(page, id) {
  const b = await item(page, id).boundingBox();
  return { x: b.x + Math.min(8, b.width / 3), y: b.y + b.height / 2 };
}

test('the roll shows one track\'s column with the virtual channel\'s notes', async ({ page }) => {
  // Track A's two notes and the virtual note; B's note is on its own track.
  expect((await probe(page)).items.map((x) => x.id)).toEqual(['0:0', '0:8', 'v:16']);
  await expect(item(page, '1:4')).toHaveCount(0);
  await page.locator('.timeline-lane[data-track="B"] .timeline-clip').first().click();
  await expect(item(page, '1:4')).toBeVisible();
  await expect(item(page, '0:0')).toHaveCount(0);
});

test('a click on empty space adds a note on the track\'s channel with its sound; a drag draws its length; one undo each', async ({ page }) => {
  const p = await at(page, 20, 62);
  await page.mouse.click(p.x, p.y);
  await expect(item(page, '0:20')).toBeVisible();
  expect(await chosen(page)).toEqual(['0:20']);
  expect(JSON.parse((await cells(page, 0))[20])).toEqual({ note: 62, sample: 0 });
  await undo(page);
  await expect(item(page, '0:20')).toHaveCount(0);
  // A drag from row 24 to row 27 draws a note four steps long.
  await dragFrom(page, await at(page, 24, 65), await at(page, 27, 65));
  await expect(item(page, '0:24')).toBeVisible();
  expect((await probe(page)).items.find((x) => x.id === '0:24')).toEqual({ id: '0:24', t: 24, p: 65, len: 4 });
  // The next click adds a note of the length last drawn.
  const q = await at(page, 12, 62);
  await page.mouse.click(q.x, q.y);
  expect((await probe(page)).items.find((x) => x.id === '0:12').len).toBe(4);
});

test('the roll offers the Pro rolls rows, C2 to C6: a click far from the notes adds a note on any row', async ({ page }) => {
  const rows = await page.evaluate(() => document.querySelectorAll('.timeline-roll-grid .timeline-roll-lane').length);
  expect(rows).toBe(49);
  expect(await page.locator('.timeline-roll-key').evaluateAll((els) => els.map((e) => e.textContent).filter(Boolean).slice(0, 1))).toEqual(['C-6']);
  // Every row can be reached: scroll the roll to its bottom (C2), then to its top (C6), and add a note at each end.
  for (const [note, row, edge] of [[36, 20, 'bottom'], [84, 22, 'top']]) {
    await page.evaluate((e) => { const b = document.querySelector('.timeline-roll-body'); b.scrollTop = e === 'top' ? 0 : b.scrollHeight; }, edge);
    const y = await page.evaluate((n) => {
      const g = document.querySelector('.timeline-roll-grid'), r = g.getBoundingClientRect();
      return r.top + (84 - n + 0.5) * (r.height / g.querySelectorAll('.timeline-roll-lane').length);
    }, note);
    const step = await page.locator(`.timeline-roll-step[data-row="${row}"]`).boundingBox();
    await page.mouse.click(step.x + step.width / 2, y);
    await expect(item(page, '0:' + row)).toBeVisible();
    expect((await probe(page)).items.find((x) => x.id === '0:' + row).p).toBe(note);
  }
});

test('choosing: a click, Ctrl+click, Shift+click, Shift+drag box, Ctrl+A and Esc', async ({ page }) => {
  await item(page, '0:8').click();
  expect(await chosen(page)).toEqual(['0:8']);
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(8);
  await item(page, 'v:16').click({ modifiers: ['Control'] });
  expect(await chosen(page)).toEqual(['0:8', 'v:16']);
  await item(page, '0:8').click({ modifiers: ['Control'] });
  expect(await chosen(page)).toEqual(['v:16']);
  await item(page, '0:0').click();
  await item(page, '0:8').click({ modifiers: ['Shift'] });
  expect(await chosen(page)).toEqual(['0:0', '0:8']);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
  // A box from an empty place after E4 and above it, back to below C4 at row 1: both notes.
  await dragFrom(page, await at(page, 11, 66), await at(page, 1, 59), ['Shift']);
  expect(await chosen(page)).toEqual(['0:0', '0:8']);
  await page.keyboard.press('Control+a');
  expect(await chosen(page)).toEqual(['0:0', '0:8', 'v:16']);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
});

test('a drag moves the chosen notes with their sound and volume; Ctrl copies; Esc cancels; one undo step', async ({ page }) => {
  const before = await cells(page, 0);
  // C4 two rows later and two semitones up.
  const from = await middle(page, '0:0');
  const step = (await probe(page)).step, lp = await lane(page);
  await dragFrom(page, from, { x: from.x + 2 * step, y: from.y - 2 * lp });
  await expect(item(page, '0:2')).toBeVisible();
  const now = await cells(page, 0);
  expect(now[0]).toBe(null);
  expect(JSON.parse(now[2])).toEqual({ note: 62, sample: 2, volume: 12 });
  expect(await chosen(page)).toEqual(['0:2']);
  await undo(page);
  expect(await cells(page, 0)).toEqual(before);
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
  await page.mouse.move(e4.x + 40, e4.y - 20, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await cells(page, 0)).toEqual(was);
});

test('a drag of a note\'s right end changes its length; the off follows', async ({ page }) => {
  const b = await item(page, '0:0').boundingBox();
  const step = (await probe(page)).step;
  await dragFrom(page, { x: b.x + b.width - 2, y: b.y + b.height / 2 }, { x: b.x + b.width - 2 + 2 * step, y: b.y + b.height / 2 });
  expect((await probe(page)).items.find((x) => x.id === '0:0').len).toBe(6);
  const c = await cells(page, 0);
  expect(c[4]).toBe(null);
  expect(JSON.parse(c[6])).toEqual({ note: 'off' });
});

test('the keys: arrows nudge and transpose, Shift+arrows length and octave, Ctrl+Shift+D, Ctrl+C and Ctrl+V at the cursor, Ctrl+X, Delete', async ({ page }) => {
  await item(page, '0:8').click();
  await page.keyboard.press('ArrowRight');
  expect((await probe(page)).items.find((x) => x.id === '0:9')).toMatchObject({ t: 9, p: 64, len: 2 });
  await page.keyboard.press('ArrowUp');
  expect((await probe(page)).items.find((x) => x.id === '0:9').p).toBe(65);
  await page.keyboard.press('Shift+ArrowDown');
  expect((await probe(page)).items.find((x) => x.id === '0:9').p).toBe(53);
  await page.keyboard.press('Shift+ArrowRight');
  expect((await probe(page)).items.find((x) => x.id === '0:9').len).toBe(3);
  await page.keyboard.press('Control+Shift+D');
  expect(await chosen(page)).toEqual(['0:12']);
  await page.keyboard.press('Control+c');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 24 }));
  await page.keyboard.press('Control+v');
  await expect(item(page, '0:24')).toBeVisible();
  await page.keyboard.press('Control+x');
  await expect(item(page, '0:24')).toHaveCount(0);
  await item(page, '0:0').click();
  await page.keyboard.press('Delete');
  await expect(item(page, '0:0')).toHaveCount(0);
});

test('a double click on a note removes it; on an empty step it adds one', async ({ page }) => {
  await item(page, '0:8').dblclick();
  await expect(item(page, '0:8')).toHaveCount(0);
  const p = await at(page, 20, 62);
  await page.mouse.dblclick(p.x, p.y);
  await expect(item(page, '0:20')).toBeVisible();
});

test('the note\'s menu: the Pro rows, Effect opens the inspector there; the Menu key opens it', async ({ page }) => {
  await item(page, '0:8').click({ button: 'right' });
  const menu = page.locator('.ia-menu');
  await expect(menu).toBeVisible();
  for (const words of ['Shorter', 'Longer', 'Use this sound for new notes', 'Effect...', 'Sound and ornament...', 'Play from here', 'Copy', 'Delete']) {
    await expect(menu.getByRole('menuitem', { name: words, exact: true })).toBeVisible();
  }
  await picture(page, 'menu');
  await menu.getByRole('menuitem', { name: 'Effect...', exact: true }).click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.row, s.channel, s.field, s.panels.right]; })).toEqual([8, 0, 'effect', 'docked']);
  await item(page, '0:0').click();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
});

test('Alt+click a note: its sound is the one for new notes', async ({ page }) => {
  await item(page, '0:0').click({ modifiers: ['Alt'] });
  expect(await page.evaluate(() => window.App.ui.app.store.state.instrument)).toBe(2);
});

test('the virtual track takes notes: a click there adds to the virtual channel', async ({ page }) => {
  await page.locator('.timeline-lane[data-track="D"] .timeline-clip').first().click();
  await expect(item(page, 'v:16')).toBeVisible();
  const ref = await item(page, 'v:16').boundingBox();
  const step = await page.locator('.timeline-roll-step[data-row="24"]').boundingBox();
  await page.mouse.click(step.x + step.width / 2, ref.y + ref.height / 2);
  await expect(item(page, 'v:24')).toBeVisible();
  expect(await page.evaluate(() => window.App.ui.app.store.pattern().channels.v1[24].note)).toBe(65);
});

async function picture(page, name) {
  await page.screenshot({ path: path.join(reviewDir(), 'timeline-roll', name + '-' + test.info().project.name + '.png') });
}

test('review pictures of the Timeline roll at the default zoom: empty, with chosen notes', async ({ page }) => {
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((sg) => { const p = sg.patterns[0]; p.channels['1A'] = p.channels['1A'].map(() => null); p.channels.v1 = p.channels.v1.map(() => null); return true; }, null);
  });
  await expect(page.locator('[data-ia-view="timeline-roll"] [data-ia-item]')).toHaveCount(0);
  await picture(page, 'empty');
  await undo(page);
  await item(page, '0:0').click();
  await item(page, '0:8').click({ modifiers: ['Control'] });
  await picture(page, 'chosen');
});
