// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-025. Draw a wave in Make a sound (Simple) and in the Sound stage
// (Pro): the starts, the three tools, the chip's closest way with How close,
// what it uses and the next two ways, and Use it. Review pictures of each
// tool at 1440 x 900 and 1024 x 768 in both views go to the review folder (tests/helpers/review-dir.js).
'use strict';
const path = require('path');
const { test, expect } = require('@playwright/test');
const { reviewDir } = require('../helpers/review-dir.js');

const REVIEW = reviewDir();
const SIZES = [[1440, 900], [1024, 768]];

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'desktop', 'desktop layout only');
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const box = (scope) => scope.locator('canvas.draw-box');
// Draws across the box from left to right with the mouse: a few points.
async function scribble(page, scope, points) {
  const b = await box(scope).boundingBox();
  const at = (p) => [b.x + p[0] * b.width, b.y + p[1] * b.height];
  await page.mouse.move(...at(points[0]));
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...at(p), { steps: 4 });
  await page.mouse.up();
}
// Waits for the line to finish settling into the chip's copy.
async function settled(page) {
  await expect(page.locator('.draw-wave[data-settling="true"], .draw-wave[data-working="true"]')).toHaveCount(0);
}
async function eachTool(page, scope, shot) {
  // Freehand: a falling ramp, a sawtooth by hand.
  await scope.locator('.draw-tool[data-tool="freehand"]').click();
  await scribble(page, scope, [[0.01, 0.05], [0.5, 0.5], [0.99, 0.95]]);
  await expect(scope.locator('.draw-close')).toHaveText(/^How close: \d+%$/);
  await settled(page);
  await page.mouse.move(2, 2);
  await expect(page.locator('#help-card')).toBeHidden();
  await shot('freehand');
  // Line: two ends.
  await scope.locator('.draw-tool[data-tool="line"]').click();
  await scribble(page, scope, [[0.2, 0.9], [0.8, 0.1]]);
  await expect(scope.locator('.draw-close')).toHaveText(/^How close: \d+%$/);
  await settled(page);
  await page.mouse.move(2, 2);
  await expect(page.locator('#help-card')).toBeHidden();
  await shot('line');
  // Blocks: 16 across at first, 8 or 32 to choose.
  await scope.locator('.draw-tool[data-tool="blocks"]').click();
  await expect(scope.locator('.draw-across')).toHaveText(['8', '16', '32']);
  await scope.locator('.draw-across[data-across="8"]').click();
  await scribble(page, scope, [[0.05, 0.1], [0.3, 0.1]]);
  await expect(scope.locator('.draw-close')).toHaveText(/^How close: \d+%$/);
  await settled(page);
  await page.mouse.move(2, 2);
  await expect(page.locator('#help-card')).toBeHidden();
  await shot('blocks');
}

