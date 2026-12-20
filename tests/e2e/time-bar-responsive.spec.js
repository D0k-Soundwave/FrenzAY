// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-030, ENG-011, NFR-007. The time bar in every view that shows the
// song, note lengths, and seconds and bars both shown with the View menu's
// choice: at the desktop, tablet and phone sizes. A lane for each part in
// Simple and each channel, noise and buzz in Pro; the playing line; the part
// on screen lit; a click moves there; the tracker's time column with a line at
// each whole second and the thin bars; a note's start and length on the note,
// in its hover help and in the Selected note panel. Review pictures named
// after the boards are saved to the review folder (never committed).
'use strict';
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { buildSong } = require('../helpers/time-song.js');

const REVIEW = path.join(reviewDir(), 'time-bar');
require('node:fs').mkdirSync(REVIEW, { recursive: true });

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(`window.__build = ${buildSong.toString()}`);
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.set({ start: false, follow: false, view: 'simple', stage: 'write' });
    store.setSong(window.__build(5, 32, 125));
  });
});
test.afterEach(async ({ page }, testInfo) => {
  await page.evaluate(() => { const a = window.App.ui.app; if (a.store.state.playing) a.transport.stop(); });
  expect(testInfo.errors_).toEqual([]);
});

const layoutOf = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
const sizeName = async (page) => ({ desktop: 'desktop', tablet: 'tablet', phone: 'phone' })[await layoutOf(page)];
const shot = async (page, name) => { await page.screenshot({ path: path.join(REVIEW, (await sizeName(page)) + '-' + name + '.png') }); };
const setState = (page, patch) => page.evaluate((p) => window.App.ui.app.store.set(p), patch);
const box = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const bar = (page, scope) => page.locator('.timebar[data-scope="' + scope + '"]:visible').first();

// ---------------------------------------------------------------- Simple Write

test('Simple Write: the time bar sits over the roll, lined up with it, one lane for each part', async ({ page }) => {
  const b = bar(page, 'block');
  await expect(b).toBeVisible();
  await expect(b).toHaveAttribute('data-kind', 'parts');
  await expect(b).toHaveAttribute('aria-label', 'Time bar for this block');
  await expect(b.locator('.timebar-name')).toHaveText(['Tune', 'Chords', 'Bass', 'Drums']);
  // lined up with the roll's grid, step for step
  const grid = await box(page.locator('.roll-grid:visible').first());
  const inner = await box(b.locator('.timebar-in'));
  expect(Math.abs(inner.x - grid.x)).toBeLessThan(2);
  expect(Math.abs(inner.w - grid.w)).toBeLessThan(2);
  // the lanes hold the block's notes: 8 tune, 2 chords, 4 bass, 16 drum hits (block of 32 rows)
  await expect(b.locator('.timebar-canvas')).toHaveAttribute('data-boxes', String(8 + 2 + 4 + 16));
  // and it sits above the roll, not beside it
  const roll = await box(page.locator('.roll:visible').first());
  expect(inner.y + inner.h).toBeLessThanOrEqual(roll.y + 2);
  await shot(page, '138-simple-write-time-bar');
});

test('Simple Write: seconds across the strip from the song\'s real tempo, and where the block ends', async ({ page }) => {
  const b = bar(page, 'block');
  const length = await page.evaluate(() => { const s = window.App.ui.app.store; const t = window.App.core.songTimes(s.state.song); return window.App.core.formatTime(t.blocks[0].length, 1); });
  await expect(b.locator('.timebar-end')).toHaveText('Block ends ' + length);
  const seconds = await b.locator('.timebar-ruler.lead .timebar-tick').evaluateAll((els) => els.map((e) => e.getAttribute('data-second')));
  expect(seconds[0]).toBe('0');
  expect(seconds.length).toBeGreaterThanOrEqual(2);
  // the strip's seconds are the real ones: the second mark is where 1.0 s falls in the block's rows
  const at = await page.evaluate(() => {
    const s = window.App.ui.app.store.state, c = window.App.core;
    const t = c.songTimes(s.song);
    return c.rowOfTime(t, 1).row / t.blocks[0].rows;
  });
  const inner = await box(b.locator('.timebar-in'));
  const tick = await box(b.locator('.timebar-ruler.lead .timebar-tick[data-second="1"]'));
  expect(Math.abs((tick.x - inner.x) / inner.w - at)).toBeLessThan(0.01);
});

