// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-027, EDT-021, UIX-023, UIX-024. The Pro Sound stage's Lanes view, the Moves list with its editor and
// the inspector's card for a move effect (boards desktop-50 to 53, tablet-31 to 33; sound-lanes.md 7 to 9):
// six rows with text, Hold, Keep and handles; a text box that keeps its focus while each valid text is heard
// and an invalid one keeps the last good lane; Table and Lanes as two views of one sound, Table shown disabled
// with its reason where the sound writes buzz shapes; no Speed for a lane sound; the Moves list, a move edited
// in place of the sound and one step of undo for each change. Review pictures go to capture-out/review/lanes/.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

const REVIEW = path.join(__dirname, '..', '..', 'capture-out', 'review', 'lanes');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const studio = (page) => page.locator('section.studio');
// An instrument of the song as the editors hold it (the song holds it stored, FMT-032).
const sound = (page, i = 0) => page.evaluate((n) => JSON.parse(JSON.stringify(window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[n]))), i);
const moves = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song.moves || [])));
const row = (page, lane) => studio(page).locator('.sl-row[data-lane="' + lane + '"]');
const text = (page, lane) => row(page, lane).locator('.sl-text');

// A song with a lane sound that must stay lanes (it writes buzz shapes), a table sound, and one move.
async function open(page, o = {}) {
  await page.evaluate(async (opt) => {
    await window.App.load('instrument');
    const App = window.App;
    const song = App.core.createSong({ rows: 32 });
    const chips = App.presets.instrumentChips;
    const lane = (steps, loop) => (loop === undefined ? { steps, hold: true } : { steps, loop });
    song.samples = [
      { name: 'Buzz bass', lanes: {
        volume: lane([{ volume: 15 }, { volume: 13, slide: -1 }, { volume: 12 }, { volume: 10, slide: 1 }, { volume: 11 }], 2),
        switches: lane([{ tone: true, noise: true, buzz: true }, { tone: true, buzz: true }, { tone: true, buzz: true }]),
        pitch: lane([0, 0, 2, 4, 2, 0, -2, -4, -2, 0], 2),
        noise: lane([5, 2, 0, 1], 2),
        buzz: lane([0, 2, 2, 2, -2, -2, -2], 1),
        shape: lane([10, null, null, null, null, null, 14, null, null, null, null, null], 0)
      } },
      chips.make('pluck'),
      { name: 'Small', lanes: { volume: lane([{ volume: 15 }, { volume: 8 }], 0) } }
    ]; window.App.core.storeInstruments(song);
    song.samples[1].name = 'Lead square';
    song.moves = [{ name: 'Wobble', steps: [0, 1, 2, 1, 0, -1, -2, -1], loop: 0 }, { name: 'Dive', steps: [0, -1, -2, -4], hold: true }];
    song.patterns[0].channels['1B'][0] = { note: 60, sample: 0 };
    if (opt.effect) song.patterns[0].channels['1B'][4] = { note: 62, sample: 0, effects: [{ type: 'buzzMove', frames: 2, move: 1 }] };
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ view: 'pro', instrument: opt.instrument || 0, stage: 'write', move: null });
  }, o);
  if (!o.stay) {
    await page.locator('.stage-tab[data-stage="sound"]').click();
    await expect(studio(page)).toBeVisible();
  }
}

async function picture(page, testInfo, name) {
  fs.mkdirSync(REVIEW, { recursive: true });
  // As the boards show: the bottom dock closed, so the Buzz shape row, the Frame ruler and the syntax line are in the picture.
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' } }));
  await page.waitForTimeout(150);
  const size = page.viewportSize();
  await page.screenshot({ path: path.join(REVIEW, name + '-' + testInfo.project.name + '-' + size.width + 'x' + size.height + '.png') });
}

test('a lane sound opens in the Lanes view: six rows, each lane as text, the loop counted from 1 as the boards print it', async ({ page }, testInfo) => {
  await open(page);
  await expect(studio(page).locator('.sl-row')).toHaveCount(6);
  await expect(text(page, 'volume')).toHaveValue('15 13- / 12 10+ 11');
  await expect(text(page, 'switches')).toHaveValue('tnb tb tb');
  await expect(text(page, 'pitch')).toHaveValue('0 0 / 2 4 2 0 -2 -4 -2 0');
  await expect(text(page, 'noise')).toHaveValue('5 2 / 0 1');
  await expect(text(page, 'buzz')).toHaveValue('0 / 2 2 2 -2 -2 -2');
  await expect(text(page, 'shape')).toHaveValue('/ 10 - - - - - 14 - - - - -');
  await expect(row(page, 'volume').locator('.sl-count')).toHaveText('5 steps · loop 3');
  await expect(row(page, 'switches').locator('.sl-count')).toHaveText('3 steps · held');
  await expect(studio(page).locator('.studio-summary')).toHaveText('Repeats every 24 frames after 2');
  await expect(studio(page).locator('.studio-forms [data-form="lanes"]')).toHaveAttribute('aria-checked', 'true');
  await picture(page, testInfo, 'lanes');
});

