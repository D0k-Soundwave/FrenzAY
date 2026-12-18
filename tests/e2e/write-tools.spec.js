// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-010, BGN-011, BGN-019, EDT-009, EDT-010, EDT-011, BGN-005, NFR-007.
// Simple view slice 7 (docs/design/simple-build-plan.md, board desktop-25,
// help text N.3 and O.2): box selection with the Select tool, play selection
// and play from here, Move up and Move down, Tidy timing, the Tempo box with
// tap tempo, the metronome, and Record with a count-in, Keep my timing and
// Replace or Add.
'use strict';
const { test, expect, expectMessage, KNOWN } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const rollGrid = (page) => page.getByRole('group', { name: 'Piano roll' });
const parts = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  return s.state.song.patterns[s.patternIndex()].parts || {};
});
const state = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);

async function setSong(page, tune, o) {
  await page.evaluate(({ tune, o }) => {
    const song = window.App.core.createSong({ rows: (o && o.rows) || 32 });
    song.speed = 6;
    song.scaleLock = !!(o && o.lock);
    song.patterns[0].parts = { tune: tune };
    window.App.ui.app.store.setSong(song);
  }, { tune, o });
  await expect(rollGrid(page)).toBeVisible();
}

async function point(page, row, note) {
  const box = await rollGrid(page).boundingBox();
  const steps = Number(await rollGrid(page).getAttribute('data-steps'));
  const key = page.locator(`.roll-key[data-note="${note}"]`);
  // By the nearest edge in every browser (Firefox's scroll-if-needed centres the row, which can push the
  // other end of a box being drawn out of a short roll).
  await key.evaluate((e) => e.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  const k = await key.boundingBox();
  const box2 = await rollGrid(page).boundingBox();
  return { x: box2.x + (row + 0.5) * (box.width / steps), y: k.y + k.height / 2 };
}
async function drag(page, from, to) {
  const a = await point(page, from[0], from[1]);
  const b = await point(page, to[0], to[1]);
  await page.mouse.move(a.x - 6, a.y - 8);
  await page.mouse.down();
  await page.mouse.move(b.x + 6, b.y + 8, { steps: 6 });
  await page.mouse.up();
}

const FOUR = [
  { row: 0, length: 2, note: 72 }, { row: 4, length: 2, note: 71 },
  { row: 8, length: 2, note: 69 }, { row: 12, length: 2, note: 67 }
];

test('the Select tool draws a box that chooses the notes it touches, and the panel turns to the tools', async ({ page }) => {
  await setSong(page, FOUR);
  await page.getByRole('radio', { name: 'Select' }).click();
  await expect(page.getByRole('radio', { name: 'Select' })).toHaveAttribute('aria-checked', 'true');
  await drag(page, [0, 73], [13, 66]);
  await expect(page.locator('.roll-note.selected')).toHaveCount(4);
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await expect(panel.locator('.tool-title')).toHaveText('4 notes selected');
  await expect(panel.getByRole('button', { name: 'Play selection' })).toBeEnabled();
  await expect(panel.getByRole('button', { name: 'Play from here' })).toBeEnabled();
  await expect(panel.getByRole('button', { name: 'Move up' })).toBeEnabled();
  await expect(panel.getByRole('button', { name: 'Tidy 4 notes' })).toBeEnabled();
  await expect(panel.getByRole('button', { name: 'Keep my timing' })).toBeVisible();
  // A box round part of them chooses only those; Escape lets go.
  await drag(page, [0, 73], [5, 70]);
  await expect(page.locator('.roll-note.selected')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('.roll-note.selected')).toHaveCount(0);
});

// Ctrl+click adds (interaction.md 1.1; Shift+click chose a range before the standard and now
// chooses everything between, interaction-rules-responsive.spec.js).
test('Ctrl+click adds a note to the chosen ones, and Delete takes them all out in one step', async ({ page }) => {
  await setSong(page, FOUR);
  await page.getByRole('radio', { name: 'Select' }).click();
  const first = await point(page, 0, 72);
  const second = await point(page, 8, 69);
  await page.mouse.click(first.x, first.y);
  await page.keyboard.down('Control');
  await page.mouse.click(second.x, second.y);
  await page.keyboard.up('Control');
  await expect(page.locator('.roll-note.selected')).toHaveCount(2);
  await page.keyboard.press('Delete');
  expect((await parts(page)).tune.length).toBe(2);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await parts(page)).tune.length).toBe(4);
});