test('Simple Write: seconds lead in Simple, with bars as the smaller second line; the block says both', async ({ page }) => {
  const b = bar(page, 'block');
  await expect(b).toHaveAttribute('data-leads', 'seconds');
  await expect(b.locator('.timebar-ruler.lead .timebar-tick').first()).toHaveText('0:00');
  await expect(b.locator('.timebar-ruler:not(.lead) .timebar-tick').first()).toHaveText('Bar 1');
  const t = await page.evaluate(() => { const s = window.App.ui.app.store.state; return window.App.core.formatTime(window.App.core.songTimes(s.song).blocks[0].length, 1); });
  await expect(page.locator('.block-bars')).toHaveText('2 bars');
  if ((await layoutOf(page)) === 'desktop') {
    await expect(page.locator('.block-time')).toHaveText(t);
    await expect(page.locator('.block-head')).toHaveAttribute('data-leads', 'seconds');
    expect((await box(page.locator('.block-time'))).x).toBeLessThan((await box(page.locator('.block-bars'))).x);
  }
  await expect(page.locator('.block-bars')).toHaveAttribute('data-bars', '2');
});

test('Simple Write: a click on the strip moves there', async ({ page }) => {
  const b = bar(page, 'block');
  const inner = await box(b.locator('.timebar-in'));
  // the strip may run wider than the screen on a touch layout (the roll scrolls): click inside what is shown
  const view = await box(b.locator('.timebar-clip'));
  const x = Math.min(inner.x + inner.w * (16.5 / 32), view.x + view.w * 0.6);
  await page.mouse.click(x, inner.y + 20);
  const row = await page.evaluate(() => window.App.ui.app.store.state.row);
  expect(row).toBe(Math.floor(((x - inner.x) / inner.w) * 32));
});

test('Simple Write: the playing line moves across the strip while it plays and shows the time', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.transport.play());
  const line = bar(page, 'block').locator('.timebar-play');
  await expect(line).toHaveAttribute('data-playing', 'true');
  await expect(line.locator('.timebar-pill')).toHaveText(/^\d:\d\d\.\d$/);
  const first = await box(line);
  await expect.poll(async () => (await box(line)).x, { message: 'the line moves' }).not.toBe(first.x);
  await shot(page, '138-simple-write-playing');
});

test('Simple Write: the part on screen is lit and the others are background items', async ({ page }) => {
  const b = bar(page, 'block');
  const canvas = b.locator('.timebar-canvas');
  // Tune is being written (the default part): its lane is drawn at full strength, the others at the background level
  const alpha = await canvas.evaluate((c) => {
    const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height; const ctx = copy.getContext('2d', { willReadFrequently: true }); ctx.drawImage(c, 0, 0);
    const r = c.getBoundingClientRect();
    const lh = parseFloat(c.parentElement.closest('.timebar').style.getPropertyValue('--timebar-lane')) || 11;
    const read = (lane) => { const y = Math.round((lane * lh + lh / 2) * (c.height / r.height)); let best = 0; const d = ctx.getImageData(0, y, c.width, 1).data; for (let i = 3; i < d.length; i += 4) best = Math.max(best, d[i]); return best; };
    return [read(0), read(1), read(2), read(3)];
  });
  expect(alpha[0]).toBeGreaterThan(240);
  expect(alpha[1]).toBeLessThan(200);
  expect(alpha[1]).toBeGreaterThan(40);
  await setState(page, { part: 'bass', backgroundLevel: 100 });
  const full = await canvas.evaluate((c) => { const copy = document.createElement('canvas'); copy.width = c.width; copy.height = c.height; const ctx = copy.getContext('2d', { willReadFrequently: true }); ctx.drawImage(c, 0, 0); const r = c.getBoundingClientRect(); const lh = parseFloat(c.closest('.timebar').style.getPropertyValue('--timebar-lane')) || 11; const y = Math.round((lh / 2) * (c.height / r.height)); const d = ctx.getImageData(0, y, c.width, 1).data; let best = 0; for (let i = 3; i < d.length; i += 4) best = Math.max(best, d[i]); return best; });
  expect(full).toBeGreaterThan(240);
});

