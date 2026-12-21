// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-007. The Arpeggio Builder's steps (Pro Chords stage): choosing a run of steps, then Cut, Copy,
// Paste, Duplicate and Delete on it (interaction.md 1.1 and 1.3), by keys and the right-click menu on the desktop and
// by the long press's menu on touch. A plain click still sets a note; each change is one undo step.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { startInPro } = require('../helpers/start-in-pro.js');

startInPro(test);

test.beforeEach(async ({ page }, info) => {
  info.errors_ = [];
  page.on('pageerror', (e) => info.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
});
test.afterEach(async ({}, info) => { expect(info.errors_).toEqual([]); });

const steps = (page) => page.evaluate(() => window.App.ui.arpModel.read(window.App.ui.app.store.state.song.ornaments[1]).steps);
const chosen = (page) => page.evaluate(() => window.App.ui.interact.probe('arp-steps').chosen);
const cell = (page, step, semis) => page.locator('.arp-cell[data-step="' + step + '"][data-semitones="' + (semis || 0) + '"]');
const menu = (page) => page.getByRole('menu');
const isTouch = (info) => !!info.project.use.hasTouch;

async function open(page) {
  await page.evaluate(async () => {
    await window.App.load('instrument');
    const song = window.App.core.createSong({ rows: 16 });
    song.samples = [window.App.presets.instrumentChips.make('pluck')]; window.App.core.storeInstruments(song);
    song.ornaments.push({ name: 'Run', loop: 0, steps: [0, 4, 7, 12, 7, 4] });
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ view: 'pro', stage: 'write', instrument: 0, arpeggio: 1 });
  });
  const tab = page.locator('.stage-tab[data-stage="chords"]');
  if (!(await tab.isVisible())) return false;
  await tab.click();
  await expect(page.locator('section.arp')).toBeVisible();
  return true;
}

async function longPress(page, locator) {
  // On a tablet the grid scrolls up and down so every row can be reached: the step is brought into view first.
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('Ctrl+click and Shift+click choose steps without setting a note; Ctrl+C, Ctrl+V; Ctrl+X; one undo step each', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await open(page);
  await cell(page, 1).click({ modifiers: ['Control'] });
  await cell(page, 2).click({ modifiers: ['Shift'] });
  expect(await chosen(page)).toEqual(['s1', 's2']);
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4]);
  await page.keyboard.press('Control+c');
  await cell(page, 5).click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+v');
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4, 4, 7]);
  expect(await chosen(page)).toEqual(['s6', 's7']);
  await page.keyboard.press('Control+x');
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4]);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4]);
  // A plain click still sets the note, and lets the choice go.
  await cell(page, 0, 7).click();
  expect((await steps(page))[0]).toBe(7);
  expect(await chosen(page)).toEqual([]);
});

test('Ctrl+A chooses every step; Delete then takes nothing out; Esc lets them go', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await open(page);
  await cell(page, 0).click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+a');
  expect((await chosen(page)).length).toBe(6);
  await page.keyboard.press('Delete');
  expect((await steps(page)).length).toBe(6);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
});

test('the right-click menu on a step has the Edit rows; Duplicate and Delete run, one undo step each', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  await open(page);
  await cell(page, 3, 12).click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  for (const name of ['Cut', 'Copy', 'Paste', 'Duplicate', 'Delete']) await expect(menu(page).getByRole('menuitem', { name: new RegExp('^' + name) })).toBeVisible();
  await menu(page).getByRole('menuitem', { name: /^Duplicate/ }).click();
  expect(await steps(page)).toEqual([0, 4, 7, 12, 12, 7, 4]);
  await cell(page, 0).click({ button: 'right' });
  await menu(page).getByRole('menuitem', { name: /^Delete/ }).click();
  expect(await steps(page)).toEqual([4, 7, 12, 12, 7, 4]);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4]);
});

test('touch: a long press on a step opens its menu without setting a note; Copy, then Paste from another step', async ({ page }, info) => {
  test.skip(!isTouch(info), 'touch: tablet and phone projects');
  test.skip(!(await open(page)), 'the Chords stage tab is not shown at this size');
  await longPress(page, cell(page, 2));
  await expect(menu(page)).toBeVisible();
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4]);
  await menu(page).getByRole('menuitem', { name: /^Copy/ }).click();
  await longPress(page, cell(page, 4));
  await menu(page).getByRole('menuitem', { name: /^Paste/ }).click();
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 7, 4]);
  await page.evaluate(() => window.App.ui.app.store.undo());
  expect(await steps(page)).toEqual([0, 4, 7, 12, 7, 4]);
});
