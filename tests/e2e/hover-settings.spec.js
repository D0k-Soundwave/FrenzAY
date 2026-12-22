// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, UIX-040, UIX-043, UIX-037. Settings > Help (board desktop-204): Hover help (Show after a pause, or Only
// when I press F1), Pause (the hover wait, 1 to 10 s: D0k's later word, 20 December 2026, over the board's 0.5, 1 or
// 2 s), Card (Short or Full) and Text size (11, 12, 14 or 16 px at Normal). The hover text size is one stored value,
// shown in Look (board desktop-195) and in Help; it grows with the app's Text size. App settings kept on this device,
// never in a song; in force at once, with no Apply. Also the Files row of Settings, which wraps its control under its
// label, and nothing past the Settings window's edge.
'use strict';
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
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
}
const dialog = (page) => page.getByRole('dialog', { name: 'Settings' });
const state = (page, key) => page.evaluate((k) => window.App.ui.app.store.state[k], key);
async function openSettings(page, section) {
  const file = page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'File', exact: true });
  if (await file.isVisible()) await file.click();
  else {
    await page.locator('#app .menubar .menu-button').click();
    await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'File', exact: true }).click();
  }
  await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: 'Settings…' }).click();
  await expect(dialog(page)).toBeVisible();
  if (section) await dialog(page).locator('.settings-section', { hasText: section }).click();
}
const group = (d, name) => d.getByRole('radiogroup', { name, exact: true });
const chosen = (d, name) => group(d, name).locator('[aria-checked="true"]');

test.describe('Settings > Help (board desktop-204)', () => {
  test.skip(({ isMobile }) => isMobile, 'a phone shows Settings as pages of its own and has no hover');

  test('Help is a section before About, with Hover help, Pause, Card and Text size, as the board draws them', async ({ page }) => {
    await open(page);
    await openSettings(page, 'Help');
    const d = dialog(page);
    await expect(d.locator('.settings-section')).toHaveText(['Look', 'Sound', 'Keyboard and MIDI', 'Files', 'Saving', 'Help', 'About']);
    await expect(d.locator('.settings-section[aria-current="true"]')).toHaveText('Help');
    await expect(group(d, 'Hover help').getByRole('radio')).toHaveText(['Show after a pause', 'Only when I press F1']);
    await expect(chosen(d, 'Hover help')).toHaveText('Show after a pause');
    // Pause is the hover wait, a slider of whole seconds (D0k, 20 December 2026), 3 at first.
    await expect(d.getByRole('slider', { name: 'Hover help appears after' })).toHaveValue('3');
    await expect(group(d, 'Card').getByRole('radio')).toHaveText(['Short', 'Full']);
    await expect(chosen(d, 'Card')).toHaveText('Full');
    await expect(group(d, 'Text size').getByRole('radio')).toHaveText(['11', '12', '14', '16']);
    await expect(chosen(d, 'Text size')).toHaveText('12');
    // In force at once: no Apply anywhere in Settings.
    await expect(d.getByRole('button', { name: /apply/i })).toHaveCount(0);
  });

  test('each choice is kept on this device, read back on the next visit, and never in a song', async ({ page }) => {
    await open(page);
    await openSettings(page, 'Help');
    const d = dialog(page);
    await group(d, 'Hover help').getByRole('radio', { name: 'Only when I press F1' }).click();
    await group(d, 'Card').getByRole('radio', { name: 'Short' }).click();
    await group(d, 'Text size').getByRole('radio', { name: '16' }).click();
    expect(await state(page, 'hoverMode')).toBe('f1');
    expect(await state(page, 'hoverCard')).toBe('short');
    expect(await state(page, 'hoverSize')).toBe(16);
    await expect(chosen(d, 'Text size')).toHaveText('16');
    const song = await page.evaluate(() => window.App.core.writeProject ? window.App.core.writeProject(window.App.ui.app.store.state.song) : JSON.stringify(window.App.ui.app.store.state.song));
    for (const word of ['hoverMode', 'hoverCard', 'hoverSize']) expect(String(song)).not.toContain(word);
    await page.keyboard.press('Escape');
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
    expect(await state(page, 'hoverMode')).toBe('f1');
    expect(await state(page, 'hoverCard')).toBe('short');
    expect(await state(page, 'hoverSize')).toBe(16);
  });

  test('the hover text size is one value: shown in Look with its line, chosen in either place, the same in both', async ({ page }) => {
    await open(page);
    await openSettings(page, 'Look');
    const d = dialog(page);
    await expect(chosen(d, 'Hover help text')).toHaveText('12');
    await expect(d.getByText('Also in Settings > Help, with the other hover help choices.')).toBeVisible();
    await group(d, 'Hover help text').getByRole('radio', { name: '14' }).click();
    expect(await state(page, 'hoverSize')).toBe(14);
    await d.locator('.settings-section', { hasText: 'Help' }).click();
    await expect(chosen(d, 'Text size')).toHaveText('14');
    await group(d, 'Text size').getByRole('radio', { name: '11' }).click();
    await d.locator('.settings-section', { hasText: 'Look' }).click();
    await expect(chosen(d, 'Hover help text')).toHaveText('11');
  });
});