test('Simple Write: the drum boxes carry the time over their steps', async ({ page }) => {
  // On a short screen (800 px or less) too, thinner: the boards show the time bar in every view.
  if ((await layoutOf(page)) === 'phone') {
    // Board phone-202: the Drums page has one time strip for its grid, no second strip of its own.
    await setState(page, { part: 'drums' });
    await expect(page.locator('.timebar-drums:visible')).toHaveCount(0);
    await expect(page.locator('.timebar:visible').first()).toBeVisible();
    return;
  }
  const d = page.locator('.timebar-drums:visible').first();
  await expect(d).toBeVisible();
  await expect(d.locator('.timebar-title')).toHaveText('Time');
  const first = await box(page.locator('.drum-box:visible').first());
  const inner = await box(d.locator('.timebar-in'));
  expect(Math.abs(inner.x - first.x)).toBeLessThan(3);
  await shot(page, '139-simple-drums-time-bar');
});

// ---------------------------------------------------------------- note lengths

test('a note says how long it plays, in its hover help and in the Selected note panel', async ({ page }) => {
  const info = await page.evaluate(() => {
    const s = window.App.ui.app.store.state, c = window.App.core;
    const t = c.songTimes(s.song);
    const note = s.song.patterns[0].parts.tune[1];
    return { row: note.row, start: c.formatTime(c.timeInBlock(t, 0, note.row), 1), length: c.formatLength(c.secondsOfRows(t, 0, note.row, note.row + note.length)) };
  });
  const el = page.locator('.roll-note.part-tune[data-index="1"]').first();
  await el.scrollIntoViewIfNeeded();
  await expect(el).toHaveAttribute('data-help-tip', new RegExp('starts ' + info.start.replace('.', '\\.') + ', plays ' + info.length.replace('.', '\\.')));
  await el.click();
  if ((await layoutOf(page)) === 'desktop') {
    const panel = page.locator('.note-starts-line:visible');
    await expect(panel).toContainText('Starts');
    await expect(panel).toContainText(info.start);
    await expect(page.locator('.note-length:visible')).toContainText('steps');
    await expect(page.locator('.note-seconds:visible')).toHaveText(info.length);
  } else {
    await expect(page.locator('.strip-value').first()).toContainText(info.length);
  }
  await shot(page, '138-note-start-and-length');
});

test('a note that is wide enough shows its length on it, and a narrow one leaves it to the hover help', async ({ page }) => {
  const wide = page.locator('.roll-note.part-chords .roll-note-len').first();
  await expect(wide).toHaveText(/^\d+\.\d s$/);
  await page.locator('.roll-note.part-chords').first().scrollIntoViewIfNeeded();
  // the length shows exactly where the note is wide enough for it
  const seen = await page.locator('.roll-note.part-tune').evaluateAll((els) => els.slice(0, 4).map((e) => ({ w: e.getBoundingClientRect().width, shown: getComputedStyle(e.querySelector('.roll-note-len')).display !== 'none' })));
  expect(seen.length).toBeGreaterThan(0);
  seen.forEach((n) => { if (n.w < 60) expect(n.shown).toBe(false); if (n.w > 100) expect(n.shown).toBe(true); });
});

// ---------------------------------------------------------------- Song page

