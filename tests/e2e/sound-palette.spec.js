// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034, EDT-027. The sound palette and a sound for every note, at the three sizes: the card at
// the right of Simple Write (boards desktop-147, tablet-123, phone-126), giving a group a sound by drag
// with the preview (149, 157, 158), by tap and by the right-click menu (151), the dot and tag and what is
// said of a note's sound (147, 154), and one Undo step. Review pictures go to capture-out/review/design.
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');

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
    s.key = { fifths: 0, mode: 'minor' };
    s.partSounds = { tune: { id: 'flute', name: lib.flute.name, sound: JSON.parse(JSON.stringify(lib.flute.sound)) } };
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72], [12, 4, 71], [16, 4, 76], [20, 4, 74]].map(([row, length, note]) => ({ row, length, note })),
      bass: [{ row: 0, length: 8, note: 45 }, { row: 8, length: 8, note: 41 }],
      chords: [57, 60, 64].map((note) => ({ row: 0, length: 16, note })),
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'kick' }, { row: 12, drum: 'snare' }]
    };
    ['flute', 'violin', 'tubularBell', 'pizzicatoStrings'].forEach((id) => core.paletteAdd(s, { id, name: lib[id].name, kind: 'tone', sound: JSON.parse(JSON.stringify(lib[id].sound)) }));
    const kit = core.kitOf(s);
    ['snare', 'rim'].forEach((d) => {
      const x = kit.drums.filter((k) => k.id === d)[0];
      if (x) core.paletteAdd(s, { id: 'drum:' + kit.id + ':' + d, name: x.name, kind: 'drum', drum: { role: x.role, frames: JSON.parse(JSON.stringify(x.frames)) } });
    });
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
});
test.beforeEach(async ({ page }) => { await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {}); });
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const store = (page, fn, arg) => page.evaluate(fn, arg);
const song = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song)));
const tuneNotes = (page) => page.evaluate(() => (window.App.ui.app.store.state.song.patterns[0].parts.tune || []).map((n) => n.sound || null));
async function shot(page, name) {
  const size = page.viewportSize();
  const tag = size.width >= 1300 ? 'desktop' : size.width >= 1000 ? 'tablet' : 'phone';
  await page.screenshot({ path: path.join(reviewDir(), `${name.replace('@', tag)}.png`) });
}
async function chooseTune(page, indexes) {
  await store(page, (ix) => {
    const picks = ix.map((index) => ({ part: 'tune', index }));
    window.App.ui.app.store.set({ part: 'tune', selection: picks.length > 1 ? picks : [], note: picks.length === 1 ? picks[0] : null });
  }, indexes);
}
const item = (page, name) => page.locator('.sound-palette .spal-item', { hasText: name }).first();

test('the palette card shows the song\'s sounds at the right, with Play, Add, Remove, Save and Load set-up', async ({ page }) => {
  const card = page.locator('.write-host .sound-palette');
  await expect(card).toBeVisible();
  await expect(card.locator('.spal-title')).toHaveText('Sound palette');
  await expect(card.locator('.spal-count')).toHaveText('6 sounds');
  await expect(card.locator('.spal-item')).toHaveCount(6);
  await expect(item(page, 'Flute').locator('.spal-usual')).toHaveText('usual for Tune');
  await expect(card.locator('.spal-play').first()).toBeVisible();
  for (const name of ['Add a sound', 'Remove', 'Save set-up', 'Load set-up']) await expect(card.getByRole('button', { name })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Remove' })).toBeDisabled();
  await shot(page, '@-147-simple-write-palette');
});

test('a note chosen, then a sound tapped: the note has its own sound, with the dot and tag, in one Undo step', async ({ page }) => {
  await chooseTune(page, [1]);
  await expect(page.locator('.note-panel .note-sound-line')).toContainText('Pick a sound from the palette to change it.');
  await item(page, 'Tubular bell').locator('.spal-pick').click();
  expect(await tuneNotes(page)).toEqual([null, 'tubularBell', null, null, null, null]);
  const note = page.locator('.roll-note[data-part="tune"][data-index="1"]');
  await expect(note).toHaveClass(/own-sound/);
  await expect(note.locator('.roll-note-own')).toBeVisible();
  await expect(note.locator('.roll-note-tag')).toHaveText('Tubular bell');
  await expect(note).toHaveAttribute('data-help-tip', /Sound: Tubular bell \(this note only; Tune plays Flute\)/);
  await expect(page.locator('.note-panel .note-sound-line')).toContainText('Only this note. Tune plays Flute.');
  await expect(page.locator('.note-panel .note-sound').first()).toContainText('Tubular bell');
  await shot(page, '@-147-note-own-sound');
  // the part keeps its usual sound
  expect((await song(page)).partSounds.tune.id).toBe('flute');
  await store(page, () => window.App.ui.app.store.undo());
  expect(await tuneNotes(page)).toEqual([null, null, null, null, null, null]);
  await expect(note).not.toHaveClass(/own-sound/);
});

test('Use the part\'s sound takes a note\'s own sound off', async ({ page }) => {
  await chooseTune(page, [2]);
  await item(page, 'Violin').locator('.spal-pick').click();
  expect((await tuneNotes(page))[2]).toBe('violin');
  await page.locator('.note-panel .note-sound-use').click();
  expect((await tuneNotes(page))[2]).toBe(null);
});

test('a sound dragged from the palette onto a chosen group previews, and letting go on the group gives it', async ({ page }) => {
  await chooseTune(page, [0, 1, 2, 3]);
  await expect(page.locator('.note-panel .note-multi-sound')).toBeVisible();
  await expect(page.locator('.note-panel .note-multi-sound')).toContainText('4 notes chosen');
  await expect(page.locator('.note-panel .note-multi-sound')).toContainText('All 4 play Flute. Drop a sound on them to change it.');
  const from = await item(page, 'Violin').locator('.spal-pick').boundingBox();
  const on = await page.locator('.roll-note[data-part="tune"][data-index="1"]').boundingBox();
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x - 40, from.y + 10, { steps: 4 });
  await page.mouse.move(on.x + on.width / 2, on.y + on.height / 2, { steps: 8 });
  // held over the group: the words, the cue and the group marked
  await expect(page.locator('.spal-tip')).toBeVisible();
  await expect(page.locator('.spal-tip-title')).toHaveText('Drop to give these 4 notes the Violin sound');
  await expect(page.locator('.spal-tip-hearing')).toHaveText('Hearing: Violin');
  await expect(page.locator('.roll-note.sound-drop')).toHaveCount(4);
  await expect(page.locator('.roll-sound-group')).toBeVisible();
  expect(await tuneNotes(page)).toEqual([null, null, null, null, null, null]);
  await shot(page, '@-157-preview-sound-onto-group');
  await page.mouse.up();
  expect(await tuneNotes(page)).toEqual(['violin', 'violin', 'violin', 'violin', null, null]);
  await expect(page.locator('.spal-tip')).toBeHidden();
  await store(page, () => window.App.ui.app.store.undo());
  expect(await tuneNotes(page)).toEqual([null, null, null, null, null, null]);
});

