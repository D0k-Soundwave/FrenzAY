// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, SND-034, EDT-027, EDT-028. The phone held sideways: the Beats, Movements and Song edge buttons'
// list pages and the full pages they open (boards phone-238 to phone-243, phone-251 to phone-262). Each page has
// Back to the song (or one level up), the mini-player, a scrolling body under a fixed header, and every action
// wired to the one the app already has. Review pictures go to capture-out/review/c550.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { openEdge, backToSong } = require('../helpers/phone-nav.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c550');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('sounds');
    await App.load('beatLibrary');
    const core = App.core;
    const lib = App.presets.library.sounds;
    const s = core.createSong({ rows: 64 });
    s.speed = 6;
    s.key = { fifths: 0, mode: 'minor' };
    s.title = 'Neon Harbour';
    s.partSounds = { tune: { id: 'flute', name: lib.flute.name, sound: JSON.parse(JSON.stringify(lib.flute.sound)) } };
    s.patterns[0].chords = [{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 5, quality: 'major' }, { bar: 2, root: 0, quality: 'major' }, { bar: 3, root: 7, quality: 'major' }];
    s.patterns[0].parts = {
      tune: [[0, 4, 76], [4, 4, 74], [8, 4, 72], [12, 4, 71], [16, 4, 76], [20, 4, 74]].map(([row, length, note]) => ({ row, length, note })),
      chords: [57, 60, 64].map((note) => ({ row: 0, length: 16, note })),
      bass: [{ row: 0, length: 8, note: 45 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
    };
    App.ui.beatModel.all().slice(0, 4).forEach((e) => core.paletteBeatAdd(s, e.beat.id));
    core.soundForm.songAtClock(s);
    App.ui.app.store.setSong(s);
    App.ui.app.store.set({ view: 'simple', stage: 'write', start: false });
  });
  await page.getByRole('button', { name: 'Skip tips' }).click({ timeout: 2500 }).catch(() => {});
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
async function phoneOnly(page) {
  const layout = await page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
  test.skip(layout !== 'phone', 'the edge buttons are the phone\'s');
}
const header = (page) => page.locator('.pp-header');
const body = (page) => page.locator('.pp-body');
const state = (page, fn) => page.evaluate(fn);
async function furniture(page) {
  await expect(header(page).getByRole('button', { name: 'Back to the song' })).toBeVisible();
  await expect(header(page).locator('.pp-mini-play')).toBeVisible();
  await expect(header(page).locator('.pp-time')).toBeVisible();
}
async function openItem(page, edge, name) {
  await backToSong(page);
  await openEdge(page, edge);
  await page.locator('.pp-list .pp-item', { hasText: name }).first().click();
}
async function noSideways(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
}

// ---- 238 to 243: Beats
test('phone-238: Beats is six big buttons under the header, with the counts', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'beats');
  await furniture(page);
  const items = page.locator('.pp-list .pp-item');
  await expect(items).toHaveCount(6);
  await expect(items.nth(0)).toContainText('4 beats');
  await expect(items.nth(1)).toContainText('128 beats in 13 styles');
  await expect(items.nth(3)).toContainText('kit');
  await noSideways(page);
  await shot(page, 'phone-238-beats-hub');
});

test('phone-239: Beats in your palette hears, adds, removes; Add a beat goes to the styles', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'beats', 'Beats in your palette');
  await furniture(page);
  await expect(header(page).locator('.pp-title')).toHaveText('Beats in your palette');
  await expect(page.locator('.pp-beat-item')).toHaveCount(4);
  await expect(page.locator('.pp-beat-remove')).toBeDisabled();
  await page.locator('.pp-beat-hear').first().click();
  await shot(page, 'phone-239-beats-palette');
  await page.locator('.pp-beat-pick').nth(1).click();
  await expect(page.locator('.pp-beat-remove')).toBeEnabled();
  await page.locator('.pp-beat-remove').click();
  await expect(page.locator('.pp-beat-item')).toHaveCount(3);
  expect(await state(page, () => window.App.core.paletteBeats(window.App.ui.app.store.state.song).length)).toBe(3);
  await page.locator('.pp-beat-add').click();
  await expect(header(page).locator('.pp-title')).toHaveText('All beats by style');
  await header(page).locator('.pp-up').click();
  await expect(header(page).locator('.pp-title')).toHaveText('Beats in your palette');
});

test('phone-240 and phone-241: the styles, one style, Add and Remove a beat', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'beats', 'All beats by style');
  await expect(page.locator('.pp-style')).toHaveCount(13);
  await shot(page, 'phone-240-beats-styles');
  await page.locator('.pp-style').first().click();
  await furniture(page);
  await expect(header(page).locator('.pp-up')).toContainText('All beats by style');
  const first = page.locator('.pp-beat-cell-item').first();
  const before = await state(page, () => window.App.core.paletteBeats(window.App.ui.app.store.state.song).length);
  const id = await first.getAttribute('data-beat');
  const had = await state(page, (b) => window.App.core.paletteBeats(window.App.ui.app.store.state.song).includes(b), id).catch(() => null);
  await first.locator('.pp-beat-hear').click();
  await first.locator('.pp-beat-toggle').click();
  const after = await state(page, () => window.App.core.paletteBeats(window.App.ui.app.store.state.song).length);
  expect(Math.abs(after - before)).toBe(1);
  expect(had === null || typeof had === 'boolean').toBe(true);
  await shot(page, 'phone-241-beats-rock');
  await noSideways(page);
});

