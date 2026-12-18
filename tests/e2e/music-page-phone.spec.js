// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-034. The phone's music page held sideways, to its boards (phone-201 to phone-214,
// phone-266, phone-302, phone-305): the top bar (Menu, the song and where, tempo, Fits in my game, Undo,
// Flip when the song has two or more versions, Stop, Play, Record), the part chips with the page button
// beside the chosen one, five rows of 44 px, the eight edge buttons down the right, each opening a list page
// under "Back to the song" and the mini-player, and the quick bar that takes the place of the chips while
// something is chosen. Review pictures go to capture-out/review/c548/.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layouts only');
  await page.evaluate(async () => {
    const App = window.App;
    await App.load('sounds');
    const lib = App.presets.library.sounds;
    const song = App.core.createSong({ rows: 64 });
    song.key = { fifths: 0, mode: 'minor' };
    song.patterns[0].parts = { tune: [{ row: 0, length: 3, note: 60 }, { row: 6, length: 3, note: 64 }, { row: 12, length: 3, note: 62 }], chords: [], bass: [], drums: [] };
    ['flute', 'violin'].forEach((id) => App.core.paletteAdd(song, { id, name: lib[id].name, kind: 'tone', sound: JSON.parse(JSON.stringify(lib[id].sound)) }));
    const store = window.App.ui.app.store;
    store.setSong(song);
    store.set({ start: false, view: 'simple', stage: 'write', part: 'tune', note: null, selection: [] });
  });
  await expect(page.locator('.edge-button').first()).toBeVisible();
  await expect(page.locator('.roll-key').first()).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const box = (page, sel) => page.locator(sel).first().boundingBox();
const shot = async (page, name) => {
  const dir = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c548');
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, name + '.png') });
};
const edge = (page, id) => page.locator('.edge-button[data-edge="' + id + '"]');
const state = (page) => page.evaluate(() => window.App.ui.app.store.state);
const tapNote = async (page, n) => {
  const note = page.locator('.roll-note').nth(n);
  await note.scrollIntoViewIfNeeded();
  await note.click();
};

test('the top bar holds Menu, the song and where, tempo, Fits in my game, Undo, Stop, Play and Record, each 44 px', async ({ page }) => {
  await shot(page, 'phone-201-music-simple');
  const names = await page.evaluate(() => {
    const top = document.querySelector('.topbar').getBoundingClientRect();
    const q = (s) => { const e = document.querySelector(s); const r = e && e.getBoundingClientRect(); return r && r.width ? { x: r.x, w: r.width, h: r.height } : null; };
    return {
      top: { h: top.height, right: top.right },
      menu: q('.topbar .menu-button'), title: q('.topbar .song-title'), where: q('.topbar .pp-where'), tempo: q('.topbar .pp-tempo'), fits: q('.topbar .pp-fits'),
      undo: q('.topbar [data-help="top.undo"]'), stop: q('.topbar [data-help="transport.stop"]'), play: q('.topbar [data-help="transport.play"]'), rec: q('.topbar .recording-anchor'),
      flip: q('.topbar .pp-flip'), more: q('.topbar .more-button')
    };
  });
  expect(names.top.h).toBeLessThan(60);
  for (const k of ['menu', 'title', 'where', 'tempo', 'fits', 'undo', 'stop', 'play', 'rec']) expect(names[k], k).not.toBeNull();
  expect(names.flip).toBeNull();
  expect(names.more).not.toBeNull();
  const order = ['menu', 'title', 'tempo', 'fits', 'undo', 'stop', 'play', 'rec'].map((k) => names[k].x);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  for (const k of ['menu', 'tempo', 'fits', 'undo', 'stop', 'play', 'rec']) expect(names[k].h, k).toBeGreaterThanOrEqual(43.5);
  expect(names.rec.x + names.rec.w).toBeLessThanOrEqual(names.top.right + 1);
  await expect(page.locator('.pp-tempo')).toHaveText(/\d+ bpm/);
  await expect(page.locator('.pp-fits')).toContainText('Fits in my game');
});

test('the tempo button opens the tempo box', async ({ page }) => {
  await page.locator('.pp-tempo').click();
  await expect(page.locator('.tempo-box')).toBeVisible();
});

