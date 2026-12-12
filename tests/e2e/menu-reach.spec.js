// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017, BGN-001, NFR-008. The menus are always reachable
// (docs/design/menus.md, "Always reachable"): in Simple and Pro view, in every
// display mode and at every size, either the menu bar or one Menu button is
// on screen, every menu opens, F10 and Alt reach it, Simple's Pro-only items
// sit under Show more, and nothing in the top bar overlaps. Run in every
// desktop browser project, the sizes set by the test itself.
'use strict';
const { test, expect } = require('@playwright/test');
const { reviewDir } = require('../helpers/review-dir.js');

test.beforeEach(async ({}, testInfo) => { testInfo.errors_ = []; });
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const SIZES = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '844x390', width: 844, height: 390 }
];
const PRO_NAMES = ['File', 'Edit', 'View', 'Song', 'Pattern', 'Instrument', 'Tools', 'Help'];
const SIMPLE_NAMES = ['File', 'Edit', 'View', 'Song', 'Blocks', 'Sounds', 'Tools', 'Help'];

async function start(page, testInfo, size, view, mode) {
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(([v, m]) => window.App.ui.app.store.set({ view: v, start: false, displayMode: m || 'tracker' }), [view, mode]);
}
const bar = (page) => page.getByRole('navigation', { name: 'Main menu' });
const menuButton = (page) => page.locator('#app .menubar .menu-button');
const items = (page, name) => page.getByRole('menu', { name, exact: true });
const phone = (page) => page.evaluate(() => document.getElementById('app').dataset.layout === 'phone');

// Opens the Menu button's panel; the names column.
async function openPanel(page) {
  await menuButton(page).click();
  await expect(page.getByRole('menu', { name: 'Menu', exact: true })).toBeVisible();
}

// Every menu opens, by the bar or by the Menu button: returns how.
async function everyMenuOpens(page, names) {
  const barShown = await bar(page).isVisible();
  const buttonShown = await menuButton(page).isVisible();
  expect(barShown !== buttonShown, 'exactly one of the bar and the Menu button shows').toBe(true);
  if (barShown) {
    for (const name of names) {
      await bar(page).getByRole('button', { name, exact: true }).click();
      await expect(items(page, name)).toBeVisible();
      await expect(items(page, name).locator('[role^=menuitem]').first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(items(page, name)).toBeHidden();
    }
    return 'bar';
  }
  await openPanel(page);
  for (const name of names) {
    await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name, exact: true }).click();
    await expect(items(page, name)).toBeVisible();
    await expect(items(page, name).locator('[role^=menuitem]').first()).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Menu', exact: true })).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
  return 'button';
}

// No two controls of the top bar overlap, and none is past the right edge.
async function nothingOverlaps(page) {
  const boxes = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#app .topbar button, #app .topbar nav, #app .topbar input').forEach((e) => {
      if (e.closest('nav') && e.tagName !== 'NAV') return;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || e.offsetParent === null) return;
      out.push({ label: e.className + ':' + (e.textContent || '').slice(0, 12), x: r.left, y: r.top, r: r.right, b: r.bottom, first: !!e.closest('.menubar') });
    });
    return { out, width: window.innerWidth };
  });
  for (let i = 0; i < boxes.out.length; i += 1) {
    const a = boxes.out[i];
    // The row the menus are in stays inside the window (the transport row's own width is not this job's).
    if (a.first) expect(a.r, a.label + ' past the right edge').toBeLessThanOrEqual(boxes.width + 1);
    for (let j = i + 1; j < boxes.out.length; j += 1) {
      const c = boxes.out[j];
      const across = Math.min(a.r, c.r) - Math.max(a.x, c.x);
      const down = Math.min(a.b, c.b) - Math.max(a.y, c.y);
      expect(across > 1 && down > 1, a.label + ' overlaps ' + c.label).toBe(false);
    }
  }
}

for (const size of SIZES) {
  test('Simple view at ' + size.name + ': one Menu button, every menu opens, nothing overlaps', async ({ page }, testInfo) => {
    await start(page, testInfo, size, 'simple');
    await expect(menuButton(page)).toBeVisible();
    await expect(bar(page)).toBeHidden();
    expect(await everyMenuOpens(page, SIMPLE_NAMES)).toBe('button');
    await nothingOverlaps(page);
  });
  test('Pro view at ' + size.name + ': the bar where it fits, else the Menu button; every menu opens; nothing overlaps', async ({ page }, testInfo) => {
    await start(page, testInfo, size, 'pro');
    const how = await everyMenuOpens(page, PRO_NAMES);
    // The bar needs about 916 px beside the other controls (measured 1 December 2026); the rest get the button.
    if (size.width >= 1024) expect(how).toBe('bar');
    if (size.width <= 900) expect(how).toBe('button');
    await nothingOverlaps(page);
  });
}

