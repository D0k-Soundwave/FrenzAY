// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, BGN-002, BGN-007, VCH-007, EDT-002, EDT-020. Every removal shows
// on screen in the same frame as the change, by mouse, keys and through the
// store's one door for edits, with undo and redo the same: each check reads
// the screen straight after the action, with no waiting. The songs play at a
// true tempo (a style starter), whose steps are not all one speed: the room
// map once read past its plan there, and the failure left the screen undrawn
// until the next change. Places with no room on the roll and the drum boxes
// are blocked, as the planner answers, not clickable-then-refused.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_, 'errors on the page').toEqual([]); });

const desktop = (info) => !/tablet|phone/.test(info.project.name);

// The Metal starter (was Reggae and ska, before Start with opened each starter's own tune, whose tempo is one speed;
// Rock band before that), on Write, with the Chords part chosen.
async function starter(page, info) {
  test.skip(/phone/.test(info.project.name), 'the phone Start screen waits for its board');
  const card = page.locator('.style-card').filter({ hasText: 'Metal' }); // its tune plays 4 and 5 frames a step (was Reggae and ska; Rock band before)
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.locator('.start-with-button').click();
  await expect(page.getByRole('group', { name: 'Piano roll' })).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ part: 'chords', note: null, selection: [] }));
  const tempo = await page.evaluate(() => { const s = window.App.ui.app.store.state.song; return window.App.core.songPace(s).speeds.some((n) => n !== s.speed); });
  expect(tempo, 'the starter plays steps of differing speeds').toBe(true);
}

// What the screen shows against what the song holds, read at once.
const rollNow = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  const parts = s.state.song.patterns[s.patternIndex()].parts || {};
  const want = ['tune', 'bass', 'chords'].filter((p) => !s.state.hiddenParts[p]).reduce((n, p) => n + (parts[p] || []).length, 0);
  return { shown: document.querySelectorAll('.roll-note').length, want };
});
const drumsNow = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  const cells = window.App.ui.drumModel.cells(s.state.song, s.patternIndex());
  const want = Object.keys(cells).filter((k) => cells[k]).length;
  return { shown: document.querySelectorAll('.drum-grid .drum-box[aria-pressed="true"]').length, want };
});

test('the roll: a note taken out by Delete, Backspace and the store shows gone at once; undo and redo too', async ({ page }, info) => {
  await starter(page, info);
  const start = await rollNow(page);
  expect(start.shown).toBe(start.want);
  await page.locator('.roll-note[data-part="chords"]').first().click();
  await page.keyboard.press('Delete');
  let now = await rollNow(page);
  expect(now.want).toBeLessThan(start.want);
  expect(now.shown).toBe(now.want);
  await page.locator('.roll-note[data-part="bass"]').first().click();
  await page.keyboard.press('Backspace');
  now = await rollNow(page);
  expect(now.shown).toBe(now.want);
  await page.keyboard.press('Control+z');
  now = await rollNow(page);
  expect(now.shown).toBe(now.want);
  await page.keyboard.press('Control+y');
  now = await rollNow(page);
  expect(now.shown).toBe(now.want);
  now = await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { const p = song.patterns[s.patternIndex()]; p.parts.chords = p.parts.chords.slice(1); return true; });
    return { shown: document.querySelectorAll('.roll-note').length };
  });
  expect(now.shown).toBe((await rollNow(page)).want);
});

test('the drum boxes: a hit taken out by a click shows gone at once; undo too', async ({ page }, info) => {
  await starter(page, info);
  const on = page.locator('.drum-grid .drum-box[aria-pressed="true"]').first();
  const where = await on.evaluate((el) => [el.getAttribute('data-drum'), el.getAttribute('data-step')]);
  await on.click();
  const pressed = await page.evaluate((w) => document.querySelector(`.drum-grid .drum-box[data-drum="${w[0]}"][data-step="${w[1]}"]`).getAttribute('aria-pressed'), where);
  expect(pressed).toBe('false');
  let now = await drumsNow(page);
  expect(now.shown).toBe(now.want);
  await page.keyboard.press('Control+z');
  now = await drumsNow(page);
  expect(now.shown).toBe(now.want);
});

test('the Song stage: a block taken out of the song shows gone at once; undo too', async ({ page }, info) => {
  await starter(page, info);
  await page.evaluate(() => window.App.ui.app.store.set({ stage: 'song' }));
  await expect(page.locator('.song-block-name').first()).toBeVisible();
  const tiles = () => page.evaluate(() => ({ shown: document.querySelectorAll('.song-block-name').length, want: window.App.ui.songModel.blocks(window.App.ui.app.store.state.song).length }));
  const before = await tiles();
  expect(before.want).toBeGreaterThan(1);
  const now = await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => window.App.ui.songModel.remove(song, window.App.ui.songModel.blocks(song).length - 1));
    return document.querySelectorAll('.song-block-name').length;
  });
  expect(now).toBe(before.want - 1);
  // The keyboard is on the page itself now, as after a menu item that went with the block:
  // Ctrl+Z still takes the change back, and the screen shows it at once.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.keyboard.press('Control+z');
  expect((await tiles()).shown).toBe(before.want);
});

