// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, BGN-015, VCH-009, BGN-005, EDT-002. Which part is being
// written in Simple view's Write stage, and the Simple faults of the full
// check, each from the steps that found it:
// - a part chip picks the part being written, with its own eye button to
//   hide or show it; a roll click while the Drums are being written goes
//   back to the last melodic part; the Part field with a note chosen moves
//   that note and says so; the lesson's step 5 works as its card says;
// - a drum box that cannot be heard is blocked like a roll place;
// - Octave up and down are not in Simple's menu;
// - Play selection after a note click raises no page error;
// - Ctrl+Z takes back a roll click in Simple view.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const store = (page, fn, arg) => page.evaluate(fn, arg);
const state = (page, key) => store(page, (k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k])), key);
const counts = (page) => store(page, () => {
  const s = window.App.ui.app.store;
  const p = s.state.song.patterns[s.patternIndex()].parts || {};
  return { tune: (p.tune || []).length, chords: (p.chords || []).length, bass: (p.bass || []).length, drums: (p.drums || []).length };
});
const chip = (page, name) => page.locator('.part-chips .part-chip', { hasText: name });
const eye = (page, name) => page.getByRole('button', { name: 'Show ' + name, exact: true });
const roll = (page) => page.getByRole('group', { name: 'Piano roll' });

async function startWith(page, style) {
  await page.locator('.style-card').filter({ hasText: style }).first().click();
  await page.locator('.start-with-button').click();
  await expect(roll(page)).toBeVisible();
}

// A click on the roll at a step (from 0), on the n-th visible note row from the top.
async function rollClick(page, step, nth) {
  await expect(roll(page)).toBeVisible();
  // The point is worked out in one go, as the roll may draw its rows again at any moment.
  const p = await page.evaluate(([at, n]) => {
    const grid = document.querySelector('.roll-grid');
    const sc = document.querySelector('.roll');
    const key = document.querySelectorAll('.roll-key[data-note]')[n];
    sc.scrollTop = Math.max(0, key.offsetTop - 2 * key.offsetHeight);
    const steps = Number(grid.getAttribute('data-steps'));
    const k = key.getBoundingClientRect();
    const g = grid.getBoundingClientRect();
    return { x: g.left + (at + 0.5) * (g.width / steps), y: k.top + k.height / 2, note: Number(key.getAttribute('data-note')) };
  }, [step, nth === undefined ? 1 : nth]);
  await page.mouse.click(p.x, p.y);
  return p.note;
}

// A free drum box that the planner says is heard (marks worked out).
async function openBox(page) {
  // The room marks come in pieces after each redraw: wait until every box has
  // its mark, or a box with no room not yet marked may be picked (and the app
  // rightly refuses it). The marks are the planner asked once per box, in
  // the background: 768 boxes in Reggae and ska took 1.7-2.0 s in Firefox
  // and 1.1 s in Chromium at 8 workers on Windows [M, 13 December 2026, a
  // MutationObserver on data-marked], and more than the 5 s default on a
  // GitHub runner in Firefox [M, run 49074441803]. So the wait is for the
  // app's work, bounded by the test's own 30 s, not the 5 s default.
  await expect(page.locator('.drum-rows')).toHaveAttribute('data-marked', 'true', { timeout: 20000 });
  await expect.poll(() => page.locator('.drum-box[data-room]').count()).toBeGreaterThan(0);
  const at = await page.locator('.drum-box[aria-pressed="false"]:not([data-room="none"])').first().evaluate((e) => ({ drum: e.getAttribute('data-drum'), step: e.getAttribute('data-step') }));
  return page.locator('.drum-box[data-drum="' + at.drum + '"][data-step="' + at.step + '"]');
}