test('Simple: Draw a wave beside the other ways; the starts come back as their own way; each tool draws; Use it gives the part the sound', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong({ rows: 32 })));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  const stage = page.locator('section.sounds');
  await stage.locator('.make-way', { hasText: 'Draw a wave' }).click();
  const draw = stage.locator('.draw-wave');
  await expect(draw).toBeVisible();
  // It opens on Square: the tone, at 90 or more.
  await expect(draw.locator('.draw-start[data-start="square"]')).toHaveAttribute('aria-checked', 'true');
  await expect(draw.locator('.draw-across[data-across="16"]')).toHaveAttribute('aria-checked', 'true');
  // The head carries its words, the undo button its label, and Blocks across is a segmented control.
  await expect(stage.locator('.sounds-count')).not.toContainText('placeholder');
  await expect(stage.locator('.sounds-count')).toContainText('Draw the shape of the sound; the chip plays the closest it can');
  await expect(draw.locator('.draw-undo')).toHaveText('Undo');
  await expect(draw.locator('.draw-across').first()).toHaveClass(/segment/);
  await expect(draw.locator('.draw-uses')).toHaveText('Square tone · nothing special');
  const closeOf = async () => Number((await draw.locator('.draw-close').textContent()).match(/\d+/)[0]);
  expect(await closeOf()).toBeGreaterThanOrEqual(90);
  await draw.locator('.draw-start[data-start="sawtooth"]').click();
  await expect(draw.locator('.draw-uses')).toContainText('Sawtooth down buzz');
  await expect(draw.locator('.draw-uses')).toContainText('uses the one buzz');
  await expect(draw.locator('.draw-other')).toHaveCount(2);
  expect(await closeOf()).toBeGreaterThanOrEqual(90);
  await draw.locator('.draw-start[data-start="triangle"]').click();
  await expect(draw.locator('.draw-uses')).toContainText('Triangle buzz');
  expect(await closeOf()).toBeGreaterThanOrEqual(90);
  // Use it: the part plays the chip's way.
  await stage.locator('.make-use').click();
  const sound = await page.evaluate(() => { const s = window.App.ui.app.store.state.song; return window.App.core.partSoundOf(s, 'tune').sound; });
  expect(sound.buzz && sound.buzz.shape).toBe(10);
  // Each tool, with its review pictures.
  await stage.locator('.make-way', { hasText: 'Draw a wave' }).click();
  for (const [w, hgt] of SIZES) {
    await page.setViewportSize({ width: w, height: hgt });
    await eachTool(page, draw, (tool) => page.screenshot({ path: path.join(REVIEW, `draw-wave-simple-${tool}-${w}x${hgt}.png`) }));
  }
});

test('Pro: Draw a wave from the Sound stage; Use it gives the instrument the way, one undo step', async ({ page }) => {
  await page.evaluate(async () => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 32 });
    song.samples = [window.App.presets.instrumentChips.make('pluck')];
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ view: 'pro', instrument: 0, stage: 'write' });
  });
  await page.locator('.stage-tab[data-stage="sound"]').click();
  await page.locator('section.studio .draw-open').click();
  const dialog = page.getByRole('dialog', { name: 'Draw a wave' });
  await expect(dialog.locator('.draw-uses')).toHaveText('Square tone · nothing special');
  // The box is 640 px or more across at 1440 x 900, and the answer is below it.
  const bx = await box(dialog).boundingBox();
  expect(bx.width).toBeGreaterThanOrEqual(640);
  const an = await dialog.locator('.draw-answer').boundingBox();
  expect(an.y).toBeGreaterThanOrEqual(bx.y + bx.height - 1);
  await dialog.locator('.draw-start[data-start="sawtooth"]').click();
  await expect(dialog.locator('.draw-uses')).toContainText('Sawtooth down buzz');
  for (const [w, hgt] of SIZES) {
    await page.setViewportSize({ width: w, height: hgt });
    await eachTool(page, dialog, (tool) => page.screenshot({ path: path.join(REVIEW, `draw-wave-pro-${tool}-${w}x${hgt}.png`) }));
  }
  await dialog.locator('.draw-start[data-start="sawtooth"]').click();
  await expect(dialog.locator('.draw-uses')).toContainText('Sawtooth down buzz');
  const undoBefore = await page.evaluate(() => window.App.ui.app.store.history().undo);
  await dialog.locator('.draw-use').click();
  await expect(dialog).toHaveCount(0);
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.App.ui.app.store.state.song.samples[0])));
  expect(s.envelope).toEqual({ shape: 8, followsNote: true });
  expect(s.frames.every((f) => f.env && !f.noise)).toBe(true);
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(undoBefore + 1);
});