test('typing a valid lane is heard at once, keeps the cursor in the box and is one step of undo each; a bad one keeps the last good lane', async ({ page }) => {
  await open(page);
  const box = text(page, 'noise');
  await box.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' 3');
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('5 2 / 0 1 3');
  expect((await sound(page)).lanes.noise).toEqual({ steps: [5, 2, 0, 1, 3], loop: 2 });
  // a value out of range: the box says why and the lane stays
  await page.keyboard.type('0');
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect(row(page, 'noise').locator('.sl-alert')).toHaveText('30 is outside -16 to 15 · the last good lane plays');
  expect((await sound(page)).lanes.noise.steps).toEqual([5, 2, 0, 1, 3]);
  await page.keyboard.press('Backspace');
  await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  // undo takes back the typed steps one at a time
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sound(page)).lanes.noise.steps).toEqual([5, 2, 0, 1]);
});

test('Hold drops the loop and gives it back at the last step; Keep is on Pitch, Noise and Buzz only; the loop moves with the keys', async ({ page }) => {
  await open(page);
  expect(await studio(page).locator('.sl-row[data-lane="volume"] .sl-switch').count()).toBe(1);
  expect(await studio(page).locator('.sl-row[data-lane="pitch"] .sl-switch').count()).toBe(2);
  await row(page, 'pitch').getByRole('switch', { name: 'Hold' }).click();
  expect((await sound(page)).lanes.pitch.hold).toBe(true);
  await expect(text(page, 'pitch')).toHaveValue('0 0 2 4 2 0 -2 -4 -2 0');
  await row(page, 'pitch').getByRole('switch', { name: 'Hold' }).click();
  expect((await sound(page)).lanes.pitch.loop).toBe(9);
  await row(page, 'pitch').getByRole('switch', { name: 'Keep' }).click();
  expect((await sound(page)).lanes.pitch.keep).toBe(true);
  await row(page, 'pitch').locator('[data-handle="loop"]').focus();
  await page.keyboard.press('ArrowLeft');
  expect((await sound(page)).lanes.pitch.loop).toBe(8);
  await row(page, 'pitch').locator('[data-handle="length"]').focus();
  await page.keyboard.press('ArrowRight');
  expect((await sound(page)).lanes.pitch.steps.length).toBe(11);
});

test('drawing on a strip changes steps as one stroke of undo', async ({ page }) => {
  await open(page);
  const strip = row(page, 'volume').locator('.sl-svg');
  const box = await strip.boundingBox();
  const before = (await sound(page)).lanes.volume.steps.map((s) => s.volume);
  const cell = box.width / 48;
  await page.mouse.move(box.x + cell * 0.5, box.y + 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + cell * 1.5, box.y + 0.2, { steps: 3 });
  await page.mouse.move(box.x + cell * 2.5, box.y + 0.2, { steps: 3 });
  await page.mouse.up();
  const after = (await sound(page)).lanes.volume.steps.map((s) => s.volume);
  expect(after.slice(0, 3)).toEqual([15, 15, 15]);
  expect(after.slice(3)).toEqual(before.slice(3));
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sound(page)).lanes.volume.steps.map((s) => s.volume)).toEqual(before);
});

test('Table and Lanes: Table is shown disabled with its reason for a sound that writes buzz shapes; both views edit one sound', async ({ page }, testInfo) => {
  await open(page);
  const table = studio(page).locator('.studio-forms [data-form="table"]');
  await expect(table).toHaveAttribute('aria-disabled', 'true');
  await expect(table).toHaveAttribute('data-help-tip', 'Table cannot hold this sound: it writes buzz shapes or restarts, or repeats after more than 64 frames.');
  await table.click({ force: true });
  await expect(studio(page).locator('.sl-row')).toHaveCount(6);
  // a lane sound that fits a table is stored as one and can be seen either way
  await page.evaluate(() => window.App.ui.app.store.set({ instrument: 2 }));
  expect(await studio(page).locator('.studio-forms [data-form="table"]').getAttribute('aria-disabled')).toBe('false');
  await studio(page).locator('.studio-forms [data-form="table"]').click();
  await expect(studio(page).locator('.lane-svg').first()).toBeVisible();
  await expect(studio(page).locator('.studio-table-summary')).toContainText('As a table');
  await picture(page, testInfo, 'table-of-lanes');
  await studio(page).locator('.studio-forms [data-form="lanes"]').click();
  await expect(text(page, 'volume')).toHaveValue('/ 15 8');
});