test('Song page: the whole song on one strip, the block names, each block\'s length and the song\'s length', async ({ page }) => {
  await setState(page, { stage: 'song' });
  const b = bar(page, 'song');
  await expect(b).toBeVisible();
  await expect(b.locator('.timebar-title')).toHaveText('The whole song');
  await expect(b.locator('.timebar-block')).toHaveCount(5);
  await expect(b.locator('.timebar-block')).toHaveText(['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Outro']);
  const total = await page.evaluate(() => window.App.core.formatTime(window.App.core.songTimes(window.App.ui.app.store.state.song).seconds, 0));
  await expect(b.locator('.timebar-end')).toHaveText('Ends ' + total);
  // each block's tile says its length: time first, bars second
  const tile = page.locator('.song-block').first();
  await expect(tile.locator('.song-block-time')).toHaveText(/^\d:\d\d\.\d$/);
  await expect(tile.locator('.song-block-second')).toHaveText('2 bars');
  await expect(tile.locator('.song-block-plays')).toHaveText('plays once');
  // the strip spans the tiles' row exactly
  const tiles = await page.locator('.song-block:visible').evaluateAll((els) => { const a = els[0].getBoundingClientRect(), z = els[els.length - 1].getBoundingClientRect(); return { x: a.left, w: z.right - a.left }; });
  const inner = await box(b.locator('.timebar-in'));
  expect(Math.abs(inner.x - tiles.x)).toBeLessThan(3);
  expect(Math.abs(inner.w - tiles.w)).toBeLessThan(3);
  await shot(page, '140-simple-song-time-bar');
});

test('Song page: the block on screen is lit and a click on a block name moves there', async ({ page }) => {
  await setState(page, { stage: 'song', position: 2 });
  const b = bar(page, 'song');
  await expect(b.locator('.timebar-block.on')).toHaveText('Chorus');
  const lit = await box(b.locator('.timebar-lit'));
  const named = await box(b.locator('.timebar-block.on'));
  expect(Math.abs(lit.x - named.x)).toBeLessThan(3);
  await b.locator('.timebar-block', { hasText: 'Verse 2' }).dispatchEvent('click');
  expect(await page.evaluate(() => window.App.ui.app.store.state.position)).toBe(3);
});

test('Song page: a click on the strip moves to the block and row that second falls in', async ({ page }) => {
  await setState(page, { stage: 'song' });
  const b = bar(page, 'song');
  const inner = await box(b.locator('.timebar-in'));
  await page.mouse.click(inner.x + inner.w * 0.7, inner.y + 30);
  const at = await page.evaluate(() => { const s = window.App.ui.app.store.state; return { position: s.position, row: s.row }; });
  expect(at.position).toBe(3);
});

// ---------------------------------------------------------------- Pro

// The Pro strip is folded to one slim line of its own above the channel headings; a click opens its lanes
// (D0k, 14 December 2026).
async function openLanes(page) {
  const slim = page.locator('.timebar-slim:visible').first();
  await expect(slim).toBeVisible();
  if ((await slim.getAttribute('aria-expanded')) !== 'true') await slim.click();
  await expect(slim).toHaveAttribute('aria-expanded', 'true');
}

async function pro(page, layout) {
  await setState(page, { view: 'pro', stage: 'write', proLayout: layout || 'standard' });
  await openLanes(page);
  await expect(page.locator('.timebar-pro:visible').first()).toBeVisible();
}