test('a part chip picks the part being written; its eye hides and shows it; a hidden part picked is shown again', async ({ page }) => {
  await startWith(page, 'Reggae and ska'); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  await expect(page.locator('.part-chips .part-chip')).toHaveText([/Tune/, /Chords/, /Bass/, /Drums/]);
  const bassNotes = page.locator('.roll-note[data-part="bass"]');
  const shown = await bassNotes.count();
  expect(shown).toBeGreaterThan(0);
  await chip(page, 'Bass').click();
  expect(await state(page, 'part')).toBe('bass');
  await expect(chip(page, 'Bass')).toHaveClass(/editing/);
  await expect(chip(page, 'Bass')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Tune')).toHaveAttribute('aria-pressed', 'false');
  await expect(bassNotes).toHaveCount(shown);
  // The eye hides the part and shows its state at once; the part being written stays the same.
  await expect(eye(page, 'Bass')).toHaveAttribute('aria-pressed', 'true');
  await eye(page, 'Bass').click();
  await expect(eye(page, 'Bass')).toHaveAttribute('aria-pressed', 'false');
  await expect(bassNotes).toHaveCount(0);
  expect(await state(page, 'part')).toBe('bass');
  await eye(page, 'Bass').click();
  await expect(bassNotes).toHaveCount(shown);
  // A hidden part picked by its chip is shown again.
  await eye(page, 'Chords').click();
  await expect(page.locator('.roll-note[data-part="chords"]')).toHaveCount(0);
  await chip(page, 'Chords').click();
  expect(await state(page, 'part')).toBe('chords');
  await expect(eye(page, 'Chords')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('.roll-note[data-part="chords"]').count()).toBeGreaterThan(0);
  // Every chip and eye has hover help.
  for (const el of await page.locator('.part-chips button').all()) expect(await el.getAttribute('data-help')).toBeTruthy();
});

test('after a click on a drum box, a click on the roll writes a note in the last melodic part (Reggae and ska: Tune)', async ({ page }) => {
  await startWith(page, 'Reggae and ska'); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  const before = await counts(page);
  await (await openBox(page)).click();
  expect(await state(page, 'part')).toBe('drums');
  expect((await counts(page)).drums).toBe(before.drums + 1);
  await rollClick(page, 0, 1);
  const after = await counts(page);
  expect(after.tune).toBe(before.tune + 1);
  expect(await state(page, 'part')).toBe('tune');
  await expect(chip(page, 'Tune')).toHaveClass(/editing/);
  // The same from the drum grid on the Write page, after the Bass was the part written: the note goes in the
  // Bass. A part chip opens that part's own page (UIX-031), so the Bass is chosen there and Back returns to the
  // Write page, and the drums are reached by a box of the grid, not by their chip (design ruling, 14 December 2026).
  await chip(page, 'Bass').click();
  await page.getByRole('button', { name: 'Back to the whole song' }).click();
  expect(await state(page, 'part')).toBe('bass');
  await (await openBox(page)).click();
  expect(await state(page, 'part')).toBe('drums');
  const mid = await counts(page);
  await rollClick(page, 2, 0);
  expect((await counts(page)).bass).toBe(mid.bass + 1);
  expect(await state(page, 'part')).toBe('bass');
});

test('the Part field with a note chosen moves that note to the part, and says so', async ({ page }) => {
  await startWith(page, 'Reggae and ska'); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  const before = await counts(page);
  const note = page.locator('.roll-note[data-part="bass"][data-index="0"]');
  await note.click();
  const panel = page.getByRole('complementary', { name: 'Selected note' });
  await panel.locator('select.note-part').selectOption('tune');
  const after = await counts(page);
  expect(after.bass).toBe(before.bass - 1);
  expect(after.tune).toBe(before.tune + 1);
  expect(await state(page, 'notice')).toMatch(/moved to the Tune/);
});

test('lesson step 5 as its card says: after four drum boxes, pick Chords, then click a dotted place', async ({ page }) => {
  // Four drum boxes, each waiting for the drum marks worked out again after the box before (openBox): more than
  // 5 s each in Firefox on a GitHub runner [M, run 49074441803], so four of them and the lesson's own steps do not
  // fit the one-box 30 s; a Firefox run there ran out of time at the step after them. The lesson tests' own time.
  test.setTimeout(90000);
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await page.locator('.start-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
  const card = page.locator('.lesson-card:not(.tip-card)');
  await expect(card).toContainText('step 1 of 8');
  // Steps 1 to 3 as the first-tune test does them; step 4 by clicking four boxes.
  await store(page, () => window.App.ui.app.store.set({ playing: true }));
  await store(page, () => window.App.ui.app.store.set({ playing: false }));
  await store(page, () => { const st = window.App.ui.app.store; st.edit((s) => { const t = s.patterns[st.patternIndex()].parts.tune; t[0].note += 2; t[1].note += 2; t[2].note -= 2; return true; }, { patterns: [st.patternIndex()] }); });
  await store(page, () => window.App.load('sounds').then(() => {
    window.App.ui.app.store.edit((s) => { window.App.ui.soundsModel.useSound(s, 'tune', window.App.presets.library.sounds.flute); return true; });
  }));
  await expect(card).toContainText('step 4 of 8');
  for (let i = 0; i < 4; i++) await (await openBox(page)).click();
  await expect(card).toContainText('step 5 of 8');
  expect(await state(page, 'part')).toBe('drums');
  // Step 5: the Chords chip picks the Chords, and the room map shows its dotted places.
  await chip(page, 'Chords').click();
  expect(await state(page, 'part')).toBe('chords');
  const dotted = page.locator('.room-mark.trick');
  await expect.poll(() => dotted.count()).toBeGreaterThan(0);
  const chords = (await counts(page)).chords;
  // A dotted place with no note on it: the middle of a mark not under a note.
  const spot = await page.evaluate(() => {
    const sc = document.querySelector('.roll');
    const rowH = document.querySelector('.roll-key').offsetHeight;
    for (const m of document.querySelectorAll('.room-mark.trick')) {
      sc.scrollTop = Math.max(0, m.offsetTop - 2 * rowH);
      const notes = Array.from(document.querySelectorAll('.roll-note')).map((n) => n.getBoundingClientRect());
      const box = sc.getBoundingClientRect();
      const r = m.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + Math.min(r.height, 24) / 2;
      if (y < box.top + 4 || y > box.bottom - 4 || x < box.left || x > box.right) continue;
      if (notes.some((n) => x >= n.left && x <= n.right && y >= n.top && y <= n.bottom)) continue;
      return { x, y };
    }
    return null;
  });
  expect(spot).not.toBeNull();
  await page.mouse.click(spot.x, spot.y);
  expect((await counts(page)).chords).toBe(chords + 1);
  await expect(card).toContainText('step 6 of 8');
});

test('a drum box that cannot be heard is blocked like a roll place: Drum and bass, Kick step 5 under the Snare', async ({ page }) => {
  // Was Rock band, taken out (the ten-styles ruling, 11 December 2026); Drum and bass's Kick step 5 is
  // blocked as Rock band's was (Reggae and ska has no blocked box).
  await startWith(page, 'Drum and bass');
  const box = page.locator('.drum-box[data-drum="kick"][data-step="4"]');
  await expect(box).toHaveAttribute('aria-pressed', 'false');
  await expect(box).toHaveAttribute('data-room', 'none');
  await expect(box).toHaveAttribute('data-help-tip', /No room/);
  expect(await box.evaluate((e) => getComputedStyle(e).cursor)).toBe('not-allowed');
  const before = await counts(page);
  await box.click();
  expect((await counts(page)).drums).toBe(before.drums);
  await expect(box).toHaveAttribute('aria-pressed', 'false');
  expect(await state(page, 'notice')).toMatch(/No room for chip kick here/); // was kick: Rock band's kit
  await expect(page.locator('.drum-why')).toBeVisible();
});

test('Octave up and Octave down are not in Simple\'s menu, not even under Show more', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, stage: 'write' }));
  await page.locator('#app .menubar .menu-button').click();
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'Sounds', exact: true }).click();
  const sounds = page.getByRole('menu', { name: 'Sounds', exact: true });
  await expect(sounds).toBeVisible();
  const more = sounds.getByRole('menuitem', { name: 'Show more' });
  if (await more.count()) await more.click();
  await expect(sounds.getByRole('menuitem', { name: /Octave/ })).toHaveCount(0);
});

