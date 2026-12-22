// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, BGN-002, BGN-003, BGN-005, VCH-007, VCH-009, NFR-007. Simple
// view slice 3 (docs/design/simple-build-plan.md, boards desktop-19 and
// desktop-27): the piano roll for the current block, parts by name and
// colour, Snap, the Selected note panel, scale lock and the Key chooser,
// block title, rename and New block, and the room map fed by the planner.
// Simple is the default view for a new user from this slice on.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const identity = require('../helpers/identity.js');
const proWords = require('../helpers/pro-words.js');
const { loudest } = require('../helpers/loudest.js');
const { reach, putAway } = require('../helpers/toolbar-choice.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const app = (page) => page.getByRole('application', { name: identity.name });
const rollGrid = (page) => page.getByRole('group', { name: 'Piano roll' });
const panel = (page) => page.getByRole('complementary', { name: 'Selected note' });
const notes = (page) => page.locator('.roll-note');
const store = (page, fn, arg) => page.evaluate(fn, arg);
const parts = (page) => store(page, () => {
  const s = window.App.ui.app.store;
  return s.state.song.patterns[s.patternIndex()].parts || {};
});

async function setSong(page, build) {
  await page.evaluate(build);
  await expect(rollGrid(page)).toBeVisible();
}

// The middle of the box for a step and a note on the roll.
async function point(page, row, note) {
  const box = await rollGrid(page).boundingBox();
  const steps = Number(await rollGrid(page).getAttribute('data-steps'));
  const key = page.locator(`.roll-key[data-note="${note}"]`);
  await key.scrollIntoViewIfNeeded();
  const k = await key.boundingBox();
  const box2 = await rollGrid(page).boundingBox();
  return { x: box2.x + (row + 0.5) * (box.width / steps), y: k.y + k.height / 2 };
}
async function clickAt(page, row, note) {
  const p = await point(page, row, note);
  await page.mouse.click(p.x, p.y);
}

const twoBars = () => {
  const song = window.App.core.createSong({ rows: 32 });
  window.App.ui.app.store.setSong(song);
};

test('a new user starts in Simple view at the Start screen, then on Write with the roll for the current block', async ({ page }) => {
  await expect(app(page)).toHaveAttribute('data-view', 'simple');
  // Simple view begins at the Start screen (slice 8); the Empty style leads to Write.
  await expect(page.locator('section.start-stage')).toBeVisible();
  await page.locator('.style-card[data-style="empty"]').click();
  await page.locator('.start-empty-button').click(); // Empty has Start empty only (ten starters, D0k, 11 December 2026); was More styles and a double click
  await expect(page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'Write' })).toHaveAttribute('aria-current', 'page');
  await expect(rollGrid(page)).toBeVisible();
  await expect(page.locator('.simple-soon')).toBeHidden();
  await expect(page.locator('.block-title')).toHaveText('Verse 1');
  await expect(page.locator('.block-bars')).toHaveText('4 bars');
  await expect(page.locator('.part-chip .chip-name')).toHaveText(['Tune', 'Chords', 'Bass', 'Drums']);
  // Snap is the shared choice of every view (interaction.md 1.12): Step, Beat, Bar, Off. On the bar, or in its More
  // where the bar has no room for it (layout.md 3.1).
  const snap = (await reach(page, '[data-ia-snap]')).getByRole('combobox', { name: 'Snap' });
  await expect(snap).toBeVisible();
  expect(await snap.locator('option').allTextContents()).toEqual(['Step', 'Beat', 'Bar', 'Off']);
  await putAway(page);
  await expect(page.getByRole('button', { name: 'New block' })).toBeVisible();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator('.room-legend')).toContainText('Room by a trick');
  // The Pro words never reach the Write stage (simple-mode.md 3).
  const text = await page.locator('.write').innerText();
  expect(proWords.found(text)).toEqual([]);
  expect(text).not.toMatch(/\[[a-z]+\.[a-z.-]+\]/);
});

