// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, UIX-001. The Edit menu's Cut, Copy, Paste, Paste and merge, Duplicate, Choose all and
// Clear act on the view that has the focus (the shared choose-and-copy layer), not on the tracker only
// (docs/design/menus.md, Edit); and the tracker cell menu's Paste reads the same clipboard and has a
// Magic paste row.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

async function ready(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}
const nav = (page) => page.getByRole('navigation', { name: 'Main menu' });
async function editItem(page, name) {
  await nav(page).getByRole('button', { name: 'Edit', exact: true }).click();
  return page.getByRole('menu', { name: 'Edit', exact: true }).getByRole('menuitem', { name, exact: true });
}
async function clickEdit(page, name) {
  const it = await editItem(page, name);
  await expect(it).toBeEnabled();
  await it.click();
}
const roll = '[data-ia-view="pro-roll"]';
const notes = (page) => page.evaluate(() => window.App.ui.interact.probe('pro-roll').items.length);
const chosen = (page) => page.evaluate(() => window.App.ui.interact.probe('pro-roll').chosen.length);

async function openRoll(page) {
  await ready(page);
  await page.evaluate(async () => {
    const App = window.App, s = App.ui.app.store;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    [0, 4, 8].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [72, 71, 69][i], sample: 0 }; song.patterns[0].channels['1A'][r + 1] = { note: 'off' }; });
    s.setSong(song);
    await App.load('pro');
    s.set({ view: 'pro', proLayout: 'standard', displayMode: 'roll', position: 0, row: 0, channel: 0, snap: 'step' });
  });
  await expect(page.locator(roll + ' [data-ia-item="0:8"]')).toBeVisible();
}

test.describe('the Edit menu acts on the view in use', () => {
  test.beforeEach(async ({}, info) => { test.skip(!!info.project.use.hasTouch, 'the menu bar: desktop projects'); });

  test('Pro roll: Choose all, Copy, Paste, Duplicate and Clear; the Duplicate row is on the menu', async ({ page }) => {
    await openRoll(page);
    expect(await notes(page)).toBe(3);
    await page.locator(roll + ' [data-ia-item="0:0"]').click();
    expect(await chosen(page)).toBe(1);
    // Duplicate: a copy straight after the chosen note.
    await clickEdit(page, 'Duplicate');
    expect(await notes(page)).toBe(4);
    // Choose all, then Clear takes every note out.
    await page.locator(roll + ' [data-ia-item="0:0"]').click();
    await clickEdit(page, 'Choose all');
    expect(await chosen(page)).toBe(4);
    await clickEdit(page, 'Copy');
    await clickEdit(page, 'Delete');
    expect(await notes(page)).toBe(0);
    // Paste puts the copied notes back (Paste and merge acts as Paste in a roll).
    await clickEdit(page, 'Paste');
    await expect.poll(() => notes(page)).toBe(4);
  });

  test('Cut takes the chosen note out and Paste returns it; rows are off while the view has nothing to act on', async ({ page }) => {
    await openRoll(page);
    await page.locator(roll + ' [data-ia-item="0:4"]').click();
    await clickEdit(page, 'Cut');
    expect(await notes(page)).toBe(2);
    await clickEdit(page, 'Paste');
    await expect.poll(() => notes(page)).toBe(3);
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.App.ui.interact.view('pro-roll').clear());
    await nav(page).getByRole('button', { name: 'Edit', exact: true }).click();
    const menu = page.getByRole('menu', { name: 'Edit', exact: true });
    // A row that cannot apply is left out (UIX-037).
    await expect(menu.getByRole('menuitem', { name: 'Cut', exact: true })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: 'Copy', exact: true })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: 'Choose all', exact: true })).toBeEnabled();
  });
});