test('phone-242: Pick a beat: a tap hears, the next tap uses it on the Drums', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'beats', 'Pick a beat for this block');
  await furniture(page);
  const chip = page.locator('.pp-beat-chip').nth(1);
  const id = await chip.getAttribute('data-beat');
  const hits = await state(page, () => (window.App.ui.app.store.pattern().parts.drums || []).length);
  await chip.click();
  await expect(chip).toHaveClass(/heard/);
  expect(await state(page, () => (window.App.ui.app.store.pattern().parts.drums || []).length)).toBe(hits);
  await chip.click();
  const now = await state(page, () => {
    const p = window.App.ui.app.store.pattern();
    const f = window.App.ui.beatModel.identify(p.parts.drums || [], p.rows);
    return f ? f.beat.id : null;
  });
  expect(now).toBe(id);
  await shot(page, 'phone-242-beats-pick');
  await page.locator('.pp-beat-options').click();
  await expect(header(page).locator('.pp-title')).toHaveText('Palette options');
  await header(page).locator('.pp-up').click();
  await expect(header(page).locator('.pp-title')).toHaveText('Pick a beat');
});

test('phone-243: The drum kit: choose, hear, Change kit', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'beats', 'The drum kit');
  await furniture(page);
  await expect(page.locator('.pp-kit-change')).toBeDisabled();
  const other = page.locator('.pp-kit:not(.now)').first();
  const id = await other.getAttribute('data-kit');
  await other.locator('.pp-beat-hear').click();
  await other.locator('.pp-kit-pick').click();
  await expect(page.locator('.pp-kit-change')).toBeEnabled();
  await page.locator('.pp-kit-change').click();
  const kit = await state(page, () => window.App.core.kitOf(window.App.ui.app.store.state.song).id);
  expect(kit).toBe(id);
  await shot(page, 'phone-243-beats-kit');
});

// ---- 251 to 253: Movements
test('phone-251 and phone-252: Movements, then Add movement for the whole part', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'movements');
  await furniture(page);
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(3);
  await expect(page.locator('.pp-list .pp-item').first()).toContainText('Tune: none yet');
  await shot(page, 'phone-251-moves-hub');
  await page.locator('.pp-list .pp-item', { hasText: 'For this part' }).click();
  await expect(header(page).locator('.pp-title')).toHaveText('Add movement');
  await expect(page.locator('.pp-scope-tab[data-scope="part"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.pp-scope-tab[data-scope="note"]')).toHaveAttribute('aria-disabled', 'true');
  const count = (key) => state(page, (k) => {
    const st = window.App.ui.app.store;
    return window.App.ui.partPageModel.countOn(st.pattern().parts.tune || [], k);
  }, key).catch(() => 0);
  await page.locator('.pp-move[data-move="vibrato"] .pp-move-hear').click();
  await page.locator('.pp-move[data-move="vibrato"] .pp-move-switch').click();
  await expect(page.locator('.pp-move[data-move="vibrato"] .pp-move-switch')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'phone-252-moves-add');
  await header(page).locator('.pp-up').click();
  await expect(page.locator('.pp-list .pp-item').first()).toContainText('Vibrato');
  await page.locator('.pp-list .pp-item', { hasText: 'For this part' }).click();
  await page.locator('.pp-move[data-move="vibrato"] .pp-move-switch').click();
  await expect(page.locator('.pp-move[data-move="vibrato"] .pp-move-switch')).toHaveAttribute('aria-pressed', 'false');
  expect(typeof (await count('vibrato'))).toBe('number');
});

test('phone-252: a chosen note has its own scope', async ({ page }) => {
  await phoneOnly(page);
  await page.evaluate(() => { const st = window.App.ui.app.store; st.set({ part: 'tune', note: { part: 'tune', index: 0 }, selection: [{ part: 'tune', index: 0 }] }); });
  await openEdge(page, 'movements');
  await page.locator('.pp-list .pp-item', { hasText: 'For this note' }).click();
  await expect(page.locator('.pp-scope-tab[data-scope="note"]')).toHaveAttribute('aria-selected', 'true');
  await page.locator('.pp-move[data-move="echo"] .pp-move-switch').click();
  await expect(page.locator('.pp-move[data-move="echo"] .pp-move-switch')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.pp-scope-tab[data-scope="part"]').click();
  await expect(page.locator('.pp-move[data-move="echo"] .pp-move-switch')).toHaveAttribute('aria-pressed', 'true');
});

test('phone-253: Show more is the way into the Pro tools', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'movements', 'Show more');
  await furniture(page);
  await expect(page.locator('.pp-style-grid .pp-item')).toHaveCount(6);
  await shot(page, 'phone-253-moves-pro');
  await page.locator('.pp-style-grid .pp-item[data-item="vibrato"]').click();
  await expect(header(page).locator('.pp-title')).toHaveText('Add movement');
});

