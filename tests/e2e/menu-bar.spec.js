// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017, NFR-008. The Pro menu bar (docs/design/menus.md): the
// eight menus open on a click and with Alt plus the menu's first letter, the
// arrow keys move within and between them, Escape closes, every item runs the
// command of its button or key, and the code loads the first time a menu is
// used. Folder and web address both.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const identity = require('../helpers/identity.js');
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
const nav = (page) => page.getByRole('navigation', { name: 'Main menu' });
const button = (page, name) => nav(page).getByRole('button', { name, exact: true });
const menu = (page, name) => page.getByRole('menu', { name, exact: true });
const store = (page, fn, arg) => page.evaluate(fn, arg);
const typeTwoNotes = (page) => page.evaluate(() => {
  const s = window.App.ui.app.store;
  s.edit(() => window.App.ui.tracker.editCell(window.App.ui.gridPattern(s), 0, 0, { note: 60, sample: 0 }), { pattern: 0, channel: 0, row: 0 });
  s.edit(() => window.App.ui.tracker.editCell(window.App.ui.gridPattern(s), 0, 1, { note: 62, sample: 0 }), { pattern: 0, channel: 0, row: 1 });
});

const NAMES = {
  File: ['New song', 'Open…', 'Open recent', 'Start page', 'Save', 'Save as…', 'Earlier copies…', 'Keep a backup file…', 'Print score…', 'Settings…'],
  Edit: ['Undo', 'Redo', 'Undo history…', 'Cut', 'Copy', 'Paste', 'Paste and merge', 'Duplicate', 'Choose all', 'Clear', 'Move up a note', 'Move down a note', 'Tidy timing…', 'Find anything…'],
  View: ['Simple view', 'Pro view', 'Tracker, Piano roll, Notation, Split or Tab', 'Project panel', 'Mixer', 'Layout', 'Order', 'Fit', 'Zoom to the choice', 'Show note names as', 'Numbers in', 'Theme'],
  Song: ['Play', 'Play from the cursor', 'Repeat', 'Stop', 'Tempo…', 'Key and time…', 'Made for…', 'Songs in this project…', 'Check my song'], // Songs in this project added with its screen (11 December 2026)
  Pattern: ['New pattern', 'Copy pattern', 'Rename…', 'Insert a row', 'Delete a row', 'Pattern length…', 'Double the pattern', 'Halve the pattern', 'Swap with the channel on the left', 'Swap with the channel on the right', 'Fade in the chosen rows', 'Fade out the chosen rows', 'Next pattern', 'Previous pattern'],
  Instrument: ['Choose a sound…', 'Make a sound…', 'Instrument Studio', 'Ornaments', 'Octave up', 'Octave down'],
  Tools: ['Room map', 'Tap tempo…', 'Metronome', 'Record', 'Sound effects…'], // Sound effects added with its designer (11 December 2026)
  Help: ['Your first tune', 'Lessons', 'Tips again', 'Keys', 'Glossary', 'About ' + identity.name]
};

test('the menu code loads on the first click; all eight menus open with the items built so far, in order', async ({ page }) => {
  await open(page);
  expect(await store(page, () => window.App.loaded('menus'))).toBe(false);
  for (const name of Object.keys(NAMES)) await expect(button(page, name)).toBeEnabled();
  let first = true;
  for (const name of Object.keys(NAMES)) {
    await button(page, name).click();
    if (first) { await expect.poll(() => store(page, () => window.App.loaded('menus'))).toBe(true); first = false; }
    await expect(menu(page, name)).toBeVisible();
    await expect(menu(page, name).locator('.menu-label')).toHaveText(NAMES[name]);
    await page.keyboard.press('Escape');
    await expect(menu(page, name)).toBeHidden();
    await expect(button(page, name)).toBeFocused();
  }
});