test('the Menu button comes from the room: a Pro window made narrower swaps the bar for it, and back', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'pro');
  await expect(bar(page)).toBeVisible();
  await expect(menuButton(page)).toBeHidden();
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(menuButton(page)).toBeVisible();
  await expect(bar(page)).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(bar(page)).toBeVisible();
  await expect(menuButton(page)).toBeHidden();
});

test('the Menu button shows an icon and the word, and loses the word below 400 px', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await expect(menuButton(page)).toContainText('Menu');
  await expect(menuButton(page).locator('svg')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 300 });
  await expect(menuButton(page)).toBeVisible();
  await expect(menuButton(page).locator('.menu-button-text')).toBeHidden();
  await expect(menuButton(page)).toHaveAccessibleName('Menu');
});

test('the menu bar and the Menu button are reachable in every display mode and stage', async ({ page }, testInfo) => {
  for (const mode of ['tracker', 'roll', 'notation', 'tab', 'split']) {
    await start(page, testInfo, SIZES[0], 'pro', mode);
    await expect(bar(page)).toBeVisible();
    await bar(page).getByRole('button', { name: 'View', exact: true }).click();
    await expect(items(page, 'View')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 900, height: 768 });
    await expect(menuButton(page)).toBeVisible();
    await openPanel(page);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  for (const stage of ['write', 'sound', 'song', 'share']) {
    await start(page, testInfo, SIZES[0], 'simple');
    await page.evaluate((s) => window.App.ui.app.store.set({ stage: s }), stage);
    await expect(menuButton(page)).toBeVisible();
    await openPanel(page);
    await page.keyboard.press('Escape');
  }
});

test('the first page shown, with the Start card, has the Menu button too', async ({ page }, testInfo) => {
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await expect(menuButton(page)).toBeVisible();
  await openPanel(page);
});

test('the Menu button opens a panel of the menu names with the chosen one\'s items beside it (desktop)', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await expect(names.getByRole('menuitem')).toHaveText(SIMPLE_NAMES);
  // Pointing at a name opens its items; they sit to the right of the names.
  await names.getByRole('menuitem', { name: 'File', exact: true }).hover();
  await expect(items(page, 'File')).toBeVisible();
  const a = await names.boundingBox();
  const b = await items(page, 'File').boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1);
  await names.getByRole('menuitem', { name: 'Song', exact: true }).hover();
  await expect(items(page, 'Song')).toBeVisible();
  await expect(items(page, 'File')).toHaveCount(0);
});

test('an item chosen from the panel runs and closes the panel; the Pro menu items are the same set', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'Tools', exact: true }).click();
  await items(page, 'Tools').getByRole('menuitemcheckbox', { name: 'Metronome' }).click();
  await expect(page.getByRole('menu', { name: 'Menu', exact: true })).toBeHidden();
  expect(await page.evaluate(() => window.App.ui.app.store.state.metronome)).toBe(true);
  await openPanel(page);
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'File', exact: true }).click();
  const file = await items(page, 'File').locator('.menu-label').allTextContents();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.setViewportSize({ width: 900, height: 700 });
  await openPanel(page);
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'File', exact: true }).click();
  expect(await items(page, 'File').locator('.menu-label').allTextContents()).toEqual(file);
});

