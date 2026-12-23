// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-006, NOT-007, NOT-009, NOT-013 to NOT-016; roadmap M4.18, M4.19, M4.20, M4.21. Spec:
// docs/15-notation-and-tab.md sections 1 and 4; boards desktop-16-tab and
// tablet-05-tab-fretboard. The Tab display mode in a real browser, from a
// folder and from a web address: the switch and Alt+5, guitar and bass tab
// with the frets that keep the hand still, frets typed on a string and
// strings changed, the instrument, tuning and capo, notes out of reach,
// Tab as a Split pane, and the fretboard on a tablet. Review pictures go to
// the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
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

// Two 32-row blocks: a tune on A (A4 C5 E5 D5 C5 B4 A4 G4, a quarter
// each), a bass on B, hits on C. `high` puts two notes past a guitar's
// neck in the second block.
async function openSong(page, opts) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((o) => {
    const App = window.App;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    song.title = 'Tab test';
    song.key = { fifths: 0, mode: 'minor' };
    ['Lead square', 'Buzz bass', 'Drum kit'].forEach((name, i) => { song.samples[i + 1] = Object.assign(JSON.parse(JSON.stringify(App.core.instrumentForm.editable(song.samples[0]))), { name }); });
    // With `kit`, the drum kit has hiss in its lines, as a kit of the library does.
    if (o.kit) song.samples[3].frames.forEach((f) => { f.noise = true; });
    App.core.storeInstruments(song);
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = [0, 1];
    const tune = [69, 72, 76, 74, 72, 71, 69, 67];
    const bass = [45, 45, 48, 48, 53, 53, 43, 43];
    song.patterns.forEach((p, pi) => {
      for (let r = 0; r < 32; r += 4) p.channels['1A'][r] = { note: tune[r / 4], sample: 1 };
      for (let r = 0; r < 32; r += 4) p.channels['1B'][r] = { note: bass[r / 4], sample: 2 };
      for (let r = 0; r < 32; r += 4) p.channels['1C'][r] = { note: 36 + ((r / 4) % 2 ? 26 : 0), sample: 3 };
      if (o.high && pi === 1) { p.channels['1A'][8] = { note: 100, sample: 1 }; p.channels['1A'][12] = { note: 101, sample: 1 }; }
    });
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ position: 0, row: 0, channel: 0 });
  }, opts || {});
}

const modeSwitch = (page) => page.getByRole('radiogroup', { name: 'Display mode' });
const tabArea = (page) => page.getByRole('region', { name: 'Tab' }).first();
const frets = (page, staff) => page.evaluate((id) => Array.from(document.querySelectorAll('.tab-host [data-tab][data-staff="' + id + '"]'),
  (e) => [Number(e.getAttribute('data-string')), e.textContent.trim()]), staff);
const song = (page) => page.evaluate(() => { const s = window.App.ui.app.store.state.song; return { a: s.patterns[0].channels['1A'].slice(0, 9).map((c) => c && c.note), tab: s.tab || null }; });
async function showTab(page) {
  await page.keyboard.press('Alt+5');
  await expect(tabArea(page).locator('svg')).toBeVisible();
}

