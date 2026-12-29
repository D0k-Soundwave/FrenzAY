// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-006, UIX-007, UIX-009, UIX-012, NFR-008. Command search on
// Ctrl+K, the History panel and the themes, in a real browser, from a
// folder and from a web address (board desktop-10-command-search-history,
// desktop-13-theme-high-contrast, desktop-14-theme-retro). Command search
// and History load the first time they are used; the theme chosen in
// Settings is in force at once and still there at the next visit.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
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
const box = (page) => page.getByRole('dialog', { name: 'Search commands' });
const theme = (page) => page.evaluate(() => document.getElementById('app').getAttribute('data-theme'));

test('Ctrl+K opens command search, which loads on first use; Enter runs the best match', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('palette'))).toBe(false);
  await page.keyboard.press('Control+k');
  await expect(box(page)).toBeVisible();
  expect(await page.evaluate(() => window.App.loaded('palette'))).toBe(true);
  await box(page).getByRole('combobox').fill('sett');
  await expect(box(page).getByRole('option').first()).toContainText('Settings');
  await expect(box(page).getByRole('option').first()).toContainText('Ctrl');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await expect(box(page)).toHaveCount(0);
});

test('every row shows its stage and shortcut; the arrows choose; Escape closes', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Search commands' }).click();
  await expect(box(page)).toBeVisible();
  await box(page).getByRole('combobox').fill('undo');
  const first = box(page).getByRole('option').first();
  await expect(first).toContainText('Undo');
  await expect(first).toContainText('Edit');
  await expect(first).toContainText('Z');
  await box(page).getByRole('combobox').fill('theme');
  const rows = box(page).getByRole('option');
  expect((await rows.count()) >= 4).toBe(true);
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
});

test('what was run last comes first when nothing is typed', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  await box(page).getByRole('combobox').fill('theme: retro');
  await page.keyboard.press('Enter');
  expect(await theme(page)).toBe('retro');
  await page.keyboard.press('Control+k');
  await expect(box(page).getByRole('option').first()).toContainText('Theme: Retro');
  await expect(box(page).getByText('Recent', { exact: true })).toBeVisible();
});

test('Ctrl+K does nothing while another dialog is open', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+,');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(box(page)).toHaveCount(0);
});

test('in Simple view Find anything uses the same commands', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', start: false }));
  await page.locator('.simple-find').click();
  const find = page.getByRole('dialog', { name: 'Find anything' });
  await find.getByRole('searchbox').fill('theme: high');
  await find.getByRole('option', { name: 'Theme: High contrast' }).click();
  expect(await theme(page)).toBe('contrast');
});

test('Settings > Look chooses the theme at once and it is still there at the next visit', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await theme(page)).toBe('dark');
  await page.keyboard.press('Control+,');
  const d = page.getByRole('dialog', { name: 'Settings' });
  await d.getByRole('button', { name: 'Look' }).click();
  const colours = d.getByRole('radiogroup', { name: 'Colours' });
  await expect(colours.getByRole('radio')).toHaveText(['Dark', 'Light', 'High contrast', 'Retro']);
  await colours.getByRole('radio', { name: 'High contrast' }).click();
  expect(await theme(page)).toBe('contrast');
  await expect(colours.getByRole('radio', { name: 'High contrast' })).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await theme(page)).toBe('contrast');
  // The status bar's button still steps through all four.
  await page.getByRole('button', { name: /^Theme:/ }).click();
  expect(await theme(page)).toBe('retro');
});

// The display keys act only in Pro's Write: Simple shows no key on those rows, Pro shows Alt 2 (UIX-037, the
// command table's per-view key).
test('the display rows show their Alt key in Pro and none in Simple', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Search commands' }).click();
  await box(page).getByRole('combobox').fill('piano roll');
  await expect(box(page).getByRole('option').filter({ hasText: /: Piano roll/ }).first()).toContainText('Alt 2');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', start: false }));
  await page.locator('.simple-find').click();
  const find = page.getByRole('dialog', { name: 'Find anything' });
  await find.getByRole('searchbox').fill('piano roll');
  const row = find.getByRole('option').filter({ hasText: /: Piano roll/ }).first();
  await expect(row).toBeVisible();
  await expect(row).not.toContainText('Alt');
});
test('History: opens from command search in Pro, lists changes, a click returns to a step, snapshots keep and restore', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    const where = { pattern: 0, channel: 0, row: 0 };
    store.edit(() => { window.App.ui.tracker.editCell(window.App.ui.gridPattern(store), 0, 0, { note: 60, sample: 0 }); return true; }, where);
    store.edit(() => { window.App.ui.tracker.editCell(window.App.ui.gridPattern(store), 0, 1, { note: 62, sample: 0 }); return true; }, { pattern: 0, channel: 0, row: 1 });
  });
  expect(await page.evaluate(() => window.App.loaded('palette'))).toBe(false);
  await page.keyboard.press('Control+k');
  await box(page).getByRole('combobox').fill('history');
  await page.keyboard.press('Enter');
  const panel = page.locator('.inspector.show-history');
  await expect(panel).toBeVisible();
  await expect(panel.getByText('History', { exact: true })).toBeVisible();
  await expect(panel.locator('.history-step')).toHaveCount(3);
  await expect(panel.locator('.history-step.current')).toContainText('Edit notes');
  await panel.locator('.history-step').first().getByRole('button').click();
  expect(await page.evaluate(() => window.App.ui.app.store.history())).toEqual({ undo: 0, redo: 2 });
  await expect(panel.locator('.history-step.undone')).toHaveCount(2);
  await panel.locator('.history-step').nth(2).getByRole('button').click();
  expect(await page.evaluate(() => window.App.ui.app.store.history())).toEqual({ undo: 2, redo: 0 });
  await panel.getByRole('button', { name: 'Save a snapshot' }).click();
  await expect(panel.locator('.history-snaps li')).toHaveCount(1);
  await page.evaluate(() => { const s = window.App.ui.app.store; s.undo(); });
  await panel.locator('.history-snaps button').click();
  expect(await page.evaluate(() => window.App.ui.app.store.history().redo)).toBe(0);
  await panel.getByRole('button', { name: 'History options' }).click();
  expect(await page.evaluate(() => window.App.ui.app.store.history())).toEqual({ undo: 0, redo: 0 });
});

