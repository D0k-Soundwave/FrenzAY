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

// Board desktop-211's order, most likely first, and its one name per command (Delete, Play from here).
const NAMES = {
  File: ['Save', 'Save as…', 'New song', 'Open…', 'Open recent', 'Settings…', 'Earlier copies…', 'Keep a backup file…', 'Print score…', 'Start page'],
  Edit: ['Undo', 'Redo', 'Undo history…', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Delete', 'On the chosen notes', 'Choose all', 'Paste and merge', 'Find anything…'],
  View: ['Tracker, Piano roll, Notation, Split or Tab', 'Fit', 'Zoom to the choice', 'Project panel', 'Mixer', 'Simple view', 'Pro view', 'Layout', 'Order'],
  Song: ['Play', 'Stop', 'Play from here', 'Repeat', 'Tempo…', 'Key and time…', 'Tap tempo…', 'Made for…', 'Check my song', 'Songs in this project…'],
  Pattern: ['New pattern', 'Copy pattern', 'Rename…', 'Next pattern', 'Previous pattern', 'Insert a row', 'Delete a row', 'Pattern length…', 'Double the pattern', 'Halve the pattern'],
  Instrument: ['Choose a sound…', 'Octave up', 'Octave down', 'Make a sound…', 'Instrument Studio', 'Ornaments'],
  Tools: ['Record', 'Metronome', 'Room map', 'Sound effects…'],
  Help: ['Your first tune', 'Lessons', 'How songs work', 'See the examples', 'Keys', 'Glossary', 'Tips again', 'About ' + identity.name]
};

// Whether the rows shown are the table's rows in the table's order, with none that is not in it.
const inOrder = (shown, table) => { let at = -1; return shown.length > 0 && shown.every((x) => { at = table.indexOf(x, at + 1); return at !== -1; }); };

test('the menu code loads on the first click; all eight menus open with the items built so far, in order', async ({ page }) => {
  await open(page);
  expect(await store(page, () => window.App.loaded('menus'))).toBe(false);
  for (const name of Object.keys(NAMES)) await expect(button(page, name)).toBeEnabled();
  let first = true;
  for (const name of Object.keys(NAMES)) {
    await button(page, name).click();
    if (first) { await expect.poll(() => store(page, () => window.App.loaded('menus'))).toBe(true); first = false; }
    await expect(menu(page, name)).toBeVisible();
    // The rows of the table, in its order; a row that cannot apply in the state is left out, never greyed (UIX-037).
    const shown = await menu(page, name).locator('.menu-label').allTextContents();
    expect(inOrder(shown, NAMES[name]), name + ': ' + shown.join(' / ')).toBe(true);
    await expect(menu(page, name).locator('[role^=menuitem][disabled], [role^=menuitem][aria-disabled=true]')).toHaveCount(0);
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
  // Nothing is done to undo yet: Undo and Redo, which cannot apply are left out (UIX-037).
  await expect(m.locator('.menu-key')).toHaveText(['Ctrl+Shift+H', 'Ctrl+X', 'Ctrl+C', 'Ctrl+V', 'Ctrl+Shift+D', 'Delete', 'Ctrl+A', 'Ctrl+Alt+V', 'Ctrl+K']);
  await expect(m.getByRole('menuitem', { name: 'Paste and merge' })).toHaveAttribute('aria-keyshortcuts', 'Control+Alt+V');
  await typeTwoNotes(page);
  await page.keyboard.press('Escape');
  await button(page, 'Edit').click();
  await expect(m.getByRole('menuitem', { name: 'Undo', exact: true })).toHaveAccessibleName('Undo');
  expect(await m.locator('[role=separator]').count()).toBeGreaterThan(0);
});

test('Edit: Undo, Redo, Cut, Copy, Paste, Choose all, Delete and Move up run the grid commands', async ({ page }) => {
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
  await menu(page, 'Edit').getByRole('menuitem', { name: 'On the chosen notes' }).click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Move up a note' }).click();
  expect((await notes())[0]).toBe(61);
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Choose all' }).click();
  expect(await store(page, () => !!window.App.ui.app.store.state.anchor)).toBe(true);
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Copy' }).click();
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Delete' }).click();
  expect(await notes()).toEqual([null, null]);
  await store(page, () => window.App.ui.app.store.set({ anchor: null, row: 4, channel: 1 }));
  await button(page, 'Edit').click();
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Paste', exact: true }).click();
  expect(await store(page, () => window.App.ui.app.store.pattern().channels['1B'][4].note)).toBe(61);
});

test('Undo and Redo are switched off when there is nothing to take back or put back; Undo history opens the History', async ({ page }) => {
  await open(page);
  await button(page, 'Edit').click();
  // Nothing to take back or put back: the rows are left out, not greyed (UIX-037).
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Undo', exact: true })).toHaveCount(0);
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Redo' })).toHaveCount(0);
  await menu(page, 'Edit').getByRole('menuitem', { name: 'Undo history…' }).click();
  await expect(page.locator('.inspector.show-history')).toBeVisible();
});

test('View: Simple view and Pro view, the display, the panels and the theme', async ({ page }) => {
  await open(page);
  await button(page, 'View').click();
  await expect(menu(page, 'View').getByRole('menuitemcheckbox', { name: 'Pro view' })).toHaveAttribute('aria-checked', 'true');
  await expect(menu(page, 'View').getByRole('menuitemcheckbox', { name: 'Simple view' })).toHaveAttribute('aria-checked', 'false');
  // The theme, Note names and Numbers in are in Settings, Look (board desktop-208), not here.
  for (const name of ['Theme', 'Show note names as', 'Numbers in']) await expect(menu(page, 'View').getByRole('menuitem', { name })).toHaveCount(0);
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
  // A row that cannot apply is left out, never drawn grey (UIX-037).
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Copy' })).toHaveCount(0);
  await expect(menu(page, 'Edit').getByRole('menuitem', { name: 'Find anything…' })).toBeEnabled();
});
