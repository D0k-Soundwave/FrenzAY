// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017, BGN-001, NFR-008. The menus are always reachable
// (docs/design/menus.md, "Always reachable"): in Simple and Pro view, in every
// display mode and at every size, either the menu bar or one Menu button is
// on screen, every menu opens, F10 and Alt reach it, Simple's Pro-only items
// sit under Show more, and nothing in the top bar overlaps. Run in every
// desktop browser project, the sizes set by the test itself.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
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
// A touch-only screen whose short side is under 480 is a phone: it sees only the needs-a-tablet screen (UIX-001;
// turn-screen-responsive.spec.js), so a test of the app at a phone's size runs by mouse.
// Read after two frames, so a window just resized has been laid out again.
const phoneScreen = (page) => page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))).then(() =>
  document.getElementById('app').dataset.shut === 'true' && document.querySelector('#app .turn-screen').getAttribute('data-turn') === 'device'));
const PHONE_SKIP = 'a phone sees only the needs-a-tablet screen (turn-screen-responsive.spec.js)';

// Opens the Menu button's panel; the names column. On a phone the button opens the hub page (board phone-215).
async function openPanel(page) {
  await menuButton(page).click();
  if (await phone(page)) { await expect(page.locator('#app .pp-header .pp-title')).toHaveText('Menu'); return; }
  await expect(page.getByRole('menu', { name: 'Menu', exact: true })).toBeVisible();
}
// The hub's big button of that name (board phone-215).
const hubItem = (page, name) => page.locator('#app .pp-body .pp-menu-item').filter({ has: page.locator('.pp-item-title', { hasText: new RegExp('^' + name + '$') }) });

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
  if (await phone(page)) {
    // The phone's menus are pages under the hub (boards phone-216 to phone-222); the Sounds items live under the Sounds edge button.
    for (const name of names.filter((n) => n !== 'Instrument' && n !== 'Sounds')) {
      await hubItem(page, name).click();
      await expect(page.locator('#app .pp-header .pp-title')).toHaveText(name);
      await expect(page.locator('#app .pp-body .pp-menu-item').first()).toBeVisible();
      await page.locator('#app .pp-header .pp-up').click();
      await expect(page.locator('#app .pp-header .pp-title')).toHaveText('Menu');
    }
    await page.locator('#app .pp-header').getByRole('button', { name: 'Back to the song' }).click();
    await expect(page.locator('#app .pp-header')).toBeHidden();
    return 'button';
  }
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
    test.skip(await phoneScreen(page), PHONE_SKIP);
    await expect(menuButton(page)).toBeVisible();
    await expect(bar(page)).toBeHidden();
    expect(await everyMenuOpens(page, SIMPLE_NAMES)).toBe('button');
    await nothingOverlaps(page);
  });
  test('Pro view at ' + size.name + ': the bar where it fits, else the Menu button; every menu opens; nothing overlaps', async ({ page }, testInfo) => {
    await start(page, testInfo, size, 'pro');
    test.skip(await phoneScreen(page), PHONE_SKIP);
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
  test.skip(await phoneScreen(page), PHONE_SKIP);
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

// A phone's first page (Start) is the page of board phone-286: its header has Back to the song and no Menu button; the Menu
// button (board phone-215) is one touch away, after Back to the song. Other sizes keep the Menu button on Start.
test('the first page shown, with the Start card, has the Menu button too', async ({ page }, testInfo) => {
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('#app > .pp-header .pp-back').isVisible()) await page.locator('#app > .pp-header .pp-back').click();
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

// Simple on a PC does not show the notes as Notation or Tab yet: those two choices are left out of the
// display list until they are built there (menus.md: not shown until built; UIX-037).
test('Simple\'s display list on a PC leaves out Notation and Tab', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'View', exact: true }).hover();
  await items(page, 'View').getByRole('menuitem', { name: 'Tracker, Piano roll or Split', exact: true }).click();
  await expect(items(page, 'View').getByRole('menuitemradio')).toHaveText(['Tracker', 'Piano roll', 'Split']);
});

