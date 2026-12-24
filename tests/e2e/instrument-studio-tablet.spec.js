// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-001, SND-002, SND-003, UIX-021. The Pro Sound stage on a tablet
// (board tablet-03, 1024 x 768): the head in one line, the lanes drawn with
// a finger or a pen, the settings in cards under the lanes, and the keyboard
// at the foot with its octave buttons and Hide. Review pictures go to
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
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet layouts only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await page.evaluate(async () => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 32 });
    const chips = window.App.presets.instrumentChips;
    song.samples = ['pluck', 'buzzBass', 'kick'].map((id) => chips.make(id)); window.App.core.storeInstruments(song);
    song.samples[1].name = 'Buzz bass';
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ view: 'pro', instrument: 1, stage: 'write' });
  });
  await page.locator('.stage-tab[data-stage="sound"]').click();
  await expect(studio(page)).toBeVisible();
  await expect(studio(page).locator('.lane-svg')).toHaveCount(4);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const studio = (page) => page.locator('section.studio');
const sample = (page) => page.evaluate(() => { const s = window.App.ui.app.store.state; return JSON.parse(JSON.stringify(window.App.core.instrumentForm.editable(s.song.samples[s.instrument]))); });
const rect = (page, sel) => page.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right }; });

// A finger: touch points sent straight to the page, as a screen does.
async function finger(page, points) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: 1 })) });
  await send('touchStart', [points[0]]);
  for (const p of points.slice(1)) await send('touchMove', [p]);
  await send('touchEnd', []);
  await cdp.detach();
}
async function laneAt(page, lane, bar, fraction) {
  const box = await studio(page).locator('.lane-svg.lane-' + lane).boundingBox();
  const bars = await page.evaluate(() => { const s = window.App.ui.app.store.state; return window.App.ui.instrumentModel.barCount(window.App.core.instrumentForm.editable(s.song.samples[s.instrument])); });
  return { x: box.x + box.width * (bar + 0.5) / bars, y: box.y + box.height * fraction };
}

test('the board line holds the name, the tools, the starting sounds and Test; the three views sit under it', async ({ page }) => {
  const head = await rect(page, '.studio-head');
  const wide = page.viewportSize().width >= 1000;
  // Upright, the starting sounds do not fit beside the name and wrap to a line of their own.
  if (wide) expect(head.h).toBeLessThanOrEqual(128);
  for (const sel of ['.studio-name', '.studio-tool[data-tool="draw"]', '.studio-tool[data-tool="line"]', '.studio-chips', '.studio-test']) {
    const r = await rect(page, sel);
    expect(r.y).toBeGreaterThanOrEqual(head.y - 1);
    if (wide) expect(r.bottom).toBeLessThanOrEqual(head.y + 66);
    expect(r.right).toBeLessThanOrEqual(page.viewportSize().width + 1);
  }
  // Every starting sound is on the row or in its More (src/ui/fold-orders.js 'pro-sound-chips').
  const onRow = await page.locator('.studio-chips .chip:visible').count();
  expect(onRow + (await page.evaluate(() => window.App.ui.foldEngines['pro-sound-chips'].state().folded.length))).toBe(9);
});

test('everything a finger must hit is at least 44 px', async ({ page }) => {
  const small = await page.locator('section.studio button, section.studio input:not([type="range"])').evaluateAll((els) => els
    .filter((e) => e.getBoundingClientRect().width > 0 && !e.classList.contains('key'))
    .map((e) => [e.getAttribute('aria-label') || e.getAttribute('data-setting') || e.textContent.trim().slice(0, 12), e.getBoundingClientRect()])
    .filter(([, r]) => Math.min(r.width, r.height) < 43.5)
    .map(([n, r]) => n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)));
  expect(small).toEqual([]);
});

test('the volume and pitch lanes show without scrolling, with the finger-and-pen words', async ({ page }) => {
  const dock = await rect(page, 'section.studio > .touch-dock');
  const pitch = await rect(page, '.lane-svg.lane-pitch');
  expect(pitch.bottom).toBeLessThanOrEqual(dock.y + 1);
  const vol = await rect(page, '.lane-svg.lane-volume');
  expect(vol.h).toBeGreaterThanOrEqual(120);
  await expect(studio(page).locator('[data-lane-row="volume"] .lane-sub span:visible')).toHaveText('draw with finger or pen');
  await expect(studio(page).locator('[data-lane-row="pitch"] .lane-sub:visible')).toHaveText('vibrato · bends');
});

test('the settings are cards under the lanes, side by side: Length and loop, Hardware envelope, Used in', async ({ page }) => {
  const cards = await studio(page).locator('.studio-panel .panel-card').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, t: e.querySelector('.card-title').textContent }; }));
  expect(cards[0].t).toBe('Length and loop');
  expect(cards[1].y).toBeCloseTo(cards[0].y, 0);
  expect(cards[1].x).toBeGreaterThan(cards[0].x + cards[0].w - 2);
  const mix = await rect(page, '.lane-svg.lane-mix');
  const panel = await rect(page, '.studio-panel');
  expect(panel.y).toBeGreaterThanOrEqual(mix.bottom - 1);
  // The settings are reached by scrolling the stage; the last card then clears the keyboard.
  await studio(page).locator('.studio-panel .panel-card').last().scrollIntoViewIfNeeded();
  const used = await rect(page, '.studio-panel .panel-card:last-child');
  const dock = await rect(page, 'section.studio > .touch-dock');
  expect(used.bottom).toBeLessThanOrEqual(dock.y + 1);
});