test('History in Simple view opens as a dialog', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple', start: false }));
  await page.locator('.simple-find').click();
  const find = page.getByRole('dialog', { name: 'Find anything' });
  await find.getByRole('searchbox').fill('history');
  await find.getByRole('option').first().click();
  await expect(page.getByRole('dialog', { name: 'History' })).toBeVisible();
});

test('Ctrl+Shift+H shows the History panel', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+Shift+H');
  await expect(page.locator('.inspector.show-history .history-list')).toBeVisible();
});

test('the search field is the row itself: no box round the typed text', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  const field = box(page).getByRole('combobox');
  const style = await field.evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, border: s.borderTopWidth, shadow: s.boxShadow, outline: s.outlineStyle }; });
  expect(style.bg).toBe('rgba(0, 0, 0, 0)');
  expect(style.border).toBe('0px');
  expect(style.shadow).toBe('none');
  expect(style.outline).toBe('none');
});

test('matched letters are bold in the text colour; a shortcut is one key cap; each result has its icon', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  await box(page).getByRole('combobox').fill('hist');
  const row = box(page).getByRole('option').first();
  await expect(row).toContainText('history');
  const m = await row.locator('strong').first().evaluate((el) => { const s = getComputedStyle(el); return { weight: s.fontWeight, colour: s.color, text: getComputedStyle(el.parentElement).color }; });
  expect(Number(m.weight)).toBeGreaterThanOrEqual(600);
  expect(m.colour).toBe(m.text);
  expect(await row.locator('kbd').count()).toBe(1);
  await expect(row.locator('kbd')).toHaveText('Ctrl Shift H');
  await box(page).getByRole('combobox').fill('');
  const options = box(page).getByRole('option');
  const n = await options.count();
  for (let i = 0; i < n; i++) expect(await options.nth(i).locator('.palette-icon svg').count()).toBe(1);
});

test('History: steps after the current one are struck through and dimmed; steps are named for what changed and where', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const s = window.App.ui.app.store;
    s.set({ editMode: true, row: 0, channel: 0, field: 'note' });
  });
  await page.locator('.tracker, [role="grid"]').first().focus();
  await page.keyboard.press('z');
  await page.keyboard.press('x');
  await page.keyboard.press('Control+Shift+H');
  const panel = page.locator('.inspector.show-history');
  await expect(panel.locator('.history-step').nth(1)).toContainText('Add notes · Pattern 00');
  await page.evaluate(() => window.App.ui.app.store.undo());
  const undone = panel.locator('.history-step.undone .history-change');
  await expect(undone).toHaveCount(1);
  const look = await undone.evaluate((el) => { const s = getComputedStyle(el); return { line: s.textDecorationLine, colour: s.color, normal: getComputedStyle(el.closest('ol').querySelector('.history-step:not(.undone) .history-change')).color }; });
  expect(look.line).toBe('line-through');
  expect(look.colour).not.toBe(look.normal);
});

test('in Retro the selected segment is blue with white text and the selected song-order cell is yellow', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.App.ui.app.store.set({ theme: 'retro' }));
  const seg = page.locator('.segment[aria-checked="true"]:visible, .segment[aria-pressed="true"]:visible').first();
  await expect(seg).toBeVisible();
  await expect(seg).toHaveCSS('background-color', 'rgb(0, 0, 215)');
  await expect(seg).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.evaluate(() => window.App.ui.app.store.set({ panels: { left: 'docked' } }));
  const cell = page.locator('.order-item.selected').first();
  await expect(cell).toBeVisible();
  await expect(cell).toHaveCSS('background-color', 'rgb(255, 255, 0)');
  await expect(cell).toHaveCSS('color', 'rgb(0, 0, 0)');
  await page.evaluate(() => window.App.ui.app.store.set({ theme: 'dark' }));
  await expect(seg).not.toHaveCSS('background-color', 'rgb(0, 0, 215)');
});