// The pop-out list is never missed: the two columns touch, so the pointer never leaves the panel
// on its way across, and a pointer moving towards the open items crosses other names without
// swapping the list. A straight move down the names still swaps at once.
test('the names column and the items column touch: no gap between them', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse only');
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'File', exact: true }).hover();
  const a = await names.boundingBox();
  const b = await items(page, 'File').boundingBox();
  expect(Math.abs(b.x - (a.x + a.width)), 'gap between the columns').toBeLessThanOrEqual(0.5);
});

test('a diagonal move from a menu name to an item low in its list reaches that item', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse only');
  await start(page, testInfo, SIZES[0], 'pro');
  await page.setViewportSize({ width: 900, height: 700 });
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  const file = names.getByRole('menuitem', { name: 'File', exact: true });
  await file.hover();
  await expect(items(page, 'File')).toBeVisible();
  const rows = items(page, 'File').locator('[role^=menuitem]');
  const count = await rows.count();
  const nb = await names.boundingBox();
  // The lowest item still beside the names column, so the path crosses the names on its way.
  let target = null;
  for (let i = count - 1; i >= 0; i--) {
    const box = await rows.nth(i).boundingBox();
    if (box && box.y + box.height / 2 < nb.y + nb.height - 8) { target = { row: rows.nth(i), box }; break; }
  }
  expect(target, 'an item level with the names').not.toBeNull();
  const label = await target.row.locator('.menu-label').textContent();
  const fb = await file.boundingBox();
  const from = { x: fb.x + fb.width / 2, y: fb.y + fb.height / 2 };
  const to = { x: target.box.x + 24, y: target.box.y + target.box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.move(to.x, to.y, { steps: 24 });
  await expect(items(page, 'File')).toBeVisible();
  const hovered = await page.evaluate(() => {
    const el = document.querySelectorAll(':hover');
    const last = el[el.length - 1];
    const row = last && last.closest('[role^=menuitem]');
    const label = row && row.querySelector('.menu-label');
    return label ? label.textContent : null;
  });
  expect(hovered).toBe(label);
});