test('Move up and Move down shift every chosen note, Shift an octave, in one undo step', async ({ page }) => {
  await setSong(page, FOUR);
  await page.getByRole('radio', { name: 'Select' }).click();
  await drag(page, [0, 73], [13, 66]);
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await panel.getByRole('button', { name: 'Move up' }).click();
  expect((await parts(page)).tune.map((n) => n.note)).toEqual([73, 72, 70, 68]);
  await panel.getByRole('button', { name: 'Move down' }).click({ modifiers: ['Shift'] });
  expect((await parts(page)).tune.map((n) => n.note)).toEqual([61, 60, 58, 56]);
  // Each press is one step: two undos bring the song back.
  await page.evaluate(() => { const s = window.App.ui.app.store; s.undo(); s.undo(); });
  expect((await parts(page)).tune.map((n) => n.note)).toEqual([72, 71, 69, 67]);
});

test('with scale lock a step is the next note of the key, and notes that cannot move are reported', async ({ page }) => {
  await setSong(page, [{ row: 0, length: 2, note: 69 }, { row: 4, length: 2, note: 71 }], { lock: true });
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.key = { fifths: 0, mode: 'minor' }; return true; }));
  await page.getByRole('radio', { name: 'Select' }).click();
  await drag(page, [0, 74], [6, 67]);
  await page.getByRole('complementary', { name: 'Selected note' }).getByRole('button', { name: 'Move up' }).click();
  expect((await parts(page)).tune.map((n) => n.note)).toEqual([71, 72]);
  // Up from the top of the chip's range leaves a note where it is and says so.
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.patterns[0].parts.tune = [{ row: 0, length: 2, note: window.App.core.NOTE_MAX }]; return true; });
    s.set({ note: { part: 'tune', index: 0 }, selection: [] });
  });
  await page.getByRole('complementary', { name: 'Selected note' }).getByRole('button', { name: 'Move up' }).click();
  await expect(page.locator('.status-hint')).toHaveText('1 note out of range');
});

test('Tidy timing moves the chosen notes onto the grid, fully or half-way, in one undo step', async ({ page }) => {
  await setSong(page, [
    { row: 1, length: 2, note: 72 }, { row: 5, length: 2, note: 71 }, { row: 11, length: 2, note: 69 }, { row: 14, length: 2, note: 67 }
  ]);
  await page.getByRole('radio', { name: 'Select' }).click();
  await drag(page, [0, 73], [15, 66]);
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await panel.getByRole('radio', { name: 'Beat', exact: true }).click();
  await panel.getByRole('radio', { name: 'Half-way' }).click();
  await panel.getByRole('button', { name: 'Tidy 4 notes' }).click();
  // Half-way to a beat of 4 steps.
  expect((await parts(page)).tune.map((n) => n.row)).toEqual([1, 5, 12, 15]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await parts(page)).tune.map((n) => n.row)).toEqual([1, 5, 11, 14]);
  await panel.getByRole('radio', { name: 'Fully' }).click();
  await panel.getByRole('button', { name: 'Tidy 4 notes' }).click();
  expect((await parts(page)).tune.map((n) => n.row)).toEqual([0, 4, 12, 16]);
});

