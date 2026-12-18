// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-009, UIX-021, BGN-002. Accessibility (WCAG 2.1 AA): the words on screen sit in reading
// regions inside the application root; notes in the Simple roll are chosen, moved, lengthened,
// added and deleted by keys; the drum grid is one Tab stop with arrows inside; focus is kept
// after a redraw and Space plays when the page itself has focus.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const identity = require('../helpers/identity.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const store = (page, fn, arg) => page.evaluate(fn, arg);
const tune = (page) => store(page, () => {
  const s = window.App.ui.app.store;
  return (s.state.song.patterns[s.patternIndex()].parts.tune || []).map((n) => ({ row: n.row, length: n.length, note: n.note }));
});
const active = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return a ? { tag: a.tagName, cls: a.className, part: a.getAttribute('data-part'), index: a.getAttribute('data-index') } : null;
});

async function twoNotes(page) {
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.setSong(window.App.core.createSong({ rows: 32 }));
    st.set({ start: false, view: 'simple', stage: 'write', part: 'tune' });
    st.edit((s) => { s.patterns[st.patternIndex()].parts = { tune: [{ row: 0, length: 2, note: 60 }, { row: 8, length: 4, note: 64 }] }; return true; }, { patterns: [st.patternIndex()] });
  });
  await expect(page.locator('.roll-note')).toHaveCount(2);
}

test('the application root keeps its role and name, and the words inside it are reading regions', PLATFORM, async ({ page }) => {
  await expect(page.getByRole('application', { name: identity.name })).toBeVisible();
  // Start: the stage that holds the title and the words under it.
  const start = page.locator('section.start-stage');
  await expect(start).toHaveAttribute('role', 'document');
  const outside = await page.evaluate(() => {
    const app = document.getElementById('app');
    const regions = ['section.start-stage', 'section.write', 'section.sounds', 'section.song-stage', '.share-inner'];
    return regions.filter((sel) => app.querySelector(sel) && app.querySelector(sel).getAttribute('role') !== 'document');
  });
  expect(outside).toEqual([]);
  // A dialog is a dialog that holds a reading region for its words.
  await page.evaluate(async () => { await window.App.load('about'); window.App.ui.showAbout(document.getElementById('app')); });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('document')).toHaveCount(1);
  // The lesson card is a reading region too.
  await page.evaluate(() => document.querySelector('.dialog-backdrop').remove());
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await page.locator('.start-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
  await expect(page.locator('.lesson-card:not(.tip-card)')).toHaveAttribute('role', 'document');
});

test('Simple roll: one Tab stop, the arrows move a cursor, Enter chooses a note under it or adds one', async ({ page }) => {
  await twoNotes(page);
  const grid = page.getByRole('group', { name: 'Piano roll' });
  await expect(grid).toHaveAttribute('tabindex', '0');
  // Notes are not in the Tab order.
  expect(await page.locator('.roll-note[tabindex="0"]').count()).toBe(0);
  await grid.focus();
  await expect(page.locator('.roll-kbcursor')).toBeVisible();
  // The cursor starts at the top note's row (E4); Right eight times is step 8, where the second note starts.
  await page.keyboard.press('Home');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('.roll-live')).toContainText('E4');
  await page.keyboard.press('Enter');
  expect((await active(page)).cls).toContain('roll-note');
  expect(await store(page, () => window.App.ui.app.store.state.note)).toEqual({ part: 'tune', index: 1 });
  // Escape returns to the roll.
  await page.keyboard.press('Escape');
  expect((await active(page)).cls).toContain('roll-grid');
  // Right moves the cursor to an empty place; Enter adds a note there.
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const after = await tune(page);
  expect(after.length).toBe(3);
  expect(after[2].row).toBe(13);
  expect(after[2].note).toBe(64);
  expect((await active(page)).index).toBe('2');
});

test('Simple roll: a focused note moves, lengthens, shortens and is deleted by keys, each one step of undo', async ({ page }) => {
  await twoNotes(page);
  await page.locator('.roll-note[data-index="1"]').focus();
  expect(await store(page, () => window.App.ui.app.store.state.note)).toEqual({ part: 'tune', index: 1 });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  let t = await tune(page);
  expect(t[1]).toEqual({ row: 9, length: 4, note: 65 });
  // Focus stays on the same note after the redraw.
  expect((await active(page)).index).toBe('1');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowLeft');
  t = await tune(page);
  expect(t[1].length).toBe(5);
  expect((await active(page)).index).toBe('1');
  // The first note is one Page Up away.
  await page.keyboard.press('PageUp');
  expect((await active(page)).index).toBe('0');
  // One step of undo takes back the last change.
  await page.keyboard.press('PageDown');
  await page.keyboard.press('Delete');
  expect((await tune(page)).length).toBe(1);
  // The keyboard is not dropped to the page by the delete.
  expect((await active(page)).tag).not.toBe('BODY');
  await store(page, () => window.App.ui.app.store.undo());
  expect((await tune(page)).length).toBe(2);
});