test('five note rows of 44 px sit under the time strip and the chips row, and scroll up and down', async ({ page }) => {
  const r = await page.evaluate(() => {
    const roll = document.querySelector('.roll').getBoundingClientRect();
    const strip = document.querySelector('.timebar').getBoundingClientRect();
    const chips = document.querySelector('.write-bar').getBoundingClientRect();
    const keys = [...document.querySelectorAll('.roll-keys .roll-key')].filter((k) => { const q = k.getBoundingClientRect(); return q.top >= roll.top - 1 && q.bottom <= roll.bottom + 1 && q.height >= 43.5; }).length;
    return { rollTop: roll.top, rollH: roll.height, stripBottom: strip.bottom, chipsBottom: chips.bottom, stripTop: strip.top, key: document.querySelector('.roll-key').getBoundingClientRect().height, keys, ruler: !!document.querySelector('.roll-ruler') && getComputedStyle(document.querySelector('.roll-ruler')).display };
  });
  expect(r.key).toBe(44);
  expect(r.keys).toBeGreaterThanOrEqual(4);
  expect(r.rollH).toBeGreaterThanOrEqual(200);
  expect(r.stripTop).toBeGreaterThanOrEqual(r.chipsBottom - 60);
  expect(r.stripBottom).toBeLessThanOrEqual(r.rollTop + 1);
  expect(r.ruler).toBe('none');
  const scrolls = await page.locator('.roll').evaluate((e) => e.scrollHeight > e.clientHeight);
  expect(scrolls).toBe(true);
});

test('the part chips choose a part, and the page button beside the chosen chip opens its page', async ({ page }) => {
  const chips = page.locator('.part-chips:not(.cell-chips) .part-chip');
  await expect(chips).toHaveCount(4);
  await chips.nth(2).click();
  expect((await state(page)).part).toBe('bass');
  expect((await state(page)).partPage).toBe(null);
  const where = await page.evaluate(() => {
    const b = document.querySelector('.pp-page-button').getBoundingClientRect();
    const c = document.querySelector('.part-chip.editing').getBoundingClientRect();
    return { bx: b.x, cx: c.x + c.width, bh: b.height, bw: b.width };
  });
  expect(where.bx).toBeGreaterThanOrEqual(where.cx - 1);
  expect(where.bh).toBeGreaterThanOrEqual(43.5);
  await page.locator('.pp-page-button').click();
  expect((await state(page)).partPage).toBe('bass');
});

test('the bar chip says which bar shows and from when', async ({ page }) => {
  await expect(page.locator('.pp-bar-chip')).toContainText(/Bar 1 of \d+/);
  await expect(page.locator('.pp-bar-chip')).toContainText('from 0:00');
});

test('the eight edge buttons stand in a column down the right, each 44 px or more', async ({ page }) => {
  const list = await page.locator('.edge-button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.edge, text: e.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height }; }));
  expect(list.map((x) => x.id)).toEqual(['sounds', 'chords', 'beats', 'movements', 'song', 'versions', 'share', 'settings']);
  expect(list.map((x) => x.text)).toEqual(['Sounds', 'Chords', 'Beats', 'Movements', 'Song', 'Versions', 'Share', 'Settings']);
  list.forEach((b) => { expect(b.x).toBeGreaterThan(page.viewportSize().width - 100); expect(b.h).toBeGreaterThanOrEqual(43.5); expect(b.x + b.w).toBeLessThanOrEqual(page.viewportSize().width + 1); });
  const ys = list.map((b) => b.y);
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
  await expect(page.locator('.stage-tab:visible')).toHaveCount(0);
  await shot(page, 'phone-204-edge-buttons');
});

test('in Pro the Share button reads Export', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await expect(edge(page, 'share')).toContainText('Export');
  await expect(page.locator('.edge-button')).toHaveCount(8);
  const box1 = await edge(page, 'settings').boundingBox();
  expect(box1.x).toBeGreaterThan(page.viewportSize().width - 100);
});