test('Play selection plays only the chosen notes steps; Play from here starts at the chosen note', async ({ page }) => {
  await setSong(page, FOUR);
  await page.getByRole('radio', { name: 'Select' }).click();
  await drag(page, [8, 70], [13, 66]);
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await expect(panel.locator('.tool-title')).toHaveText('2 notes selected');
  await panel.getByRole('button', { name: 'Play selection' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing);
  const seen = [];
  const until = Date.now() + 1800;
  while (Date.now() < until && await state(page, 'playing')) {
    const r = await state(page, 'playRow');
    if (r !== null) seen.push(r);
    await page.waitForTimeout(30);
  }
  expect(seen.length).toBeGreaterThan(0);
  expect(Math.min(...seen)).toBeGreaterThanOrEqual(8);
  expect(Math.max(...seen)).toBeLessThanOrEqual(13);
  await page.waitForFunction(() => !window.App.ui.app.store.state.playing);
  await panel.getByRole('button', { name: 'Play from here' }).click();
  await page.waitForFunction(() => window.App.ui.app.store.state.playing);
  const first = await page.waitForFunction(() => window.App.ui.app.store.state.playRow, null, { polling: 20 }).then((h) => h.jsonValue());
  expect(first).toBeGreaterThanOrEqual(8);
  await page.evaluate(() => window.App.ui.app.transport.stop());
});

test('the Tempo box: four taps set the nearest tempo the Spectrum can play, and Use applies it', async ({ page }) => {
  await setSong(page, []);
  await page.evaluate(() => { window.__now = 1000; window.performance.now = () => window.__now; });
  await page.locator('.simple-tempo').click();
  const box = page.getByRole('dialog', { name: 'Tempo' });
  await expect(box).toBeVisible();
  const tap = box.getByRole('button', { name: /^Tap here in time/ });
  // 127 bpm is a gap of 472 ms.
  for (let i = 0; i < 4; i++) {
    await page.evaluate((t) => { window.__now = t; }, 1000 + 472.4 * i);
    await tap.click();
  }
  await expect(box.locator('.tap-dot.on')).toHaveCount(4);
  // Played true (EDT-020): the tempo tapped is the tempo used.
  await expect(box.locator('.tempo-result')).toHaveText('You tapped 127 bpm.');
  await expect(box.getByRole('button', { name: 'Use 127 bpm' })).toBeVisible();
  await box.getByRole('button', { name: 'Cancel' }).click();
  await expect(box).toHaveCount(0);
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.speed)).toBe(6);
  // Faster: 150 bpm is 400 ms a gap, and speed 5 plays it.
  await page.locator('.simple-tempo').click();
  for (let i = 0; i < 4; i++) {
    await page.evaluate((t) => { window.__now = t; }, 9000 + 400 * i);
    await page.getByRole('dialog', { name: 'Tempo' }).getByRole('button', { name: /^Tap here in time/ }).click();
  }
  await page.getByRole('button', { name: 'Use 150 bpm' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.speed)).toBe(5);
  await expect(page.locator('.simple-tempo .readout-value')).toHaveText('150 bpm');
  // One undo step puts the speed back.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.speed)).toBe(6);
});

test('a pause of more than two seconds starts the taps again; Escape closes the box', async ({ page }) => {
  await setSong(page, []);
  await page.evaluate(() => { window.__now = 0; window.performance.now = () => window.__now; });
  await page.locator('.simple-tempo').click();
  const box = page.getByRole('dialog', { name: 'Tempo' });
  const tap = box.getByRole('button', { name: /^Tap here in time/ });
  for (const t of [0, 480, 960]) { await page.evaluate((v) => { window.__now = v; }, t); await tap.click(); }
  await expect(box.locator('.tap-dot.on')).toHaveCount(3);
  await page.evaluate(() => { window.__now = 960 + 2500; });
  await tap.click();
  await expect(box.locator('.tap-dot.on')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
});

test('the Metronome button clicks on each beat while music plays, and is never part of the song', async ({ page }) => {
  await setSong(page, FOUR);
  const metronome = page.getByRole('button', { name: 'Metronome' });
  await expect(metronome).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => window.App.ui.app.transport.prepare());
  await page.evaluate(() => {
    const ctx = window.App.ui.app.transport.player().context;
    window.__clicks = [];
    const make = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => { const o = make(); window.__clicks.push(1); return o; };
  });
  await metronome.click();
  await expect(metronome).toHaveAttribute('aria-pressed', 'true');
  // Pressing it makes a click at once.
  expect(await page.evaluate(() => window.__clicks.length)).toBeGreaterThanOrEqual(1);
  const before = await page.evaluate(() => window.__clicks.length);
  const songBefore = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  await page.evaluate(() => window.App.ui.app.transport.play());
  await page.waitForFunction(() => window.App.ui.app.store.state.playRow >= 9, null, { polling: 20 });
  await page.evaluate(() => window.App.ui.app.transport.stop());
  // Rows 0, 4 and 8 are beats.
  expect(await page.evaluate(() => window.__clicks.length) - before).toBeGreaterThanOrEqual(3);
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(songBefore);
  await metronome.click();
  await expect(metronome).toHaveAttribute('aria-pressed', 'false');
});