test('Play selection after a click on a note: the note, then the selection, and no page error', async ({ page }) => {
  await startWith(page, 'Reggae and ska'); // was Rock band, taken out (the ten-styles ruling, 11 December 2026)
  for (let run = 0; run < 4; run++) {
    const note = page.locator('.roll-note[data-part="bass"][data-index="2"]');
    await note.click();
    await page.getByRole('button', { name: 'Play selection' }).click();
    await expect.poll(() => state(page, 'playing')).toBe(true);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.App.ui.app.transport.stop());
  }
});

test('Ctrl+Z takes back a roll click in Simple view: focus on the page, on a top-bar button, and while playing', async ({ page }) => {
  await startWith(page, 'Game loop');
  const tune = async () => (await counts(page)).tune;
  const before = await tune();
  await rollClick(page, 1, 1);
  expect(await tune()).toBe(before + 1);
  await page.keyboard.press('Control+z');
  expect(await tune()).toBe(before);
  // Focus on a top-bar button.
  await rollClick(page, 1, 1);
  await page.getByRole('button', { name: 'Redo (Ctrl+Y)' }).focus();
  await page.keyboard.press('Control+z');
  expect(await tune()).toBe(before);
  // While playing.
  await rollClick(page, 1, 1);
  await page.getByRole('button', { name: 'Play (Space)' }).click();
  await expect.poll(() => state(page, 'playing')).toBe(true);
  await page.keyboard.press('Control+z');
  expect(await tune()).toBe(before);
  await page.evaluate(() => window.App.ui.app.transport.stop());
});
