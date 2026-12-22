// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-025, UIX-024, EDT-004, EXP-014. The Timeline layout of the Pro Write stage
// (docs/design/pro-grid.md section 9; board desktop-58): the Layout switch offers it; the song
// runs left to right under a bar ruler with the loop as a bar over it whose ends drag; the chip's
// channels and the virtual channel are tracks with mute and solo; blocks are clips that drag
// along the song and repeat when their edge is pulled; the chosen block's notes are a piano roll
// in bars and beats with the virtual channel's notes dashed and their landing channel named; the
// "3 at once" room strip; position as bar.beat beside position - pattern - row; the hover card
// names block, pattern and clip. Switching keeps song, cursor, selection and loop and never
// stops playback. Review pictures at the board's size go to capture-out/review/timeline/.
'use strict';
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const { choice, clickChoice } = require('../helpers/toolbar-choice.js');

startInPro(test);

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
const order = (page) => page.evaluate(() => window.App.ui.app.store.state.song.positions.join(','));

// The board's song in small: four named blocks of 32 rows (2 bars), Intro, Verse, Chorus, Outro,
// played Intro Verse Chorus Verse Chorus Outro; A a bass, B a lead, C a beat from the Verse on,
// the virtual channel an echo in the Verse and Chorus; the loop over the middle four.
async function boardSong(page) {
  await page.evaluate(() => {
    const App = window.App;
    App.ui.app.store.edit((sg) => {
      const held = (n, s) => ({ note: n, sample: s, volume: 15 });
      sg.samples[0].name = 'Bass';
      sg.samples.push({ name: 'Lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 13, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(sg);
      sg.samples.push({ name: 'Drums', loop: 3, frames: [15, 12, 8, 0].map((v) => ({ tone: true, noise: true, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) }); window.App.core.storeInstruments(sg);
      sg.samples.push({ name: 'Echo', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); window.App.core.storeInstruments(sg);
      const base = sg.patterns[sg.positions[0]];
      base.rows = 32;
      ['channels'].forEach(() => { base.channels = window.App.core.songChips.cellsFrom(window.App.core.positionCells(base).map(() => Array.from({ length: 32 }, () => null))); });
      const names = ['Intro', 'Verse', 'Chorus', 'Outro'];
      sg.patterns = names.map((name, i) => {
        const p = JSON.parse(JSON.stringify(base));
        p.name = name;
        for (let r = 0; r < 32; r += 8) p.channels['1A'][r] = held(33 + i, 0);
        for (let r = 0; r < 32; r += 4) p.channels['1B'][r] = held(69 + ((r / 4) % 3) * 2, 1);
        if (i > 0) for (let r = 2; r < 32; r += 4) { p.channels['1C'][r] = held(57, 2); p.channels['1C'][r + 1] = { note: 'off' }; }
        if (i === 1 || i === 2) {
          const d = App.core.ensureVirtualList(p);
          for (let r = 3; r < 32; r += 8) d[r] = held(64 + i, 3);
        }
        return p;
      });
      sg.positions = [0, 1, 2, 1, 2, 3];
      sg.loopPosition = 1;
      sg.loopEnd = { position: 4, row: null };
      return true;
    }, null);
  });
}
async function toTimeline(page) {
  await clickChoice(page, '[data-layout="timeline"]');
  await expect(page.locator('.timeline')).toBeVisible();
}

test('the Layout switch offers Timeline on the toolbar, the View menu and command search', async ({ page }) => {
  await open(page);
  const tl = await choice(page, '[data-layout="timeline"]');
  await expect(tl).not.toHaveAttribute('aria-disabled', 'true');
  await tl.click();
  expect(await state(page, 'proLayout')).toBe('timeline');
  await expect(page.locator('.timeline')).toBeVisible();
  await expect(page.locator('.tracker')).toBeHidden();
  await expect(await choice(page, '[data-layout="timeline"]')).toHaveAttribute('aria-checked', 'true');
  await clickChoice(page, '[data-layout="standard"]');
  await expect(page.locator('.timeline')).toBeHidden();
  await expect(page.locator('.tracker')).toBeVisible();
  // command search (built from the View menu's own table)
  await page.locator('.tracker').focus();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('timeline');
  const row = page.locator('.palette-row', { hasText: 'Layout: Timeline' });
  await expect(row).toBeVisible();
  await row.click();
  await expect.poll(() => state(page, 'proLayout')).toBe('timeline');
});

test('tracks: the chip\'s channels and the virtual channel, in the grid\'s order, with mute and solo', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  const tracks = page.locator('.timeline-track');
  await expect(tracks).toHaveCount(4);
  await expect(tracks.locator('.timeline-track-letter')).toHaveText(['A', 'B', 'C', 'D']);
  await expect(tracks.nth(0)).toContainText('Left');
  await expect(tracks.nth(1)).toContainText('Lead');
  await expect(tracks.nth(3)).toContainText('Virtual');
  await clickChoice(page, '[data-order="heard"]');
  await expect(tracks.locator('.timeline-track-letter')).toHaveText(['A', 'C', 'B', 'D']);
  // mute B: the mixer's own setting, heard at once
  await page.locator('.timeline-track[data-track="B"] [data-act="mute"]').click();
  await expect(page.locator('.timeline-track[data-track="B"] [data-act="mute"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.App.ui.app.store.state.listening.mute[1])).toBe(true);
  // solo and mute of the virtual track
  await page.locator('.timeline-track[data-track="D"] [data-act="solo"]').click();
  expect(await state(page, 'virtualListening')).toBe('solo');
  await page.locator('.timeline-track[data-track="D"] [data-act="mute"]').click();
  expect(await state(page, 'virtualListening')).toBe('mute');
  await page.locator('.timeline-track[data-track="D"] [data-act="mute"]').click();
  expect(await state(page, 'virtualListening')).toBe('none');
});

test('clips: one a block on each track with notes; a click chooses it, a drag moves it, its edge pulled repeats it', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  // C has no notes in the Intro; D only in the Verse and Chorus
  await expect(page.locator('.timeline-lane[data-track="A"] .timeline-clip')).toHaveCount(6);
  await expect(page.locator('.timeline-lane[data-track="C"] .timeline-clip')).toHaveCount(5);
  await expect(page.locator('.timeline-lane[data-track="D"] .timeline-clip')).toHaveCount(4);
  await expect(page.locator('.timeline-lane[data-track="D"] .timeline-clip').first()).toHaveClass(/virtual/);
  const chorus = page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]');
  await expect(chorus).toContainText('Chorus');
  await chorus.click();
  expect(await state(page, 'position')).toBe(2);
  expect(await state(page, 'channel')).toBe(1);
  await expect(chorus).toHaveClass(/chosen/);
  // the hover card names the three names
  await chorus.hover();
  const card = page.locator('.timeline-hover');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Chorus');
  await expect(card).toContainText('pattern');
  await expect(card).toContainText('clip');
  // drag the Intro clip past the Chorus
  const intro = page.locator('.timeline-lane[data-track="A"] .timeline-clip[data-block="0"]');
  const ib = await intro.boundingBox();
  const cb = await chorus.boundingBox();
  await page.mouse.move(ib.x + 20, ib.y + ib.height / 2);
  await page.mouse.down();
  await page.mouse.move(ib.x + 60, ib.y + ib.height / 2, { steps: 4 });
  await page.mouse.move(cb.x + cb.width / 2, ib.y + ib.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(await order(page)).toBe('1,2,0,1,2,3');
  // pull the Outro's edge one clip further: it plays twice
  const outro = page.locator('.timeline-lane[data-track="A"] .timeline-clip[data-block="5"]');
  const ob = await outro.boundingBox();
  const edge = outro.locator('.timeline-clip-edge');
  const eb = await edge.boundingBox();
  await page.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2);
  await page.mouse.down();
  await page.mouse.move(eb.x + eb.width / 2 + ob.width * 0.5, eb.y + eb.height / 2, { steps: 4 });
  await page.mouse.move(eb.x + eb.width / 2 + ob.width, eb.y + eb.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(await order(page)).toBe('1,2,0,1,2,3,3');
  // undo puts it back in one step
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await order(page)).toBe('1,2,0,1,2,3');
});

// Interaction standard 1.14 (ruling on the Timeline's clips, 7 December 2026): each track's clips are
// one roving Tab stop; Page Up and Page Down go between the track's clips, as the Simple roll's notes.
test('clips by keyboard: one Tab stop a track; Page Up and Page Down go between its clips', async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, 'keys: desktop projects');
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  const stops = (letter) => page.locator(`.timeline-lane[data-track="${letter}"] .timeline-clip[tabindex="0"]`);
  for (const letter of ['A', 'B', 'C', 'D']) await expect(stops(letter), letter).toHaveCount(1);
  await expect(page.locator('.timeline-clip[tabindex="0"]')).toHaveCount(4);
  // The song is at the Intro: A's stop is its Intro; C and D have none there, so their first clip.
  await expect(stops('A')).toHaveAttribute('data-block', '0');
  await expect(stops('C')).toHaveAttribute('data-block', '1');
  await expect(stops('D')).toHaveAttribute('data-block', '1');
  // Tab goes from one track's stop to the next track's, never along a track.
  await stops('A').focus();
  await page.keyboard.press('Tab');
  await expect(stops('B')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(stops('C')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(stops('B')).toBeFocused();
  // Page Down: B's next clip, chosen as a click chooses it, and now B's stop.
  await page.keyboard.press('PageDown');
  const verse = page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="1"]');
  await expect(verse).toBeFocused();
  await expect(verse).toHaveAttribute('tabindex', '0');
  await expect(verse).toHaveClass(/chosen/);
  expect(await state(page, 'position')).toBe(1);
  expect(await state(page, 'channel')).toBe(1);
  await expect(stops('B')).toHaveCount(1);
  await page.keyboard.press('PageDown');
  await expect(page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]')).toBeFocused();
  await page.keyboard.press('PageUp');
  await expect(verse).toBeFocused();
  // The last clip: Page Down stays.
  await page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="5"]').click();
  await page.keyboard.press('PageDown');
  await expect(page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="5"]')).toBeFocused();
  // An arrow still moves the chosen block (1.4), and the focus stays on it.
  await verse.click();
  const before = await order(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => order(page)).not.toBe(before);
  await expect(page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]')).toBeFocused();
  await expect(page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]')).toContainText('Verse');
});

test('the ruler in bars and the loop bar over it; its ends drag to bar lines', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  await expect(page.locator('.timeline-ruler .timeline-bar-number')).toHaveCount(12);
  const loop = page.locator('.timeline-loop');
  await expect(loop).toContainText('bars 3 to 10');
  const end = page.locator('.timeline-loop-end');
  const eb = await end.boundingBox();
  const bar = await page.locator('.timeline-ruler .timeline-bar-number').nth(1).boundingBox();
  const barW = bar.x - (await page.locator('.timeline-ruler .timeline-bar-number').nth(0).boundingBox()).x;
  await page.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2);
  await page.mouse.down();
  await page.mouse.move(eb.x + eb.width / 2 - barW, eb.y + eb.height / 2, { steps: 4 });
  await page.mouse.move(eb.x + eb.width / 2 - barW * 2, eb.y + eb.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(loop).toContainText('bars 3 to 8');
  expect(await page.evaluate(() => window.App.core.loopOf(window.App.ui.app.store.state.song).end)).toEqual({ position: 3, row: 32 });
  const sb = await page.locator('.timeline-loop-start').boundingBox();
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await page.mouse.down();
  await page.mouse.move(sb.x + sb.width / 2 + barW, sb.y + sb.height / 2, { steps: 4 });
  await page.mouse.move(sb.x + sb.width / 2 + barW * 2, sb.y + sb.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(loop).toContainText('bars 5 to 8');
  expect(await page.evaluate(() => window.App.core.loopOf(window.App.ui.app.store.state.song).start)).toEqual({ position: 2, row: 0 });
});

test('the piano roll of the chosen block in bars and beats: the track\'s notes, the virtual notes dashed with their landing channel', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  await page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]').click();
  const roll = page.locator('.timeline-roll');
  await expect(roll.locator('.timeline-roll-title')).toContainText('Chorus');
  await expect(roll.locator('.timeline-roll-title')).toContainText('B');
  await expect(roll.locator('.timeline-roll-title')).toContainText('Lead');
  await expect(roll.locator('.timeline-roll-beat')).toContainText(['5.1', '5.2', '5.3', '5.4', '6.1']);
  await expect(roll.locator('.timeline-roll-note:not(.virtual)')).toHaveCount(8);
  const d = roll.locator('.timeline-roll-note.virtual');
  await expect(d).toHaveCount(4);
  await expect(d.first()).toHaveAttribute('data-lands', /[ABC]/);
  expect(await d.first().evaluate((el) => getComputedStyle(el).borderStyle)).toBe('dashed');
  // a click on a note puts the cursor on it
  await roll.locator('.timeline-roll-note:not(.virtual)').nth(2).click();
  expect(await state(page, 'row')).toBe(8);
  // a click on an empty place writes a note there, one undo step
  const before = await page.evaluate(() => window.App.ui.app.store.pattern().channels['1B'][1]);
  expect(before).toBe(null);
  await page.evaluate(() => window.App.ui.app.store.set({ instrument: 1 }));
  // The rows run C2 to C6 and the roll opens on the notes: take it to the top, at C6.
  await page.evaluate(() => { document.querySelector('.timeline-roll-body').scrollTop = 0; });
  const box = await roll.locator('.timeline-roll-grid').boundingBox();
  const rowW = box.width / 32;
  await page.mouse.click(box.x + rowW * 1.5, box.y + 4);
  const after = await page.evaluate(() => window.App.ui.app.store.pattern().channels['1B'][1]);
  expect(typeof after.note).toBe('number');
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await page.evaluate(() => window.App.ui.app.store.pattern().channels['1B'][1])).toBe(null);
});