test.describe('the tracker cell menu', () => {
  test.beforeEach(async ({}, info) => { test.skip(!!info.project.use.hasTouch, 'right click: desktop projects'); });

  test('Paste there reads the shared clipboard, and Magic paste leaves a cell alone where the copy is empty', async ({ page }) => {
    await ready(page);
    await page.evaluate(async () => {
      const App = window.App, s = App.ui.app.store;
      const song = App.core.createSong({ rows: 32, speed: 6 });
      song.patterns[0].channels['1B'][4] = { note: 50, sample: 0 };
      s.setSong(song);
      await App.load('pro');
      s.set({ view: 'pro', proLayout: 'standard', displayMode: 'tracker', editMode: true, position: 0, row: 0, channel: 0, anchor: null });
      // Notes copied in another view: the shared clipboard holds two notes, the second two rows after the first.
      App.ui.interact.put('notes', { notes: [{ row: 0, length: 1, note: 60 }, { row: 4, length: 1, note: 62 }] }, 'simple-roll');
      s.set({ row: 0, channel: 1 });
    });
    const cell = (r, c) => page.locator('#cell-' + r + '-' + c);
    await expect(cell(0, 1)).toBeVisible();
    await cell(0, 1).click({ button: 'right' });
    const menu = page.getByRole('menu').last();
    await expect(menu.getByRole('menuitem', { name: 'Magic paste', exact: true })).toBeEnabled();
    await menu.getByRole('menuitem', { name: 'Paste', exact: true }).click();
    const col = () => page.evaluate(() => window.App.ui.app.store.pattern().channels['1B'].map((c, i) => [i, c && c.note]).filter((x) => typeof x[1] === 'number'));
    // The plain paste wrote both notes (the one already at row 4 is replaced).
    expect(await col()).toEqual([[0, 60], [4, 62]]);
    // Magic paste: the empty cells of the copied block leave what is there alone.
    await page.evaluate(() => {
      const App = window.App, s = App.ui.app.store;
      s.edit(() => App.ui.tracker.editCell(window.App.ui.gridPattern(s), 1, 2, { note: 40, sample: 0 }), { pattern: 0, channel: 1, row: 2 });
      s.set({ row: 0, channel: 1, anchor: null });
    });
    await cell(0, 1).click({ button: 'right' });
    await page.getByRole('menu').last().getByRole('menuitem', { name: 'Magic paste', exact: true }).click();
    expect((await col()).map((x) => x[0])).toContain(2);
  });
});

test.describe('where a paste lands (EDT-026)', () => {
  test.beforeEach(async ({}, info) => { test.skip(!!info.project.use.hasTouch, 'keys: desktop projects'); });

  test('Simple roll: notes copied from the tune and pasted with the bass chosen go into the bass', async ({ page }) => {
    await ready(page);
    await page.evaluate(() => {
      const s = window.App.ui.app.store;
      s.set({ view: 'simple', stage: 'write', part: 'tune' });
      const song = window.App.core.createSong({ rows: 32 });
      song.speed = 6;
      song.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 }] };
      s.setSong(song);
    });
    const view = '[data-ia-view="simple-roll"]';
    await expect(page.locator(view + ' [data-ia-item]').first()).toBeVisible();
    await page.locator(view + ' [data-ia-item]').first().click();
    await page.keyboard.press('Control+C');
    await page.evaluate(() => window.App.ui.app.store.set({ part: 'bass' }));
    await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.part)).toBe('bass');
    const roll = page.getByRole('group', { name: 'Piano roll' });
    await roll.focus();
    await page.keyboard.press('Control+V');
    const parts = await page.evaluate(() => window.App.ui.app.store.pattern().parts);
    expect((parts.bass || []).map((n) => n.note)).toEqual([72]);
    expect(parts.tune.length).toBe(2);
  });

  test('Pro roll: notes copied on channel A and pasted with channel B chosen go into channel B', async ({ page }) => {
    await openRoll(page);
    await page.locator(roll + ' [data-ia-item="0:0"]').click();
    await page.keyboard.press('Control+C');
    await page.evaluate(() => window.App.ui.app.store.set({ channel: 1 }));
    await page.locator(roll).focus();
    await page.keyboard.press('Control+V');
    const ch = await page.evaluate(() => window.App.core.positionCells(window.App.ui.app.store.pattern()).map((c) => c.filter((x) => x && typeof x.note === 'number').length));
    expect(ch[1]).toBe(1);
    expect(ch[0]).toBe(3);
  });
});