for (const [id, title, first] of [['sounds', 'Sounds', 'The sound palette'], ['chords', 'Chords', 'Backing chords'], ['beats', 'Beats', 'Beats in your palette'], ['movements', 'Movements', 'For this part'],
  ['song', 'Song', 'Blocks and parts'], ['versions', 'Versions', null], ['share', 'Share', 'Play on a Spectrum'], ['settings', 'Settings', 'Look']]) {
  test('the ' + id + ' edge button opens its list page, with Back to the song and the mini-player', async ({ page }) => {
    await edge(page, id).click();
    const head = page.locator('.pp-header');
    await expect(head).toBeVisible();
    await expect(head.locator('.pp-title')).toHaveText(title);
    await expect(head.getByRole('button', { name: 'Back to the song' })).toBeVisible();
    await expect(head.locator('.pp-mini-play')).toBeVisible();
    await expect(head.locator('.pp-time')).toContainText('0:00');
    await expect(head.locator('.pp-part')).toContainText('Tune');
    await expect(page.locator('.topbar')).toBeHidden();
    await expect(page.locator('.edge-button').first()).toBeHidden();
    if (first) await expect(page.locator('.pp-list .pp-item').first()).toContainText(first);
    for (const b of await page.locator('.pp-header button:visible, .pp-list button:visible').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    await shot(page, 'phone-list-' + id);
    await head.getByRole('button', { name: 'Back to the song' }).click();
    await expect(page.locator('.pp-header')).toBeHidden();
    await expect(page.locator('.topbar')).toBeVisible();
    await expect(page.locator('.edge-button').first()).toBeVisible();
  });
}

test('a list page scrolls up and down under a header that stays, with the edge fade where there is more', async ({ page }) => {
  await edge(page, 'settings').click();
  await page.evaluate(() => { const l = document.querySelector('.pp-list'); for (let i = 0; i < 12; i++) l.appendChild(document.createElement('div')).style.height = '60px'; });
  const r = await page.evaluate(() => {
    const l = document.querySelector('.pp-list');
    const before = document.querySelector('.pp-header').getBoundingClientRect().y;
    l.scrollTop = 80;
    return { scrolls: l.scrollHeight > l.clientHeight, top: l.scrollTop, headY: document.querySelector('.pp-header').getBoundingClientRect().y, before, overflowY: getComputedStyle(l).overflowY };
  });
  expect(r.scrolls).toBe(true);
  expect(r.top).toBeGreaterThan(0);
  expect(r.headY).toBe(r.before);
  expect(r.overflowY).toBe('auto');
  await expect(page.locator('.pp-list')).toHaveAttribute('data-more', 'true');
});

test('the mini-player plays and stops the song and shows the time and the part', async ({ page }) => {
  await edge(page, 'sounds').click();
  await page.locator('.pp-mini-play').click();
  await expect.poll(async () => (await state(page)).playing).toBe(true);
  await expect(page.locator('.pp-mini-play')).toHaveAttribute('aria-label', 'Stop');
  await page.locator('.pp-mini-play').click();
  await expect.poll(async () => (await state(page)).playing).toBe(false);
});

test('a list item opens the stage the app has for it, under the same header, and Back to the song returns', async ({ page }) => {
  await edge(page, 'song').click();
  await page.locator('.pp-item', { hasText: 'Made for' }).click();
  expect((await state(page)).stage).toBe('song');
  await expect(page.locator('.pp-header')).toBeVisible();
  await expect(page.locator('.song-stage, .song-host').first()).toBeVisible();
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  expect((await state(page)).stage).toBe('write');
  await expect(page.locator('.pp-header')).toBeHidden();
});

test('phone-227: the palette item opens the palette page under the header, with the mini-player', async ({ page }) => {
  await edge(page, 'sounds').click();
  await page.locator('.pp-item', { hasText: 'The sound palette' }).click();
  await expect(page.locator('.pp-header')).toBeVisible();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Sound palette');
  await expect(page.locator('.pp-body .pp-pal-item').first()).toBeVisible();
});

test('a tapped note puts the quick bar in the place of the part chips: Sound, Length, Delete, Copy, More', async ({ page }) => {
  await expect(page.locator('.quick-bar')).toBeHidden();
  await tapNote(page, 0);
  const bar = page.locator('.quick-bar');
  await expect(bar).toBeVisible();
  await expect(page.locator('.write-bar .part-chip').first()).toBeHidden();
  const names = await bar.locator('.qb-button').allTextContents();
  expect(names.map((s) => s.trim())).toEqual(['Sound', 'Length', 'Delete', 'Copy', 'More']);
  for (const b of await bar.locator('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await expect(bar.locator('.qb-title')).toHaveText(/C4|C5/);
  await shot(page, 'phone-205-quick-note');
  await bar.locator('.qb-close').click();
  await expect(bar).toBeHidden();
  await expect(page.locator('.write-bar .part-chip').first()).toBeVisible();
});

test('Length steps the note one step at a time and says it in seconds and steps', async ({ page }) => {
  await tapNote(page, 0);
  await page.locator('.quick-bar [data-quick="length"]').click();
  await expect(page.locator('.qb-length-value')).toContainText('3 steps');
  await shot(page, 'phone-206-quick-length');
  await page.locator('.qb-longer').click();
  await expect(page.locator('.qb-length-value')).toContainText('4 steps');
  await page.locator('.qb-shorter').click();
  await page.locator('.qb-shorter').click();
  await expect(page.locator('.qb-length-value')).toContainText('2 steps');
  expect((await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune[0].length))).toBe(2);
  await page.locator('.qb-done').click();
  await expect(page.locator('.quick-bar [data-quick="length"]')).toBeVisible();
});

test('Sound shows the palette sounds and gives the chosen note the one tapped', async ({ page }) => {
  await tapNote(page, 1);
  await page.locator('.quick-bar [data-quick="sound"]').click();
  const sounds = page.locator('.quick-bar .qb-sound:not(.qb-palette)');
  expect(await sounds.count()).toBeGreaterThan(0);
  await expect(page.locator('.quick-bar .qb-palette')).toBeVisible();
  await shot(page, 'phone-207-quick-sound');
  const id = await sounds.first().getAttribute('data-sound');
  await sounds.first().click();
  const own = await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune[1].sound);
  expect(own).toBe(id);
});

test('Delete takes the chosen note away, Copy keeps it, and the bar goes', async ({ page }) => {
  await tapNote(page, 0);
  await page.locator('.quick-bar [data-quick="copy"]').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBe(3);
  await page.locator('.quick-bar [data-quick="delete"]').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBe(2);
  await expect(page.locator('.quick-bar')).toBeHidden();
});

test('several chosen notes ask for Sound, Move, Copy, Delete, More', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ selection: [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }, { part: 'tune', index: 2 }], note: { part: 'tune', index: 0 } }));
  const bar = page.locator('.quick-bar');
  await expect(bar).toBeVisible();
  expect((await bar.locator('.qb-button').allTextContents()).map((s) => s.trim())).toEqual(['Sound', 'Move', 'Copy', 'Delete', 'More']);
  await expect(bar.locator('.qb-title')).toHaveText('3 notes');
  await shot(page, 'phone-208-quick-several');
});