test('the "3 at once" room strip: a mark a row of the chosen block, full rows marked', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  await page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]').click();
  const marks = page.locator('.timeline-room .timeline-room-mark');
  await expect(marks).toHaveCount(32);
  // row 2: A, B and C all sound
  await expect(marks.nth(2)).toHaveClass(/full/);
  await expect(page.locator('.timeline-room')).toContainText('3 at once');
});

test('position as bar.beat beside position - pattern - row; bpm beside speed', async ({ page }) => {
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  const pos = page.locator('.transport .position');
  // shown as soon as the layout is chosen, before anything else changes
  await expect(pos).toContainText('Bar 1.1');
  await page.evaluate(() => window.App.ui.app.store.set({ position: 2, row: 12 }));
  await expect(pos).toContainText('Bar 5.4');
  await expect(pos).toContainText('02');
  await expect(page.locator('.transport .tempo')).toContainText('bpm');
  // bar.beat is shown in every layout (pro-grid.md 9.5, ruled 5 December 2026): Standard keeps it.
  await clickChoice(page, '[data-layout="standard"]');
  await expect(pos).toContainText('Bar 5.4');
  await expect(pos).toContainText('02 · P02 · 0C');
});

test('switching to and from Timeline keeps song, cursor, selection and loop and never stops playback', PLATFORM, async ({ page }) => {
  await open(page);
  await boardSong(page);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 1, row: 5, channel: 1, anchor: { row: 2, channel: 0 } }));
  const song = await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song));
  // With a selection, Play plays its rows once (here 4 rows, under half a second); Repeat keeps
  // it going, so only a switch that stopped playback could stop it.
  await page.evaluate(() => window.App.ui.app.store.set({ loop: true }));
  await page.evaluate(() => window.App.ui.app.transport.toggle());
  await expect.poll(() => state(page, 'playing')).toBe(true);
  await toTimeline(page);
  expect(await state(page, 'playing')).toBe(true);
  expect(await state(page, 'position')).toBe(1);
  expect(await state(page, 'row')).toBe(5);
  expect(await state(page, 'channel')).toBe(1);
  expect(await state(page, 'anchor')).toEqual({ row: 2, channel: 0 });
  await clickChoice(page, '[data-layout="classic"]');
  expect(await state(page, 'playing')).toBe(true);
  expect(await page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song))).toBe(song);
  await clickChoice(page, '[data-layout="timeline"]');
  await page.evaluate(() => window.App.ui.app.transport.toggle());
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await state(page, 'proLayout')).toBe('timeline');
  await expect(page.locator('.timeline')).toBeVisible();
});