test('on a phone the Menu button opens a full-height sheet from the left with the menu names as sections that open in place', async ({ page }, testInfo) => {
  await start(page, testInfo, { width: 640, height: 360 }, 'simple');
  expect(await phone(page)).toBe(true);
  await openPanel(page);
  const sheet = page.locator('#app .menu-panel');
  const box = await sheet.boundingBox();
  expect(box.x).toBeLessThanOrEqual(1);
  expect(box.y).toBeLessThanOrEqual(1);
  expect(box.height).toBeGreaterThanOrEqual(360 - 2);
  expect(box.width).toBeLessThan(640);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(items(page, 'File')).toBeVisible();
  const file = await names.getByRole('menuitem', { name: 'File', exact: true }).boundingBox();
  const first = await items(page, 'File').locator('[role^=menuitem]').first().boundingBox();
  expect(first.y).toBeGreaterThan(file.y);
  expect(first.x + first.width).toBeLessThanOrEqual(box.x + box.width + 1);
  // Rows are 44 px high.
  for (const h of await items(page, 'File').locator('[role^=menuitem]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(43.5);
  expect(file.height).toBeGreaterThanOrEqual(43.5);
});

test('F10 and Alt on its own focus the first menu or the Menu button; the arrows, Enter and Escape work', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'pro');
  await page.keyboard.press('F10');
  await expect(bar(page).getByRole('button', { name: 'File', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(bar(page).getByRole('button', { name: 'Edit', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(items(page, 'Edit')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar(page).getByRole('button', { name: 'Edit', exact: true })).toBeFocused();
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Alt');
  await expect(bar(page).getByRole('button', { name: 'File', exact: true })).toBeFocused();
  // The same on the Menu button.
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('F10');
  await expect(menuButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await expect(names.getByRole('menuitem', { name: 'File', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(names.getByRole('menuitem', { name: 'Edit', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(items(page, 'Edit')).toBeVisible();
  await expect(items(page, 'Edit').locator('[role^=menuitem]:not([disabled])').first()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(names.getByRole('menuitem', { name: 'Edit', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(names).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
});

test('Alt plus a menu\'s letter opens that menu through the Menu button in Simple view and in a narrow window', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await page.keyboard.press('Alt+t');
  await expect(items(page, 'Tools')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.setViewportSize({ width: 900, height: 700 });
  await expect(menuButton(page)).toBeVisible();
  await page.keyboard.press('Alt+h');
  await expect(items(page, 'Help')).toBeVisible();
});

test('in Simple view the items only Pro has sit under Show more; one chosen says so and offers Pro view', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'Blocks', exact: true }).click();
  const blocks = items(page, 'Blocks');
  await expect(blocks.getByRole('menuitem', { name: 'Pattern length…' })).toHaveCount(0);
  const more = blocks.getByRole('menuitem', { name: 'Show more' });
  await expect(more).toBeVisible();
  // Show more is the last row of the menu.
  const last = await blocks.locator('[role^=menuitem]').last().textContent();
  expect(last).toContain('Show more');
  await more.click();
  await expect(blocks.getByRole('menuitem', { name: 'Pattern length…' })).toBeVisible();
  await blocks.getByRole('menuitem', { name: 'Pattern length…' }).click();
  const note = page.locator('#app .menu-pro-note');
  await expect(note).toContainText('This is in Pro view.');
  await note.getByRole('button', { name: 'Switch to Pro' }).click();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'pro');
});

test('Pro view shows every item, with no Show more row, and Simple loses nothing', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'pro');
  await bar(page).getByRole('button', { name: 'Pattern', exact: true }).click();
  await expect(items(page, 'Pattern')).toBeVisible();
  await expect(items(page, 'Pattern').getByRole('menuitem', { name: 'Show more' })).toHaveCount(0);
  const pro = await items(page, 'Pattern').locator('[role^=menuitem] .menu-label').allTextContents();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await openPanel(page);
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'Blocks', exact: true }).click();
  await items(page, 'Blocks').getByRole('menuitem', { name: 'Show more' }).click();
  // Every item of the Pattern menu is there, with the Show more row besides.
  expect((await items(page, 'Blocks').locator('[role^=menuitem] .menu-label').allTextContents()).length).toBe(pro.length + 1);
});

test('the menu names come from the string table: Menu, Show more, This is in Pro view., Switch to Pro', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const got = await page.evaluate(() => ['menu.button', 'menu.show-more', 'menu.pro-only', 'menu.switch-pro'].map((id) => window.App.ui.t(id)));
  expect(got).toEqual(['Menu', 'Show more', 'This is in Pro view.', 'Switch to Pro']);
});

// Hover cards open beside an open menu, never over it (menus.md "Always reachable"): the card's
// box and the menu's box do not overlap.
function overlap(a, b) {
  return Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
}

test('a hover card for a row of an open menu panel opens beside the panel, not over its rows', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse hover only');
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'File', exact: true }).hover();
  await expect(items(page, 'File')).toBeVisible();
  const row = items(page, 'File').locator('[role^=menuitem]').first();
  await row.hover();
  const card = page.getByRole('tooltip');
  await expect(row).toHaveAttribute('aria-describedby', 'help-card');
  await expect(card).toBeVisible();
  const panel = await page.locator('#app .menu-panel').boundingBox();
  const box = await card.boundingBox();
  expect(overlap(panel, box), 'the card covers the menu').toBe(false);
  expect(box.x, 'to the right of the panel').toBeGreaterThanOrEqual(panel.x + panel.width - 1);
});

test('the same for a menu of the Pro bar', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse hover only');
  await start(page, testInfo, SIZES[0], 'pro');
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const row = items(page, 'File').locator('[role^=menuitem]').first();
  await row.hover();
  const card = page.getByRole('tooltip');
  await expect(row).toHaveAttribute('aria-describedby', 'help-card');
  await expect(card).toBeVisible();
  const menu = await items(page, 'File').boundingBox();
  expect(overlap(menu, await card.boundingBox()), 'the card covers the menu').toBe(false);
});

test('a menu name row shows no hover card while its items are open', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse hover only');
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'Song', exact: true }).hover();
  await expect(items(page, 'Song')).toBeVisible();
  await page.waitForTimeout(1100);
  await expect(page.getByRole('tooltip')).toBeHidden();
});

// A machine slow to open the panel and move on (seen once in Firefox under
// load): the Menu button's card was due 500 ms after the pointer came, and
// pressing the button did not stop it, so it opened over the panel and
// stayed while the pointer went on to Song.
test('pressing an item before its hover card is due means no card comes, and an open menu name shows none', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse hover only');
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  // Past the hover time with the pointer still on the pressed button.
  await page.waitForTimeout(800);
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'Song', exact: true }).hover();
  await expect(items(page, 'Song')).toBeVisible();
  await page.waitForTimeout(1100);
  await expect(page.getByRole('tooltip')).toBeHidden();
});