test.describe('between projects (EDT-026)', () => {
  test.beforeEach(async ({}, info) => { test.skip(!!info.project.use.hasTouch, 'desktop projects'); });

  test('cells copied in one project and pasted into another bring their sound; an identical sound is used again', async ({ page }) => {
    await ready(page);
    await page.evaluate(async () => {
      const App = window.App, s = App.ui.app.store;
      await App.load('pro');
      const song = App.core.createSong({ rows: 16, speed: 6 });
      const bright = JSON.parse(JSON.stringify(App.core.instrumentForm.editable(song.samples[0])));
      bright.name = 'Bright'; bright.frames[0].volume = 9;
      song.samples.push(bright); window.App.core.storeInstruments(song);
      song.patterns[0].channels['1A'][0] = { note: 60, sample: 1 };
      s.setSong(song);
      s.set({ view: 'pro', proLayout: 'standard', displayMode: 'tracker', editMode: true, position: 0, row: 0, channel: 0, anchor: null });
    });
    await expect(page.locator('#cell-0-0')).toBeVisible();
    const state = () => page.evaluate(() => {
      const s = window.App.ui.app.store;
      return { samples: s.state.song.samples.length, cell: window.App.core.cellBySample(s.state.song, s.pattern().channels['1B'][2]), undo: s.history().undo };
    });
    const paste = () => page.evaluate(() => {
      const s = window.App.ui.app.store, g = document.querySelector('.tracker');
      s.set({ row: 2, channel: 1, anchor: null });
      g.pasteKept(false);
    });
    await page.evaluate(() => document.querySelector('.tracker').copyChosen());
    // Another project: a new song put in the store.
    await page.evaluate(() => {
      const App = window.App, s = App.ui.app.store;
      s.setSong(App.core.createSong({ rows: 16, speed: 6 }));
      s.set({ editMode: true });
    });
    await paste();
    let st = await state();
    expect(st.samples).toBe(2);
    expect(st.cell.sample).toBe(1);
    expect(st.undo).toBe(1);
    // Pasted again: the sound is already there and is used, not added a second time.
    await paste();
    st = await state();
    expect(st.samples).toBe(2);
    expect(st.cell.sample).toBe(1);
    // Undo takes the sound out again with the notes.
    await page.evaluate(() => window.App.ui.app.store.undo());
    await page.evaluate(() => window.App.ui.app.store.undo());
    st = await state();
    expect(st.samples).toBe(1);
  });

  test('a paste between clocks (128K into a Pentagon-clock song) is retuned and says so', async ({ page }) => {
    await ready(page);
    await page.evaluate(async () => {
      const App = window.App, s = App.ui.app.store;
      await App.load('pro');
      const song = App.core.createSong({ rows: 16, speed: 6 });
      song.target.clock = 1750000;
      song.patterns[0].channels['1A'][0] = { note: 60, sample: 0, envelope: { shape: 8, period: 1000 } };
      s.setSong(song);
      s.set({ view: 'pro', proLayout: 'standard', displayMode: 'tracker', editMode: true, position: 0, row: 0, channel: 0, anchor: null });
    });
    await expect(page.locator('#cell-0-0')).toBeVisible();
    await page.evaluate(() => document.querySelector('.tracker').copyChosen());
    await page.evaluate(() => {
      const App = window.App, s = App.ui.app.store;
      const other = App.core.createSong({ rows: 16, speed: 6 });
      other.target.clock = 1773400;
      s.setSong(other);
      s.set({ editMode: true, row: 3, channel: 0, anchor: null });
      document.querySelector('.tracker').pasteKept(false);
    });
    await expect.poll(() => page.evaluate(() => { const c = window.App.ui.app.store.pattern().channels['1A'][3]; return c && c.envelope && c.envelope.period; })).toBe(Math.round(1000 * 1773400 / 1750000));
    expect(await page.evaluate(() => window.App.ui.app.store.state.notice)).toMatch(/retuned|tuned/);
  });
});