test('Tab is in the switch and on Alt+5: guitar tab for the tune, bass tab for the bass; frets keep the hand still', async ({ page }) => {
  await openSong(page);
  const sw = modeSwitch(page);
  await expect(sw.getByRole('radio', { name: 'Tab', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => typeof window.VexFlow)).toBe('undefined');
  await sw.getByRole('radio', { name: 'Tab', exact: true }).click();
  await expect(sw.getByRole('radio', { name: 'Tab', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(tabArea(page).locator('svg')).toBeVisible();
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeHidden();
  // A4 C5 E5 D5 C5 B4 A4 G4 on the top string: 5 8 12 10 8 7 5 3 (docs/15 section 4).
  expect((await frets(page, 'A')).slice(0, 8)).toEqual([[1, '5'], [1, '8'], [1, '12'], [1, '10'], [1, '8'], [1, '7'], [1, '5'], [1, '3']]);
  expect((await frets(page, 'B')).length).toBe(16);
  // Channel C plays a drum kit: a drum part, never tab.
  expect((await frets(page, 'C')).length).toBe(0);
  // The guitar's six strings are named; the bass's four.
  const names = await page.evaluate(() => Array.from(document.querySelectorAll('.tab-host .vf-string-names text'), (e) => e.textContent).join(''));
  expect(names.startsWith('eBGDAEGDAE')).toBe(true);
  await expect(page.locator('.status-hint')).toHaveText(/^Type a fret number on a string/);
  await expect(page.locator('.tab-bar [data-show="both"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.tab-host [data-staff="A"]:not([data-tab])').first()).toBeVisible();
  // Tab only: the notes over the tab go.
  await page.locator('.tab-bar [data-show="tab"]').click();
  await expect(page.locator('.tab-host [data-staff="A"]:not([data-tab])')).toHaveCount(0);
  expect((await frets(page, 'A')).length).toBe(16);
  await page.locator('.tab-bar [data-show="both"]').click();
  // Alt+1 goes back to the grid.
  await page.keyboard.press('Alt+1');
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
});

test('as the board: a header line over each staff; small T, A, B inside the tab; stems under the tab, with the notes and alone; Show is each staff\'s own, kept in the song; Follow beside New; the panel titled Tab', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  const texts = (sel) => page.evaluate((q) => Array.from(document.querySelectorAll(q), (e) => e.textContent), sel);
  // The header lines replace the names at the left.
  const heads = await texts('.tab-host .vf-staff-header text');
  expect(heads.slice(0, 2)).toEqual(['A · Lead square → Guitar', 'B · Buzz bass → Bass guitar (4-string)']);
  expect(await texts('.tab-host .vf-staff-name text')).toEqual([]);
  // T, A and B inside each tab staff's start, small.
  const letters = await texts('.tab-host .vf-tab-letters text');
  expect(letters.slice(0, 3)).toEqual(['T', 'A', 'B']);
  const size = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.tab-host .vf-tab-letters text')).fontSize));
  expect(size).toBeLessThan(13);
  // Stems under the tab: below its lowest string.
  const under = () => page.evaluate(() => {
    const note = document.querySelector('.tab-host [data-tab][data-staff="A"]');
    const stem = note && note.querySelector('.vf-stem');
    const lines = document.querySelectorAll('.tab-host .vf-tab-letters text');
    return stem ? stem.getBoundingClientRect().top >= lines[2].getBoundingClientRect().top : null;
  });
  expect(await under()).toBe(true);
  // Show is the entry staff's (A here), an undoable edit kept in the song; B keeps its notes.
  await page.evaluate(() => window.App.ui.app.store.set({ channel: 0 }));
  await page.locator('.tab-bar [data-show="tab"]').click();
  await expect.poll(async () => (await song(page)).tab).toEqual({ A: { show: 'tab' } });
  await expect(page.locator('.tab-host [data-staff="A"]:not([data-tab])')).toHaveCount(0);
  await expect(page.locator('.tab-host [data-staff="B"]:not([data-tab])').first()).toBeVisible();
  expect(await under()).toBe(true);
  await page.evaluate(() => window.App.ui.app.store.set({ channel: 1 }));
  await expect(page.locator('.tab-bar [data-show="both"]')).toHaveAttribute('aria-checked', 'true');
  await page.evaluate(() => window.App.ui.app.store.set({ channel: 0 }));
  await expect(page.locator('.tab-bar [data-show="tab"]')).toHaveAttribute('aria-checked', 'true');
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(page.locator('.tab-host [data-staff="A"]:not([data-tab])').first()).toBeVisible();
  // Follow sits in the mode row, before New; not in the Show row.
  const follow = page.locator('.toolbar .tab-follow');
  await expect(follow).toBeVisible();
  expect(await follow.evaluate((b) => b.nextElementSibling && b.nextElementSibling.getAttribute('data-help'))).toBe('write.pattern.new');
  await expect(page.locator('.tab-bar .notation-follow')).toHaveCount(0);
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  // The right panel is titled Tab in Tab, Inspector elsewhere.
  await expect(page.locator('.inspector .panel-title')).toHaveText('Tab');
  await page.keyboard.press('Alt+1');
  await expect(follow).toBeHidden();
  await expect(page.locator('.inspector .panel-title')).not.toHaveText('Tab');
});

test('one cursor: picking a fret moves the cursor to its note and string; the Selected note card lists where else it can be played', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.locator('.tab-host [data-tab][data-staff="A"]').nth(3).locator('text').first().click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.position, s.row, s.channel]; })).toEqual([0, 12, 0]);
  const card = page.locator('.inspector .tab-selected');
  await expect(card.locator('.note-summary')).toHaveText(await page.evaluate(() => window.App.ui.tracker.noteName(74)));
  const choices = card.locator('.tab-choice');
  await expect(choices).toHaveCount(4);
  await expect(choices.nth(0)).toHaveText('String 1 (e)fret 10');
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(choices.nth(1)).toHaveText('String 2 (B)fret 15');
  // Choosing another string keeps the note there and the notes after go on from it.
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true }));
  await choices.nth(1).click();
  await expect.poll(() => frets(page, 'A').then((f) => f.slice(3, 6))).toEqual([[2, '15'], [2, '13'], [2, '12']]);
  expect((await song(page)).tab).toEqual({ A: { pins: { 12: 2 } } });
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(() => frets(page, 'A').then((f) => f[3])).toEqual([1, '10']);
});

test('typing: a fret on the cursor\'s string sets the note, two digits make one fret and one undo step; Up and Down move the cursor to another string; Delete takes the note out', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  await page.keyboard.press('7');
  await expect.poll(async () => (await song(page)).a[0]).toBe(71);
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await expect.poll(async () => (await song(page)).a[0]).toBe(76);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(async () => (await song(page)).a[0]).toBe(71);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(async () => (await song(page)).a[0]).toBe(69);
  // Down: the cursor goes to string 2; the note stays on string 1 (a note
  // moves string with Play it on). A fret typed now is on string 2 and,
  // with the note on string 1 there, makes a chord whose lowest note the
  // channel plays (the chords test has the rest).
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0].note)).toBe(69);
  expect((await frets(page, 'A'))[0]).toEqual([1, '5']);
  await page.keyboard.press('3');
  await expect.poll(async () => (await song(page)).a[0]).toBe(62);
  await expect.poll(() => frets(page, 'A').then((f) => f[0])).toEqual([1, '35']);
  // Right moves by the chosen length; Delete takes the note out.
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(4);
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await song(page)).a[4]).toBe('off');
  // Out of Edit mode typing changes nothing.
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: false, row: 8 }));
  await page.keyboard.press('5');
  expect((await song(page)).a[8]).toBe(76);
});