test.describe('the hover card follows the Help settings', () => {
  test.skip(({ isMobile }) => isMobile, 'hover is for a mouse');
  // The card's text, measured as drawn: its font size times the app's zoom (Text size works through the root's zoom).
  const cardText = (page) => page.evaluate(() => {
    const card = document.querySelector('#app .help-card');
    if (!card || card.hidden) return null;
    const zoom = Number(window.getComputedStyle(document.getElementById('app')).zoom) || 1;
    return { px: parseFloat(window.getComputedStyle(card).fontSize), drawn: parseFloat(window.getComputedStyle(card).fontSize) * zoom, short: card.classList.contains('short') };
  });
  async function hoverItem(page) {
    await page.evaluate(() => window.App.ui.app.store.set({ hoverWait: 1 }));
    await page.mouse.move(2, 2);
    await page.locator('#app [data-help="transport.play"]').first().hover();
  }

  test('12 px at first; the chosen size is the card\'s; it grows with Text size (12 at Larger draws 13.8)', async ({ page }) => {
    await open(page);
    await hoverItem(page);
    await expect.poll(() => cardText(page).then((c) => c && c.px)).toBe(12);
    await page.mouse.move(2, 2);
    await page.evaluate(() => window.App.ui.app.store.set({ hoverSize: 16 }));
    await hoverItem(page);
    await expect.poll(() => cardText(page).then((c) => c && c.px)).toBe(16);
    await page.mouse.move(2, 2);
    await page.evaluate(() => window.App.ui.app.store.set({ hoverSize: 12, textSize: 'larger' }));
    await hoverItem(page);
    await expect.poll(() => cardText(page).then((c) => c && Math.round(c.drawn * 10) / 10)).toBe(13.8);
  });

  test('a new hover text size is in force in the same task, before the next frame', async ({ page }) => {
    await open(page);
    const read = await page.evaluate(() => {
      const app = document.getElementById('app');
      window.App.ui.app.store.set({ hoverSize: 14 });
      return window.getComputedStyle(app).getPropertyValue('--fs-help').trim();
    });
    expect(read).toBe('14px');
  });

  test('Card: Short opens the one-line card on hover; F1 still shows the full card', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.App.ui.app.store.set({ hoverCard: 'short' }));
    await hoverItem(page);
    await expect.poll(() => cardText(page).then((c) => c && c.short)).toBe(true);
    await page.keyboard.press('F1');
    await expect.poll(() => cardText(page).then((c) => c && c.short)).toBe(false);
  });

  test('Only when I press F1: resting the mouse opens nothing; F1 shows the card for what the mouse is over; F1 again or Esc closes it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.App.ui.app.store.set({ hoverMode: 'f1' }));
    await hoverItem(page);
    await page.waitForTimeout(1600);
    expect(await cardText(page)).toBe(null);
    await page.keyboard.press('F1');
    await expect.poll(() => cardText(page).then((c) => !!c)).toBe(true);
    await expect(page.locator('#app .help-card')).toContainText('Play');
    await page.keyboard.press('F1');
    await expect.poll(() => cardText(page)).toBe(null);
    await page.keyboard.press('F1');
    await expect.poll(() => cardText(page).then((c) => !!c)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => cardText(page)).toBe(null);
  });
});

// Settings > Files at 1366 x 768 (board desktop-32): the Files to save row puts its ticks under its label, and no tick
// passes the Settings window's edge.
test.describe('the Files row at 1366 x 768', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test.skip(({ isMobile }) => isMobile, 'a phone shows Settings as pages of its own');
  test('its control is under its label, and every tick is inside the pane', async ({ page }) => {
    await open(page);
    await openSettings(page, 'Files');
    const d = dialog(page);
    const row = d.locator('.settings-row', { has: page.locator('.settings-files') });
    const what = await row.locator('.settings-what').boundingBox();
    const control = await row.locator('.settings-control').boundingBox();
    expect(control.y).toBeGreaterThanOrEqual(what.y + what.height - 0.5);
    const pane = await d.locator('.settings-pane').boundingBox();
    const right = pane.x + pane.width;
    const out = [];
    for (const tick of await d.locator('.settings-file').all()) {
      const b = await tick.boundingBox();
      if (b.x + b.width > right + 0.5) out.push(await tick.textContent());
    }
    expect(out).toEqual([]);
  });
});