test('Pro: the strip is one slim 28 px line the full width, straight above the channel headings; a click opens the lanes, another closes them', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'covered at the desktop and tablet sizes');
  await setState(page, { view: 'pro', stage: 'write', proLayout: 'standard', position: 1, row: 8 });
  const slim = page.locator('.timebar-slim:visible').first();
  await expect(slim).toBeVisible();
  await expect(slim).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.timebar-pro')).toBeHidden();
  // its own line under the toolbar, the toolbar's width, 28 px tall (44 under a finger, as every touch
  // control); the channel headings sit straight under it
  const tool = await box(page.locator('.toolbar:visible').first());
  const s = await box(slim);
  expect(Math.round(s.y)).toBe(Math.round(tool.y + tool.h));
  expect(Math.round(s.h)).toBe((await layoutOf(page)) === 'desktop' ? 28 : 44);
  expect(Math.abs(s.x - tool.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.w - tool.w)).toBeLessThanOrEqual(1);
  expect(Math.round((await box(page.locator('.tracker-head:visible').first())).y)).toBe(Math.round(s.y + s.h));
  // the block on screen lit across the whole song, and the cursor inside it (5 blocks of 32 rows: block 2, row 8)
  const track = await box(slim.locator('.timebar-slim-track'));
  const lit = await box(slim.locator('.timebar-slim-lit'));
  expect(Math.abs((lit.x - track.x) / track.w - 0.2)).toBeLessThan(0.02);
  expect(Math.abs(lit.w / track.w - 0.2)).toBeLessThan(0.02);
  const cursor = await box(slim.locator('.timebar-slim-cursor'));
  expect(Math.abs((cursor.x + cursor.w / 2 - track.x) / track.w - 0.25)).toBeLessThan(0.02);
  await expect(slim.locator('.timebar-slim-play')).toBeHidden();
  await slim.click();
  await expect(slim).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.timebar-pro:visible')).toHaveCount(1);
  // every block button at least 28 px, once the opened strip is laid out
  const blocks = () => page.locator('.timebar-pro:visible .timebar-block').evaluateAll((l) => l.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  await expect.poll(async () => (await blocks()).length).toBe(5);
  await expect.poll(async () => (await blocks()).filter(([w, h]) => Math.min(w, h) < 28)).toEqual([]);
  await shot(page, 'pro-slim-open');
  await slim.click();
  await expect(slim).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.timebar-pro')).toBeHidden();
  await shot(page, 'pro-slim-closed');
});

test('Pro: one lane a channel then noise and buzz, across the top, in every layout', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'the phone shows one Pro channel at a time; its bar is covered by the tablet and desktop runs');
  for (const layout of ['standard', 'classic', 'timeline']) {
    await pro(page, layout);
    const b = page.locator('.timebar-pro:visible').first();
    await expect(b).toHaveAttribute('data-kind', 'channels');
    await expect(b.locator('.timebar-name')).toHaveCount(5);
    await expect(b.locator('.timebar-name').nth(3)).toHaveText('Noise');
    await expect(b.locator('.timebar-name').nth(4)).toHaveText('Buzz');
    await expect(b.locator('.timebar-canvas')).not.toHaveAttribute('data-boxes', '0');
    await shot(page, ({ standard: '141-pro-standard', classic: '142-pro-classic', timeline: '143-pro-timeline' })[layout] + '-time-bar');
  }
});

test('Pro: bars first, with seconds as the smaller line, until the user chooses', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'covered at the desktop and tablet sizes');
  await pro(page);
  const b = page.locator('.timebar-pro:visible').first();
  await expect(b).toHaveAttribute('data-leads', 'bars');
  await expect(b.locator('.timebar-ruler.lead .timebar-tick').first()).toHaveText('1');
  await shot(page, '156-pro-bars-first');
});

test('Pro: the piano roll carries the time bar too', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'covered at the desktop and tablet sizes');
  await pro(page);
  await setState(page, { displayMode: 'roll' });
  await expect(page.locator('.proroll:visible').first()).toBeVisible();
  await expect(page.locator('.timebar-pro:visible').first()).toBeVisible();
  await shot(page, '144-pro-roll-time-bar');
});