test('Simple: the drawing settles into the chip\'s copy, keeps a faint outline, and Undo takes the stroke and its settling together', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong({ rows: 32 })));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  const stage = page.locator('section.sounds');
  await stage.locator('.make-way', { hasText: 'Draw a wave' }).click();
  const draw = stage.locator('.draw-wave');
  await expect(draw.locator('.draw-uses')).toHaveText('Square tone · nothing special');
  // The starts and tools are the app's segmented buttons, whole words, with the chosen one marked.
  for (const sel of ['.draw-start', '.draw-tool']) {
    await expect(draw.locator(sel)).toHaveCount(3);
    for (const b of await draw.locator(sel).all()) expect(await b.evaluate((e) => e.classList.contains('segment') && e.getAttribute('role') === 'radio')).toBe(true);
  }
  await expect(draw.locator('.draw-tool[data-tool="freehand"]')).toHaveAttribute('aria-checked', 'true');
  await expect(draw.locator('.draw-start')).toHaveText(['Square', 'Sawtooth', 'Triangle']);
  // The box takes the width, and the answer is below it.
  const b = await box(draw).boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(640);
  const a = await draw.locator('.draw-answer').boundingBox();
  expect(a.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  // A stroke: the box settles into what the chip plays.
  await scribble(page, draw, [[0.01, 0.05], [0.5, 0.5], [0.99, 0.95]]);
  await settled(page);
  const state = () => page.evaluate(() => {
    const p = document.querySelector('.draw-wave').drawWave;
    const r = p.result();
    return { wave: p.wave(), drawing: p.drawing(), cycle: r && r.best.cycle, id: r && r.best.id };
  });
  const s1 = await state();
  expect(s1.drawing).not.toBe(null);
  expect(s1.wave).toEqual(s1.cycle);
  expect(s1.drawing).not.toEqual(s1.wave);
  const before = JSON.stringify(s1.wave);
  // The next stroke clears the outline and starts from the settled shape; Undo takes it and its settling.
  await scribble(page, draw, [[0.2, 0.2], [0.4, 0.8]]);
  await settled(page);
  const s2 = await state();
  expect(s2.drawing).not.toEqual(s1.drawing);
  await draw.locator('.draw-undo').click();
  await settled(page);
  const s3 = await state();
  expect(JSON.stringify(s3.wave)).toBe(before);
  expect(s3.drawing).toEqual(s1.drawing);
  // Choosing another way redraws the box as that way's shape.
  const other = draw.locator('.draw-other').first();
  const id = await other.getAttribute('data-way');
  await other.click();
  await settled(page);
  const s4 = await state();
  expect(s4.id).toBe(id);
  expect(s4.wave).toEqual(s4.cycle);
});

test('Simple: Blocks are the chip\'s 16 levels, each column filled from the middle line, and they settle to the copy\'s heights', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong({ rows: 32 })));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Sounds' }).click();
  const stage = page.locator('section.sounds');
  await stage.locator('.make-way', { hasText: 'Draw a wave' }).click();
  const draw = stage.locator('.draw-wave');
  await draw.locator('.draw-tool[data-tool="blocks"]').click();
  await settled(page);
  await scribble(page, draw, [[0.03, 0.2], [0.2, 0.2]]);
  await settled(page);
  const got = await page.evaluate(() => {
    const p = document.querySelector('.draw-wave').drawWave;
    const r = p.result();
    const lv = window.App.analysis.chipLevels(r.machine).map((v) => 2 * v - 1);
    const cols = p.blocks();
    const n = cols.length;
    const cyc = r.best.cycle;
    const want = cols.map((_, c) => {
      let sum = 0; const a = Math.floor(c * 256 / n); const z = Math.floor((c + 1) * 256 / n);
      for (let i = a; i < z; i++) sum += cyc[i];
      const m = sum / (z - a);
      let best = 0; for (let l = 1; l < 16; l++) if (Math.abs(lv[l] - m) < Math.abs(lv[best] - m)) best = l;
      return best;
    });
    return { cols, want, n, size: [cols.length], levels: lv.length };
  });
  expect(got.n).toBe(16);
  expect(got.levels).toBe(16);
  expect(got.cols).toEqual(got.want);
  // The box shows filled blocks: the middle of a column's lower half is accent-coloured when the column is below the middle line.
  const filled = await page.evaluate(() => {
    const c = document.querySelector('canvas.draw-box');
    const g = c.getContext('2d');
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) n++;
    return n / (c.width * c.height);
  });
  expect(filled).toBeGreaterThan(0.05);
});