test('a click adds a note of the part being edited, sounds it, selects it; Undo takes it back', async ({ page }) => {
  await setSong(page, twoBars);
  await clickAt(page, 4, 69);
  await expect(notes(page)).toHaveCount(1);
  // Clearly heard: silence measures under 0.005 (transport.spec.js); the
  // Tune's default, the Steady lead, starts at level 12 of 15.
  expect(await loudest(page, 300)).toBeGreaterThan(0.02);
  const p = await parts(page);
  expect(p.tune).toEqual([{ row: 4, length: 4, note: 69 }]);
  await expect(notes(page).first()).toHaveAttribute('aria-label', 'A4 · Tune');
  await expect(panel(page).locator('.note-name')).toHaveText('A4');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await expect(notes(page)).toHaveCount(0);
});

test('a note is moved by dragging it, lengthened by its end, and deleted with the Delete key', async ({ page }) => {
  await setSong(page, twoBars);
  await clickAt(page, 0, 69);
  // Lengthen: drag the end from step 3 to step 7.
  const box = await notes(page).first().boundingBox();
  const end = await point(page, 7, 69);
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.up();
  expect((await parts(page)).tune).toEqual([{ row: 0, length: 8, note: 69 }]);
  // Move: drag the middle two steps on and up to C5.
  const from = await point(page, 2, 69);
  const to = await point(page, 4, 72);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  expect((await parts(page)).tune).toEqual([{ row: 2, length: 8, note: 72 }]);
  // One undo step for each gesture.
  expect(await store(page, () => window.App.ui.app.store.history().undo)).toBe(3);
  await page.keyboard.press('Delete');
  expect((await parts(page)).tune).toEqual([]);
});

test('Snap Beat lines new notes up with each beat', async ({ page }) => {
  await setSong(page, twoBars);
  await (await reach(page, '[data-ia-snap]')).getByRole('combobox', { name: 'Snap' }).selectOption('beat');
  await putAway(page);
  await clickAt(page, 6, 69);
  expect((await parts(page)).tune[0].row).toBe(4);
});

test('parts are shown by name and colour; a hidden part is not drawn but still plays', async ({ page }) => {
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }], bass: [{ row: 0, length: 8, note: 45 }] };
    window.App.ui.app.store.setSong(song);
  });
  await expect(notes(page)).toHaveCount(2);
  const colours = await page.evaluate(() => Array.from(document.querySelectorAll('.roll-note')).map((n) => getComputedStyle(n).backgroundColor));
  expect(colours[0]).not.toBe(colours[1]);
  // Each part's eye hides or shows it (its chip picks the part being written).
  const bass = page.getByRole('button', { name: 'Show Bass', exact: true });
  await bass.click();
  await expect(bass).toHaveAttribute('aria-pressed', 'false');
  await expect(notes(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Play (Space)' }).click();
  expect(await loudest(page, 300)).toBeGreaterThan(0.02);
  await page.getByRole('button', { name: 'Stop' }).click();
  await bass.click();
  await expect(notes(page)).toHaveCount(2);
});

test('the Selected note panel: part, sound, length, loudness and movement', async ({ page }) => {
  await setSong(page, twoBars);
  await clickAt(page, 0, 69);
  await expect(panel(page).locator('.note-sound')).toHaveText('Steady lead');
  await panel(page).getByRole('button', { name: 'Longer' }).click();
  expect((await parts(page)).tune[0].length).toBe(5);
  await panel(page).getByRole('button', { name: 'Shorter' }).click();
  await panel(page).getByRole('button', { name: 'Shorter' }).click();
  expect((await parts(page)).tune[0].length).toBe(3);
  await expect(panel(page).locator('.note-length')).toHaveText('3 steps');
  await panel(page).getByRole('slider', { name: 'Loudness' }).fill('9');
  expect((await parts(page)).tune[0].loudness).toBe(9);
  await expect(panel(page).locator('.loudness-value')).toHaveText('9 of 15');
  for (const [name, key] of [['Vibrato', 'vibrato'], ['Slide in', 'slideIn'], ['Fade out', 'fadeOut'], ['Echo', 'echo']]) {
    const b = panel(page).getByRole('button', { name });
    await b.click();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
    expect((await parts(page)).tune[0].moves[key]).toBe(true);
  }
  // A different part: the note moves to it, keeping its place.
  await panel(page).getByRole('combobox', { name: 'Part' }).selectOption('bass');
  const p = await parts(page);
  expect(p.tune).toEqual([]);
  expect(p.bass.length).toBe(1);
  expect(p.bass[0].row).toBe(0);
  await expect(panel(page).locator('.note-sound')).toHaveText('Quick fading bass');
  await expect(page.locator('.part-chip.editing')).toHaveText(/Bass/);
});