test('Pro: the project panel lists and the pattern grid show a removal at once', async ({ page }, info) => {
  test.skip(!desktop(info), 'the project panel opens as a rail at this size');
  await starter(page, info);
  // The project panel opened, as it starts folded to its rail on a screen under 1440 wide (src/ui/layout.js).
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', stage: 'pattern', panels: { left: 'docked' } }));
  await expect(page.locator('.song-order .order-item').first()).toBeVisible();
  const lists = () => page.evaluate(() => {
    const song = window.App.ui.app.store.state.song;
    return {
      order: document.querySelectorAll('.song-order .order-item').length, positions: song.positions.length,
      instruments: document.querySelectorAll('[data-help="project.instrument.item"]').length, samples: song.samples.length,
    };
  });
  let now = await lists();
  expect(now.order).toBe(now.positions);
  expect(now.instruments).toBe(now.samples);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.positions.pop(); return true; }));
  now = await lists();
  expect(now.order).toBe(now.positions);
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.samples.pop(); return true; }));
  now = await lists();
  expect(now.instruments).toBe(now.samples);
  await page.keyboard.press('Control+z');
  now = await lists();
  expect(now.instruments).toBe(now.samples);
  // The pattern grid: Delete on a note empties its cell at once. On a block of cells: a block of parts
  // shows what is heard and never draws a main-channel cell it does not play (every-view.md 2.3, 4.9).
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.edit((song) => { const p = song.patterns[song.positions[s.state.position]]; p.parts = {}; p.channels['1A'][0] = { note: 60, sample: 0, volume: 15 }; return true; }, { pattern: s.patternIndex(), channel: 0, row: 0 });
    s.set({ row: 0, channel: 0, field: 'note' });
  });
  await chooseKeys(page, 'write');
  await page.getByRole('grid', { name: /pattern/i }).focus();
  await expect(page.locator('#cell-0-0 .f-note')).toHaveText('C-4');
  await page.keyboard.press('Delete');
  expect(await page.locator('#cell-0-0 .f-note').evaluate((el) => el.textContent)).toBe('···');
});

test('places with no room are blocked as the planner answers: the roll\'s Chords and the drum boxes', async ({ page }, info) => {
  await starter(page, info);
  // The roll: every place the planner gives no room is drawn blocked, and no other.
  const roll = await page.evaluate(() => {
    const s = window.App.ui.app.store;
    const song = s.state.song;
    const map = window.App.ui.rollModel.roomMap(song, s.patternIndex(), 'chords', s.state.noteLength);
    const grid = document.querySelector('.roll-grid');
    const rowH = parseFloat(getComputedStyle(document.querySelector('.roll-scroll, .roll-grid').closest('[style*="--row-h"]') || grid).getPropertyValue('--row-h')) || 24;
    const notes = Array.from(document.querySelectorAll('.roll-key')).map((k) => Number(k.getAttribute('data-note')));
    const steps = Number(grid.getAttribute('data-steps'));
    const blocked = new Set();
    document.querySelectorAll('.room-mark.none').forEach((m) => {
      const from = Math.round(parseFloat(m.style.top) / rowH);
      const count = Math.round(parseFloat(m.style.height) / rowH);
      for (let i = from; i < from + count; i++) blocked.add(m.getAttribute('data-row') + ':' + notes[i]);
    });
    const wrong = [];
    let none = null;
    for (let step = 0; step < steps; step++) {
      for (const note of notes) {
        const no = map.at(step, note).state === 'none';
        if (no && !none) none = { step, note };
        if (no !== blocked.has(step + ':' + note)) wrong.push(step + ':' + note);
      }
    }
    return { wrong: wrong.slice(0, 5), count: wrong.length, none };
  });
  expect(roll.count, 'roll places drawn otherwise than the planner says: ' + roll.wrong.join(' ')).toBe(0);
  if (roll.none) {
    // A blocked place shows it under the pointer, and a press there adds nothing.
    const before = (await rollNow(page)).want;
    const grid = page.getByRole('group', { name: 'Piano roll' });
    const key = page.locator(`.roll-key[data-note="${roll.none.note}"]`);
    await key.scrollIntoViewIfNeeded();
    const k = await key.boundingBox();
    const g = await grid.boundingBox();
    const steps = Number(await grid.getAttribute('data-steps'));
    const x = g.x + (roll.none.step + 0.5) * (g.width / steps);
    await page.mouse.move(x, k.y + k.height / 2);
    expect(await grid.evaluate((el) => el.classList.contains('no-room'))).toBe(true);
    await page.mouse.click(x, k.y + k.height / 2);
    expect((await rollNow(page)).want).toBe(before);
    await page.keyboard.press('Escape');
  }
  // The drum boxes, once their marks are all worked out: an empty box with no room is hatched
  // and its pointer says it is blocked, and only those.
  await expect.poll(() => page.evaluate(() => {
    const s = window.App.ui.app.store;
    const map = window.App.ui.drumModel.roomMap(s.state.song, s.patternIndex());
    return Array.from(document.querySelectorAll('.drum-grid .drum-box')).every((b) => !!map.peek(b.getAttribute('data-drum'), Number(b.getAttribute('data-step'))));
  })).toBe(true);
  await page.waitForTimeout(50);
  const drums = await page.evaluate(() => {
    const s = window.App.ui.app.store;
    const map = window.App.ui.drumModel.roomMap(s.state.song, s.patternIndex());
    const wrong = [];
    document.querySelectorAll('.drum-grid .drum-box').forEach((b) => {
      const empty = b.getAttribute('aria-pressed') !== 'true';
      const no = map.at(b.getAttribute('data-drum'), Number(b.getAttribute('data-step'))).state === 'none';
      if ((empty && no) !== (b.classList.contains('room-none') && getComputedStyle(b).cursor === 'not-allowed')) wrong.push(b.getAttribute('aria-label'));
    });
    return wrong;
  });
  expect(drums).toEqual([]);
});
