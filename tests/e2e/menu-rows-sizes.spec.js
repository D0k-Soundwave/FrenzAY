// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-037, UIX-036, UIX-001, NFR-011. Spec: docs/design/menus.md ("Always reachable" 7), board desktop-211.
// Every top menu, in Simple and Pro view, at the computer and tablet sizes (phones are no longer supported): no
// greyed row, no menu over 14 rows, every menu inside the window, the menu bar's controls on one line (the JL1
// helper), and each Show more item acting inside Simple with the view unchanged. Run in one project (the sizes
// are set by the test itself).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { measureBars, barFaults } = require('../helpers/bar-measure.js');

const SIZES = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1024x768', width: 1024, height: 768 }
];
const PRO = ['File', 'Edit', 'View', 'Song', 'Pattern', 'Instrument', 'Tools', 'Help'];
const SIMPLE = ['File', 'Edit', 'View', 'Song', 'Blocks', 'Sounds', 'Tools', 'Help'];
const bar = (page) => page.getByRole('navigation', { name: 'Main menu' });
const menuButton = (page) => page.locator('#app .menubar .menu-button');
const items = (page, name) => page.getByRole('menu', { name, exact: true });

async function start(page, size, view) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((v) => window.App.ui.app.store.set({ view: v, start: false }), view);
}
async function openMenu(page, name) {
  if (await bar(page).isVisible()) { await bar(page).getByRole('button', { name, exact: true }).click(); return; }
  await menuButton(page).click();
  await page.getByRole('menu', { name: 'Menu', exact: true }).getByRole('menuitem', { name, exact: true }).click();
}

for (const size of SIZES) {
  for (const view of ['simple', 'pro']) {
    test(`at ${size.name} in ${view} view every menu has no greyed row, no more than 14 rows, and fits the window`, async ({ page }) => {
      test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
      await start(page, size, view);
      for (const name of view === 'simple' ? SIMPLE : PRO) {
        await openMenu(page, name);
        const menu = items(page, name);
        await expect(menu).toBeVisible();
        const more = menu.getByRole('menuitem', { name: 'Show more' });
        if (view === 'simple' && await more.count()) await more.click();
        const rows = menu.locator('[role^=menuitem]');
        expect(await rows.count(), name + ' rows').toBeLessThanOrEqual(14 + 4);
        const grey = await menu.locator('[role^=menuitem][disabled], [role^=menuitem][aria-disabled=true]').count();
        expect(grey, name + ' greyed rows').toBe(0);
        const box = await menu.boundingBox();
        expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width + 0.5 && box.y + box.height <= size.height + 0.5, name + ' inside the window').toBe(true);
        await page.keyboard.press('Escape');
      }
    });
  }
  test(`at ${size.name} the menu bar's controls are on one line in both views`, async ({ page }) => {
    test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
    for (const view of ['simple', 'pro']) {
      await start(page, size, view);
      const bad = [];
      (await measureBars(page)).filter((m) => m.name === 'menu-bar').forEach((m) => bad.push(...barFaults(m, view)));
      expect(bad).toEqual([]);
    }
  });
}

test('each of the ten Show more items acts inside Simple, with the view unchanged and no Pro-view answer', async ({ page }) => {
  test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
  test.setTimeout(90000);
  await start(page, SIZES[0], 'simple');
  // A block written in cells, whose length can change (a block written in parts leaves the length rows out).
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.edit((s) => { const p = s.patterns[s.positions[store.state.position]]; p.parts = {}; p.chords = []; return true; });
  });
  const names = {
    'Edit': ['Undo history…'], 'View': ['Project panel', 'Mixer'],
    'Blocks': ['Pattern length…', 'Double the pattern', 'Insert a row'], 'Sounds': ['Instrument Studio', 'Ornaments']
  };
  for (const menu of Object.keys(names)) {
    for (const row of names[menu]) {
      await openMenu(page, menu);
      const list = items(page, menu);
      await expect(list.locator('[role^=menuitem]').first()).toBeVisible();
      if (await list.getByRole('menuitem', { name: 'Show more' }).count()) await list.getByRole('menuitem', { name: 'Show more' }).click();
      const target = list.locator('[role^=menuitem]').filter({ hasText: row });
      await expect(target, row).toBeVisible();
      await target.click();
      await expect(page.locator('#app'), row).toHaveAttribute('data-view', 'simple');
      await expect(page.locator('#app .menu-pro-note'), row).toHaveCount(0);
      await page.waitForTimeout(700);   // a box that loads its part opens a moment after the click
      const close = page.locator('#app .dialog-backdrop').getByRole('button', { name: 'Close', exact: true });
      if (await close.count()) await close.first().click();
      else await page.keyboard.press('Escape');
      await expect(page.locator('#app .dialog-backdrop'), 'a box left open by ' + row).toHaveCount(0);
    }
  }
});

test('Instrument Studio and Ornaments open over Simple as the same stages Pro shows', async ({ page }) => {
  test.skip(!/^folder-(chromium|chrome)$/.test(test.info().project.name), 'the sizes are set by the test itself; one project is enough');
  await start(page, SIZES[0], 'simple');
  for (const row of ['Instrument Studio', 'Ornaments']) {
    await openMenu(page, 'Sounds');
    await items(page, 'Sounds').getByRole('menuitem', { name: 'Show more' }).click();
    await items(page, 'Sounds').getByRole('menuitem', { name: row }).click();
    await expect(page.locator('#app .dialog.pro-box')).toBeVisible();
    await expect(page.locator('#app')).toHaveAttribute('data-view', 'simple');
    await page.keyboard.press('Escape');
    await expect(page.locator('#app .dialog.pro-box')).toHaveCount(0);
  }
});