test('letting go anywhere else changes nothing, and so does Escape', async ({ page }) => {
  await chooseTune(page, [0, 1]);
  const from = await item(page, 'Violin').locator('.spal-pick').boundingBox();
  const empty = await page.locator('.roll-note[data-part="tune"][data-index="5"]').boundingBox();
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(empty.x + empty.width + 60, empty.y + 200, { steps: 8 });
  await page.mouse.up();
  expect(await tuneNotes(page)).toEqual([null, null, null, null, null, null]);
  const on = await page.locator('.roll-note[data-part="tune"][data-index="0"]').boundingBox();
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(on.x + on.width / 2, on.y + on.height / 2, { steps: 8 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await tuneNotes(page)).toEqual([null, null, null, null, null, null]);
});

test('a chosen group dragged onto a sound in the palette gives it, and the notes stay where they were', async ({ page }) => {
  await chooseTune(page, [0, 1, 2]);
  const before = await song(page);
  const grab = await page.locator('.roll-note[data-part="tune"][data-index="1"]').boundingBox();
  const to = await item(page, 'Pizzicato strings').boundingBox();
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
  await page.mouse.down();
  await page.mouse.move(grab.x + 30, grab.y + 30, { steps: 3 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await expect(item(page, 'Pizzicato strings')).toHaveClass(/drop-hot/);
  await expect(page.locator('.spal-tip-title')).toHaveText('Drop to give these 3 notes the Pizzicato strings sound');
  await shot(page, '@-158-preview-group-onto-sound');
  await page.mouse.up();
  const after = await song(page);
  expect(after.patterns[0].parts.tune.map((n) => [n.row, n.note, n.sound || null])).toEqual(before.patterns[0].parts.tune.map((n, i) => [n.row, n.note, i < 3 ? 'pizzicatoStrings' : null]));
});

test('right-click a note: Sound, with the palette sub-list, Use the part\'s sound and Choose another sound', async ({ page }) => {
  const note = page.locator('.roll-note[data-part="tune"][data-index="1"]');
  await note.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Sound', exact: true }).click();
  const list = page.getByRole('menu');
  await expect(list.getByRole('menuitemradio')).toHaveText(['Flute usual for Tune', 'Violin', 'Tubular bell', 'Pizzicato strings']);
  await expect(list.getByRole('menuitemradio', { name: 'Flute usual for Tune' })).toHaveAttribute('aria-checked', 'true');
  await expect(list.getByRole('menuitemradio', { name: 'Violin' })).toBeVisible();
  await expect(list.getByRole('menuitem', { name: 'Use Tune\'s sound' })).toBeVisible();
  await expect(list.getByRole('menuitem', { name: 'Choose another sound...' })).toBeVisible();
  await shot(page, '@-151-right-click-sound');
  await list.getByRole('menuitemradio', { name: 'Violin' }).click();
  expect((await tuneNotes(page))[1]).toBe('violin');
});

test('a drum hit can have a drum of its own; the kit keeps its own, and the hit shows a dot', async ({ page }) => {
  const hit = await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const palette = window.App.core.paletteOf(store.state.song).filter((e) => e.kind === 'drum');
    return palette.map((e) => e.id);
  });
  expect(hit.length).toBeGreaterThan(0);
  const given = await page.evaluate((id) => {
    const store = window.App.ui.app.store;
    return window.App.ui.soundPaletteModel.give(store, 0, [{ part: 'drums', index: 1 }], id).changed;
  }, hit[0]);
  expect(given).toBe(1);
  const box = page.locator('.drum-box.own-sound');
  await expect(box).toHaveCount(1);
  await expect(box.locator('.roll-note-own')).toBeVisible();
  await shot(page, '@-154-drum-hit-own-sound');
});
