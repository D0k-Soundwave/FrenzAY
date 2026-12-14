// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034. The ready-made beats in the sound palette on a desktop (boards desktop-162, 163, 165):
// the Beats tab with the beats of the song's palette and every style, search, Play, + Add and a double-click,
// a beat used by Use or dragged onto the Drums box, later box edits staying, the palette's options (suit the
// beat to the tempo, keep beats in set-ups, empty the palette after asking), the beats saved in the project,
// and the beat card on the Drums page. Review pictures go to capture-out/review/c545.
'use strict';
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const shots = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c545');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('sounds');
    const core = App.core;
    const lib = App.presets.library.sounds;
    const s = core.createSong({ rows: 64 });
    s.speed = 6;
    s.bpm = 125;
    s.key = { fifths: 0, mode: 'minor' };
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72]].map(([row, length, note]) => ({ row, length, note })),
      bass: [{ row: 0, length: 8, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
    };
    ['flute', 'violin'].forEach((id) => core.paletteAdd(s, { id, name: lib[id].name, kind: 'tone', sound: JSON.parse(JSON.stringify(lib[id].sound)) }));
    ['rock-2', 'four-on-the-floor', 'breakbeat-1', 'boom-bap'].forEach((id) => core.paletteBeatAdd(s, id));
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const card = (page) => page.locator('.write-host .sound-palette');
const drumHits = (page) => page.evaluate(() => (window.App.ui.app.store.state.song.patterns[0].parts.drums || []).map((h) => h.row + ':' + h.drum + ':' + (h.level || 2)).sort());
const beatIds = (page) => page.evaluate(() => window.App.core.paletteBeats(window.App.ui.app.store.state.song));
const undo = (page) => page.evaluate(() => window.App.ui.app.store.undo());
async function shot(page, name) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${name}.png`) }); }
async function openBeats(page) {
  await card(page).locator('.spal-switch[data-tab="beats"]').click();
  await expect(card(page).locator('.beats-panel')).toBeVisible();
}
const beatRow = (page, name) => card(page).locator('.beat-item', { has: page.locator('.beat-name', { hasText: new RegExp('^' + name + '$') }) });

test('the palette has a Sounds tab and a Beats tab with their counts, and the Beats tab shows the song\'s beats and every style', async ({ page }) => {
  await expect(card(page).locator('.spal-switch[data-tab="sounds"]')).toContainText('Sounds');
  await expect(card(page).locator('.spal-switch[data-tab="sounds"] .spal-switch-n')).toHaveText('2');
  await expect(card(page).locator('.spal-switch[data-tab="beats"] .spal-switch-n')).toHaveText('4');
  await expect(card(page).locator('.spal-item')).toHaveCount(2);
  await openBeats(page);
  const panel = card(page).locator('.beats-panel');
  await expect(panel.locator('.beats-hint')).toHaveText('Ready-made drum beats. They play at your song\'s tempo, 125 bpm. Drag one onto the Drums box, or choose Use.');
  await expect(panel.locator('.beats-find')).toHaveAttribute('placeholder', 'Find a beat, a style or a feel');
  await expect(panel.locator('.beats-in .beat-item')).toHaveCount(4);
  await expect(panel.locator('.beats-in .beat-item .beat-name')).toHaveText(['Rock 2', 'Four on the floor', 'Breakbeat 1', 'Boom bap']);
  const total = await page.evaluate(() => window.App.ui.beatModel.count());
  expect(total).toBeGreaterThanOrEqual(100);
  await expect(panel.locator('.beats-section').nth(1)).toHaveText('All beats by style ' + total);
  const heads = await panel.locator('.beats-group-head .beats-group-name').allTextContents();
  expect(heads.slice(0, 5)).toEqual(['Rock', 'Pop and dance', 'Funk and soul', 'Hip-hop', 'Breakbeat and jungle']);
  await expect(panel.locator('.beats-group[data-group="rock"] .beat-item')).toHaveCount(5);
  await expect(panel.locator('.beats-group[data-group="rock"] .beats-more')).toHaveText('and 9 more in Rock');
  await expect(beatRow(page, 'Rock 2').first().locator('.beat-toggle.in')).toBeVisible();
  await expect(beatRow(page, 'Rock 1').locator('.beat-toggle')).toHaveText('+ Add');
  await shot(page, 'desktop-162-beats-in-palette');
});

test('+ Add, the tick and a double-click put a beat in the palette or take it out, each one Undo step', async ({ page }) => {
  await openBeats(page);
  const rock1 = beatRow(page, 'Rock 1');
  await rock1.locator('.beat-toggle').click();
  expect(await beatIds(page)).toEqual(['rock-2', 'four-on-the-floor', 'breakbeat-1', 'boom-bap', 'rock-1']);
  await expect(card(page).locator('.spal-switch[data-tab="beats"] .spal-switch-n')).toHaveText('5');
  await undo(page);
  expect(await beatIds(page)).toEqual(['rock-2', 'four-on-the-floor', 'breakbeat-1', 'boom-bap']);
  await rock1.locator('.beat-pick').dblclick();
  expect(await beatIds(page)).toContain('rock-1');
  await card(page).locator('.beats-in .beat-item', { hasText: 'Rock 1' }).locator('.beat-pick').dblclick();
  expect(await beatIds(page)).not.toContain('rock-1');
  await card(page).locator('.beats-in .beat-item', { hasText: 'Boom bap' }).locator('.beat-toggle').click();
  expect(await beatIds(page)).not.toContain('boom-bap');
  await undo(page);
  expect(await beatIds(page)).toContain('boom-bap');
});

test('search finds a beat by its name, its style or a feel, and says so when nothing matches', async ({ page }) => {
  await openBeats(page);
  const panel = card(page).locator('.beats-panel');
  await panel.locator('.beats-find').fill('jazz');
  await expect(panel.locator('.beats-group')).toHaveCount(1);
  await expect(panel.locator('.beats-group-head')).toContainText('Jazz and swing');
  await panel.locator('.beats-find').fill('boom');
  await expect(panel.locator('.beats-groups .beat-item')).toHaveCount(1);
  await panel.locator('.beats-find').fill('fast');
  expect(await panel.locator('.beats-groups .beat-item').count()).toBeGreaterThan(3);
  await panel.locator('.beats-find').fill('zzzz');
  await expect(panel.locator('.beats-none')).toBeVisible();
  await panel.locator('.beats-find').fill('');
  await expect(panel.locator('.beats-none')).toBeHidden();
});

test('Play hears a beat, and Use fills the Drums box with it in one Undo step; a box changed afterwards stays changed', async ({ page }) => {
  await openBeats(page);
  await beatRow(page, 'Rock 1').first().locator('.beat-play').click();
  await expect(beatRow(page, 'Rock 1').first().locator('.beat-use')).toBeHidden();
  const before = await drumHits(page);
  await beatRow(page, 'Four on the floor').first().locator('.beat-pick').click();
  await beatRow(page, 'Four on the floor').first().locator('.beat-use').click();
  const after = await drumHits(page);
  expect(after).not.toEqual(before);
  const expected = await page.evaluate(() => window.App.ui.beatModel.hits(window.App.ui.beatModel.find('four-on-the-floor'), 64).map((h) => h.row + ':' + h.drum + ':' + (h.level || 2)).sort());
  expect(after).toEqual(expected);
  await expect(page.locator('.drum-beats .label')).toHaveText('Beats: Four on the floor');
  // a box edited afterwards stays
  const box = page.locator('.drum-box[data-drum="clap"][data-step="1"]').first();
  await box.click();
  const edited = await drumHits(page);
  expect(edited).toContain('1:clap:2');
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0 }));
  expect(await drumHits(page)).toContain('1:clap:2');
  await undo(page);
  await undo(page);
  expect(await drumHits(page)).toEqual(before);
});

test('a beat dragged onto the Drums box says what it will do, and replaces the hits when let go there; let go elsewhere, nothing changes', async ({ page }) => {
  await openBeats(page);
  const before = await drumHits(page);
  const pick = beatRow(page, 'Four on the floor').first().locator('.beat-pick');
  const grid = page.locator('.drum-rows').first();
  const g = await grid.boundingBox();
  const p = await pick.boundingBox();
  await page.mouse.move(p.x + 20, p.y + p.height / 2);
  await page.mouse.down();
  await page.mouse.move(p.x - 60, p.y + 6, { steps: 4 });
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2, { steps: 8 });
  const tip = page.locator('.spal-tip');
  await expect(tip).toBeVisible();
  await expect(tip.locator('.spal-tip-title')).toHaveText('Drop to use Four on the floor in the Drums box');
  await expect(tip.locator('.spal-tip-body')).toHaveText('It plays at the tempo of your song, 125 bpm, and replaces the hits in this block. Undo puts it back.');
  await shot(page, 'desktop-162-beats-drop-mid-drag');
  await page.mouse.up();
  expect(await drumHits(page)).not.toEqual(before);
  await expect(page.locator('.drum-beats .label')).toHaveText('Beats: Four on the floor');
  await undo(page);
  expect(await drumHits(page)).toEqual(before);
  // let go over the roll: nothing changes
  const roll = await page.locator('.roll-grid, .roll').first().boundingBox();
  await page.mouse.move(p.x + 20, p.y + p.height / 2);
  await page.mouse.down();
  await page.mouse.move(p.x - 60, p.y + 6, { steps: 4 });
  await page.mouse.move(roll.x + 200, roll.y + 40, { steps: 6 });
  await page.mouse.up();
  expect(await drumHits(page)).toEqual(before);
});

test('the options: suit the beat to the tempo is off until chosen, keep beats in set-ups is on; the beat then plays the version for the tempo and the Drums box says which and why', async ({ page }) => {
  await card(page).locator('.spal-options-button').click();
  const menu = page.locator('.spal-options-menu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('.spal-options-title')).toHaveText('Palette options');
  await expect(menu.locator('input[data-option="suit"]')).not.toBeChecked();
  await expect(menu.locator('input[data-option="keep"]')).toBeChecked();
  await expect(menu).toContainText('Off by default. When on, a beat picks the version that fits your tempo');
  await expect(menu.locator('.spal-empty-button')).toHaveText('Empty the palette...');
  await shot(page, 'desktop-163-beats-tempo-option');
  // off: a very fast song plays the beat as written
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.bpm = 200; return true; }));
  await openBeats(page);
  await beatRow(page, 'Rock 2').first().locator('.beat-pick').click();
  await beatRow(page, 'Rock 2').first().locator('.beat-use').click();
  await expect(page.locator('.drum-beats .label')).toHaveText('Beats: Rock 2');
  // on: the half-time version, said in the label and in the hover help
  await card(page).locator('.spal-options-button').click();
  await page.locator('.spal-options-menu input[data-option="suit"]').check();
  expect(await page.evaluate(() => window.App.core.paletteOption(window.App.ui.app.store.state.song, 'suit'))).toBe(true);
  await page.keyboard.press('Escape');
  await beatRow(page, 'Rock 2').first().locator('.beat-use').click();
  await expect(page.locator('.drum-beats .label')).toHaveText('Beats: Rock 2, half-time');
  await expect(page.locator('.drum-beats')).toHaveAttribute('title', /the tempo is very fast \(200 bpm\)/);
  const half = await drumHits(page);
  // a very slow song: busier
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.bpm = 70; return true; }));
  await beatRow(page, 'Rock 2').first().locator('.beat-use').click();
  await expect(page.locator('.drum-beats .label')).toHaveText('Beats: Rock 2, busier');
  expect((await drumHits(page)).length).toBeGreaterThan(half.length);
  // the song's own edits are never changed by the tempo: a box edit stays after the tempo moves
  await page.locator('.drum-box[data-drum="clap"][data-step="1"]').first().click();
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.bpm = 125; return true; }));
  expect(await drumHits(page)).toContain('1:clap:2');
});

test('Empty the palette asks first; Keep it changes nothing, Empty it takes out the sounds and beats, Undo puts them back', async ({ page }) => {
  await card(page).locator('.spal-options-button').click();
  await page.locator('.spal-empty-button').click();
  const dialog = page.getByRole('dialog', { name: 'Empty the palette?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep it' }).click();
  expect((await beatIds(page)).length).toBe(4);
  await card(page).locator('.spal-options-button').click();
  await page.locator('.spal-empty-button').click();
  await page.getByRole('dialog', { name: 'Empty the palette?' }).getByRole('button', { name: 'Empty it' }).click();
  expect(await beatIds(page)).toEqual([]);
  await expect(card(page).locator('.spal-switch[data-tab="sounds"] .spal-switch-n')).toHaveText('0');
  await undo(page);
  expect((await beatIds(page)).length).toBe(4);
  await expect(card(page).locator('.spal-switch[data-tab="sounds"] .spal-switch-n')).toHaveText('2');
});

test('the chosen beats are saved in the project with the palette and read back', async ({ page }) => {
  const back = await page.evaluate(() => {
    const core = window.App.core;
    const w = core.writeProject(window.App.ui.app.store.state.song);
    const r = core.readProject(w.text);
    return { ok: w.ok && r.ok, version: JSON.parse(w.text).version, beats: core.paletteBeats(r.song) };
  });
  expect(back).toEqual({ ok: true, version: 12, beats: ['rock-2', 'four-on-the-floor', 'breakbeat-1', 'boom-bap'] });
});

test('the Drums page shows the beat the grid holds, with Pick another beat and Clear the grid', async ({ page }) => {
  await page.evaluate(async () => {
    await window.App.load('beatLibrary');
    const store = window.App.ui.app.store;
    const hits = window.App.ui.beatModel.hits(window.App.ui.beatModel.find('rock-2'), 64);
    store.edit((s) => { s.patterns[0].parts.drums = hits; return true; });
  });
  await page.locator('.part-chip', { hasText: 'Drums' }).first().click();
  const bc = page.locator('.drum-beat-card');
  await expect(bc).toBeVisible();
  await expect(bc.locator('.drum-beat-label')).toHaveText('Beat');
  await expect(bc.locator('.drum-beat-name')).toHaveText('Rock 2');
  await expect(bc.locator('.drum-beat-note')).toHaveText('in your palette · plays at 125 bpm');
  await expect(bc.locator('.drum-beat-pick')).toHaveText('Pick another beat');
  await expect(bc.locator('.drum-beat-text').first()).toContainText('Suit the beat to the tempo is off (it is in the palette\'s Options).');
  await shot(page, 'desktop-165-drums-page');
  await bc.locator('.drum-beat-pick').click();
  await expect(card(page).locator('.beats-panel')).toBeVisible();
  await expect(card(page).locator('.beats-find')).toBeFocused();
  await bc.locator('.drum-beat-clear').click();
  expect(await drumHits(page)).toEqual([]);
  await expect(bc.locator('.drum-beat-name')).toHaveText('No beat yet');
  await undo(page);
  expect((await drumHits(page)).length).toBeGreaterThan(5);
});