test('chords: frets on more strings at one place make a chord, played as a strum on the one channel; the same shape again reuses its ornament; its name over it; Chords play as Power chord; the count; Delete takes one string out; a shape the song has no room for is refused and offered as power chords', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  const state = () => page.evaluate(() => {
    const s = window.App.ui.app.store.state.song;
    const c = s.patterns[0].channels['1A'];
    return { cells: [0, 4, 8].map((r) => c[r] && { note: c[r].note, ornament: c[r].ornament }), ornaments: s.ornaments.map((o) => o.steps), tab: s.tab };
  });
  // A4 on string 1 (fret 5); C4 on string 3 fret 5, E4 on string 2 fret 5: Am.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('5');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('5');
  await expect.poll(async () => (await state()).cells[0]).toEqual({ note: 60, ornament: 1 });
  let now = await state();
  expect(now.ornaments[1]).toEqual([0, 0, 4, 4, 9, 9]);
  expect(now.cells[1].ornament).toBe(0);           // the next note plays as it did
  expect(now.tab.A.pins[0]).toEqual([3, 2, 1]);
  await expect(page.locator('.tab-host .vf-tab-chord-name text').first()).toHaveText('Am');
  const first = page.locator('.tab-host [data-tab][data-staff="A"]').first();
  await expect(first).toHaveAttribute('data-string', '1');
  expect((await first.textContent()).replace(/\s/g, '')).toBe('555');
  await expect(page.locator('.inspector .tab-selected .note-summary')).toHaveText('Am');
  await expect(page.locator('.inspector .tab-selected .tab-choice')).toHaveCount(3);
  await expect(page.locator('.inspector .tab-chord-count')).toHaveText('1 of 254 chord shapes');
  // The same shape on the next note (C5): G4 on string 2, D#4 on string 3.
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(4);
  await page.keyboard.press('8');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('8');
  await expect.poll(async () => (await state()).cells[1]).toEqual({ note: 63, ornament: 1 });
  now = await state();
  expect(now.ornaments.length).toBe(2);
  await expect(page.locator('.inspector .tab-chord-count')).toHaveText('1 of 254 chord shapes');
  // Delete on string 3 takes that string out: G4 and C5 are left.
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await state()).cells[1].note).toBe(67);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(async () => (await state()).cells[1].note).toBe(63);
  // Chords play as Power chord: every chord of the part root and fifth; undo puts it back.
  await page.locator('.inspector .tab-chord-way').selectOption('power');
  await expect.poll(async () => (await state()).tab.A.chords).toBe('power');
  now = await state();
  expect(now.ornaments[now.cells[0].ornament]).toEqual([0, 7]);
  expect(now.cells[1].ornament).toBe(now.cells[0].ornament);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(async () => (await state()).ornaments[1]).toEqual([0, 0, 4, 4, 9, 9]);
  // Fill the song's ornaments (its own 255, FMT-039; core.SONG_LIMITS); a new shape is refused, said, and offered as power chords.
  const most = await page.evaluate(() => window.App.core.SONG_LIMITS.ornaments);
  expect(most).toBe(255);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    while (s.ornaments.length < window.App.core.SONG_LIMITS.ornaments) s.ornaments.push({ name: 'Slide', loop: 0, steps: [0, 1, 2, 3 + (s.ornaments.length % 90)] });
    return true;
  }));
  await page.evaluate(() => window.App.ui.app.store.set({ row: 8 }));
  await tabArea(page).focus();
  const before = JSON.stringify(await state());
  await page.keyboard.press('ArrowUp');           // the cursor was on string 3
  await page.keyboard.press('5');
  const full = page.locator('.inspector .tab-chords-full');
  await expect(full).toBeVisible();
  expect(JSON.stringify(await state())).toBe(before);
  await full.locator('.tab-as-power').click();
  await expect.poll(async () => (await state()).cells[2].note).toBe(64);
  now = await state();
  // The strum shapes this part no longer uses made the room; the slides stay.
  expect(now.ornaments[now.cells[2].ornament]).toEqual([0, 7]);
  expect(now.cells[0].ornament).toBe(now.cells[2].ornament);
  expect(now.ornaments.filter((o) => o.length === 4 && o[1] === 1).length).toBe(most - 2);
  expect(now.tab.A.chords).toBe('power');
  await expect(full).toBeHidden();
});

