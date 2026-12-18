// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, BGN-003, BGN-005, EDT-001, NFR-007, NFR-008. Simple view
// slice 6 (docs/design/simple-build-plan.md, board desktop-21;
// docs/design/simple-mode.md 2.3; help text N.5): the Song stage. The row
// of named blocks, each saying how many times it plays; drag a block to
// move it; pull its edge to play it more times; Copy block and Add a block;
// right-click for more; one row per part showing where it plays, a bar
// opening that block in Write; Repeats from; the This song panel. Loaded on
// first use. "Add a part" (release 2) and "Check my song" (M6.3) are not
// shown (simple-build-plan.md 1).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // Simple view begins at the Start screen (slice 8): these tests begin on a stage.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const tabs = (page) => page.getByRole('navigation', { name: 'Workspace' }).getByRole('button');
const stage = (page) => page.locator('section.song-stage');
const blocks = (page) => stage(page).locator('.song-block');
const block = (page, i) => blocks(page).nth(i);
const rows = (page) => stage(page).locator('.song-part');
const panel = (page) => stage(page).locator('.song-panel');
const order = (page) => page.evaluate(() => window.App.ui.app.store.state.song.positions.slice());
const loop = (page) => page.evaluate(() => window.App.ui.app.store.state.song.loopPosition);
const undo = (page) => page.evaluate(() => window.App.ui.app.store.undo());
const undoCount = (page) => page.evaluate(() => window.App.ui.app.store.history().undo);

// The song of the board: Intro, Verse 1 twice, Chorus twice, Verse 2 twice,
// Chorus twice, Outro; repeats from Verse 1. Tune and Drums rest in the
// Intro and Outro, Bass in the Intro.
async function boardSong(page) {
  await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ title: 'Neon Harbour', rows: 32 });
    song.key = { fifths: 0, mode: 'minor' };
    const names = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Outro'];
    for (let i = 1; i < names.length; i++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    const note = (n) => [{ row: 0, length: 4, note: n }];
    song.patterns.forEach((p, i) => {
      p.name = names[i];
      p.parts = { chords: note(57) };
      if (i > 0) p.parts.bass = note(45);
      if (i > 0 && i < 4) { p.parts.tune = note(69); p.parts.drums = [{ row: 0, drum: 'kick' }]; }
    });
    song.positions = [0, 1, 1, 2, 2, 3, 3, 2, 2, 4];
    song.loopPosition = 1;
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ position: 1, row: 0 });
  });
}

async function openSong(page) {
  await tabs(page).filter({ hasText: 'Song' }).click();
  await expect(stage(page)).toBeVisible();
  await expect(blocks(page).first()).toBeVisible();
}

test('the Song stage loads the first time it is opened, not at start-up (NFR-008)', async ({ page }) => {
  expect(await page.evaluate(() => window.App.loaded('song'))).toBe(false);
  expect(await page.evaluate(() => !!window.App.ui.createSongStage)).toBe(false);
  await openSong(page);
  expect(await page.evaluate(() => window.App.loaded('song'))).toBe(true);
});

