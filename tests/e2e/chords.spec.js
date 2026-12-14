// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-007, BGN-002, BGN-005, VCH-010, NFR-007, NFR-008. Simple view
// slice 4b (docs/design/simple-build-plan.md, board desktop-19; help text
// N.3; docs/design/simple-mode.md 4.2; docs/design/presets/chord-sets.md):
// the chord row over the roll, the "Chord for this bar" panel with pads
// that fit the key, chord sets, Fill for me writing a bass line and a chord
// part as ordinary notes, and the offer to update them when a chord changes.
'use strict';
const { test, expect } = require('@playwright/test');
const proWords = require('../helpers/pro-words.js');
const { loudest } = require('../helpers/loudest.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 32 });
    song.key = { fifths: 0, mode: 'minor' };
    song.scaleLock = true;
    window.App.ui.app.store.setSong(song);
    // the chord row is hidden in Simple until the backing is changed (EDT-027)
    window.App.ui.app.store.set({ backingOpen: true });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const row = (page) => page.getByRole('group', { name: 'Chords', exact: true });
const slot = (page, bar) => row(page).locator(`.chord-slot[data-bar="${bar}"]`);
const card = (page) => page.locator('.chord-card');
const pad = (page, name) => card(page).locator('.chord-pad', { has: page.locator('.chord-name', { hasText: new RegExp('^' + name + '$') }) });
const block = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  const p = s.state.song.patterns[s.patternIndex()];
  return { chords: p.chords || [], parts: p.parts || {} };
});
const undoCount = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);

async function useChord(page, bar, name) {
  await slot(page, bar).click();
  await pad(page, name).click();
  await pad(page, name).click();
}

test('the chord row sits over the roll: "Chords", one slot a bar, lined up with the roll\'s bars', async ({ page }) => {
  await expect(row(page)).toBeVisible();
  await expect(page.locator('.chord-row .chord-label .chord-label-name')).toHaveText('Chords');
  await expect(page.locator('.chord-row .chord-label-channel')).toHaveText(/^[ABC]$/);
  await expect(row(page).locator('.chord-slot')).toHaveCount(2);
  const roll = await page.getByRole('group', { name: 'Piano roll' }).boundingBox();
  const r = await row(page).boundingBox();
  // Over the roll's box (its grid moves up as the roll scrolls).
  const box = await page.locator('.roll').boundingBox();
  expect(r.y + r.height).toBeLessThanOrEqual(box.y + 1);
  const a = await slot(page, 0).boundingBox();
  const b = await slot(page, 1).boundingBox();
  expect(Math.abs(a.x - roll.x)).toBeLessThan(4);
  expect(Math.abs(b.x - (roll.x + roll.width / 2))).toBeLessThan(4);
  expect(Math.abs(b.x + b.width - (roll.x + roll.width))).toBeLessThan(4);
  // The first bar is the one chosen to start with.
  await expect(slot(page, 0)).toHaveAttribute('aria-pressed', 'true');
});

test('the Chord for this bar panel: the six pads that fit the key, with their feel words', async ({ page }) => {
  await expect(card(page).locator('.note-card-title')).toHaveText('Chord for this bar');
  await expect(card(page).locator('.chord-pad .chord-name')).toHaveText(['Am', 'C', 'Dm', 'E', 'F', 'G']);
  await expect(card(page).locator('.chord-pad .chord-feel')).toHaveText(['home', 'bright', 'sad', 'pull', 'lift', 'tension']);
  await expect(card(page).getByRole('button', { name: 'Fill for me: bass and chords' })).toBeVisible();
  // In C major the pads change with the key.
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.key = { fifths: 0, mode: 'major' }; return true; });
  });
  await expect(card(page).locator('.chord-pad .chord-name')).toHaveText(['C', 'Dm', 'Em', 'F', 'G', 'Am']);
});

