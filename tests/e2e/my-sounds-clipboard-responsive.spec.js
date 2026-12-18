// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-017. My sounds on the shared layer (interaction.md 1.1 and 1.3): choosing sounds, then Cut, Copy,
// Paste, Duplicate and Delete, by keys and the right-click menu on the desktop and by the long press's menu on touch.
// A plain click still uses the sound; Cut takes the sounds away at once and Delete asks first, as Remove does; one
// press of the list's Undo brings back what one Cut or Delete took. A sound copied in the library pastes here too.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test.beforeEach(async ({ page }, info) => {
  info.errors_ = [];
  page.on('pageerror', (e) => info.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }),
    a.setSetting('my-sounds', ['Glass', 'Bell', 'Low'].map((n, i) => ({ id: 'mine-' + (i + 1), name: n, category: 'lead', added: 10 - i, from: { how: 'made' }, sound: { volume: 'F|C' } }))),
    a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
  ])));
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ start: false, view: 'simple', stage: 'sounds', part: 'tune' }));
  await page.locator('section.sounds .sound-family', { hasText: 'My sounds' }).click();
  await expect(card(page, 'Low')).toBeVisible();
});
test.afterEach(async ({}, info) => { expect(info.errors_).toEqual([]); });

const card = (page, name) => page.locator('[data-ia-view="my-sounds"] [data-ia-item]', { hasText: name }).first();
const names = (page) => page.locator('[data-ia-view="my-sounds"] [data-ia-item] .sound-name').allTextContents();
const chosen = (page) => page.evaluate(() => window.App.ui.interact.probe('my-sounds').chosen.length);
const used = (page) => page.evaluate(() => window.App.ui.soundsModel.choiceOf(window.App.ui.app.store.state.song, 'tune').id);
const menu = (page) => page.getByRole('menu');
const isTouch = (info) => !!info.project.use.hasTouch;

async function longPress(page, locator) {
  // On a phone the list scrolls to reach every sound: the one pressed is brought into view first.
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('a plain click uses the sound; Ctrl+click only chooses; Ctrl+C, Ctrl+V keep copies; Ctrl+X takes them away and Undo brings them back', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await card(page, 'Glass').locator('.mine-pick').click();
  const first = await used(page);
  await card(page, 'Low').locator('.mine-pick').click({ modifiers: ['Control'] });
  expect(await used(page)).toBe(first);
  expect(await chosen(page)).toBe(2);
  await page.keyboard.press('Control+C');
  await page.keyboard.press('Control+V');
  expect((await names(page)).length).toBe(5);
  await page.keyboard.press('Control+X');
  expect((await names(page)).length).toBe(3);
  await page.locator('.mine-undo button').click();
  expect((await names(page)).length).toBe(5);
});

test('Ctrl+A chooses every sound; Delete asks first and takes them only on Remove; Esc lets them go', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  await card(page, 'Bell').locator('.mine-pick').click();
  await page.keyboard.press('Control+A');
  expect(await chosen(page)).toBe(3);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toBe(0);
  await card(page, 'Bell').locator('.mine-pick').click();
  await page.keyboard.press('Delete');
  const ask = page.locator('.dialog.mine-remove');
  await expect(ask).toBeVisible();
  expect((await names(page)).length).toBe(3);
  await ask.getByRole('button', { name: 'Remove' }).click();
  await expect.poll(async () => (await names(page)).length).toBe(2);
});

test('the right-click menu has the Edit rows; Duplicate keeps a copy; a sound copied in the library pastes here', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse: desktop projects');
  await card(page, 'Low').locator('.mine-pick').click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  await menu(page).locator('[data-ia-cmd="duplicate"]').click();
  await expect.poll(async () => (await names(page)).filter((n) => n === 'Low').length).toBe(2);
  await page.evaluate(() => window.App.ui.interact.put('sounds', { sounds: [{ name: 'Organ', sound: { volume: 'C|8' } }] }, 'sounds'));
  await card(page, 'Glass').locator('.mine-pick').click({ button: 'right' });
  await menu(page).locator('[data-ia-cmd="paste"]').click();
  await expect.poll(async () => (await names(page)).includes('Organ')).toBe(true);
});

test('touch: a long press on a sound opens its menu; Copy, then Paste keeps a copy', async ({ page }, info) => {
  test.skip(!isTouch(info), 'touch: tablet and phone projects');
  await longPress(page, card(page, 'Bell').locator('.mine-pick'));
  await expect(menu(page)).toBeVisible();
  await menu(page).locator('[data-ia-cmd="copy"]').click();
  await longPress(page, card(page, 'Glass').locator('.mine-pick'));
  await menu(page).locator('[data-ia-cmd="paste"]').click();
  await expect.poll(async () => (await names(page)).filter((n) => n === 'Bell').length).toBe(2);
});

// UIX-029 (owner's ruling, 12 December 2026): every change of My sounds can be undone and redone, one step each, by
// the list's Undo and by Ctrl+Z while the list has the keyboard; the song's own history is left alone.
test('Ctrl+V then Ctrl+Z in My sounds takes the paste back as one step and Ctrl+Y puts it back; the song\'s Undo is untouched', async ({ page }, info) => {
  test.skip(isTouch(info), 'mouse and keys: desktop projects');
  const songSteps = await page.evaluate(() => window.App.ui.app.store.history().undo);
  await card(page, 'Glass').locator('.mine-pick').click({ modifiers: ['Control'] });
  await card(page, 'Low').locator('.mine-pick').click({ modifiers: ['Control'] });
  await page.keyboard.press('Control+C');
  await page.keyboard.press('Control+V');
  expect((await names(page)).length).toBe(5);
  await page.keyboard.press('Control+Z');
  expect((await names(page)).length).toBe(3);
  await page.keyboard.press('Control+Y');
  expect((await names(page)).length).toBe(5);
  expect(await page.evaluate(() => window.App.ui.app.store.history().undo)).toBe(songSteps);
  // The Undo line says what it takes back and does the same.
  await expect(page.locator('.mine-undo')).toBeVisible();
  await page.locator('.mine-undo button').click();
  expect((await names(page)).length).toBe(3);
});