test('the board: heading and summary, Add a block and Copy block, the blocks, the parts and This song (desktop-21)', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  await expect(stage(page).locator('.song-heading')).toHaveText('Song');
  await expect(stage(page).locator('.song-summary')).toHaveText(/^6 blocks · .+ · repeats from Verse 1$/);
  await expect(stage(page).locator('.song-summary')).toHaveAttribute('data-help', 'simple.song-summary');
  await expect(stage(page).getByRole('button', { name: 'Add a block' })).toHaveAttribute('data-help', 'simple.add-block');
  await expect(stage(page).getByRole('button', { name: 'Copy block' })).toHaveAttribute('data-help', 'simple.copy-block');
  // Release 2 and M6.3: not on screen at all (simple-build-plan.md 1).
  for (const words of ['Add a part', 'Check my song', 'extra part']) await expect(stage(page).getByText(words)).toHaveCount(0);
  await expect(blocks(page).locator('.song-block-name')).toHaveText(['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Outro']);
  await expect(blocks(page).locator('.song-block-plays')).toHaveText(['plays once', 'plays twice', 'plays twice', 'plays twice', 'plays twice', 'plays once']);
  for (let i = 0; i < 6; i++) await expect(block(page, i)).toHaveAttribute('data-help', 'simple.block');
  // The block being worked on is marked, as Verse 1 is on the board.
  await expect(block(page, 1)).toHaveAttribute('aria-current', 'true');
  await expect(stage(page).locator('.song-block[aria-current="true"]')).toHaveCount(1);
  // One row per part, named with its sound, a bar where it plays.
  await expect(rows(page).locator('.song-part-name')).toHaveText(['Tune', 'Chords', 'Bass', 'Drums']);
  const sounds = await page.evaluate(() => ['tune', 'chords', 'bass'].map((p) => window.App.core.partSoundOf(window.App.ui.app.store.state.song, p).name)
    .concat([window.App.core.kitOf(window.App.ui.app.store.state.song).name]));
  await expect(rows(page).locator('.song-part-sound')).toHaveText(sounds);
  for (let r = 0; r < 4; r++) await expect(rows(page).nth(r).locator('.song-part-label')).toHaveAttribute('data-help', 'simple.part-row');
  const playing = await rows(page).evaluateAll((list) => list.map((row) => Array.from(row.querySelectorAll('.song-bar')).map((b) => b.classList.contains('on') ? 1 : 0).join('')));
  expect(playing).toEqual(['011110', '111111', '011111', '011110']);
  // A bar lines up under its block.
  const lined = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('section.song-stage .song-block'));
    const bars = Array.from(document.querySelectorAll('section.song-stage .song-part')[1].querySelectorAll('.song-bar'));
    return tiles.map((t, i) => {
      const a = t.getBoundingClientRect(), b = bars[i].getBoundingClientRect();
      return Math.abs(a.left - b.left) <= 1 && Math.abs(a.width - b.width) <= 1;
    });
  });
  expect(lined).toEqual([true, true, true, true, true, true]);
  // This song: Length, Tempo, Key, Repeats from.
  await expect(panel(page).locator('.song-panel-title')).toHaveText(/this song/i);
  // and where the loop ends (EXP-014, import-export.md section 11).
  await expect(panel(page).locator('.song-fact-label')).toHaveText(['Length', 'Tempo', 'Key', 'Repeats from', 'Loop ends after', 'The song loops']);
  await expect(panel(page).locator('.song-length')).toHaveText(/^\d+:\d\d$/);
  await expect(panel(page).locator('.song-tempo')).toHaveText(/^\d+ bpm$/);
  await expect(panel(page).locator('.song-key')).toHaveText('A minor');
  const from = panel(page).getByRole('combobox', { name: 'Repeats from' });
  await expect(from).toHaveAttribute('data-help', 'simple.repeats-from');
  await expect(from.locator('option')).toHaveText(['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Outro']);
  await expect(from).toHaveValue('1');
  // The status line says how to use the row.
  await expect(page.locator('.status-hint')).toHaveText('Drag a block to move it · pull its edge to repeat it');
});

test('fits without scrolling sideways at 1440 x 900 and 1366 x 768', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size);
    // The row fits itself to its room when the room changes, on the next frame.
    await expect.poll(() => page.evaluate(() => {
      const s = document.querySelector('section.song-stage');
      const grid = s.querySelector('.song-grid');
      const last = s.querySelectorAll('.song-block');
      return { grid: grid.scrollWidth <= grid.clientWidth + 1, stage: s.scrollWidth <= s.clientWidth + 1,
        lastInside: last[last.length - 1].getBoundingClientRect().right <= grid.getBoundingClientRect().right + 1 };
    }), { message: size.width + ' x ' + size.height }).toEqual({ grid: true, stage: true, lastInside: true });
  }
});