test.describe('between kinds (EDT-026)', () => {
  test.beforeEach(async ({}, info) => { test.skip(!!info.project.use.hasTouch, 'desktop projects'); });

  test('drum hits pasted into the tracker become drum cells, and the tracker\'s drum cells paste back as hits', async ({ page }) => {
    await ready(page);
    await page.evaluate(async () => {
      const App = window.App, s = App.ui.app.store;
      await App.load('pro');
      const song = App.core.createSong({ rows: 16, speed: 6 });
      s.setSong(song);
      s.set({ view: 'pro', proLayout: 'standard', displayMode: 'tracker', editMode: true, position: 0, row: 2, channel: 0, anchor: null });
      App.ui.interact.put('drums', { hits: [{ drum: 'kick', step: 0, level: 3 }, { drum: 'snare', step: 4, level: 2 }, { drum: 'kick', step: 8, level: 3 }] }, 'drum-grid');
    });
    await expect(page.locator('#cell-2-0')).toBeVisible();
    await page.evaluate(() => document.querySelector('.tracker').pasteKept(false));
    const cells = await page.evaluate(() => { const s = window.App.ui.app.store; return { col: s.pattern().channels['1A'].map((c, i) => [i, c && window.App.core.cellInstrument(s.state.song, c)]).filter((x) => x[1] !== null && x[1] !== undefined), samples: s.state.song.samples.length }; });
    expect(cells.col.map((x) => x[0])).toEqual([2, 6, 10]);
    expect(cells.col[0][1]).toBe(cells.col[2][1]);
    expect(cells.samples).toBe(3);
    // Back: choose the cells and copy, then paste in the drum boxes.
    await page.evaluate(() => {
      const s = window.App.ui.app.store;
      s.set({ anchor: { row: 2, channel: 0 }, row: 10, channel: 0 });
      document.querySelector('.tracker').copyChosen();
      // A song written in parts, the drum boxes open: the copy waits on the shared clipboard.
      const parted = window.App.core.createSong({ rows: 32 });
      parted.speed = 6;
      parted.patterns[0].parts = { drums: [{ row: 12, drum: 'hat' }] };
      s.setSong(parted);
      s.set({ view: 'simple', stage: 'write', part: 'drums', tool: 'select', anchor: null });
    });
    await expect(page.locator('.drum-box[data-drum="kick"][data-step="8"]')).toBeVisible();
    const did = await page.evaluate(() => window.App.ui.interact.command('paste', 'drum-grid'));
    expect(did).toBe(true);
    const hits = await page.evaluate(() => (window.App.ui.app.store.pattern().parts.drums || []).map((h) => [h.row, h.drum]).sort((a, b) => a[0] - b[0]));
    expect(hits).toEqual([[0, 'kick'], [4, 'snare'], [8, 'kick'], [12, 'hat']].sort((x, y) => x[0] - y[0]));
  });

  test('chords copied on one song\'s chord row paste into another song\'s', async ({ page }) => {
    await ready(page);
    await page.evaluate(() => {
      const s = window.App.ui.app.store;
      const song = window.App.core.createSong({ rows: 48 });
      song.speed = 6; song.rowsPerBeat = 2;
      song.patterns[0].chords = [{ bar: 0, root: 0, quality: 'major' }, { bar: 2, root: 9, quality: 'minor' }];
      s.setSong(song);
      s.set({ view: 'simple', stage: 'write', chordBar: 0, chordHalf: 0, backingOpen: true });
    });
    const row = '[data-ia-view="chord-row"]';
    await expect.poll(() => page.evaluate(() => window.App.ui.interact.probe('chord-row').items.length)).toBe(2);
    await page.locator(row + ' [data-ia-item="bar0"]').click();
    await page.keyboard.press('Control+C');
    await page.evaluate(() => {
      const s = window.App.ui.app.store;
      const other = window.App.core.createSong({ rows: 48 });
      other.speed = 6; other.rowsPerBeat = 2;
      s.setSong(other);
      s.set({ view: 'simple', stage: 'write', chordBar: 0, chordHalf: 0 });
    });
    await expect.poll(() => page.evaluate(() => window.App.ui.interact.probe('chord-row').items.length)).toBe(0);
    const did = await page.evaluate(() => window.App.ui.interact.command('paste', 'chord-row'));
    expect(did).toBe(true);
    expect(await page.evaluate(() => window.App.ui.app.store.pattern().chords.map((c) => [c.bar, c.root, c.quality]))).toEqual([[0, 0, 'major']]);
  });
});

test.describe('the system clipboard and other windows (EDT-026)', () => {
  test.beforeEach(async ({}, info) => { test.skip(!!info.project.use.hasTouch, 'desktop projects'); });

  test('a copy in a roll is on the system clipboard as text, and a menu Paste reads another window\'s copy', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'the permission grant is Chromium\'s; Firefox and the others are measured in the report');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openRoll(page);
    await page.locator(roll + ' [data-ia-item="0:0"]').click();
    await page.keyboard.press('Control+C');
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toContain('"kind":"app-clip"');
    expect(JSON.parse(text).holds).toBe('notes');
    // Another window's copy: nothing held here, the text on the system clipboard.
    const other = JSON.stringify({ kind: 'app-clip', version: 1, holds: 'notes', data: { notes: [{ row: 0, length: 1, note: 80 }] } });
    await page.evaluate(async (t) => { window.App.ui.interact.clearClipboard(); await navigator.clipboard.writeText(t); }, other);
    await page.locator(roll + ' [data-ia-item="0:8"]').click();
    const before = await notes(page);
    await clickEdit(page, 'Paste');
    await expect.poll(() => notes(page)).toBe(before + 1);
    expect(await page.evaluate(() => window.App.ui.interact.probe('pro-roll').items.some((i) => i.p === 80))).toBe(true);
  });

  test('where the browser refuses the read, the menu Paste still pastes what was copied in this window', async ({ page }) => {
    await openRoll(page);
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')), readText: () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })) }, configurable: true }); });
    await page.locator(roll + ' [data-ia-item="0:0"]').click();
    await clickEdit(page, 'Copy');
    const before = await notes(page);
    await page.locator(roll + ' [data-ia-item="0:4"]').click();
    await clickEdit(page, 'Paste');
    await expect.poll(() => notes(page)).toBe(before + 1);
  });
});
