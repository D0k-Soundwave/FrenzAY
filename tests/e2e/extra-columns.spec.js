// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-022, UIX-023. Extra columns on a channel in the Pro grid (docs/design/pro-grid.md
// section 7, boards desktop-54 and tablet-34): a channel head's menu adds a column (A2 beside A),
// says how many more fit, and shows Remove column disabled with the reason on the channel's own
// head; an extra column's menu removes it (one undo step) and mutes and solos it; a note typed in
// A2 lands in the song's extra column; a note cut by an over note (a spare column sounding over
// the line, FMT-037) is hatched, and the
// inspector's Cut by card names who cut it, with Hear it and Hear the channel alone. Review
// picture (desktop-54) goes to capture-out/review/columns/; the tablet one is in extra-columns-tablet.spec.js.
'use strict';
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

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
const heads = (page) => page.locator('.tracker .tracker-ch');
const song = (page, fn) => page.evaluate(fn);

// A bass held in A and a short kick in A2 on the board's rows: the kick, an over note, cuts the
// bass while it sounds (the one rule, FMT-037; the bass was in A2 while the leftmost column won).
async function kickOverBass(page) {
  await page.evaluate(() => {
    const App = window.App;
    const s = App.ui.app.store;
    s.edit((sg) => {
      sg.samples.push({ name: 'Kick', loop: 3, frames: [15, 13, 10, 0].map((v) => ({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) }); window.App.core.storeInstruments(sg);
      if (!App.core.extraCount(sg, 0)) App.core.addColumn(sg, 0);
      const p = sg.patterns[sg.positions[0]];
      const a2 = App.core.ensureColumnList(sg, p, 0, 1);
      // the board's rows: 00, 08, 0E, 10 and 18
      for (const r of [0, 8, 14, 16, 24]) {
        p.channels['1A'][r] = { note: 33, sample: 0 };
        a2[r] = { note: 48, sample: sg.samples.length - 1 };
      }
      return true;
    }, null);
  });
}

test('the channel head menu adds a column; Remove column on the channel\'s own head is disabled with the reason', async ({ page }) => {
  await open(page);
  await expect(heads(page)).toHaveCount(3);
  await heads(page).first().click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: /Add a column to A/ })).toBeVisible();
  const remove = menu.getByRole('menuitem', { name: /Remove column/ });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  await expect(remove).toContainText('keeps its own column');
  await expect(menu).toContainText('4 more columns can be added to A');
  await menu.getByRole('menuitem', { name: /Add a column to A/ }).click();
  await expect(heads(page)).toHaveCount(4);
  await expect(heads(page).nth(1)).toContainText('A2');
  expect(await song(page, () => window.App.ui.app.store.state.song.extraColumns)).toEqual({ '1A': 1, '1B': 0, '1C': 0 });
});

test('a note typed in A2 lands in the extra column; the extra column\'s menu mutes, solos and removes it, one undo step', async ({ page }) => {
  await open(page);
  await heads(page).first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Add a column to A/ }).click();
  await page.evaluate(() => window.App.ui.app.store.set({ editMode: true }));
  await page.locator('#cell-0-1 .f-note').click();
  await page.keyboard.press('q');
  const typed = await song(page, () => { const sg = window.App.ui.app.store.state.song; return sg.patterns[sg.positions[0]].extra['1A'][0][0]; });
  expect(typeof typed.note).toBe('number');
  expect(await song(page, () => { const sg = window.App.ui.app.store.state.song; return sg.patterns[sg.positions[0]].channels['1A'][0]; })).toBe(null);

  await heads(page).nth(1).click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: /Remove column/ })).not.toHaveAttribute('aria-disabled', 'true');
  await expect(menu).toContainText('3 more columns can be added to A');
  await menu.getByRole('menuitemcheckbox', { name: 'Mute A2' }).click();
  expect(await song(page, () => window.App.ui.app.store.state.partListening.columns)).toEqual({ mute: ['0.1'], solo: [] });
  await expect(heads(page).nth(1).locator('.listen-mute')).toHaveAttribute('aria-pressed', 'true');
  await heads(page).nth(1).click({ button: 'right' });
  await page.getByRole('menuitemcheckbox', { name: 'Solo A2' }).click();
  expect(await song(page, () => window.App.ui.app.store.state.partListening.columns.solo)).toEqual(['0.1']);

  await heads(page).nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Remove column/ }).click();
  await expect(heads(page)).toHaveCount(3);
  expect(await song(page, () => window.App.ui.app.store.state.song.extraColumns)).toBe(undefined);
  await page.evaluate(() => window.App.ui.app.store.undo());
  await expect(heads(page)).toHaveCount(4);
  expect(await song(page, () => { const sg = window.App.ui.app.store.state.song; return typeof sg.patterns[sg.positions[0]].extra['1A'][0][0].note; })).toBe('number');
});