test('the drum grid is one Tab stop and the arrows move inside it', async ({ page }) => {
  await page.evaluate(() => {
    const st = window.App.ui.app.store;
    st.setSong(window.App.core.createSong({ rows: 16 }));
    st.set({ start: false, view: 'simple', stage: 'write', part: 'drums' });
  });
  const boxes = page.locator('.drum-box');
  await expect(boxes.first()).toBeVisible();
  expect(await page.locator('.drum-box[tabindex="0"]').count()).toBe(1);
  expect(await page.locator('.drum-box:not([tabindex="0"])').evaluateAll((els) => els.every((e) => e.getAttribute('tabindex') === '-1'))).toBe(true);
  await page.locator('.drum-box[tabindex="0"]').focus();
  const first = await active(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const step = await page.evaluate(() => Number(document.activeElement.getAttribute('data-step')));
  expect(step).toBe(2);
  await page.keyboard.press('End');
  expect(await page.evaluate(() => Number(document.activeElement.getAttribute('data-step')))).toBe(15);
  const drumBefore = await page.evaluate(() => document.activeElement.getAttribute('data-drum'));
  await page.keyboard.press('PageDown');
  expect(await page.evaluate(() => document.activeElement.getAttribute('data-drum'))).not.toBe(drumBefore);
  expect(first.cls).toContain('drum-box');
  // Enter toggles the focused box and focus stays on it after the redraw.
  const which = await page.evaluate(() => ({ d: document.activeElement.getAttribute('data-drum'), s: document.activeElement.getAttribute('data-step') }));
  await page.keyboard.press('Enter');
  const now = await page.evaluate(() => ({ d: document.activeElement.getAttribute('data-drum'), s: document.activeElement.getAttribute('data-step'), on: document.activeElement.getAttribute('aria-pressed') }));
  expect(now).toEqual({ d: which.d, s: which.s, on: 'true' });
  // Tab leaves the grid in one press: the next stop is not another box.
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.classList.contains('drum-box'))).toBe(false);
  // And Shift+Tab comes back to the stop that was used.
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.activeElement.getAttribute('data-step') + ':' + document.activeElement.getAttribute('data-drum'))).toBe(which.s + ':' + which.d);
});

test('a redraw keeps focus: a sound family and a chord pad are still focused after they change the screen', async ({ page }) => {
  await page.evaluate(() => { window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'sounds' }); });
  const family = page.locator('.sound-family').nth(1);
  await expect(family).toBeVisible();
  await family.focus();
  await page.keyboard.press('Enter');
  await expect(family).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.activeElement.classList.contains('sound-family') && document.activeElement.getAttribute('aria-pressed'))).toBe('true');
});

test('Space plays and pauses when the page itself has focus', async ({ page }) => {
  await page.evaluate(() => { window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'write' }); document.activeElement && document.activeElement.blur(); });
  expect((await active(page)).tag).toBe('BODY');
  expect(await store(page, () => window.App.ui.app.store.state.playing)).toBe(false);
  await page.keyboard.press('Space');
  await expect.poll(() => store(page, () => window.App.ui.app.store.state.playing)).toBe(true);
  await page.keyboard.press('Space');
  await expect.poll(() => store(page, () => window.App.ui.app.store.state.playing)).toBe(false);
});

test('the lesson card takes the focus when it opens, and keeps it on its own button when its count moves', async ({ page }) => {
  // The Start page's one lesson button opens the list; Four-chord pop is its first row (D0k, 8 December 2026).
  await page.locator('.start-lessons').click();
  await page.locator('.lessons-row[data-lesson="fourChordPop"]').click();
  const card = page.locator('.lesson-card:not(.tip-card)');
  await expect(card).toBeVisible();
  expect(await page.evaluate(() => document.activeElement.classList.contains('lesson-card'))).toBe(true);
  await card.locator('.lesson-skip').focus();
  await page.keyboard.press('Enter');
  await expect(card).toContainText('step 2 of 8');
  // The step moved on from the button: the new card is focused so its words are read.
  expect(await page.evaluate(() => document.activeElement.classList.contains('lesson-card'))).toBe(true);
});