test('a click on a block chooses it: Where and Copy block follow it', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  await block(page, 3).click();
  await expect(block(page, 3)).toHaveAttribute('aria-current', 'true');
  expect(await page.evaluate(() => window.App.ui.app.store.state.position)).toBe(5);
  await expect(page.locator('.where-value, [data-help="simple.where"]').first()).toContainText('Verse 2');
});

test('drag a block to move it: every time it plays moves with it, one step of undo, and the song repeats from the same block', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  const before = await undoCount(page);
  const from = await block(page, 1).boundingBox();
  const to = await block(page, 3).boundingBox();
  await page.mouse.move(from.x + from.width / 3, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 3 + 20, from.y + from.height / 2, { steps: 3 });
  await page.mouse.move(to.x + to.width * 0.8, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await order(page)).toEqual([0, 2, 2, 3, 3, 1, 1, 2, 2, 4]);
  await expect(blocks(page).locator('.song-block-name')).toHaveText(['Intro', 'Chorus', 'Verse 2', 'Verse 1', 'Chorus', 'Outro']);
  expect(await loop(page)).toBe(5);
  expect(await undoCount(page)).toBe(before + 1);
  await undo(page);
  expect(await order(page)).toEqual([0, 1, 1, 2, 2, 3, 3, 2, 2, 4]);
  expect(await loop(page)).toBe(1);
});

// A drag from a block's body moves that block and changes nothing else (simple-mode.md 2.3; D0k, 5 December
// 2026): a short drag, a long one, one past the last block, and one back to where it began (no change),
// each one step of undo, by mouse and by finger. The board song plays Chorus twice in two places, so a
// move can put two Choruses side by side: they stay two blocks, each playing twice (they used to join
// into one block playing four times, which read as the drag making new blocks).
const names = (page) => blocks(page).locator('.song-block-name').allTextContents();
const plays = (page) => blocks(page).locator('.song-block-plays').allTextContents();
async function dragBlock(page, how, index, points) {
  const b = await block(page, index).boundingBox();
  const x = b.x + b.width / 3, y = b.y + b.height / 2;
  const path = [];
  let at = x;
  for (const to of points(x)) {
    for (let k = 1; k <= 8; k++) path.push(at + (to - at) * k / 8);
    at = to;
  }
  if (how === 'mouse') {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (const px of path) await page.mouse.move(px, y);
    await page.mouse.up();
  } else {
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(x), y: Math.round(y) }] });
    for (const px of path) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(px), y: Math.round(y) }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}
const middleOf = async (page, i) => { const r = await block(page, i).boundingBox(); return r.x + r.width / 2; };
const rightOf = async (page, i) => { const r = await block(page, i).boundingBox(); return r.x + r.width; };