test('a pad: the first click hears it, the second uses it for the chosen bar, as one undo step', async ({ page }) => {
  await slot(page, 1).click();
  await expect(slot(page, 1)).toHaveAttribute('aria-pressed', 'true');
  const before = await undoCount(page);
  await pad(page, 'G').click();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  expect((await block(page)).chords).toEqual([]);
  await expect(pad(page, 'G')).toHaveAttribute('aria-pressed', 'true');
  await pad(page, 'G').click();
  expect((await block(page)).chords).toEqual([{ bar: 1, root: 7, quality: 'major' }]);
  expect(await undoCount(page)).toBe(before + 1);
  await expect(slot(page, 1)).toContainText('G');
  await expect(slot(page, 1)).toContainText('tension');
  await expect(pad(page, 'G')).toHaveClass(/current/);
  // A click on a slot with a chord sounds it.
  await slot(page, 0).click();
  await slot(page, 1).click();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  expect((await block(page)).chords).toEqual([]);
});

test('Fill for me writes a bass line and a chord part as ordinary notes, loaded on first use; one undo takes them back', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('chordSets'))).toBe(false);
  await useChord(page, 0, 'Am');
  await useChord(page, 1, 'F');
  const before = await undoCount(page);
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  await expect(page.locator('.roll-note[data-part="bass"]')).toHaveCount(8);
  const { parts } = await block(page);
  expect(parts.bass.map((n) => n.note)).toEqual([33, 33, 33, 33, 29, 29, 29, 29]);
  expect(parts.chords.map((n) => n.note).sort((a, b) => a - b)).toEqual([57, 60, 64, 65, 69, 72]);
  expect(await undoCount(page)).toBe(before + 1);
  await expect(page.locator('footer.status .status-hint')).toHaveText('Fill for me wrote 14 notes for the Bass and the Chords.');
  // Ordinary notes: one can be selected and changed like any other.
  const first = page.locator('.roll-note[data-part="chords"]').first();
  await first.scrollIntoViewIfNeeded();
  await first.click();
  await expect(page.getByRole('complementary', { name: 'Selected note' }).locator('.note-part')).toHaveValue('chords');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  expect((await block(page)).parts.bass || []).toEqual([]);
});

test('Fill for me asks before replacing the user\'s own Bass or Chords notes: Replace, or Keep mine to fill only the other bars', async ({ page }) => {
  await useChord(page, 0, 'Am');
  await useChord(page, 1, 'F');
  // The user's own bass note in the second bar.
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { song.patterns[s.patternIndex()].parts = { bass: [{ row: 20, length: 4, note: 40 }] }; return true; });
  });
  const fill = card(page).getByRole('button', { name: 'Fill for me: bass and chords' });
  const before = await undoCount(page);
  await fill.click();
  const ask = card(page).locator('.fill-ask');
  await expect(ask).toContainText('Replace your own Bass and Chords notes in these bars?');
  // Nothing is written until it is answered.
  expect(await undoCount(page)).toBe(before);
  await ask.getByRole('button', { name: 'Keep mine' }).click();
  await expect(ask).toBeHidden();
  // The chord sets load on first use, so the notes come a moment later.
  await expect.poll(() => undoCount(page)).toBe(before + 1);
  let { parts } = await block(page);
  expect(parts.bass.filter((n) => n.row >= 16).map((n) => [n.row, n.note])).toEqual([[20, 40]]);
  expect(parts.bass.filter((n) => n.row < 16).map((n) => n.note)).toEqual([33, 33, 33, 33]);
  // Asked again, Replace writes over the user's notes too; one undo takes it back.
  await fill.click();
  await ask.getByRole('button', { name: 'Replace' }).click();
  ({ parts } = await block(page));
  expect(parts.bass.filter((n) => n.row >= 16).map((n) => n.note)).toEqual([29, 29, 29, 29]);
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  ({ parts } = await block(page));
  expect(parts.bass.filter((n) => n.row >= 16).map((n) => [n.row, n.note])).toEqual([[20, 40]]);
});

test('with no chord yet, Fill for me says to choose one first and writes nothing', async ({ page }) => {
  const before = await undoCount(page);
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  await expect(page.locator('footer.status .status-hint')).toHaveText('Choose a chord for a bar first. Fill for me writes the Bass and the Chords from the chord track.');
  expect(await undoCount(page)).toBe(before);
});

// BGN-007, help text BD: once Fill for me has written a bar, a change that bears on it rewrites
// its notes at once, no question; a note changed by hand is kept; one undo step each. Every check
// reads the screen straight after the click, without waiting (UIX-023).
const status = (page) => page.locator('footer.status .status-hint');
const screenNow = (page, part) => page.evaluate((p) => Array.from(document.querySelectorAll(`.roll-note[data-part="${p}"]`)).length, part);