test('scale lock and the Key chooser, with Happy and Sad', async ({ page }) => {
  await setSong(page, twoBars);
  await page.locator('.simple-key').click();
  const chooser = page.getByRole('dialog', { name: 'Key' });
  await expect(chooser).toBeVisible();
  // Each key by its full name, never a lone letter (the label test).
  await chooser.getByRole('button', { name: 'A major', exact: true }).click();
  await chooser.getByRole('radio', { name: 'Sad' }).click();
  await expect(page.locator('.simple-key .readout-value')).toHaveText('A minor · Sad');
  // Happy keeps the home note.
  await chooser.getByRole('radio', { name: 'Happy' }).click();
  await expect(page.locator('.simple-key .readout-value')).toHaveText('A major · Happy');
  await chooser.getByRole('radio', { name: 'Sad' }).click();
  const lock = chooser.getByRole('button', { name: 'Scale lock' });
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(chooser).toBeHidden();
  // Only the notes of A minor are rows of the roll.
  const keys = await page.locator('.roll-key').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-note'))));
  const minor = new Set([9, 11, 0, 2, 4, 5, 7]);
  expect(keys.every((n) => minor.has(n % 12))).toBe(true);
  await expect(page.locator('.roll-key[data-note="69"]')).toHaveClass(/home/);
  expect(await store(page, () => window.App.ui.app.store.state.song.scaleLock)).toBe(true);
});

test('the block title, rename and New block', async ({ page }) => {
  await setSong(page, twoBars);
  await page.locator('.block-title').click();
  const field = page.getByRole('textbox', { name: 'Block name' });
  await field.fill('Verse 1');
  await field.press('Enter');
  await expect(page.locator('.block-title')).toHaveText('Verse 1');
  await expect(page.locator('.simple-where .readout-value')).toHaveText('Verse 1 · bar 1');
  await page.getByRole('button', { name: 'New block' }).click();
  await expect(page.locator('.block-title')).toHaveText('Block 2');
  await expect(page.locator('.block-bars')).toHaveText('2 bars');
  const s = await store(page, () => { const st = window.App.ui.app.store; return { positions: st.state.song.positions, position: st.state.position }; });
  expect(s).toEqual({ positions: [0, 1], position: 1 });
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await expect(page.locator('.block-title')).toHaveText('Verse 1');
});

test('the room map: hatched places take no note in Simple view and offer the planner\'s suggestion', async ({ page }) => {
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 2;
    const drums = [];
    for (let row = 0; row < 16; row++) if (row < 10 || row > 11) drums.push({ row, drum: 'kick' });
    song.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }], drums };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ part: 'chords', noteLength: 1 });
  });
  await expect(page.locator('.part-chip.editing')).toHaveText(/Chords/);
  await expect(page.locator('.room-legend')).toContainText('Room for Chords');
  await expect(page.locator('.room-mark.none').first()).toBeVisible();
  await expect(page.locator('.room-mark.none[data-row="10"]')).toHaveCount(0);
  await clickAt(page, 8, 60);
  expect((await parts(page)).chords || []).toEqual([]);
  const why = page.getByRole('dialog', { name: /No room for Chords/ });
  await expect(why).toBeVisible();
  await why.getByRole('button', { name: 'Start 2 steps later' }).click();
  expect((await parts(page)).chords).toEqual([{ row: 10, length: 1, note: 60 }]);
  await expect(why).toBeHidden();
  // The Tune and the Bass always have room.
  await page.evaluate(() => window.App.ui.app.store.set({ part: 'tune' }));
  await expect(page.locator('.room-mark.none')).toHaveCount(0);
});

test('a dotted place says how the note fits', async ({ page }) => {
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = {
      chords: [{ row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      bass: [{ row: 0, length: 16, note: 45 }],
      drums: [{ row: 2, drum: 'kick' }, { row: 6, drum: 'snare' }],
    };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ part: 'chords' });
  });
  await expect(page.locator('.room-mark.trick').first()).toBeVisible();
  await notes(page).nth(1).click();
  const fits = page.locator('.how-it-fits');
  await expect(fits).toBeVisible();
  await expect(fits).toContainText('2 drum hits');
  await expect(fits).toContainText('A');
});