test('strum speed is the part\'s, in the Instrument card; power chords keep the shapes typed and Strum plays them again; chord names spelt by the key', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => { s.key = { fifths: -1, mode: 'major' }; return true; }));
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  const state = () => page.evaluate(() => {
    const s = window.App.ui.app.store.state.song;
    const c = s.patterns[0].channels['1A'][0];
    return { ornament: s.ornaments[c.ornament] ? s.ornaments[c.ornament].steps : null, tab: s.tab };
  });
  // Bb major on strings 3, 2 and 1 (frets 3, 3, 1): Bb3 D4 F4 with A4 replaced.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('3');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('3');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('1');
  await expect.poll(async () => (await state()).ornament).toEqual([0, 0, 4, 4, 7, 7]);
  await expect(page.locator('.tab-host .vf-tab-chord-name text').first()).toHaveText('Bb');
  const speed = page.locator('.inspector .tab-strum-speed');
  await expect(speed.locator('option:checked')).toHaveText('Strum speed · 2 frames a note');
  await speed.selectOption('3');
  await expect.poll(async () => (await state()).ornament).toEqual([0, 0, 0, 4, 4, 4, 7, 7, 7]);
  expect((await state()).tab.A.strum).toBe(3);
  await page.locator('.inspector .tab-chord-way').selectOption('power');
  await expect.poll(async () => (await state()).ornament).toEqual([0, 7]);
  expect((await state()).tab.A.shapes).toEqual({ 0: [0, 4, 7] });
  await expect(page.locator('.tab-host .vf-tab-chord-name text').first()).toHaveText('Bb');
  await page.locator('.inspector .tab-chord-way').selectOption('strum');
  await expect.poll(async () => (await state()).ornament).toEqual([0, 0, 0, 4, 4, 4, 7, 7, 7]);
});

test('writing in tab: Shift+1 to Shift+5 and the bar set the length; / makes a slide into the next note, drawn in the tab; a part made a tab part plays a guitar or bass sound, and the card changes it', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.edit((s) => {
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 69 }, { row: 4, length: 4, note: 72 }] };
    return true;
  }));
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0, entryStaff: 'A' }));
  await tabArea(page).focus();
  const cells = () => page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].slice(0, 12).map((c) => c && { note: c.note, effects: c.effects }));
  // Lengths: Shift+2 is a half note, pressed in the bar; a fret on row 2 is a note 8 rows long.
  await page.keyboard.press('Shift+Digit2');
  expect(await page.evaluate(() => window.App.ui.app.store.state.entryValue)).toBe('half');
  await expect(page.locator('.tab-lengths [data-length="half"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.tab-lengths [data-length="quarter"]').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.entryValue)).toBe('quarter');
  await page.keyboard.press('Shift+Digit2');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 2 }));
  await tabArea(page).focus();
  await page.keyboard.press('7');
  await expect.poll(async () => (await cells())[2] && (await cells())[2].note).toBe(71);
  let now = await cells();
  expect(!!now[4] && typeof now[4].note === 'number').toBe(false);
  expect(!!now[8] && typeof now[8].note === 'number').toBe(false);
  await page.evaluate(() => window.App.ui.app.store.undo());
  // A slide from the note on row 0 into the one on row 4.
  await page.evaluate(() => window.App.ui.app.store.set({ row: 0 }));
  await tabArea(page).focus();
  await page.keyboard.press('/');
  await expect.poll(async () => ((await cells())[4].effects || [])[0] && (await cells())[4].effects[0].type).toBe('portamento');
  await expect(page.locator('.tab-host .vf-tab-slide')).toHaveCount(1);
  await page.keyboard.press('/');
  await expect.poll(async () => (await cells())[4].effects).toBe(undefined);
  await expect(page.locator('.tab-host .vf-tab-slide')).toHaveCount(0);
  // The Tune part made a bass tab part plays Bass guitar (fingered); the card offers Picked.
  const row = page.locator('.inspector .tab-instruments .score-setting[data-staff="tune"] select');
  await row.selectOption('bass');
  await expect.poll(() => page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune && window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.id)).toBe('bassFingered');
  await page.evaluate(() => window.App.ui.app.store.set({ entryStaff: 'tune' }));
  const sound = page.locator('.inspector .tab-sound');
  await expect(sound.locator('option')).toHaveText(['Bass guitar (fingered)', 'Bass guitar (picked)']);
  await sound.selectOption('bassPicked');
  await expect.poll(() => page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.id)).toBe('bassPicked');
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(() => page.evaluate(() => window.App.core.partSoundsOf(window.App.ui.app.store.state.song).tune.id)).toBe('bassFingered');
});