test('desktop heads fit their text as the board: "A · Left Bass", "C · Centre Drums", "D · Virtual Echo"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  for (const letter of ['A', 'B', 'C', 'D']) {
    const head = page.locator('.timeline-track[data-track="' + letter + '"]');
    expect(Math.round((await head.boundingBox()).width), letter).toBe(168);
    for (const part of ['.timeline-track-name', '.timeline-track-sound']) {
      const el = head.locator(part);
      const fit = await el.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, r: e.getBoundingClientRect().right, pr: e.parentElement.getBoundingClientRect().right, t: e.textContent }));
      expect(fit.sw <= fit.cw + 1 && fit.r <= fit.pr + 1, letter + part + ' ' + JSON.stringify(fit)).toBe(true);
    }
  }
  await expect(page.locator('.timeline-track[data-track="B"] .timeline-track-sound')).toHaveText('Lead');
  await expect(page.locator('.timeline-track[data-track="C"] .timeline-track-sound')).toHaveText('Drums');
});

test('the inspector\'s values stay on one line, and the status bar has one text, as the board', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await boardSong(page);
  await toTimeline(page);
  await page.evaluate(() => window.App.ui.app.store.set({ position: 2, row: 12 }));
  const values = page.locator('.timeline-cards .timeline-card-value');
  const n = await values.count();
  expect(n).toBeGreaterThan(4);
  for (let i = 0; i < n; i++) {
    const v = values.nth(i);
    const lines = await v.evaluate((e) => { const r = e.getClientRects(); const cs = getComputedStyle(e); return Math.round(e.getBoundingClientRect().height / parseFloat(cs.lineHeight || '20')) <= 1 || r.length === 1; });
    expect(lines, await v.textContent()).toBe(true);
    expect(await v.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap');
  }
  const texts = await page.locator('.status > span:not(.grow)').evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.textContent.trim() && getComputedStyle(e).visibility !== 'hidden').map((e) => e.className));
  expect(texts.filter((c) => /status-(hint|timeline)/.test(c))).toEqual(['status-hint']);
  await expect(page.locator('.status .status-hint')).toContainText('Timeline layout');
});