test('the keyboard dock sits at the foot with the octave buttons and Hide; Hide folds it and the Keys box\'s keyboard button brings it back', async ({ page }) => {
  const keys = page.locator('section.studio > .touch-dock');
  await expect(keys).toBeVisible();
  await expect(keys.locator('.key-white')).toHaveCount(15);
  for (const name of ['Octave down', 'Octave up', 'Hide']) await expect(keys.getByRole('button', { name, exact: true })).toBeVisible();
  const before = await page.evaluate(() => window.App.ui.app.store.state.octave);
  await keys.getByRole('button', { name: 'Octave up', exact: true }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.state.octave)).toBe(before + 1);
  const white = await rect(page, 'section.studio > .touch-dock .key-white');
  expect(white.w).toBeGreaterThanOrEqual(page.viewportSize().width >= 1000 ? 40 : 30);
  const dock = await rect(page, 'section.studio > .touch-dock');
  expect(dock.bottom).toBeLessThanOrEqual(page.viewportSize().height + 1);
  await keys.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(keys).toBeHidden();
  await page.locator('.keys-box .keys-keyboard').click();
  await expect(keys).toBeVisible();
});

test('a tapped key sounds the instrument and lights', async ({ page }) => {
  const key = page.locator('section.studio > .touch-dock .key-white').nth(2);
  await key.tap();
  await expect(key).toHaveClass(/lit/);
});

test('a finger draws on the Volume lane: every bar it crosses is set, and it is one step of undo', async ({ page }) => {
  const a = await laneAt(page, 'volume', 3, 0.9), b = await laneAt(page, 'volume', 8, 0.2);
  const pts = []; for (let i = 0; i <= 8; i++) pts.push({ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 });
  const before = (await sample(page)).frames.map((f) => f.volume);
  await finger(page, pts);
  const v = (await sample(page)).frames.map((f) => f.volume);
  expect(v[3]).toBeLessThanOrEqual(3);
  expect(v[8]).toBeGreaterThanOrEqual(11);
  for (let i = 4; i <= 8; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
  expect(v[0]).toBe(before[0]);
  expect(v[12]).toBe(before[12]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sample(page)).frames.map((f) => f.volume)).toEqual(before);
});

test('with the Line tool a finger draws a straight line between where it lands and where it lifts', async ({ page }) => {
  await studio(page).locator('.studio-tool[data-tool="line"]').tap();
  const a = await laneAt(page, 'volume', 0, 0.1), b = await laneAt(page, 'volume', 11, 0.9);
  const pts = []; for (let i = 0; i <= 6; i++) pts.push({ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 });
  await finger(page, pts);
  const v = (await sample(page)).frames.map((f) => f.volume);
  expect(v[0]).toBeGreaterThanOrEqual(13);
  expect(v[11]).toBeLessThanOrEqual(2);
  for (let i = 1; i <= 11; i++) expect(v[i]).toBeLessThanOrEqual(v[i - 1]);
});

test('a finger draws on the Pitch lane too, and the page does not scroll under it', async ({ page }) => {
  const a = await laneAt(page, 'pitch', 2, 0.2), b = await laneAt(page, 'pitch', 5, 0.2);
  await finger(page, [a, { x: (a.x + b.x) / 2, y: a.y }, b]);
  const p = (await sample(page)).frames.map((f) => f.pitch);
  expect(p[2]).not.toBe(0);
  expect(p[5]).not.toBe(0);
  const scrolled = await page.evaluate(() => document.querySelector('.studio-work').scrollTop + document.querySelector('.studio-main').scrollTop);
  expect(scrolled).toBe(0);
});

test('tapping a frame number on the ruler sets the loop there, with no Alt key', async ({ page }) => {
  const mark = studio(page).locator('.ruler-mark').nth(5);
  await mark.scrollIntoViewIfNeeded();
  await mark.tap();
  expect((await sample(page)).loop).toBe(5);
  await expect(studio(page).locator('[data-setting-unit="loop"]')).toHaveText(/^→/);
});

test('review pictures: the Sound stage at 1024 x 768', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-tablet-landscape', 'pictures from one project');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(REVIEW, 'tablet-03-sound.png') });
});

// A pen: pointer events of the pen kind, sent straight to the page.
async function pen(page, points) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1, pointerType: 'pen' });
  await send('mouseMoved', points[0], 0);
  await send('mousePressed', points[0], 1);
  for (const p of points.slice(1)) await send('mouseMoved', p, 1);
  await send('mouseReleased', points[points.length - 1], 0);
  await cdp.detach();
}

test('a pen draws on the Volume lane as a finger does: every bar it crosses is set, one step of undo', async ({ page }) => {
  const a = await laneAt(page, 'volume', 3, 0.9), b = await laneAt(page, 'volume', 8, 0.2);
  const pts = []; for (let i = 0; i <= 8; i++) pts.push({ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 });
  const before = (await sample(page)).frames.map((f) => f.volume);
  await pen(page, pts);
  const v = (await sample(page)).frames.map((f) => f.volume);
  expect(v[3]).toBeLessThanOrEqual(3);
  expect(v[8]).toBeGreaterThanOrEqual(11);
  for (let i = 4; i <= 8; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
  expect(v[0]).toBe(before[0]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect((await sample(page)).frames.map((f) => f.volume)).toEqual(before);
});

test('a pen draws on the Pitch lane too, and the page does not scroll under it', async ({ page }) => {
  const a = await laneAt(page, 'pitch', 2, 0.2), b = await laneAt(page, 'pitch', 5, 0.2);
  await pen(page, [a, { x: (a.x + b.x) / 2, y: a.y }, b]);
  const p = (await sample(page)).frames.map((f) => f.pitch);
  expect(p[2]).not.toBe(0);
  expect(p[5]).not.toBe(0);
  expect(await page.evaluate(() => document.querySelector('.studio-work').scrollTop + document.querySelector('.studio-main').scrollTop)).toBe(0);
});