test('a chord note asks for Change chord, Longer, Copy, Delete, More', async ({ page }) => {
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const song = store.state.song;
    song.patterns[0].parts.chords = [{ row: 0, length: 8, note: 60 }];
    store.setSong(song);
    store.set({ part: 'chords', note: { part: 'chords', index: 0 }, selection: [] });
  });
  const bar = page.locator('.quick-bar');
  await expect(bar).toBeVisible();
  expect((await bar.locator('.qb-button').allTextContents()).map((s) => s.trim())).toEqual(['Change chord', 'Longer', 'Copy', 'Delete', 'More']);
  await shot(page, 'phone-210-quick-chord');
});

test('a tapped drum hit asks for Sound, Louder, Copy, Delete, More', async ({ page }) => {
  await page.locator('.part-chips:not(.cell-chips) .part-chip').nth(3).click();
  await expect(page.locator('.drum-grid')).toBeVisible();
  const box1 = page.locator('.drum-box').nth(3);
  await box1.click();
  const bar = page.locator('.quick-bar');
  await expect(bar).toBeHidden();
  await page.waitForTimeout(700); // two taps close together are a double click
  await box1.click();
  await expect(bar).toBeVisible();
  expect((await bar.locator('.qb-button').allTextContents()).map((s) => s.trim())).toEqual(['Sound', 'Louder', 'Copy', 'Delete', 'More']);
  await shot(page, 'phone-209-quick-drum');
  await bar.locator('[data-quick="delete"]').click();
  await expect(page.locator('.drum-box[aria-pressed="true"]')).toHaveCount(0);
});