test('a card goes when the pointer moves from its item to a menu name whose items are open', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse hover only');
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const song = page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name: 'Song', exact: true });
  await song.hover();
  await expect(items(page, 'Song')).toBeVisible();
  await items(page, 'Song').locator('[data-help]').first().hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await song.hover();
  await expect(items(page, 'Song')).toBeVisible();
  await expect(page.getByRole('tooltip')).toBeHidden();
  await page.waitForTimeout(1100);
  await expect(page.getByRole('tooltip')).toBeHidden();
});

test('the phone sheet has a head row, Menu at the left and a 44 px Close at the right, and a scrim over the app', async ({ page }, testInfo) => {
  await start(page, testInfo, { width: 640, height: 360 }, 'simple');
  await openPanel(page);
  const sheet = page.locator('#app .menu-panel.sheet');
  const head = sheet.locator('.menu-sheet-head');
  await expect(head).toBeVisible();
  await expect(head.locator('.menu-sheet-title')).toHaveText('Menu');
  const close = head.getByRole('button', { name: 'Close', exact: true });
  const cb = await close.boundingBox();
  const sb = await sheet.boundingBox();
  expect(cb.width).toBeGreaterThanOrEqual(43.5);
  expect(cb.height).toBeGreaterThanOrEqual(43.5);
  expect(cb.x + cb.width, 'Close at the right of the sheet').toBeGreaterThan(sb.x + sb.width - 20);
  const file = await sheet.getByRole('menuitem', { name: 'File', exact: true }).boundingBox();
  expect(file.y, 'the sections start under the head').toBeGreaterThanOrEqual(cb.y + cb.height - 1);
  // The scrim covers the app to the right of the sheet; pressing it closes the sheet.
  const scrim = page.locator('#app .menu-scrim');
  await expect(scrim).toBeVisible();
  const sc = await scrim.boundingBox();
  expect(sc.x + sc.width).toBeGreaterThanOrEqual(389);
  await page.mouse.click(sc.x + sc.width - 10, 200);
  await expect(sheet).toHaveCount(0);
  await expect(scrim).toHaveCount(0);
  // The Close button closes it too and gives the focus back.
  await openPanel(page);
  await page.locator('#app .menu-sheet-head').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(menuButton(page)).toBeFocused();
});

test('the desktop panel has no head row and no scrim', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  await expect(page.locator('#app .menu-sheet-head')).toHaveCount(0);
  await expect(page.locator('#app .menu-scrim')).toHaveCount(0);
});

test('review pictures: Simple with the Menu open, Pro in a narrow window, a phone sheet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'web-chromium', 'pictures from one project');
  const out = reviewDir();
  async function shoot(file, hover) {
    await page.evaluate(() => document.fonts.ready);
    // The pointer is off every control but the open menu.
    if (hover) await hover.hover(); else await page.mouse.move(2, 2);
    await page.screenshot({ path: require('node:path').join(out, file) });
  }
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(items(page, 'File')).toBeVisible();
  await shoot('desktop-37-menu-simple.png', names.getByRole('menuitem', { name: 'File', exact: true }));
  await page.keyboard.press('Escape');
  // The bar needs about 916 px; a window of 900 is the first that gives the button (see the report).
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.setViewportSize({ width: 900, height: 768 });
  await openPanel(page);
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(items(page, 'File')).toBeVisible();
  await shoot('desktop-38-menu-narrow.png', names.getByRole('menuitem', { name: 'File', exact: true }));
  await page.keyboard.press('Escape');
  // Pro at 1024 x 768, no menu open: the bar, and the transport row with its three collapsed.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(bar(page)).toBeVisible();
  await shoot('desktop-39-pro-1024.png');
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'simple' }));
  await page.setViewportSize({ width: 640, height: 360 });
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  await openPanel(page);
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(items(page, 'File')).toBeVisible();
  await shoot('phone-menu-sideways.png', items(page, 'File').getByRole('menuitem').first());
});