test('text tab: pasted into the Tab it asks how many columns make a beat, with the guess; the notes come in from the cursor with a report; Copy gives the tab back as text', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0, entryStaff: 'A' }));
  const TEXT = ['Riff', 'e|-------0-------|', 'B|-----1---1-----|', 'G|---2-------2---|', 'D|-2-----------2-|', 'A|0--------------|', 'E|---------------|', 'x|--ok--|--------|'].join('\n');
  // The text goes on the clipboard from a text box, as from a web page.
  await page.evaluate((text) => {
    const box = document.createElement('textarea');
    box.id = 'words';
    box.value = text;
    document.body.appendChild(box);
    box.select();
  }, TEXT);
  await page.keyboard.press('Control+c');
  await page.evaluate(() => document.getElementById('words').remove());
  await tabArea(page).focus();
  await page.keyboard.press('Control+v');
  const ask = page.getByRole('dialog', { name: 'Bring in text tab' });
  await expect(ask).toBeVisible();
  await expect(ask.locator('.tab-text-columns')).toHaveValue('4');
  // Its hover help is written (help text W.15).
  await expect(ask.locator('.tab-text-columns')).toHaveAttribute('data-help', 'tab.text.columns');
  await ask.locator('.tab-text-columns').hover();
  await expect(page.locator('body')).toContainText('Text tab has no note lengths');
  await ask.getByRole('button', { name: 'Bring it in' }).click();
  const report = page.getByRole('dialog', { name: 'Text tab brought in' });
  await expect(report).toBeVisible();
  await expect(report.locator('.report-line').first()).toHaveText('Brought in 8 notes for 6 strings, tuned Standard EADGBE.');
  await expect(report.locator('.report-line').last()).toHaveText("Line 8 couldn't be read: x|--ok--|--------|");
  const notes = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].slice(0, 16).map((c) => c && typeof c.note === 'number' ? c.note : null));
  expect(notes.filter((x) => x !== null)).toEqual([45, 52, 57, 60, 64, 60, 57, 52]);
  // The channel keeps its instrument: every note is on the sound the channel already played, and its name stays.
  const samples = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'].slice(0, 32).filter((c) => c && typeof c.note === 'number').map((c) => c.sample));
  expect(samples.every((x) => x === 1)).toBe(true);
  await expect(page.locator('.tab-host .vf-staff-header text').first()).toContainText('Lead square');
  await report.getByRole('button', { name: 'OK' }).click();
  // Copy: the entry staff as six lines of text.
  await tabArea(page).focus();
  await page.keyboard.press('Control+c');
  await page.evaluate(() => {
    const box = document.createElement('textarea');
    box.id = 'words';
    document.body.appendChild(box);
    box.focus();
  });
  await page.keyboard.press('Control+v');
  const copied = await page.evaluate(() => { const box = document.getElementById('words'); const v = box.value; box.remove(); return v; });
  const lines = copied.split('\n');
  expect(lines.length).toBe(6);
  expect(lines[4].indexOf('A|0')).toBe(0);
  await expect(page.locator('.inspector .tab-copy-text')).toBeVisible();
  // Undo takes the whole paste back.
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].channels['1A'][0].note)).toBe(69);
});

test('Instrument, tuning and capo for each staff, each an undoable edit; the frets follow', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  const card = page.locator('.inspector .tab-instrument');
  await expect(card.locator('[data-staff="A"] select')).toHaveValue('guitar');
  await expect(card.locator('[data-staff="B"] select')).toHaveValue('bass');
  await expect(card.locator('[data-help="tab.tuning"]')).toHaveValue('guitar');
  await card.locator('[data-help="tab.capo"]').fill('2');
  await card.locator('[data-help="tab.capo"]').press('Enter');
  await expect.poll(() => frets(page, 'A').then((f) => f[0])).toEqual([1, '3']);
  await card.locator('[data-help="tab.tuning"]').selectOption('guitar-drop-d');
  await expect.poll(async () => (await song(page)).tab.A.tuning).toBe('guitar-drop-d');
  await card.locator('[data-staff="A"] select').selectOption('bass');
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll('.tab-host .vf-string-names text'), (e) => e.textContent).join('').slice(0, 8))).toBe('GDAEGDAE');
  await card.locator('[data-staff="A"] select').selectOption('none');
  await expect.poll(() => frets(page, 'A')).toEqual([]);
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.App.ui.app.store.undo());
  await expect.poll(async () => (await song(page)).tab).toEqual(null);
  await expect.poll(() => frets(page, 'A').then((f) => f[0])).toEqual([1, '5']);
});

test('notes out of reach: shown an octave nearer and marked, counted in the inspector; Show me goes to the first; the song is unchanged', async ({ page }) => {
  await openSong(page, { high: true });
  await showTab(page);
  const shifted = page.locator('.tab-host [data-staff="A"].tab-shifted');
  await expect(shifted).toHaveCount(2);
  const card = page.locator('.inspector .tab-range');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Better · 2 notes out of guitar range');
  await expect(card).toContainText('The first is in bar 3.');
  await card.getByRole('button', { name: 'Show me' }).click();
  expect(await page.evaluate(() => { const s = window.App.ui.app.store.state; return [s.position, s.row]; })).toEqual([1, 8]);
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[1].channels['1A'][8].note)).toBe(100);
});

test('Tab as a Split pane, beside the grid; the same cursor in both', async ({ page }) => {
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'split' }));
  const top = page.getByRole('region', { name: 'Top pane' });
  await top.getByRole('radio', { name: 'Tab', exact: true }).click();
  await expect(top.locator('.tab-host svg')).toBeVisible();
  await expect(top.locator('.tab-bar')).toBeHidden();
  await top.locator('.tab-host [data-tab][data-staff="A"]').nth(2).locator('text').first().click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(8);
});

test('on a tablet the fretboard: the entry staff\'s strings, frets 0 to 12, the note marked; a tap enters the fret; Hide puts it away', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab', editMode: true, position: 0, row: 0, channel: 0 }));
  const board = page.locator('.fretboard');
  await expect(board).toBeVisible();
  await expect(board.locator('.fretboard-string')).toHaveCount(6);
  await expect(board.locator('.fretboard-string').first().locator('.fretboard-cell')).toHaveCount(13);
  await expect(board.locator('.fretboard-cell.marked')).toHaveAttribute('data-fret', '5');
  await expect(board).toContainText('Tap a string and fret to enter a note');
  const box = await board.locator('.fretboard-cell').first().boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  await board.locator('.fretboard-cell[data-string="2"][data-fret="3"]').click();
  await expect.poll(async () => (await song(page)).a[0]).toBe(62);
  await board.getByRole('button', { name: 'Next' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.row)).toBe(4);
  await board.getByRole('button', { name: 'Hide' }).click();
  await expect(board).toBeHidden();
  await page.locator('.tab-board-open').click();
  await expect(board).toBeVisible();
});