test('a chord changed after Fill for me rewrites its notes at once, keeps a note changed by hand, one undo step', async ({ page }) => {
  await useChord(page, 0, 'Am');
  await useChord(page, 1, 'F');
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  await expect(page.locator('.roll-note[data-part="bass"]')).toHaveCount(8);
  // The user shortens the second bar's first bass note.
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    const list = s.state.song.patterns[s.patternIndex()].parts.bass;
    const index = list.findIndex((n) => n.row === 16);
    s.set({ note: { part: 'bass', index }, part: 'bass' });
  });
  await page.getByRole('button', { name: 'Shorter' }).click();
  const before = await undoCount(page);
  const was = await block(page);
  await useChord(page, 1, 'G');
  // No question: the notes are rewritten in the same click, and the pad shows the chord now chosen.
  expect(await card(page).locator('.chord-offer').count()).toBe(0);
  expect(await undoCount(page)).toBe(before + 1);
  const { parts } = await block(page);
  const bar1 = parts.bass.filter((n) => n.row >= 16).sort((a, b) => a.row - b.row);
  expect(bar1.map((n) => [n.row, n.length, n.note])).toEqual([[16, 3, 29], [20, 4, 31], [24, 4, 31], [28, 4, 31]]);
  expect(parts.chords.filter((n) => n.row >= 16).map((n) => n.note).sort((a, b) => a - b)).toEqual([55, 59, 62]);
  expect(await pad(page, 'G').evaluate((el) => el.classList.contains('current'))).toBe(true);
  expect(await page.evaluate(() => document.querySelector('.roll-note[data-part="bass"][data-index="5"]') !== null)).toBe(true);
  await expect(status(page)).toHaveText('Updated 6 notes for the new chord. Notes you changed are kept.');
  // One undo takes back the chord and its notes together, and the screen with them.
  await page.keyboard.press('Control+z');
  expect(await block(page)).toEqual(was);
  expect(await pad(page, 'F').evaluate((el) => el.classList.contains('current'))).toBe(true);
  expect(await screenNow(page, 'bass')).toBe(was.parts.bass.length);
  // A bar Fill for me never wrote is left alone: a chord there adds no notes.
  await page.evaluate(() => { const s = window.App.ui.app.store; s.edit((song) => { const p = song.patterns[s.patternIndex()]; p.parts.bass = p.parts.bass.filter((n) => n.row >= 16); p.parts.chords = p.parts.chords.filter((n) => n.row >= 16); return true; }); });
  const bar0 = (await block(page)).parts.bass.filter((n) => n.row < 16).length;
  await useChord(page, 0, 'C');
  expect((await block(page)).parts.bass.filter((n) => n.row < 16).length).toBe(bar0);
});

test('a chord set used after Fill for me rewrites the bars it changes at once, one undo step', async ({ page }) => {
  await useChord(page, 0, 'Am');
  await useChord(page, 1, 'F');
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  await expect(page.locator('.roll-note[data-part="bass"]')).toHaveCount(8);
  await card(page).getByRole('button', { name: 'Show more' }).click();
  const set = card(page).locator('.chord-set').filter({ hasText: 'Pop' });
  await set.click();
  // The first click hears the set, and the button shows it in the same frame.
  expect(await set.getAttribute('aria-pressed')).toBe('true');
  const before = await undoCount(page);
  const was = await block(page);
  await set.click();
  expect(await undoCount(page)).toBe(before + 1);
  const now = await block(page);
  expect(now.chords).not.toEqual(was.chords);
  expect(now.parts.bass).not.toEqual(was.parts.bass);
  expect(now.parts.bass.every((n) => n.fill === true)).toBe(true);
  expect(await card(page).locator('.chord-set').filter({ hasText: 'Pop' }).getAttribute('aria-pressed')).toBe('false');
  await expect(status(page)).toContainText('Updated');
  await page.keyboard.press('Control+z');
  expect(await block(page)).toEqual(was);
});