test('Thicken when there is room: the room map shows where a note of the marked part gets its second layer', async ({ page }) => {
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = {
      chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      bass: [{ row: 0, length: 12, note: 45 }],
    };
    const own = window.App.core.partSoundOf(song, 'tune');
    song.partSounds = { tune: { id: own.id, name: own.name, sound: own.sound, thicken: true } };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ part: 'tune' });
  });
  await expect(page.locator('.room-mark.thick[data-row="14"]').first()).toBeVisible();
  await expect(page.locator('.room-mark.thick[data-row="0"]')).toHaveCount(0);
  const key = page.locator('.room-legend .room-key', { hasText: 'Room to thicken' });
  await expect(key).toBeVisible();
  // A part not marked: no such places, and no such key.
  await store(page, () => window.App.ui.app.store.set({ part: 'bass' }));
  await expect(page.locator('.room-mark.thick')).toHaveCount(0);
  await expect(key).toBeHidden();
});

test('the View chosen is remembered: Pro stays Pro on the next visit', PLATFORM, async ({ page }) => {
  await page.getByRole('radiogroup', { name: 'Interface level' }).getByRole('radio', { name: 'Pro' }).click();
  await expect(app(page)).toHaveAttribute('data-view', 'pro');
  expect(await page.evaluate(() => window.App.ui.app.view.saved())).toBe(true);
  await page.reload();
  await expect(app(page)).toHaveAttribute('data-view', 'pro');
});

// ---- settled at the slice 3 review (simple-build-plan.md 7)

test('a new user\'s first song starts with scale lock on; a Pro user\'s starts with it off', PLATFORM, async ({ page, context }) => {
  // The demo song is written music with notes outside its key, so it opens with the lock off;
  // the user's own first song (a starter) begins with it on.
  expect(await store(page, () => window.App.ui.app.store.state.song.scaleLock)).toBe(false);
  await page.locator('.style-card[data-style="empty"]').click();
  await page.locator('.start-empty-button').click(); // Empty has Start empty only (ten starters, D0k, 11 December 2026); was More styles and a double click
  await expect.poll(() => store(page, () => window.App.ui.app.store.state.song.scaleLock)).toBe(true);
  await expect(page.locator('.simple-key .lock')).not.toHaveClass(/off/);
  const { KEY } = require('../helpers/start-in-pro.js');
  const pro = await context.newPage();
  await pro.addInitScript((key) => { window.localStorage.setItem(key, JSON.stringify({ value: { version: 1, view: 'pro' } })); }, KEY);
  await pro.goto('index.html');
  await pro.evaluate(() => window.App.ui.app.ready);
  await expect(pro.locator('#app')).toHaveAttribute('data-view', 'pro');
  expect(await pro.evaluate(() => window.App.ui.app.store.state.song.scaleLock)).toBe(false);
  await pro.close();
});

test('the part being edited stands out: the other parts\' notes at about half strength', async ({ page }) => {
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }], bass: [{ row: 0, length: 8, note: 45 }] };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ part: 'tune' });
  });
  // Found and read in one step: a note found and then read after the roll
  // redraws is no longer on the page, and its opacity reads as '' (0).
  const opacity = (part) => page.evaluate((p) => Number(getComputedStyle(document.querySelector(`.roll-note[data-part="${p}"]`)).opacity), part);
  expect(await opacity('tune')).toBe(1);
  const other = await opacity('bass');
  expect(other).toBeGreaterThan(0.35);
  expect(other).toBeLessThan(0.65);
  await page.evaluate(() => window.App.ui.app.store.set({ part: 'bass' }));
  expect(await opacity('bass')).toBe(1);
});

test('dotted places have the board\'s tinted background as well as the dots', async ({ page }) => {
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = { bass: [{ row: 0, length: 16, note: 45 }], drums: [{ row: 2, drum: 'kick' }] };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ part: 'chords' });
  });
  const mark = page.locator('.room-mark.trick').first();
  await expect(mark).toBeVisible();
  const style = await mark.evaluate((m) => ({ colour: getComputedStyle(m).backgroundColor, image: getComputedStyle(m).backgroundImage }));
  expect(style.image).toMatch(/radial-gradient/);
  expect(style.colour).not.toBe('rgba(0, 0, 0, 0)');
  expect(style.colour).not.toBe('transparent');
});

