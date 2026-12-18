// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014, EDT-001. Spec: docs/design/import-export.md section 11. Where
// the user sets the song's loop: Simple's Song stage (Repeats from and Loop
// ends after, and each block's menu) and the roll's ruler inside a block;
// Pro's order list and the grid's row numbers (right-click), in the Standard and
// Classic layouts (the Timeline loop bar: timeline-layout.spec.js). A change that
// would put the end before the start is refused and the status line says
// why. The WAV's length is shown beside its times field.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  // Three blocks A, B, C of 16 steps, with a note in each so there is something to hear.
  await page.evaluate(() => {
    const core = window.App.core;
    const song = core.createSong({ title: 'Loop End', rows: 16 });
    for (let i = 1; i < 3; i++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.patterns.forEach((p, i) => { p.name = 'ABC'[i]; p.parts = { tune: [{ row: 0, length: 4, note: 60 + i }] }; });
    song.positions = [0, 1, 2];
    song.loopPosition = 0;
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ position: 0, row: 0 });
  });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const loopOf = (page) => page.evaluate(() => window.App.core.loopOf(window.App.ui.app.store.state.song));
const status = (page) => page.locator('.status-hint');
const REFUSED = 'The loop has to end after it starts. Choose a later place for the end, or an earlier one for the start.';

test('Simple Song stage: Loop ends after a block, the edges marked, and a refused end said in the status line', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').filter({ hasText: 'Song' }).click();
  const stage = page.locator('section.song-stage');
  await expect(stage.locator('.song-block').first()).toBeVisible();
  const end = stage.getByRole('combobox', { name: 'Loop ends after' });
  await expect(end).toHaveValue('2');
  await end.selectOption('1');
  expect((await loopOf(page)).end).toEqual({ position: 1, row: 16 });
  await expect(stage.locator('.song-block').nth(1)).toHaveClass(/loop-end/);
  await expect(stage.locator('.song-block').nth(0)).toHaveClass(/loop-start/);
  // Repeats from C would start the loop after its end: refused, and why.
  await stage.getByRole('combobox', { name: 'Repeats from' }).selectOption('2');
  await expect(status(page)).toHaveText(REFUSED);
  expect((await loopOf(page)).start).toEqual({ position: 0, row: 0 });
  await expect(stage.getByRole('combobox', { name: 'Repeats from' })).toHaveValue('0');
  // A block's menu sets the start at its edge.
  await stage.locator('.song-block').nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop starts here' }).click();
  expect((await loopOf(page)).start).toEqual({ position: 1, row: 0 });
});

// The ruler's loop rows moved to its own menu (interaction.md 1.6): a plain click sets the place
// the song plays from (tests/e2e/play-zoom-rules-responsive.spec.js), a right click opens the loop rows.
test('Simple roll: the ruler menu sets the loop on a step inside the block', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', stage: 'write', position: 1, row: 0 }));
  const ruler = page.locator('.roll-ruler');
  await expect(ruler).toBeVisible();
  await expect(ruler.locator('.roll-ruler-step')).toHaveCount(16);
  await ruler.locator('.roll-ruler-step').nth(7).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop ends after this step' }).click();
  expect((await loopOf(page)).end).toEqual({ position: 1, row: 8 });
  await expect(ruler.locator('.roll-ruler-step').nth(7)).toHaveClass(/loop-end/);
  // And it plays: the song to there and back.
  const frames = await page.evaluate(() => {
    const r = window.App.core.sequenceSong(window.App.ui.app.store.state.song);
    return { outro: r.outro.frames.length > 0, last: r.rows[r.rows.length - 1] };
  });
  expect(frames.outro).toBe(true);
  expect(frames.last.position).toBe(1);
  expect(frames.last.row).toBe(7);
});

test('Pro: the order list and the grid row numbers set the loop; a refused start is said', async ({ page }) => {
  // The project panel opened, as it starts folded to its rail on a screen under 1440 wide (src/ui/layout.js).
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', position: 2, row: 0, panels: { left: 'docked' } }));
  await page.evaluate(() => window.App.load('pro'));
  await page.waitForFunction(() => window.App.loaded('pro'));
  const item = page.locator('.song-order .order-item').nth(1);
  await expect(item).toBeVisible();
  await item.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop ends after this' }).click();
  expect((await loopOf(page)).end).toEqual({ position: 1, row: 16 });
  await expect(item).toHaveClass(/loop-end/);
  // A start on position C, after the end: refused.
  await page.locator('.song-order .order-item').nth(2).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop starts here' }).click();
  await expect(status(page)).toHaveText(REFUSED);
  expect((await loopOf(page)).start).toEqual({ position: 0, row: 0 });
  // A row number of the grid: the loop starts on row 4 of position A.
  await page.evaluate(() => window.App.ui.app.store.set({ position: 0, row: 0 }));
  const num = page.locator('.tracker-num').nth(4);
  await expect(num).toBeVisible();
  await num.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop starts on this row' }).click();
  expect((await loopOf(page)).start).toEqual({ position: 0, row: 4 });
  await expect(page.locator('.tracker-num').nth(4)).toHaveClass(/loop-start/);
});

test('Pro Classic layout: the row numbers set the loop start and end; a refused end is said', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro', proLayout: 'classic', position: 1, row: 0 }));
  await page.evaluate(() => window.App.load('pro'));
  await page.waitForFunction(() => window.App.loaded('pro'));
  await expect(page.locator('.tracker.classic')).toBeVisible();
  const num = (n) => page.locator('.tracker .tracker-num').nth(n);
  await num(2).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop starts on this row' }).click();
  expect((await loopOf(page)).start).toEqual({ position: 1, row: 2 });
  await expect(num(2)).toHaveClass(/loop-start/);
  await num(11).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop ends after this row' }).click();
  expect((await loopOf(page)).end).toEqual({ position: 1, row: 12 });
  await expect(num(11)).toHaveClass(/loop-end/);
  // An end before the start: refused, and why.
  await num(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Loop ends after this row' }).click();
  await expect(status(page)).toHaveText(REFUSED);
  expect((await loopOf(page)).end).toEqual({ position: 1, row: 12 });
});

test('Export: the WAV length beside the times field follows the times and the loop end', async ({ page }) => {
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Save as…' }).click();
  await page.waitForFunction(() => window.App.loaded('export'));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const wavTile = dialog.getByRole('checkbox', { name: /WAV/ }).first();
  if (!(await wavTile.isChecked())) await wavTile.check();
  const length = dialog.locator('.export-wav-length');
  await expect(length).toHaveText(/^Length: /);
  const one = await length.textContent();
  await dialog.locator('.export-wav-times').fill('3');
  await dialog.locator('.export-wav-times').dispatchEvent('change');
  await expect(length).not.toHaveText(one);
});