test('a lane sound has no Speed; a table sound keeps it; a table sound edited as lanes keeps its frames', async ({ page }) => {
  await open(page);
  await expect(studio(page).getByText('Speed', { exact: true })).toHaveCount(0);
  await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
  await expect(studio(page).getByText('Speed', { exact: true })).toHaveCount(1);
  const frames = (await sound(page, 1)).frames.map((f) => f.volume);
  await studio(page).locator('.studio-forms [data-form="lanes"]').click();
  await expect(studio(page).locator('.sl-row')).toHaveCount(6);
  const lane = text(page, 'volume');
  const value = await lane.inputValue();
  expect(value.split(/\s+/).filter((x) => /^\d+[+-]?$/.test(x)).length).toBe(frames.length);
  // changing one step in Lanes writes a sound that plays the same frames but that one
  await lane.fill(value.replace(/\b\d+\b/, '7'));
  const smp = await sound(page, 1);
  const length = await page.evaluate(() => {
    const x = window.App.core.instrumentForm.editable(window.App.ui.app.store.state.song.samples[1]);
    return window.App.core.isLaneSound(x) ? window.App.core.lanesToTable(x.lanes).frames.length : x.frames.length;
  });
  expect(smp.name).toBe('Lead square');
  expect(length).toBe(frames.length);
});

test('the Moves list: add one, choose it, edit it in place of the sound by text and by its listening settings', async ({ page }, testInfo) => {
  await open(page);
  // The project panel opened, as it starts folded to its rail on a screen under 1440 wide (src/ui/layout.js).
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked' } }));
  const list = page.locator('.moves-list .list-item');
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText('Wobble');
  await list.nth(1).click();
  await expect(studio(page).locator('.studio-name')).toHaveText('Move 02 · Dive');
  await expect(studio(page).locator('.sl-move')).toBeVisible();
  const box = studio(page).locator('.sl-move .sl-text');
  await expect(box).toHaveValue('0 -1 -2 -4');
  await box.fill('0 -1 / -2 -4 -2');
  expect((await moves(page))[1]).toEqual({ name: 'Dive', steps: [0, -1, -2, -4, -2], loop: 2 });
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await moves(page))[1].hold).toBe(true);
  // listening settings are never stored
  await studio(page).locator('[data-hear="buzz"]').click();
  await studio(page).locator('[data-every="more"]').click();
  await expect(studio(page).locator('.studio-every-value')).toHaveText('3 frames');
  expect(JSON.stringify(await moves(page))).not.toContain('every');
  // add a move; it is chosen
  await page.locator('.section-head', { hasText: 'Moves' }).locator('button[data-help="project.add"]').click();
  await expect(list).toHaveCount(3);
  await expect(studio(page).locator('.studio-name')).toContainText('Move 03');
  // choosing an instrument goes back to the sound
  await page.locator('.list-item[data-help="project.instrument.item"]').first().click();
  await expect(studio(page).locator('.sl-move')).toHaveCount(0);
  await list.first().click();
  await picture(page, testInfo, 'moves');
});

test('a move effect in the grid: shown in the move colour, with its card in the inspector and Edit move', async ({ page }, testInfo) => {
  await open(page, { effect: true, stay: true });
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'write', position: 0, row: 4, channel: 1, field: 'effect' }));
  const card = page.locator('.fx-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Effect · Buzz move');
  await expect(card).toContainText('8 steps · loop 1');
  await expect(page.locator('.f-effect.move').first()).toBeVisible();
  await picture(page, testInfo, 'pattern-move');
  await card.locator('[data-edit-move]').click();
  await expect(studio(page).locator('.studio-name')).toHaveText('Move 01 · Wobble');
});

test('the chip switch moves the Moves list as it moves slide steps', async ({ page }) => {
  await open(page, { stay: true });
  const out = await page.evaluate(async () => {
    await window.App.load('convert');
    const song = window.App.ui.app.store.state.song;
    const r = window.App.conversion.switchChip(song, { clock: 1750000 });
    return r.song.moves[0].steps;
  });
  expect(out).toEqual([0, 1, 2, 1, 0, -1, -2, -1]);
});

test('review pictures at the tablet board size', async ({ page }, testInfo) => {
  await open(page);
  for (const [w, h] of [[1024, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    await expect(studio(page).locator('.sl-row')).toHaveCount(6);
    await picture(page, testInfo, 'lanes');
  }
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => { const st = window.App.ui.app.store; st.set({ move: 0, moveFor: st.state.instrument }); });
  await expect(studio(page).locator('.sl-move')).toBeVisible();
  // the board tablet-33 shows the project panel docked at the side
  await page.locator('.project-toggle').click();
  await expect(page.locator('.project')).toBeVisible();
  await picture(page, testInfo, 'moves-docked');
});