test('Bass line and Chord part changed after Fill for me rewrite its notes at once; the choice shows at once; undo puts both back', async ({ page }) => {
  await useChord(page, 0, 'Am');
  await useChord(page, 1, 'F');
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  await expect(page.locator('.roll-note[data-part="bass"]')).toHaveCount(8);
  await card(page).getByRole('button', { name: 'Show more' }).click();
  const was = await block(page);
  const before = await undoCount(page);
  const pulse = card(page).locator('.fill-bass').getByRole('radio', { name: 'High and low pulse' });
  await pulse.click();
  expect(await card(page).locator('.fill-bass').getByRole('radio', { name: 'High and low pulse' }).getAttribute('aria-checked')).toBe('true');
  expect(await undoCount(page)).toBe(before + 1);
  const now = await block(page);
  expect(now.parts.bass).not.toEqual(was.parts.bass);
  expect(await screenNow(page, 'bass')).toBe(now.parts.bass.length);
  await expect(status(page)).toHaveText(/^Fill for me wrote \d+ notes for the Bass and the Chords\./);
  await card(page).locator('.fill-chords').getByRole('radio', { name: 'Stabs' }).click();
  expect(await card(page).locator('.fill-chords').getByRole('radio', { name: 'Stabs' }).getAttribute('aria-checked')).toBe('true');
  expect([...new Set((await block(page)).parts.chords.map((n) => n.row))]).toEqual([4, 12, 20, 28]);
  expect(await undoCount(page)).toBe(before + 2);
  // Undo: the notes and the choice go back together.
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await block(page)).toEqual(was);
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.fill || null)).toEqual(null);
  expect(await card(page).locator('.fill-bass').getByRole('radio', { name: 'Steady roots' }).getAttribute('aria-checked')).toBe('true');
});

test('Show more: the eighteen chord sets (click hears, again uses), and the bass line and chord part Fill for me writes', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Show more' }).click();
  const sets = card(page).locator('.chord-set');
  await expect(sets).toHaveText(['Pop', 'Sad ballad', 'Adventure', 'Boss fight', 'Synthwave', 'Darkwave', 'Sci-fi', 'Trance', 'Drum and bass', 'Italo', 'Baroque', 'Spooky', 'Fanfare', 'Funk', '12-bar blues', 'Reggae', 'Metal', 'Lo-fi']);
  await sets.filter({ hasText: 'Boss fight' }).click();
  expect(await loudest(page, 400)).toBeGreaterThan(0.02);
  expect((await block(page)).chords).toEqual([]);
  await sets.filter({ hasText: 'Boss fight' }).click();
  expect((await block(page)).chords).toEqual([{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 5, quality: 'major' }]);
  await expect(card(page).locator('.fill-bass [role="radio"]')).toHaveText(['Steady roots', 'Root and fifth', 'Eighth pulse', 'High and low pulse', 'Walking', 'Offbeat', 'Rolling', 'Funky', 'Boogie']);
  await expect(card(page).locator('.fill-chords [role="radio"]')).toHaveText(['Held', 'Stabs', 'Pulse']);
  await card(page).locator('.fill-bass').getByRole('radio', { name: 'Root and fifth' }).click();
  await card(page).locator('.fill-chords').getByRole('radio', { name: 'Stabs' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.fill)).toEqual({ bass: 'rootFifth', chords: 'stabs' });
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  const { parts } = await block(page);
  expect(parts.bass.map((n) => [n.row, n.note])).toEqual([[0, 33], [8, 40], [16, 29], [24, 36]]);
  expect([...new Set(parts.chords.map((n) => n.row))]).toEqual([4, 12, 20, 28]);
  // Plain words only, with everything open (simple-mode.md 3).
  const text = await page.locator('.chord-row').innerText() + '\n' + await card(page).innerText();
  expect(proWords.found(text)).toEqual([]);
});

test('every control of the chord row and the chord panel has hover help', async ({ page }) => {
  await card(page).getByRole('button', { name: 'Show more' }).click();
  await expect(card(page).locator('.chord-set').first()).toBeVisible();
  const missing = await page.evaluate(() => {
    const kinds = ['button', 'input', 'select', '[role=button]', '[role=radio]'];
    const out = [];
    for (const el of document.querySelectorAll(kinds.map((k) => '#app .chord-row ' + k + ', #app .chord-card ' + k).join(', '))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (!el.closest('[data-help]')) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40));
    }
    return out;
  });
  expect(missing).toEqual([]);
});