test('More opens the note\'s own page, with Back to the song and the mini-player, and Back returns to the music page', async ({ page }) => {
  await tapNote(page, 0);
  await page.locator('.quick-bar [data-quick="more"]').click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('This note');
  const items = await page.locator('.pp-list .pp-item .pp-item-title').allTextContents();
  for (const w of ['Play selection', 'Play from here', 'Move up', 'Move down', 'Start', 'Length', 'Sound', 'Add movement', 'Tidy timing', 'Make a sound', 'Loop these', 'Channel', 'Copy', 'Cut', 'Paste', 'Duplicate', 'Delete', 'What is this?']) expect(items).toContain(w);
  await shot(page, 'phone-213-note-more');
  await page.locator('.pp-item', { hasText: 'Tidy timing' }).click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('Tidy timing');
  await shot(page, 'phone-214-note-tidy');
  await page.locator('.pp-up').click();
  await expect(page.locator('.pp-header .pp-title')).toHaveText('This note');
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await expect(page.locator('.pp-header')).toBeHidden();
});

test('Versions: Keep what you have now twice, and Flip appears in the top bar and swaps between the last two heard', async ({ page }) => {
  await expect(page.locator('.pp-flip')).toBeHidden();
  await edge(page, 'versions').click();
  // Keep what you have now opens its own page (board phone-265): name it, then Keep version.
  await page.locator('button.pp-keep').click();
  await page.getByRole('button', { name: 'Keep version' }).click();
  await expect(page.locator('.pp-flip')).toBeHidden();
  await page.locator('button.pp-keep').click();
  await page.getByRole('button', { name: 'Keep version' }).click();
  await expect(page.locator('.pp-mini-flip')).toBeVisible();
  await shot(page, 'phone-266-versions-flip');
  await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  await expect(page.locator('.pp-flip')).toBeVisible();
  expect((await box(page, '.pp-flip')).height).toBeGreaterThanOrEqual(43.5);
  // Edit, flip back to the version kept, flip again to the song as it was.
  await tapNote(page, 0);
  await page.locator('.quick-bar [data-quick="delete"]').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBe(2);
  await page.locator('.pp-flip').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBe(3);
  await page.locator('.pp-flip').click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.song.patterns[0].parts.tune.length)).toBe(2);
});

test('the mini-player keeps its Flip on every page', async ({ page }) => {
  await page.evaluate(() => { const s = window.App.ui.app.store; s.saveSnapshot('A'); s.saveSnapshot('B'); s.set({ part: 'tune' }); });
  for (const id of ['sounds', 'chords', 'beats', 'movements', 'song', 'share', 'settings']) {
    await edge(page, id).click();
    await expect(page.locator('.pp-mini-flip')).toBeVisible();
    await page.locator('.pp-header').getByRole('button', { name: 'Back to the song' }).click();
  }
  await shot(page, 'phone-302-flip-sounds');
});

test('no page scrolls sideways and nothing is under 44 px on the music page', async ({ page }) => {
  const r = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll('#app button, #app [role=slider], #app input')]
      .map((el) => [el, el.getBoundingClientRect()])
      .filter(([el, b]) => b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth
        && !el.closest('.roll-grid') && !el.closest('.drum-strip') && !el.closest('.chord-strip') && !el.closest('.timebar') && !el.closest('.start-host') && !el.closest('.tip, .tips, .first-tip')
        && Math.min(b.width, b.height) < 43.5)
      .map(([el, b]) => (el.getAttribute('aria-label') || el.textContent.trim() || el.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height))
  }));
  expect(r.over).toBeLessThanOrEqual(0);
  expect(r.small).toEqual([]);
});