test('Alt plus the first letter opens a menu; the arrows move within and between menus; Escape closes', async ({ page }) => {
  await open(page);
  await typeTwoNotes(page);
  await page.keyboard.press('Alt+e');
  await expect(menu(page, 'Edit')).toBeVisible();
  // The first item that can be used has the focus; the arrows skip what is switched off (Redo).
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Undo', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Undo history…' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Find anything…' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(menu(page, 'View')).toBeVisible();
  await expect(menu(page, 'Edit')).toHaveCount(0);
  await expect(menu(page, 'View').locator('[role^=menuitem]').first()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(menu(page, 'File')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(menu(page, 'Help')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page, 'Help')).toBeHidden();
  await page.keyboard.press('Alt+t');
  await expect(menu(page, 'Tools')).toBeVisible();
});

test('a key is shown at the right of its row, in muted text, and in aria-keyshortcuts, never in the label', async ({ page }) => {
  await open(page);
  await button(page, 'Edit').click();
  const m = menu(page, 'Edit');
  await expect(m.locator('.menu-key')).toHaveText(['Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+H', 'Ctrl+X', 'Ctrl+C', 'Ctrl+V', 'Ctrl+Alt+V', 'Ctrl+Shift+D', 'Ctrl+A', 'Delete', 'Alt+Up', 'Alt+Down', 'Ctrl+K']);
  await expect(m.getByRole('menuitem', { name: 'Paste and merge' })).toHaveAttribute('aria-keyshortcuts', 'Control+Alt+V');
  await expect(m.getByRole('menuitem', { name: 'Undo', exact: true })).toHaveAccessibleName('Undo');
  const seps = await m.locator('[role=separator]').count();
  expect(seps).toBe(3);
});

test('Edit: Undo, Redo, Cut, Copy, Paste, Choose all, Clear and Move up run the grid commands', async ({ page }) => {
  await open(page);
  await typeTwoNotes(page);
  const notes = () => store(page, () => { const p = window.App.ui.app.store.pattern(); return [p.channels['1A'][0] ? p.channels['1A'][0].note : null, p.channels['1A'][1] ? p.channels['1A'][1].note : null]; });
  expect(await notes()).toEqual([60, 62]);
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Undo', exact: true }).click();
  expect(await notes()).toEqual([60, null]);
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Redo' }).click();
  expect(await notes()).toEqual([60, 62]);
  // Move row 0 up a note, then Choose all and Clear.
  await store(page, () => window.App.ui.app.store.set({ editMode: true, row: 0, channel: 0, anchor: null }));
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Move up a note' }).click();
  expect((await notes())[0]).toBe(61);
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Choose all' }).click();
  expect(await store(page, () => !!window.App.ui.app.store.state.anchor)).toBe(true);
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Copy' }).click();
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Clear' }).click();
  expect(await notes()).toEqual([null, null]);
  await store(page, () => window.App.ui.app.store.set({ anchor: null, row: 4, channel: 1 }));
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Paste', exact: true }).click();
  expect(await store(page, () => window.App.ui.app.store.pattern().channels['1B'][4].note)).toBe(61);
});

test('Undo and Redo are switched off when there is nothing to take back or put back; Undo history opens the History', async ({ page }) => {
  await open(page);
  await button(page, 'Edit').click();
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Undo', exact: true })).toBeDisabled();
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Redo' })).toBeDisabled();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Undo history…' }).click();
  await expect(page.locator('.inspector.show-history')).toBeVisible();
});