async function startRecording(page) {
  await page.getByRole('button', { name: 'Record' }).click();
}
async function waitRow(page, row) {
  await page.waitForFunction((r) => { const s = window.App.ui.app.store.state; return s.recording === 'on' && s.playRow !== null && s.playRow >= r; }, row, { polling: 10, timeout: 15000 });
}
async function waitDone(page) {
  await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
}

test('Record counts one bar in with clicks, then writes the keys played, tidied to the Snap grid', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await setSong(page, [], { rows: 16 });
  await page.evaluate(() => window.App.ui.app.transport.prepare());
  await page.evaluate(() => {
    const ctx = window.App.ui.app.transport.player().context;
    window.__clicks = 0;
    const make = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => { window.__clicks += 1; return make(); };
  });
  await startRecording(page);
  await expect(page.getByRole('button', { name: 'Stop recording' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.count-in')).toContainText('Count-in');
  await waitRow(page, 0);
  // Four clicks made the count-in.
  expect(await page.evaluate(() => window.__clicks)).toBeGreaterThanOrEqual(4);
  await waitRow(page, 4);
  await page.keyboard.down('z');
  await waitRow(page, 8);
  await page.keyboard.up('z');
  await waitDone(page);
  const tune = (await parts(page)).tune;
  expect(tune.length).toBe(1);
  expect(tune[0].note).toBe(60);
  expect(tune[0].row).toBeGreaterThanOrEqual(3);
  expect(tune[0].row).toBeLessThanOrEqual(6);
  expect(tune[0].length).toBeGreaterThanOrEqual(2);
  await expect(page.locator('.status-hint')).toHaveText('Recorded 1 note into Tune.');
  // One undo step takes the whole recording out.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await parts(page)).tune || []).toEqual([]);
});

test('the Record button stops a recording early, and what was played is kept', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await setSong(page, [], { rows: 32 });
  await startRecording(page);
  await waitRow(page, 2);
  await page.keyboard.down('x');
  await waitRow(page, 5);
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await waitDone(page);
  await page.keyboard.up('x');
  const tune = (await parts(page)).tune;
  expect(tune.length).toBe(1);
  expect(tune[0].note).toBe(62);
});

test('Replace or Add is asked once, when the part already has notes in the block', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await setSong(page, [{ row: 0, length: 2, note: 72 }], { rows: 16 });
  await startRecording(page);
  const ask = page.getByRole('dialog', { name: 'This part already has notes here.' });
  await expect(ask).toBeVisible();
  // Cancel leaves everything as it was.
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toHaveCount(0);
  expect(await state(page, 'recording')).toBe(null);
  // Replace: the old notes go where the recording ran.
  await startRecording(page);
  await page.getByRole('button', { name: 'Replace' }).click();
  await waitRow(page, 4);
  await page.keyboard.down('c');
  await waitRow(page, 8);
  await page.keyboard.up('c');
  await waitDone(page);
  const tune = (await parts(page)).tune;
  expect(tune.map((n) => n.note)).toEqual([64]);
});