for (const how of ['mouse', 'touch']) {
  test(`a drag by ${how} moves the block dragged and nothing else: short, long, past the end, back to the start; one undo step each`, async ({ page, browserName }) => {
    test.skip(how === 'touch' && browserName !== 'chromium', 'the finger is sent by the Chromium protocol');
    await boardSong(page);
    await openSong(page);
    const startNames = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Outro'];
    await expect(blocks(page).locator('.song-block-name')).toHaveText(startNames);
    let count = await undoCount(page);

    // Short: the first Chorus just past the middle of Verse 2; it now meets the other Chorus.
    const verse2 = await middleOf(page, 3);
    await dragBlock(page, how, 2, (x) => [x + 30, verse2 + 12]);
    expect(await order(page)).toEqual([0, 1, 1, 3, 3, 2, 2, 2, 2, 4]);
    expect(await names(page)).toEqual(['Intro', 'Verse 1', 'Verse 2', 'Chorus', 'Chorus', 'Outro']);
    expect(await plays(page)).toEqual(['plays once', 'plays twice', 'plays twice', 'plays twice', 'plays twice', 'plays once']);
    expect(await undoCount(page)).toBe(++count);

    // The Chorus that met its twin still moves alone: the second Chorus to the end, past the Outro.
    const end = await rightOf(page, 5);
    await dragBlock(page, how, 4, (x) => [x + 30, end + 40]);
    expect(await order(page)).toEqual([0, 1, 1, 3, 3, 2, 2, 4, 2, 2]);
    expect(await names(page)).toEqual(['Intro', 'Verse 1', 'Verse 2', 'Chorus', 'Outro', 'Chorus']);
    expect(await undoCount(page)).toBe(++count);

    // Long: the Intro past the last block.
    const last = await rightOf(page, 5);
    await dragBlock(page, how, 0, (x) => [x + 30, last + 60]);
    expect(await order(page)).toEqual([1, 1, 3, 3, 2, 2, 4, 2, 2, 0]);
    expect(await names(page)).toEqual(['Verse 1', 'Verse 2', 'Chorus', 'Outro', 'Chorus', 'Intro']);
    expect(await undoCount(page)).toBe(++count);

    // Long, the other way: the Intro back to the start.
    const first = (await block(page, 0).boundingBox()).x;
    await dragBlock(page, how, 5, (x) => [x - 30, first + 4]);
    expect(await order(page)).toEqual([0, 1, 1, 3, 3, 2, 2, 4, 2, 2]);
    expect(await undoCount(page)).toBe(++count);

    // There and back: no change and no undo step.
    const far = await middleOf(page, 4);
    await dragBlock(page, how, 1, (x) => [x + 30, far + 10, x]);
    expect(await order(page)).toEqual([0, 1, 1, 3, 3, 2, 2, 4, 2, 2]);
    expect(await names(page)).toEqual(['Intro', 'Verse 1', 'Verse 2', 'Chorus', 'Outro', 'Chorus']);
    expect(await undoCount(page)).toBe(count);
    await expect(page.getByRole('menu')).toHaveCount(0);

    // Undo goes back one drag at a time, to the board song.
    for (let i = 0; i < 4; i++) await undo(page);
    expect(await order(page)).toEqual([0, 1, 1, 2, 2, 3, 3, 2, 2, 4]);
    await expect(blocks(page).locator('.song-block-name')).toHaveText(startNames);
  });
}

test('pull a block\'s edge to play it more or fewer times', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  const box = await block(page, 0).boundingBox();
  const step = await page.evaluate(() => window.App.ui.songStageStep());
  expect(step).toBeGreaterThan(20);
  // The edge: the last few pixels of the block.
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 2 + step * 2.2, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  expect((await order(page)).slice(0, 4)).toEqual([0, 0, 0, 1]);
  await expect(block(page, 0).locator('.song-block-plays')).toHaveText('plays 3 times');
  // Back to once.
  const wide = await block(page, 0).boundingBox();
  await page.mouse.move(wide.x + wide.width - 2, wide.y + wide.height / 2);
  await page.mouse.down();
  await page.mouse.move(wide.x + wide.width - 2 - step * 5, wide.y + wide.height / 2, { steps: 10 });
  await page.mouse.up();
  expect((await order(page)).slice(0, 2)).toEqual([0, 1]);
  await expect(block(page, 0).locator('.song-block-plays')).toHaveText('plays once');
});

test('Copy block puts a copy straight after the chosen block; Add a block adds an empty one at the end; each one step of undo', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  const before = await undoCount(page);
  await stage(page).getByRole('button', { name: 'Copy block' }).click();
  await expect(blocks(page)).toHaveCount(7);
  await expect(block(page, 2)).toHaveAttribute('aria-current', 'true');
  const copied = await page.evaluate(() => {
    const s = window.App.ui.app.store.state.song;
    return { positions: s.positions.slice(), parts: s.patterns[5].parts, verse: s.patterns[1].parts };
  });
  expect(copied.positions).toEqual([0, 1, 1, 5, 2, 2, 3, 3, 2, 2, 4]);
  expect(copied.parts).toEqual(copied.verse);
  await stage(page).getByRole('button', { name: 'Add a block' }).click();
  await expect(blocks(page)).toHaveCount(8);
  await expect(block(page, 7)).toHaveAttribute('aria-current', 'true');
  await expect(block(page, 7).locator('.song-block-name')).toHaveText('Block 7');
  const bars = await rows(page).evaluateAll((list) => list.map((row) => row.querySelectorAll('.song-bar')[7].classList.contains('on')));
  expect(bars).toEqual([false, false, false, false]);
  expect(await undoCount(page)).toBe(before + 2);
  await undo(page);
  await undo(page);
  expect(await order(page)).toEqual([0, 1, 1, 2, 2, 3, 3, 2, 2, 4]);
});