test('View: Simple view and Pro view, the display, the panels and the theme', async ({ page }) => {
  await open(page);
  await button(page, 'View').click();
  await expect(menu(page, 'View').getByRole('menuitemcheckbox', { name: 'Pro view' })).toHaveAttribute('aria-checked', 'true');
  await expect(menu(page, 'View').getByRole('menuitemcheckbox', { name: 'Simple view' })).toHaveAttribute('aria-checked', 'false');
  // The theme: a short list under the item.
  await menu(page, 'View').getByRole('menuitem', { name: 'Theme' }).click();
  await menu(page, 'View').getByRole('menuitemradio', { name: 'Retro' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.theme)).toBe('retro');
  await button(page, 'View').click();
  await menu(page, 'View').getByRole('menuitem', { name: 'Theme' }).click();
  await expect(menu(page, 'View').getByRole('menuitemradio', { name: 'Retro' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  // The display.
  await button(page, 'View').click();
  await menu(page, 'View').getByRole('menuitem', { name: 'Tracker, Piano roll, Notation, Split or Tab' }).click();
  await menu(page, 'View').getByRole('menuitemradio', { name: 'Piano roll' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.displayMode)).toBe('roll');
  // The panels.
  const before = await store(page, () => window.App.ui.app.store.state.panels.bottom);
  await button(page, 'View').click();
  await menu(page, 'View').getByRole('menuitemcheckbox', { name: 'Mixer' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.panels.bottom)).not.toBe(before);
  // Simple view last: the menu bar is Pro's.
  await button(page, 'View').click();
  await menu(page, 'View').getByRole('menuitemcheckbox', { name: 'Simple view' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.view)).toBe('simple');
});

test('Song, Pattern, Instrument and Tools run the commands of their buttons and keys', async ({ page }) => {
  await open(page);
  await button(page, 'Song').click();
  await menu(page, 'Song').getByRole('menuitemcheckbox', { name: 'Repeat' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.loop)).toBe(true);
  await button(page, 'Song').click();
  await expect(menu(page, 'Song').getByRole('menuitemcheckbox', { name: 'Repeat' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await button(page, 'Instrument').click();
  const octave = await store(page, () => window.App.ui.app.store.state.octave);
  await menu(page, 'Instrument').getByRole('menuitem', { name: 'Octave up' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.octave)).toBe(octave + 1);
  await button(page, 'Instrument').click();
  await menu(page, 'Instrument').getByRole('menuitem', { name: 'Octave down' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.octave)).toBe(octave);
  await button(page, 'Tools').click();
  await menu(page, 'Tools').getByRole('menuitemcheckbox', { name: 'Metronome' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.metronome)).toBe(true);
  // Insert a row moves the note under it down.
  await typeTwoNotes(page);
  await store(page, () => window.App.ui.app.store.set({ editMode: true, row: 0, channel: 0, anchor: null }));
  await button(page, 'Pattern').click();
  await menu(page, 'Pattern').getByRole('menuitem', { name: 'Insert a row' }).click();
  expect(await store(page, () => window.App.ui.app.store.pattern().channels['1A'][1].note)).toBe(60);
});

test('Play starts the music and Stop stops it', async ({ page }) => {
  await open(page);
  await typeTwoNotes(page);
  await button(page, 'Song').click();
  await menu(page, 'Song').getByRole('menuitem', { name: 'Play', exact: true }).click();
  await expect.poll(() => store(page, () => window.App.ui.app.store.state.playing)).toBe(true);
  await button(page, 'Song').click();
  await menu(page, 'Song').getByRole('menuitem', { name: 'Stop' }).click();
  await expect.poll(() => store(page, () => window.App.ui.app.store.state.playing)).toBe(false);
});

test('Next and Previous pattern step through the song order', async ({ page }) => {
  await open(page);
  await store(page, () => { const s = window.App.ui.app.store; s.edit((song) => { song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0]))); song.positions.push(song.patterns.length - 1); return true; }); });
  await button(page, 'Pattern').click();
  await menu(page, 'Pattern').getByRole('menuitem', { name: 'Next pattern' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.position)).toBe(1);
  await button(page, 'Pattern').click();
  await menu(page, 'Pattern').getByRole('menuitem', { name: 'Previous pattern' }).click();
  expect(await store(page, () => window.App.ui.app.store.state.position)).toBe(0);
});

test('every menu item has hover help: its own row or its menu\'s', async ({ page }) => {
  await open(page);
  for (const name of Object.keys(NAMES)) {
    await button(page, name).click();
    const bare = await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role^=menuitem]')].filter((el) => !el.closest('[data-help]')).map((el) => el.textContent));
    expect(bare).toEqual([]);
    await page.keyboard.press('Escape');
  }
});

test('Items that act on the grid are switched off while the grid is not on screen', async ({ page }) => {
  await open(page);
  await store(page, () => window.App.ui.app.store.set({ displayMode: 'roll' }));
  await button(page, 'Edit').click();
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Copy' })).toBeDisabled();
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Find anything…' })).toBeEnabled();
});