test('a straight move down the menu names swaps the list at once, and resting on a name chooses it', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'mouse only');
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  const centre = async (name) => {
    const b = await names.getByRole('menuitem', { name, exact: true }).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const open = () => page.evaluate(() => {
    const col = document.querySelector('#app .menu-panel .menu-items');
    return col ? col.getAttribute('aria-label') : null;
  });
  const f = await centre('File');
  await page.mouse.move(f.x, f.y);
  expect(await open()).toBe('File');
  for (const name of SIMPLE_NAMES.slice(1)) {
    const c = await centre(name);
    await page.mouse.move(c.x, c.y, { steps: 4 });
    expect(await open(), 'swapped at once to ' + name).toBe(name);
  }
  // A move towards the items that stops on a name: resting there chooses it.
  const s = await centre('Song');
  await page.mouse.move(f.x - 40, f.y);
  await page.mouse.move(f.x, f.y, { steps: 2 });
  expect(await open()).toBe('File');
  await page.mouse.move(s.x + 60, s.y, { steps: 6 });
  await expect.poll(open, { timeout: 2000 }).toBe('Song');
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

// Board phone-215 (the old sheet from the left is gone): the Menu button opens the hub page under the header.
// The phone's hub page: nothing is laid out as a phone any more (UIX-001; D0k, 29 December 2026). A 640 x 360 window
// is the tablet layout with its Menu button (the tests above); these two leave with the phone files.
test('on a phone the Menu button opens the hub page: Back to the song, the mini-player, nine big buttons, and no sheet', async ({ page }, testInfo) => {
  test.skip(true, 'phones are not supported (UIX-001): nothing is laid out as a phone');
  await start(page, testInfo, { width: 640, height: 360 }, 'simple');
  expect(await phone(page)).toBe(true);
  await openPanel(page);
  await expect(page.locator('#app .menu-panel')).toHaveCount(0);
  const head = page.locator('#app .pp-header');
  await expect(head.getByRole('button', { name: 'Back to the song' })).toBeVisible();
  await expect(head.locator('.pp-mini-play')).toBeVisible();
  const rows = page.locator('#app .pp-body .pp-menu-item');
  expect(await rows.count()).toBe(9);
  for (const h of await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(43.5);
  await hubItem(page, 'File').click();
  await expect(head.locator('.pp-title')).toHaveText('File');
  expect(await page.locator('#app .pp-body .pp-menu-item').count()).toBeGreaterThan(5);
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

test('in Simple view the items only Pro has sit under Show more, and each acts inside Simple', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  // A block written in cells, whose length can change (a block written in parts leaves the length rows out, UIX-037).
  await page.evaluate(() => { const st = window.App.ui.app.store; st.edit((sg) => { const p = sg.patterns[sg.positions[st.state.position]]; p.parts = {}; p.chords = []; return true; }); });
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
  // Undo history (Edit's Show more) acts in Simple, with no "This is in Pro view." answer.
  await page.keyboard.press('Escape');
  await openPanel(page);
  await names.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await items(page, 'Edit').getByRole('menuitem', { name: 'Show more' }).click();
  await items(page, 'Edit').getByRole('menuitem', { name: 'Undo history…' }).click();
  await expect(page.locator('#app .menu-pro-note')).toHaveCount(0);
  await page.getByRole('dialog', { name: 'History' }).getByRole('button', { name: 'Close', exact: true }).click();
  // A row that needs the grid, which Simple does not draw, acts inside Simple on its place: no answer, no view switch.
  await openPanel(page);
  await names.getByRole('menuitem', { name: 'Blocks', exact: true }).click();
  await items(page, 'Blocks').getByRole('menuitem', { name: 'Show more' }).click();
  await items(page, 'Blocks').getByRole('menuitem', { name: 'Insert a row' }).click();
  await expect(page.locator('#app .menu-pro-note')).toHaveCount(0);
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'simple');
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

test('the menu names come from the string table: Menu, Show more', async ({ page }, testInfo) => {
  await start(page, testInfo, SIZES[0], 'simple');
  await openPanel(page);
  const got = await page.evaluate(() => ['menu.button', 'menu.show-more'].map((id) => window.App.ui.t(id)));
  expect(got).toEqual(['Menu', 'Show more']);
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

// Board phone-215: Back to the song is the way out (there is no sheet to close and no scrim); the Menu button is back after.
test('on a phone Back to the song leaves the hub, at least 44 px, and the Menu button is back', async ({ page }, testInfo) => {
  test.skip(true, 'phones are not supported (UIX-001): nothing is laid out as a phone');
  await start(page, testInfo, { width: 640, height: 360 }, 'simple');
  await openPanel(page);
  await expect(page.locator('#app .menu-scrim')).toHaveCount(0);
  const back = page.locator('#app .pp-header').getByRole('button', { name: 'Back to the song' });
  const bb = await back.boundingBox();
  expect(bb.height).toBeGreaterThanOrEqual(43.5);
  await back.click();
  await expect(page.locator('#app .pp-header')).toBeHidden();
  await expect(menuButton(page)).toBeVisible();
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
  await menuButton(page).click();
  const names = page.getByRole('menu', { name: 'Menu', exact: true });
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(items(page, 'File')).toBeVisible();
  await shoot('desktop-37-menu-simple.png', names.getByRole('menuitem', { name: 'File', exact: true }));
  await page.keyboard.press('Escape');
  // The bar needs about 916 px; a window of 900 is the first that gives the button (see the report).
  await page.evaluate(() => window.App.ui.app.store.set({ view: 'pro' }));
  await page.setViewportSize({ width: 900, height: 768 });
  await menuButton(page).click();
  await names.getByRole('menuitem', { name: 'File', exact: true }).click();
  await expect(items(page, 'File')).toBeVisible();
  await shoot('desktop-38-menu-narrow.png', names.getByRole('menuitem', { name: 'File', exact: true }));
  await page.keyboard.press('Escape');
  // Pro at 1024 x 768, no menu open: the bar, and the transport row with its three collapsed.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(bar(page)).toBeVisible();
  await shoot('desktop-39-pro-1024.png');
  // The phone sheet's picture (phone-216) is no longer taken: nothing is laid out as a phone (UIX-001).
});