test('Pro tracker: a time column down the rows with a line at every whole second', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'the phone tracker shows one channel without the time column');
  await pro(page);
  const model = await page.evaluate(() => {
    const s = window.App.ui.app.store.state, c = window.App.core;
    const t = c.songTimes(s.song);
    return { rows: s.song.patterns[0].rows, times: Array.from({ length: 6 }, (_, r) => c.formatTime(c.timeInBlock(t, 0, r), 2)) };
  });
  const rows = page.locator('.tracker-row[data-time]');
  await expect(rows).toHaveCount(model.rows);
  await expect(rows.nth(0)).toHaveAttribute('data-time', model.times[0]);
  await expect(rows.nth(5)).toHaveAttribute('data-time', model.times[5]);
  // the time is drawn beside the row, in the room left of the row numbers
  expect(await rows.nth(5).evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"' + model.times[5] + '"');
  // the lines: the first row at or after 0, 1, 2 and 3 seconds
  const lines = await page.locator('.tracker-row.time-line').evaluateAll((els) => els.map((e) => e.getAttribute('data-second')));
  expect(lines).toEqual(['0', '1', '2', '3']);
  expect(await page.locator('.tracker-head').first().getAttribute('data-time-head')).toBe('Time');
  await shot(page, '141-pro-tracker-time-column');
});

test('Pro tracker: thin bars beside the channels for as long as each sound is heard, and noise and buzz bars', async ({ page }) => {
  if ((await layoutOf(page)) === 'phone') test.skip(true, 'the phone tracker shows one channel without the thin bars');
  await pro(page);
  const n = await page.locator('.tracker-cell.sounding').count();
  expect(n).toBeGreaterThan(0);
  const colours = await page.locator('.tracker-cell.sounding').evaluateAll((els) => [...new Set(els.map((e) => e.style.getPropertyValue('--sound-colour')))]);
  expect(colours.length).toBeGreaterThanOrEqual(2);
  await expect(page.locator('.tracker-row.heat-noise').first()).toBeAttached();
});

// ---------------------------------------------------------------- the setting