// The faults seen in the captures of the tab boards (desktop-33, tablet-26, tablet-27).
test('the tempo mark stands under the header line, over the first bar, and does not touch it', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.locator('.tab-show [data-show="both"]').click();
  const boxes = await page.evaluate(() => {
    const svg = document.querySelector('.tab-host svg');
    const rect = (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; };
    const header = svg.querySelector('.vf-staff-header text');
    const mark = Array.from(svg.querySelectorAll('text')).filter((t) => t.textContent.trim() === '=')[0];
    return { header: rect(header), mark: mark ? rect(mark) : null };
  });
  expect(boxes.mark).not.toBeNull();
  expect(boxes.mark.top).toBeGreaterThanOrEqual(boxes.header.bottom);
});

test('with Tab only the tempo mark stands over the tab staff, under the header', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.locator('.tab-show [data-show="tab"]').click();
  const boxes = await page.evaluate(() => {
    const svg = document.querySelector('.tab-host svg');
    const rect = (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; };
    const header = svg.querySelector('.vf-staff-header text');
    const mark = Array.from(svg.querySelectorAll('text')).filter((t) => t.textContent.trim() === '=')[0];
    const fret = document.querySelector('.tab-host [data-tab][data-staff="A"][data-string="1"]');
    return { header: rect(header), mark: mark ? rect(mark) : null, lines: fret ? rect(fret) : null };
  });
  expect(boxes.mark).not.toBeNull();
  expect(boxes.mark.top).toBeGreaterThanOrEqual(boxes.header.bottom);
  expect(boxes.mark.bottom).toBeLessThanOrEqual(boxes.lines.top + 6);
});

test('a channel that plays a drum kit is a drum part: no tab and no instrument row in the card, where the tune says Guitar', async ({ page }) => {
  await openSong(page, { kit: true });
  await showTab(page);
  await expect(page.locator('.inspector .score-setting[data-staff="C"]')).toHaveCount(0);
  await expect(page.locator('.inspector .score-setting[data-staff="A"] select option:checked')).toHaveText('Guitar');
});

test('a chord name stands over its notation staff, clear of every note head and of the tempo mark and the measure number', async ({ page }) => {
  await openSong(page, { kit: true });
  await showTab(page);
  await page.locator('.tab-show [data-show="both"]').click();
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 12, editMode: false }));
  await page.mouse.move(2, 2);
  const got = await page.evaluate(() => {
    const svg = document.querySelector('.tab-host svg');
    const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const name = svg.querySelector('.vf-tab-chord-name text');
    if (!name) return { name: false };
    const n = box(name);
    // The shapes of the notes (stems, heads' rectangles, ledger lines), not the font's em boxes, and the other texts.
    const others = Array.from(svg.querySelectorAll('.vf-stavenote path, .vf-stavenote rect, .vf-measure-label text, .vf-tempo, text'))
      .filter((e) => e !== name && !name.contains(e) && !e.contains(name) && !e.closest('.vf-notehead') && (e.tagName !== 'text' || /^[ -~]+$/.test(e.textContent)) && !e.closest('.vf-tab-chord-name') && !e.closest('.vf-tabnote') && !e.closest('.vf-tabstave') && !e.closest('.vf-string-names') && !e.closest('.vf-staff-header'))
      .map((e) => Object.assign(box(e), { what: (e.getAttribute('class') || e.tagName) + ' ' + (e.textContent || '').slice(0, 12) })).filter((b) => b.r > b.l && b.b > b.t);
    const staffTop = svg.querySelector('.vf-stave');
    return { name: true, clashes: others.filter((b) => hit(n, b)).map((b) => b.what + ' ' + [b.l, b.r, b.t, b.b].map(Math.round) + ' name ' + [n.l, n.r, n.t, n.b].map(Math.round)), bottom: n.b, staff: staffTop ? staffTop.getBoundingClientRect().top : null };
  });
  expect(got.name).toBe(true);
  expect(got.clashes).toEqual([]);
  // The name is over the first staff's top line.
  expect(got.bottom).toBeLessThanOrEqual(got.staff + 1);
});

test('the tempo mark stands over the clef and time signature, left of the first note, and a chord name keeps its height over the notes, under the header', async ({ page }) => {
  await openSong(page, { kit: true });
  await showTab(page);
  await page.locator('.tab-show [data-show="both"]').click();
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 12, editMode: false }));
  await page.mouse.move(2, 2);
  const got = await page.evaluate(() => {
    const svg = document.querySelector('.tab-host svg');
    const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    const texts = Array.from(svg.querySelectorAll('text'));
    const eq = texts.filter((t) => t.textContent.trim() === '=')[0];
    const bpm = texts.filter((t) => /^\d+$/.test(t.textContent.trim()) && t.getAttribute('y') === eq.getAttribute('y') && box(t).l > box(eq).l)[0];
    const glyph = texts.filter((t) => t.getAttribute('y') === eq.getAttribute('y') && box(t).r <= box(eq).l + 1)[0];
    const stave = box(svg.querySelector('.vf-stave'));
    const firstNote = Math.min.apply(null, Array.from(svg.querySelectorAll('.vf-stavenote[data-measure="0"]')).map((n) => box(n).l));
    return {
      mark: { l: box(glyph || eq).l, r: box(bpm || eq).r, t: Math.min(box(eq).t, box(bpm || eq).t), b: Math.max(box(eq).b, box(bpm || eq).b) },
      stave: stave, firstNote: firstNote,
      label: box(svg.querySelector('.vf-measure-label text')),
      header: box(svg.querySelector('.vf-staff-header text')),
      name: box(svg.querySelector('.vf-tab-chord-name text'))
    };
  });
  const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  console.log('tempo mark width ' + Math.round(got.mark.r - got.mark.l) + ' px, clef room ' + Math.round(got.firstNote - got.stave.l) + ' px');
  // The mark: over the line's start, before the first note's column.
  expect(got.mark.l).toBeGreaterThanOrEqual(got.stave.l);
  expect(got.mark.r).toBeLessThanOrEqual(got.firstNote);
  expect(hit(got.mark, got.label)).toBe(false);
  // The chord name: under the header, not lifted over the mark's height.
  expect(got.name.t).toBeGreaterThanOrEqual(got.header.b);
  expect(got.name.b).toBeGreaterThan(got.mark.b);
  expect(hit(got.name, got.mark)).toBe(false);
});