test('review picture: Timeline at the board\'s size (desktop-58)', async ({ page }, testInfo) => {
  const out = path.join(__dirname, '..', '..', 'capture-out', 'review', 'timeline');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await boardSong(page);
  await page.evaluate(() => { const s = window.App.ui.app.store; window.App.ui.chooseLayout(s, 'timeline'); window.App.ui.chooseOrder(s, 'heard'); s.set({ position: 2, channel: 1, row: 12, panels: { bottom: 'collapsed' } }); });
  await page.locator('.timeline-lane[data-track="B"] .timeline-clip[data-block="2"]').hover();
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-58-timeline.png') });
  // And with the pointer off the grid: no hover card.
  await page.mouse.move(1438, 898);
  await expect(page.locator('.timeline-hover:not([hidden])')).toHaveCount(0);
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-58-timeline-pointer-off.png') });
});

// Nothing in the Timeline layout's tool row is clipped or runs under the inspector;
// the row keeps Snap, minus, plus and Fit, and Zoom to the choice stays in the roll's head.
for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  test('the Timeline tool row is not clipped at ' + size.width + ' x ' + size.height, async ({ page }, testInfo) => {
    test.skip(!!testInfo.project.use.hasTouch, 'desktop projects');
    await page.setViewportSize(size);
    await open(page);
    await boardSong(page);
    await toTimeline(page);
    const rows = await page.evaluate(() => {
      const bar = document.querySelector('.editor-pro > .toolbar');
      const box = bar.getBoundingClientRect();
      const insp = document.querySelector('.inspector');
      const ib = insp && insp.getClientRects().length ? insp.getBoundingClientRect() : null;
      const right = ib ? Math.min(box.right, ib.left) : box.right;
      return Array.from(bar.querySelectorAll('button, select, input, .toolbar-label')).filter((e) => e.getClientRects().length).map((e) => {
        const r = e.getBoundingClientRect();
        return { cls: e.className, left: r.left, right: r.right, over: r.right > right + 0.5 || r.left < box.left - 0.5 };
      });
    });
    expect(rows.filter((r) => r.over)).toEqual([]);
    const shown = (sel) => page.locator('.toolbar ' + sel).evaluateAll((els) => els.filter((e) => e.getClientRects().length).length);
    expect(await shown('.timeline-zoom .ia-zoom-out')).toBe(1);
    expect(await shown('.timeline-zoom .ia-zoom-in')).toBe(1);
    expect(await shown('.timeline-zoom .ia-fit')).toBe(1);
    expect(await shown('.timeline-zoom .ia-zoom-choice')).toBe(0);
    expect(await shown('.pro-snap')).toBeGreaterThan(0);
    await expect(page.locator('.timeline-roll-zoom .ia-zoom-choice')).toBeVisible();
  });
}