test('Add keeps the notes that were there', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await setSong(page, [{ row: 0, length: 2, note: 72 }], { rows: 16 });
  await startRecording(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await waitRow(page, 4);
  await page.keyboard.down('v');
  await waitRow(page, 7);
  await page.keyboard.up('v');
  await waitDone(page);
  expect((await parts(page)).tune.map((n) => n.note).sort()).toEqual([65, 72]);
});

test('Keep my timing: the step played is the step written; off, it lands on the Snap grid', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await setSong(page, [], { rows: 16 });
  await page.evaluate(() => window.App.ui.app.store.set({ snap: 'beat' }));
  await page.getByRole('button', { name: 'Keep my timing' }).click();
  expect(await state(page, 'keepTiming')).toBe(true);
  await expect(page.locator('.keep-text')).toHaveText('On: notes you record stay just as you played them.');
  await startRecording(page);
  await waitRow(page, 5);
  await page.keyboard.down('z');
  await waitRow(page, 7);
  await page.keyboard.up('z');
  await waitDone(page);
  const kept = (await parts(page)).tune[0];
  // Written where it was played (about step 5 or 6), not moved to a beat (4 or 8).
  expect(kept.row % 4).not.toBe(0);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await page.getByRole('button', { name: 'Keep my timing' }).click();
  await expect(page.locator('.keep-text')).toHaveText('Off: notes you record are tidied onto the grid for you.');
  await startRecording(page);
  await waitRow(page, 5);
  await page.keyboard.down('z');
  await waitRow(page, 7);
  await page.keyboard.up('z');
  await waitDone(page);
  const tidy = (await parts(page)).tune[0];
  expect(tidy.row % 4).toBe(0);
  expect(tidy.length % 4).toBe(0);
});

test('a MIDI keyboard records too, and the keys beside the roll work as a touch keyboard', async ({ page }) => {
  await setSong(page, [], { rows: 16 });
  await page.evaluate(() => {
    const input = { onmidimessage: null };
    window.__midi = input;
    navigator.requestMIDIAccess = () => Promise.resolve({ inputs: new Map([['a', input]]) });
  });
  await startRecording(page);
  await waitRow(page, 4);
  await page.evaluate(() => window.__midi.onmidimessage({ data: [0x90, 67, 100] }));
  await waitRow(page, 8);
  await page.evaluate(() => window.__midi.onmidimessage({ data: [0x80, 67, 0] }));
  // And a key of the roll's keyboard, pressed and let go.
  const key = page.locator('.roll-key[data-note="64"]');
  await key.scrollIntoViewIfNeeded();
  const b = await key.boundingBox();
  await page.mouse.move(b.x + 10, b.y + b.height / 2);
  await page.mouse.down();
  await waitRow(page, 11);
  await page.mouse.up();
  await waitDone(page);
  const notes = (await parts(page)).tune.map((n) => n.note).sort();
  expect(notes).toEqual([64, 67]);
});

test('Escape leaves the count-in without writing anything', async ({ page }) => {
  await setSong(page, [], { rows: 16 });
  await startRecording(page);
  await expect(page.locator('.count-in')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.App.ui.app.store.state.recording === null);
  await expect(page.locator('.count-in')).toBeHidden();
  expect((await parts(page)).tune || []).toEqual([]);
});

