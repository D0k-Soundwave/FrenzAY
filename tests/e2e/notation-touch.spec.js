// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-005; roadmap M4.9. Board phone-07-notation; docs/15 section 5.
// Notation by touch: on a phone the lengths-and-rest row and one octave of
// keys under the score write notes at the cursor, a finger on the staff
// places the cursor and never a note, every button 44 px; on a tablet the
// duration bar's buttons are 44 px.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const layout = await page.evaluate(() => document.getElementById('app').dataset.layout);
  test.skip(layout !== 'phone' && layout !== 'tablet', 'touch layouts only');
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

// A song of one 32-row block with four notes on channel A, open for editing,
// the cursor on the first row, in Notation.
async function openNotation(page, view) {
  await page.evaluate((v) => {
    const App = window.App;
    const song = App.core.createSong({ rows: 32, speed: 6 });
    song.title = 'Touch entry test';
    song.key = { fifths: 0, mode: 'major' };
    [0, 4, 8, 12].forEach((r, i) => { song.patterns[0].channels['1A'][r] = { note: [69, 65, 72, 67][i], sample: 0 }; });
    App.ui.app.store.setSong(song);
    App.ui.app.store.set({ start: false, view: v, stage: 'write', displayMode: 'notation', position: 0, row: 16, channel: 0, editMode: true, octave: 4, entryValue: 'quarter', entryDot: false });
  }, view);
  await expect(page.locator('.score-host svg')).toBeVisible();
}
const cell = (page, row) => page.evaluate((r) => { const s = window.App.ui.app.store.state.song; const c = s.patterns[s.positions[0]].channels['1A'][r]; return c && c.note !== undefined ? c.note : null; }, row);
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);

test('phone: the pad has the lengths, a rest and the octave\'s keys, all 44 px or more, and the duration bar gives way', async ({ page }) => {
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone only');
  await openNotation(page, 'simple');
  const pad = page.locator('.entry-pad');
  await expect(pad).toBeVisible();
  await expect(page.locator('.notation-view .entry-bar')).toBeHidden();
  await expect(pad.locator('.pad-length')).toHaveCount(4);
  await expect(pad.locator('.pad-rest')).toHaveCount(1);
  await expect(pad.locator('.pad-key.white')).toHaveCount(7);
  await expect(pad.locator('.pad-key.black')).toHaveCount(5);
  const small = await pad.locator('button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label'), r.width, r.height]; }).filter(([, w, h]) => w < 44 || h < 44));
  expect(small).toEqual([]);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  // The chosen length is the pressed one.
  await pad.getByRole('button', { name: 'Eighth' }).click();
  expect(await state(page, 'entryValue')).toBe('eighth');
  await expect(pad.getByRole('button', { name: 'Eighth' })).toHaveAttribute('aria-pressed', 'true');
  await expect(pad.getByRole('button', { name: 'Quarter' })).toHaveAttribute('aria-pressed', 'false');
});

test('phone: a key writes its note of the chosen octave at the cursor, a rest a silence, and the octave buttons move the keys', async ({ page }) => {
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone only');
  await openNotation(page, 'simple');
  const pad = page.locator('.entry-pad');
  await pad.locator('.pad-key.white[data-pitch="2"]').tap();   // D
  expect(await cell(page, 16)).toBe(62);
  expect(await state(page, 'row')).toBe(20);                    // the cursor is past the quarter
  await pad.locator('.pad-key.black[data-pitch="6"]').tap();    // F sharp
  expect(await cell(page, 20)).toBe(66);
  await pad.getByRole('button', { name: 'Octave up' }).tap();
  expect(await state(page, 'octave')).toBe(5);
  await pad.locator('.pad-key.white[data-pitch="0"]').tap();    // C, an octave up
  expect(await cell(page, 24)).toBe(72);
  await pad.locator('.pad-rest').tap();
  expect(await cell(page, 28)).toBe('off');
  await pad.getByRole('button', { name: 'Octave down' }).tap();
  expect(await state(page, 'octave')).toBe(4);
});

test('phone: a tap on the staff places the cursor and writes no note', async ({ page }) => {
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone only');
  await openNotation(page, 'simple');
  await page.evaluate(() => window.App.ui.app.store.set({ row: 0 }));
  const before = await page.evaluate(() => JSON.stringify(window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])));
  const at = await page.evaluate(() => {
    const view = window.App.ui.mainViews.notation;
    const drawn = view.drawing();
    const host = document.querySelector('.score-host').getBoundingClientRect();
    const p = drawn.xOfRow(6);
    return { x: host.left + p.x, y: host.top + (p.top + p.bottom) / 2 };
  });
  await page.touchscreen.tap(at.x, at.y);
  await expect.poll(() => state(page, 'row')).toBeGreaterThan(0);
  const after = await page.evaluate(() => JSON.stringify(window.App.core.positionCells(window.App.ui.app.store.state.song.patterns[0])));
  expect(after).toBe(before);
});

test('tablet: the duration bar\'s buttons are 44 px', async ({ page }) => {
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'tablet', 'tablet only');
  await openNotation(page, 'pro');
  await expect(page.locator('.notation-view .entry-bar')).toBeVisible();
  const small = await page.locator('.notation-view .entry-bar button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label'), r.width, r.height]; }).filter(([, w, h]) => w < 44 || h < 44));
  expect(small).toEqual([]);
  await expect(page.locator('.entry-pad')).toBeHidden();
});