test('the View menu\'s "Time is shown as" swaps which time leads, on every screen, and keeps the choice between Simple and Pro', async ({ page }) => {
  if ((await layoutOf(page)) !== 'desktop') {
    // on a touch layout the setting is in the More menu (boards tablet-128, phone-131)
    await page.getByRole('button', { name: 'More', exact: true }).first().click();
    await expect(page.getByRole('menuitemradio', { name: 'Seconds first' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('menuitemradio', { name: 'Bars first' }).click();
    await expect(bar(page, 'block')).toHaveAttribute('data-leads', 'bars');
    await expect(bar(page, 'block').locator('.timebar-ruler.lead .timebar-tick').first()).toHaveText('Bar 1');
    await shot(page, '155-more-menu-time-setting');
    return;
  }
  await page.getByRole('button', { name: 'View settings' }).click();
  const pop = page.getByRole('dialog', { name: 'View' });
  await expect(pop).toBeVisible();
  await expect(pop.getByText('Time is shown as')).toBeVisible();
  await expect(pop.getByRole('radio', { name: /Seconds first/ })).toHaveAttribute('aria-checked', 'true');
  await expect(pop.getByRole('radio', { name: /Bars first/ })).toHaveAttribute('aria-checked', 'false');
  await shot(page, '155-view-menu-time-setting');
  await pop.getByRole('radio', { name: /Bars first/ }).click();
  await expect(bar(page, 'block')).toHaveAttribute('data-leads', 'bars');
  await expect(bar(page, 'block').locator('.timebar-ruler.lead .timebar-tick').first()).toHaveText('Bar 1');
  if ((await layoutOf(page)) === 'desktop') {
    await expect(page.locator('.block-head')).toHaveAttribute('data-leads', 'bars');
    expect((await box(page.locator('.block-bars'))).x).toBeLessThan((await box(page.locator('.block-time'))).x);
  }
  // Pro keeps the choice now it is made: bars first there too, and seconds first when chosen again
  await page.keyboard.press('Escape');
  await setState(page, { view: 'pro' });
  await openLanes(page);
  await expect(page.locator('.timebar-pro:visible').first()).toHaveAttribute('data-leads', 'bars');
  await setState(page, { timeFirst: 'seconds' });
  await expect(page.locator('.timebar-pro:visible').first()).toHaveAttribute('data-leads', 'seconds');
  await setState(page, { view: 'simple' });
  await expect(bar(page, 'block')).toHaveAttribute('data-leads', 'seconds');
});

test('Settings holds the user\'s own default for each view, and the View menu starts from it', async ({ page }) => {
  if ((await layoutOf(page)) !== 'desktop') test.skip(true, 'Settings is opened from the Pro menu bar, which the desktop has');
  await setState(page, { view: 'pro' });
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  const d = page.getByRole('dialog', { name: 'Settings' });
  await d.locator('.settings-section', { hasText: 'Look' }).click();
  await expect(d.getByRole('radiogroup', { name: 'In Simple view' }).locator('[aria-checked="true"]')).toHaveText('Seconds');
  await expect(d.getByRole('radiogroup', { name: 'In Pro view' }).locator('[aria-checked="true"]')).toHaveText('Bars');
  await d.getByRole('radiogroup', { name: 'In Pro view' }).getByRole('radio', { name: 'Seconds' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.timeDefault)).toEqual({ simple: 'seconds', pro: 'seconds' });
  await d.getByRole('radiogroup', { name: 'In Simple view' }).getByRole('radio', { name: 'Bars' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.timeDefault)).toEqual({ simple: 'bars', pro: 'seconds' });
  await page.keyboard.press('Escape');
  await openLanes(page);
  await expect(page.locator('.timebar-pro:visible').first()).toHaveAttribute('data-leads', 'seconds');
  await setState(page, { view: 'simple' });
  await expect(bar(page, 'block')).toHaveAttribute('data-leads', 'bars');
  // kept for the next visit
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => window.App.ui.app.store.state.timeDefault)).toEqual({ simple: 'bars', pro: 'seconds' });
});

test('Settings\' background level sets how strongly faint guides are drawn, and is kept', async ({ page }) => {
  if ((await layoutOf(page)) !== 'desktop') test.skip(true, 'Settings is opened from the Pro menu bar, which the desktop has');
  expect(await page.evaluate(() => document.getElementById('app').style.getPropertyValue('--bg-items'))).toBe('0.4');
  await setState(page, { view: 'pro' });
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  const d = page.getByRole('dialog', { name: 'Settings' });
  await d.locator('.settings-section', { hasText: 'Look' }).click();
  const slider = d.getByRole('slider', { name: 'Background items' });
  await slider.fill('80');
  expect(await page.evaluate(() => window.App.ui.app.store.state.backgroundLevel)).toBe(80);
  expect(await page.evaluate(() => document.getElementById('app').style.getPropertyValue('--bg-items'))).toBe('0.8');
  await expect(d.locator('.settings-level-value')).toHaveText('80 percent');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => window.App.ui.app.store.state.backgroundLevel)).toBe(80);
});

// ---------------------------------------------------------------- the clock

test('the strip\'s times follow the song\'s tempo: a slower tempo makes the block longer', async ({ page }) => {
  const read = () => page.evaluate(() => window.App.core.songTimes(window.App.ui.app.store.state.song).blocks[0].length);
  const before = await read();
  await page.evaluate(() => window.App.ui.app.store.edit((song) => { song.bpm = 60; return true; }, window.App.ui.app.store.state.song, 'history.step.song'));
  const after = await read();
  expect(after).toBeGreaterThan(before * 1.8);
  await expect(bar(page, 'block').locator('.timebar-end')).toHaveText('Block ends ' + await page.evaluate(() => window.App.core.formatTime(window.App.core.songTimes(window.App.ui.app.store.state.song).blocks[0].length, 1)));
});

test('the strip\'s times follow the machine\'s frame rate', async ({ page }) => {
  const rates = await page.evaluate(() => {
    const c = window.App.core;
    const a = c.createSong({ rows: 16, speed: 6, target: { machine: 'ZX128' } });
    const b = c.createSong({ rows: 16, speed: 6, target: { machine: 'PENTAGON' } });
    return [c.songTimes(a).rate, c.songTimes(b).rate];
  });
  expect(rates[0]).not.toBe(rates[1]);
  expect(Math.max(...rates)).toBeGreaterThan(50);
  expect(Math.min(...rates)).toBeLessThan(49);
});