for (const [w, h] of [[1440, 900], [1366, 768]]) {
  test(`the tools panel fits with four notes chosen at ${w} x ${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await setSong(page, FOUR);
    await page.getByRole('radio', { name: 'Select' }).click();
    await drag(page, [0, 73], [13, 66]);
    const panel = page.getByRole('complementary', { name: 'Selected note' });
    await expect(panel.locator('.tool-title')).toHaveText('4 notes selected');
    const fits = await panel.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    expect(fits.scroll).toBeLessThanOrEqual(fits.client + 1);
  });
}

// ---- the fixes of the slice 7 review (desktop-25)

test('with the pencil in hand and nothing chosen the status line is the board\'s; Select shows its own', async ({ page }) => {
  await setSong(page, FOUR);
  await expect(page.locator('.status-hint')).toHaveText('Tap in time to set the tempo · select notes to move or tidy them');
  await page.evaluate(() => window.App.ui.app.store.set({ tool: 'select' }));
  await expect(page.locator('.status-hint')).toHaveText('Drag a box round notes to choose them · Shift-click to add one');
});

test('while recording the Record button is lit and the status line says so; the count-in has its own line', async ({ page }) => {
  expectMessage(KNOWN.midiAsk);
  await setSong(page, [], { rows: 32 });
  await startRecording(page);
  await expect(page.locator('.status-hint')).toHaveText(/^Count-in · \d$/);
  await waitRow(page, 2);
  await expect(page.locator('.status-hint')).toHaveText('Recording Tune · play the keyboard');
  const stop = page.getByRole('button', { name: 'Stop recording' });
  await expect(stop).toHaveClass(/recording-on/);
  const look = await stop.evaluate((el) => { const c = getComputedStyle(el); return { color: c.color, shadow: c.boxShadow }; });
  expect(look.shadow).not.toBe('none');
  await stop.click();
  await waitDone(page);
});

test('Keep my timing is a full-width switch row and the panel text sits at line height 1.45', async ({ page }) => {
  await setSong(page, FOUR);
  await page.evaluate(() => window.App.ui.app.store.set({ note: { part: 'tune', index: 0 } }));
  const keep = page.getByRole('button', { name: 'Keep my timing' });
  const card = page.locator('.tool-record');
  const [kb, cb] = await Promise.all([keep.boundingBox(), card.boundingBox()]);
  expect(kb.width).toBeGreaterThan(cb.width - 32);
  await expect(keep.locator('.switch')).toHaveCount(1);
  const lh = await page.locator('.keep-text').evaluate((el) => { const c = getComputedStyle(el); return parseFloat(c.lineHeight) / parseFloat(c.fontSize); });
  expect(Math.abs(lh - 1.45)).toBeLessThan(0.02);
});

test('Tidy N notes is centred in its button', async ({ page }) => {
  await setSong(page, FOUR);
  await page.evaluate(() => window.App.ui.app.store.set({ tool: 'select', selection: [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }], note: null }));
  const button = page.locator('.tidy-button');
  await expect(button).toHaveText('Tidy 2 notes');
  const m = await button.evaluate((el) => {
    const r = document.createRange(); r.selectNodeContents(el);
    const t = r.getBoundingClientRect(); const b = el.getBoundingClientRect();
    return { left: t.left - b.left, right: b.right - t.right };
  });
  expect(Math.abs(m.left - m.right)).toBeLessThan(3);
});

test('dragging one of several chosen notes moves them all together, in one undo step', async ({ page }) => {
  await setSong(page, FOUR);
  await page.evaluate(() => window.App.ui.app.store.set({ tool: 'select', selection: [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }, { part: 'tune', index: 2 }], note: null }));
  const before = await parts(page);
  const undoBefore = await page.evaluate(() => window.App.ui.app.store.undoSize());
  void undoBefore;
  await drag(page, [4, 71], [6, 71]);
  const after = (await parts(page)).tune;
  expect(after.map((n) => n.row)).toEqual([2, 6, 10, 12]);
  expect(after.map((n) => n.note)).toEqual(before.tune.map((n) => n.note));
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await parts(page)).tune.map((n) => n.row)).toEqual([0, 4, 8, 12]);
  // A note that is not chosen is chosen alone by a click.
  await page.evaluate(() => window.App.ui.app.store.set({ selection: [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }], note: null }));
  const p = await point(page, 12, 67);
  await page.mouse.click(p.x, p.y);
  expect(await state(page, 'selection')).toEqual([]);
  expect(await state(page, 'note')).toEqual({ part: 'tune', index: 3 });
});