test('the cursor box is wide enough for a two-digit fret and sits on the fret it marks, which stays readable', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  const got = await page.evaluate(() => {
    const c = document.querySelector('.tab-cursor').getBoundingClientRect();
    const f = document.querySelector('.tab-host .vf-tabnote.selected').getBoundingClientRect();
    const t = document.querySelector('.tab-host .vf-tabnote.selected text');
    return { width: c.width, height: c.height, off: Math.abs((c.left + c.width / 2) - (f.left + f.width / 2)), fill: getComputedStyle(t).fill };
  });
  expect(got.width).toBeGreaterThanOrEqual(26);
  expect(got.height).toBeGreaterThanOrEqual(20);
  expect(got.off).toBeLessThanOrEqual(3);
  // The digits are drawn in the accent colour, not as dark marks on a thin bar.
  expect(got.fill).not.toBe('rgb(11, 13, 16)');
});

test('the chord shapes the tab makes are not listed as arpeggios in the Project panel', async ({ page }) => {
  await openSong(page);
  await showTab(page);
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true, position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.song.ornaments.length)).toBe(2);
  const rows = () => page.evaluate(() => Array.from(document.querySelectorAll('.project-full button.list-item[data-help="project.arpeggios"] .list-name'), (e) => e.textContent.trim()));
  await expect.poll(rows).toEqual([]);
  // An arpeggio of the user's own still shows.
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.ornaments.push({ name: 'Mine', loop: 0, steps: [0, 7] }); return true; }));
  await expect.poll(rows).toEqual(['Mine']);
});

test('choosing a tab sound says so, and one undo keeps the old one', async ({ page }) => {
  await openSong(page);
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('start');
    App.ui.app.store.setSong(App.ui.startModel.buildTabSong());
    App.ui.app.store.set({ displayMode: 'tab', editMode: true, entryStaff: 'tune', position: 0, row: 0 });
  });
  const pick = page.locator('.inspector .tab-sound');
  await expect(pick).toBeVisible();
  const before = await pick.inputValue();
  const options = await pick.locator('option').evaluateAll((list) => list.map((o) => ({ value: o.value, text: o.textContent })));
  const other = options.filter((o) => o.value !== before)[0];
  await pick.selectOption(other.value);
  const notice = await page.evaluate(() => window.App.ui.app.store.state.notice);
  expect(notice).toBe('This part now plays ' + other.text + '. Undo to keep the one it had.');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.core.partSoundOf(window.App.ui.app.store.state.song, 'tune').id)).toBe(before);
});

test('on a tablet in Tab the piano keyboard stays away, the fretboard is docked at the foot with its rows 44 px and does not scroll, only the staves scroll and keep the cursor pair in view, and it marks every string of a chord', async ({ page }) => {
  const dock = () => page.evaluate(() => {
    const board = document.querySelector('.fretboard').getBoundingClientRect();
    const view = document.querySelector('.tab-view').getBoundingClientRect();
    const score = document.querySelector('.tab-score');
    const sr = score.getBoundingClientRect();
    const cur = document.querySelector('.tab-cursor');
    const cr = cur && !cur.hidden ? cur.getBoundingClientRect() : null;
    const rows = Array.from(document.querySelectorAll('.fretboard-string')).map((e) => Math.round(e.getBoundingClientRect().height));
    const view2 = document.querySelector('.tab-view');
    return { boardBottom: board.bottom, boardTop: board.top, viewBottom: view.bottom, scoreBottom: sr.bottom, scoreTop: sr.top, scoreH: sr.height, rows, viewScrolls: view2.scrollHeight - view2.clientHeight, cursor: cr && { top: cr.top, bottom: cr.bottom }, scrolls: score.scrollHeight > score.clientHeight };
  });
  for (const size of [{ width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await openSong(page);
    await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab', editMode: true, position: 0, row: 0, channel: 0 }));
    await expect(page.locator('.fretboard')).toBeVisible();
    await expect(page.locator('.touch-dock')).toBeHidden();
    await expect(page.locator('.touch-keys-show')).toBeHidden();
    const d = await dock();
    const where = size.width + ' wide';
    // Docked at the foot: the fretboard ends where the Tab view ends, nothing of it is scrolled out, and the view itself does not scroll.
    expect(Math.abs(d.boardBottom - d.viewBottom), where).toBeLessThanOrEqual(1);
    expect(d.viewScrolls, where).toBeLessThanOrEqual(0);
    expect(d.scoreBottom, where).toBeLessThanOrEqual(d.boardTop + 1);
    d.rows.forEach((h) => expect(h, where + ' fretboard row').toBeGreaterThanOrEqual(43.5));
    // The staves above it hold at least the cursor's pair.
    expect(d.cursor, where).not.toBeNull();
    expect(d.cursor.top, where).toBeGreaterThanOrEqual(d.scoreTop - 1);
    expect(d.cursor.bottom, where).toBeLessThanOrEqual(d.scoreBottom + 1);
  }
  // The cursor moves on to the second block, below the fold: the staves scroll to keep it in view; the fretboard stays put.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 8, channel: 0 }));
  await expect.poll(async () => { const d = await dock(); return d.cursor && d.cursor.top >= d.scoreTop - 1 && d.cursor.bottom <= d.scoreBottom + 1; }).toBe(true);
  const after = await dock();
  expect(Math.abs(after.boardBottom - after.viewBottom)).toBeLessThanOrEqual(1);
  // Am typed as a chord: three strings marked on the fretboard.
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0, channel: 0 }));
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
  await expect(page.locator('.fretboard-cell.marked')).toHaveCount(3);
  // Out of Tab the keyboard comes back.
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tracker' }));
  await expect(page.locator('.touch-dock')).toBeVisible();
});