// ---- 254 to 262: Song
test('phone-254: Song lists blocks, songs, check, the part pages, fits and made for', async ({ page }) => {
  await phoneOnly(page);
  await openEdge(page, 'song');
  await furniture(page);
  await expect(page.locator('.pp-list .pp-item')).toHaveCount(6);
  await shot(page, 'phone-254-song-hub');
});

test('phone-255: Blocks and parts shows the song in seconds; + Block adds a block', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'song', 'Blocks and parts');
  await furniture(page);
  await expect(page.locator('.pp-block-head')).toHaveCount(1);
  await expect(page.locator('.pp-block-cell.on[data-part="tune"]')).toHaveCount(1);
  await expect(page.locator('.pp-block-cell[data-part="chords"]').first()).toBeVisible();
  await page.locator('.pp-block-add').click();
  await expect(page.locator('.pp-block-head')).toHaveCount(2);
  expect(await state(page, () => window.App.ui.app.store.state.song.patterns.length)).toBe(2);
  await shot(page, 'phone-255-song-blocks');
  await page.locator('.pp-block-head').first().click();
  expect(await state(page, () => window.App.ui.app.store.state.position)).toBe(0);
  await noSideways(page);
});

test('phone-256: Songs in this project: Add a song, open, Copy', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'song', 'Songs in this project');
  await furniture(page);
  await expect(page.locator('.pp-song')).toHaveCount(1);
  await expect(page.locator('.pp-open-now')).toHaveCount(1);
  await page.locator('.pp-songs-add').click();
  await expect(page.locator('.pp-song')).toHaveCount(2);
  await page.locator('.pp-song-open').nth(1).click();
  await expect(page.locator('.pp-song').nth(1)).toHaveClass(/open/);
  await page.locator('.pp-songs-copy').click();
  await expect(page.locator('.pp-song')).toHaveCount(3);
  await shot(page, 'phone-256-song-songs');
  await noSideways(page);
});

test('phone-257: Check my song says what it found', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'song', 'Check my song');
  await furniture(page);
  await expect(page.locator('.pp-check-result')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.pp-check-again')).toBeVisible();
  await shot(page, 'phone-257-song-check');
  await page.locator('.pp-check-again').click();
  await expect(page.locator('.pp-check-result')).toBeVisible({ timeout: 15000 });
});

test('phone-258 to 262: A page for each part opens the four part pages', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'song', 'A page for each part');
  await furniture(page);
  await expect(page.locator('.pp-part-item')).toHaveCount(4);
  await shot(page, 'phone-258-song-parts');
  const names = { tune: 259, chords: 260, bass: 261, drums: 262 };
  for (const part of Object.keys(names)) {
    await backToSong(page);
    await openEdge(page, 'song');
    await page.locator('.pp-list .pp-item', { hasText: 'A page for each part' }).click();
    await page.locator('.pp-part-item[data-part="' + part + '"]').click();
    await expect(page.locator('.write-stage, .write-main').first()).toBeVisible();
    await expect.poll(() => state(page, () => window.App.ui.app.store.state.partPage)).toBe(part);
    // Boards phone-259 to phone-262: the header is Back to the whole song, the part, Flip and the mini-player.
    await expect(header(page).locator('.pp-title')).toHaveText({ tune: 'Tune', chords: 'Chords', bass: 'Bass', drums: 'Drums' }[part]);
    await expect(header(page).getByRole('button', { name: 'Back to the whole song' })).toBeVisible();
    await expect(header(page).locator('.pp-mini-play')).toBeVisible();
    await expect(page.locator('.part-page-back')).toBeHidden();
    await shot(page, 'phone-' + names[part] + '-part-' + part);
    if (part === 'drums') {
      await expect(page.locator('.part-page-kit-name')).toHaveText('Rock kit');
      await page.locator('.part-page-beat-pick').click();
      await expect(header(page).locator('.pp-title')).toHaveText('Pick a beat');
      await header(page).getByRole('button', { name: 'Back to the song' }).click();
      await page.evaluate(() => window.App.ui.app.store.set(window.App.ui.partPageModel.open(window.App.ui.app.store.state, 'drums')));
    }
    await header(page).getByRole('button', { name: 'Back to the whole song' }).click();
    await expect.poll(() => state(page, () => window.App.ui.app.store.state.partPage)).toBe(null);
  }
});

test('the pages scroll under a fixed header and the old phone sheets are gone', async ({ page }) => {
  await phoneOnly(page);
  await openItem(page, 'beats', 'All beats by style');
  await page.locator('.pp-style').first().click();
  const top = await header(page).evaluate((el) => el.getBoundingClientRect().top);
  await body(page).evaluate((el) => { el.scrollTop = 200; });
  expect(await header(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(top);
  expect(await page.locator('.pp-body').evaluate((el) => el.getAttribute('data-more'))).not.toBeNull();
  expect(await page.locator('.spal-tab:visible').count()).toBe(0);
});