test('at 1366 x 768 the chord row, the roll and the drum grid fit, and the chord panel can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const status = await page.locator('footer.status').boundingBox();
  const grid = await page.locator('.drum-grid').boundingBox();
  expect(grid.y + grid.height).toBeLessThanOrEqual(status.y + 1);
  const roll = await page.locator('.roll').boundingBox();
  // At least eight rows of the roll stay in view [A: as the drum grid's test].
  expect(roll.height).toBeGreaterThanOrEqual(8 * 24);
  const fill = card(page).getByRole('button', { name: 'Fill for me: bass and chords' });
  await fill.scrollIntoViewIfNeeded();
  await expect(fill).toBeInViewport();
});

// Split this bar (BGN-007, board desktop-31, help text AE).
const act = (page, name, bar) => row(page).locator(`.chord-act[data-bar="${bar}"]`).filter({ hasText: name });

test('Split: a chord bar splits into two half-bar chords, the second half chosen, the panel for the half bar; Join puts it back', async ({ page }) => {
  await useChord(page, 0, 'Am');
  await expect(row(page).locator('.chord-slot')).toHaveCount(2);
  const before = await undoCount(page);
  await slot(page, 0).hover();
  await act(page, 'Split', 0).click();
  expect(await undoCount(page)).toBe(before + 1);
  expect((await block(page)).chords).toEqual([
    { bar: 0, root: 9, quality: 'minor' }, { bar: 0, half: 1, root: 9, quality: 'minor' }
  ]);
  await expect(row(page).locator('.chord-slot')).toHaveCount(3);
  // Two slots half a bar wide each, lined up with the bar.
  const roll = await page.getByRole('group', { name: 'Piano roll' }).boundingBox();
  const a = await row(page).locator('.chord-slot[data-bar="0"][data-half="0"]').boundingBox();
  const b = await row(page).locator('.chord-slot[data-bar="0"][data-half="1"]').boundingBox();
  expect(Math.abs(a.x - roll.x)).toBeLessThan(4);
  expect(Math.abs(b.x - (roll.x + roll.width / 4))).toBeLessThan(4);
  await expect(row(page).locator('.chord-slot[data-half="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page).locator('.note-card-title')).toHaveText('Chord for this half bar');
  // A pad sets the chosen half only.
  await pad(page, 'G').click();
  await pad(page, 'G').click();
  expect((await block(page)).chords).toEqual([
    { bar: 0, root: 9, quality: 'minor' }, { bar: 0, half: 1, root: 7, quality: 'major' }
  ]);
  await expect(row(page).locator('.chord-slot[data-half="1"]')).toContainText('G');
  await expect(row(page).locator('.chord-slot[data-half="0"]')).toContainText('Am');
  // Fill for me writes each half for its own chord.
  await card(page).getByRole('button', { name: 'Fill for me: bass and chords' }).click();
  const { parts } = await block(page);
  expect(parts.bass.map((n) => [n.row, n.note])).toEqual([[0, 33], [4, 33], [8, 31], [12, 31]]);
  // Join keeps the first half's chord.
  await slot(page, 0).first().hover();
  await act(page, 'Join', 0).click();
  expect((await block(page)).chords).toEqual([{ bar: 0, root: 9, quality: 'minor' }]);
  await expect(row(page).locator('.chord-slot')).toHaveCount(2);
  await expect(card(page).locator('.note-card-title')).toHaveText('Chord for this bar');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  expect((await block(page)).chords).toHaveLength(2);
});

test('Split and Join have hover help and plain words; a bar with no chord has no Split', async ({ page }) => {
  await expect(row(page).locator('.chord-act')).toHaveCount(0);
  await useChord(page, 1, 'F');
  const split = act(page, 'Split', 1);
  await expect(split).toHaveAttribute('data-help', 'chord.split');
  await split.click();
  const join = act(page, 'Join', 1);
  await expect(join).toHaveAttribute('data-help', 'chord.join');
  expect(proWords.found(await page.locator('.chord-row').innerText())).toEqual([]);
});