test('a note cut by an over note is hatched, and the inspector says who cut it', async ({ page }) => {
  await open(page);
  await kickOverBass(page);
  const cut = page.locator('#cell-0-0');
  await expect(cut).toHaveClass(/\bcut\b/);
  await expect(cut).toHaveAttribute('data-cut-by', 'A2');
  // the rows the bass carries on under, the kick died away, are not cut
  await expect(page.locator('#cell-4-0')).not.toHaveClass(/\bcut\b/);
  await cut.locator('.f-note').click();
  const card = page.locator('.cut-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Cut by A2');
  await expect(card.getByRole('button', { name: 'Hear it' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Hear A alone' })).toBeVisible();
  // the inspector's Effect help lists the moves
  const help = page.locator('.fx-help');
  for (const code of ['7xyz', '8xyz', 'Cxyz', 'Dxyz']) await expect(help).toContainText(code);
});

test('the menu Mute and Solo are tick items that show their state', async ({ page }) => {
  await open(page);
  await heads(page).first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: /Add a column to A/ }).click();
  const tick = (el) => el.evaluate((e) => getComputedStyle(e, '::before').content);
  await heads(page).nth(1).click({ button: 'right' });
  let menu = page.getByRole('menu');
  const mute = menu.getByRole('menuitemcheckbox', { name: 'Mute A2' });
  const solo = menu.getByRole('menuitemcheckbox', { name: 'Solo A2' });
  await expect(mute).toHaveAttribute('aria-checked', 'false');
  expect(await tick(mute)).toBe('none');
  // the unticked label sits where the ticked one does: the slot for the tick is kept
  const before = await mute.locator('.menu-label').boundingBox();
  await mute.click();
  await heads(page).nth(1).click({ button: 'right' });
  menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Mute A2' })).toHaveAttribute('aria-checked', 'true');
  expect(await tick(menu.getByRole('menuitemcheckbox', { name: 'Mute A2' }))).not.toBe('none');
  expect(await tick(menu.getByRole('menuitemcheckbox', { name: 'Solo A2' }))).toBe('none');
  const after = await menu.getByRole('menuitemcheckbox', { name: 'Mute A2' }).locator('.menu-label').boundingBox();
  expect(Math.abs(after.x - before.x)).toBeLessThan(1.5);
  await expect(solo).toHaveAttribute('aria-checked', 'false');
});

test('the Cut by card strip shows the row of the cell and the next row with frame numbers, and a key of who sounds', async ({ page }) => {
  await open(page);
  await kickOverBass(page);
  await page.locator('#cell-0-0 .f-note').click();
  const card = page.locator('.cut-card');
  await expect(card).toBeVisible();
  const speed = await song(page, () => window.App.ui.app.store.state.song.speed);
  // two rows of frames, each frame boxed and numbered
  await expect(card.locator('.cut-frame')).toHaveCount(2 * speed);
  const numbers = await card.locator('.cut-frame-no').allTextContents();
  expect(numbers.length).toBe(2 * speed);
  expect(numbers.slice(0, 3)).toEqual(['0', '1', '2']);
  await expect(card.locator('.cut-row-label')).toHaveText(['row 00', 'row 01']);
  // the key: who sounds, by column and sound
  const key = card.locator('.cut-key');
  await expect(key).toContainText('A2 Kick');
  await expect(key).toContainText('A');
  // the frames the kick wins are the kick's colour, the rest the bass's
  const lost = await card.locator('.cut-frame.lost').count();
  expect(lost).toBeGreaterThan(0);
  expect(lost).toBeLessThan(2 * speed);
});

test('review pictures: the board song, the menu open on the A2 head, the dock folded', async ({ page }, testInfo) => {
  const out = path.join(__dirname, '..', '..', 'capture-out', 'review', 'columns');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await kickOverBass(page);
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { bottom: 'collapsed' } }));
  // the status bar shows Player time and Song size for a song of notes (it holds with extra columns too)
  await expect(page.getByText(/^Player time \d+%$/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/^Song \d+(\.\d)? KB$/)).toBeVisible();
  await page.locator('#cell-0-0 .f-note').click();
  await heads(page).nth(1).click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.screenshot({ path: path.join(out, testInfo.project.name + '-desktop-54-extra-columns.png') });
  await page.keyboard.press('Escape');
});