test('review pictures: Tab at 1440 x 900 and on a tablet at 1024 x 768', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'pictures from one browser');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page, { high: true });
  // Am on the first note, typed as a chord.
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab', position: 0, row: 0, channel: 0, editMode: true }));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5', 'ArrowUp']) await page.keyboard.press(k);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 12, editMode: false }));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await page.waitForTimeout(200);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(REVIEW, 'desktop-16-tab.png') });
  await page.setViewportSize({ width: 1024, height: 768 });
  // The display is remembered for each screen size (NOT-001): this song has none kept for a tablet, so it opens
  // on the Tracker there, and Tab is chosen again for the tablet picture.
  await expect.poll(() => page.evaluate(() => window.App.ui.app.store.state.layoutClass)).toBe('tablet');
  expect(await page.evaluate(() => window.App.ui.app.store.state.displayMode)).toBe('tracker');
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab' }));
  await expect(page.locator('.fretboard')).toBeVisible();
  await page.waitForTimeout(300);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(REVIEW, 'tablet-05-tab-fretboard.png') });
});

test('a chord: tab lines far enough apart for the digits, all its notes on the notation staff, and on a tablet the tab staff whole at the top', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page, { kit: true });
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab', position: 0, row: 0, channel: 0, editMode: true }));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await page.locator('.tab-show [data-show="both"]').click();
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const svg = document.querySelector('.tab-host svg');
    // The tab staff is the tallest: six lines, five gaps.
    const tab = Array.from(svg.querySelectorAll('.vf-stave')).map((e) => e.getBoundingClientRect()).sort((p, q) => q.height - p.height)[0];
    const gaps = [tab.height / 5];
    const chord = Array.from(svg.querySelectorAll('.vf-stavenote')).filter((n) => n.querySelectorAll('.vf-notehead').length >= 3);
    return { gap: Math.min.apply(null, gaps), chordHeads: chord.length ? chord[0].querySelectorAll('.vf-notehead').length : 0 };
  });
  expect(m.gap).toBeGreaterThanOrEqual(14.5);
  expect(m.chordHeads).toBe(3);
  await page.setViewportSize({ width: 1024, height: 768 });
  // The display mode is remembered for each layout (NOT-001): on the tablet, Tab is chosen there.
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab', position: 0, row: 0, channel: 0 }));
  await page.waitForTimeout(400);
  const at = await page.evaluate(() => {
    const sc = document.querySelector('.tab-score');
    const r = sc.getBoundingClientRect();
    const tab = Array.from(document.querySelectorAll('.tab-host svg .vf-stave')).map((e) => e.getBoundingClientRect()).sort((p, q) => q.height - p.height)[0];
    return { top: r.top, bottom: r.bottom, tabTop: tab.top, tabBottom: tab.bottom, scrolled: sc.scrollTop };
  });
  expect(at.tabTop).toBeGreaterThanOrEqual(at.top - 1);
  expect(at.tabBottom).toBeLessThanOrEqual(at.bottom + 1);
});

test('review pictures: Tab with chords at 1440 x 900, and on a tablet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'pictures from one browser');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSong(page, { kit: true });
  await page.evaluate(() => window.App.ui.app.store.set({ displayMode: 'tab', position: 0, row: 0, channel: 0, editMode: true }));
  await expect(page.locator('.tab-host svg')).toBeVisible();
  await page.locator('.tab-show [data-show="both"]').click();
  await tabArea(page).focus();
  for (const k of ['ArrowDown', 'ArrowDown', '5', 'ArrowUp', '5', 'ArrowUp', '5']) await page.keyboard.press(k);
  await page.waitForTimeout(300);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(REVIEW, 'desktop-33-tab-chords.png') });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(400);
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(REVIEW, 'tablet-26-tab-chords.png') });
});