test('the Loudness slider fills in the part\'s colour, never amber; the Part field looks like the panel\'s other fields', async ({ page }) => {
  await setSong(page, twoBars);
  await clickAt(page, 0, 69);
  const look = await page.evaluate(() => {
    const slider = document.querySelector('.note-panel .loudness');
    const note = document.querySelector('.roll-note[data-part="tune"]');
    const part = document.querySelector('.note-panel .note-part');
    const sound = document.querySelector('.note-panel .note-sound');
    return {
      accent: getComputedStyle(slider).accentColor, tune: getComputedStyle(note).backgroundColor,
      appearance: getComputedStyle(part).appearance || getComputedStyle(part).webkitAppearance,
      partBg: getComputedStyle(part).backgroundColor, soundBg: getComputedStyle(sound).backgroundColor,
      partBorder: getComputedStyle(part).borderTopColor, soundBorder: getComputedStyle(sound).borderTopColor,
    };
  });
  expect(look.accent).toBe(look.tune);
  expect(look.appearance).toBe('none');
  expect(look.partBg).toBe(look.soundBg);
  expect(look.partBorder).toBe(look.soundBorder);
  // The Bass's slider is the Bass's colour.
  await panel(page).getByRole('combobox', { name: 'Part' }).selectOption('bass');
  const bass = await page.evaluate(() => [getComputedStyle(document.querySelector('.note-panel .loudness')).accentColor, getComputedStyle(document.querySelector('.roll-note[data-part="bass"]')).backgroundColor]);
  expect(bass[0]).toBe(bass[1]);
});

test('every control on the Write stage has hover help, with a note selected', async ({ page }) => {
  await setSong(page, twoBars);
  await clickAt(page, 0, 69);
  const missing = await page.evaluate(() => {
    const kinds = ['button', 'input', 'select', 'textarea', '[role=button]', '[role=radio]', '[role=slider]', '[role=switch]'];
    const out = [];
    for (const el of document.querySelectorAll(kinds.map((k) => '#app .write ' + k).join(', '))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
    }
    return out;
  });
  expect(missing).toEqual([]);
});

// EDT-021 in Simple: a movement belongs to the note. Added to a note Fill
// for me wrote, it leaves the note Fill for me's (so a chord change still
// rewrites it, movement and all), and a switch to Pro view and back leaves
// the note, its movement and its move as they were.
test('a movement stays the note\'s: Fill for me\'s mark kept, and through a switch to Pro and back', async ({ page }) => {
  // A song with a note move needs the features group, which opening a song
  // loads first (core.readProjectReady); the song is put in the store here.
  await page.evaluate(() => window.App.load('features'));
  await setSong(page, () => {
    const song = window.App.core.createSong({ rows: 32 });
    song.patterns[0].parts = { bass: [{ row: 0, length: 4, note: 45, fill: true, move: { note: { frames: 2, steps: [0, 3, -3], loop: 1 } } }] };
    window.App.ui.app.store.setSong(song);
  });
  await clickAt(page, 1, 45);
  const vibrato = panel(page).getByRole('button', { name: 'Vibrato' });
  await vibrato.click();
  await expect(vibrato).toHaveAttribute('aria-pressed', 'true');
  const before = (await parts(page)).bass[0];
  expect(before.moves).toEqual({ vibrato: true });
  expect(before.fill).toBe(true);
  expect(before.move).toEqual({ note: { frames: 2, steps: [0, 3, -3], loop: 1 } });
  const levels = page.getByRole('radiogroup', { name: 'Interface level' });
  await levels.getByRole('radio', { name: 'Pro' }).click();
  await expect(app(page)).toHaveAttribute('data-view', 'pro');
  await levels.getByRole('radio', { name: 'Simple' }).click();
  await expect(app(page)).toHaveAttribute('data-view', 'simple');
  expect((await parts(page)).bass).toEqual([before]);
  await clickAt(page, 1, 45);
  await expect(panel(page).getByRole('button', { name: 'Vibrato' })).toHaveAttribute('aria-pressed', 'true');
});