test('right-click a block for more: move, play more or fewer times, copy, rename and take out', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  await block(page, 3).click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  // The block's own rows (with the loop's start and end, EXP-014, and Change tempo here), Play this, Play the choice, Play from here,
  // the Edit menu's five, What is this? (interaction.md section 2).
  // The rows' words; each Edit row shows its key beside them (1.13).
  await expect(menu.getByRole('menuitem').locator('.menu-label')).toHaveText(['Rename', 'Move earlier', 'Move later', 'Play once more', 'Play one time fewer', 'Copy as a new block',
    'Loop starts here', 'Loop ends after this', 'Change tempo here', 'Make a sound from these…', 'Play this', 'Play the choice', 'Play from here', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Take out of the song', 'What is this?']);
  await menu.getByRole('menuitem', { name: 'Move earlier' }).click();
  expect(await order(page)).toEqual([0, 1, 1, 3, 3, 2, 2, 2, 2, 4]);
  // Chorus twice and Chorus twice now meet and stay two blocks, each playing twice (D0k, 5 December 2026:
  // a move changes nothing but the block moved; they used to join into one playing four times).
  await expect(blocks(page).locator('.song-block-name')).toHaveText(['Intro', 'Verse 1', 'Verse 2', 'Chorus', 'Chorus', 'Outro']);
  await expect(block(page, 3).locator('.song-block-plays')).toHaveText('plays twice');
  await expect(block(page, 4).locator('.song-block-plays')).toHaveText('plays twice');
  // From the keyboard: the menu key on a chosen block.
  await block(page, 4).focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  // Take out the Outro.
  await block(page, 5).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Take out of the song' }).click();
  await expect(blocks(page)).toHaveCount(5);
  // Rename Verse 2.
  await block(page, 2).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Rename' }).click();
  const field = stage(page).locator('input.song-block-rename');
  await expect(field).toBeFocused();
  await field.fill('Bridge');
  await field.press('Enter');
  await expect(block(page, 2).locator('.song-block-name')).toHaveText('Bridge');
});

test('Repeats from sets where the song goes back to; the summary follows', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  const from = panel(page).getByRole('combobox', { name: 'Repeats from' });
  await from.selectOption('2');
  expect(await loop(page)).toBe(3);
  await expect(stage(page).locator('.song-summary')).toHaveText(/repeats from Chorus$/);
  await undo(page);
  await expect(from).toHaveValue('1');
});

test('a part\'s bar opens that block in Write, with that part to edit', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  await rows(page).nth(2).locator('.song-bar').nth(3).click();
  await expect(page.locator('.write')).toBeVisible();
  const state = await page.evaluate(() => { const s = window.App.ui.app.store.state; return { position: s.position, part: s.part }; });
  expect(state).toEqual({ position: 5, part: 'bass' });
});

test('undo and redo while the stage is open redraw it', async ({ page }) => {
  await boardSong(page);
  await openSong(page);
  await stage(page).getByRole('button', { name: 'Add a block' }).click();
  await expect(blocks(page)).toHaveCount(7);
  await page.keyboard.press('Control+z');
  await expect(blocks(page)).toHaveCount(6);
  await page.keyboard.press('Control+y');
  await expect(blocks(page)).toHaveCount(7);
});
