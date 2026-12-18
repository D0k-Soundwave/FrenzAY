// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-017. My sounds on a tablet and a phone held sideways, as the approved boards of 12 December
// 2026 draw them: on a tablet the families are one row of chips (4 px between chips, 12 px inside) and Choose is in
// the My sounds heading before Bring in sounds; on a phone Choose is at the right end of the families row.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

const SOUNDS = [
  { id: 'mine-1', name: 'Glass lead', category: 'lead', added: 2, heart: true, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } },
  { id: 'mine-2', name: 'Violin', category: 'lead', added: 1, from: { how: 'made' }, range: [55, 88], sound: { volume: 'FDB97|5' } }
];
const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout || 'desktop');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate((l) => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }), a.setSetting('my-sounds', l), a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
  ])), SOUNDS);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const store = window.App.ui.app.store;
    store.set({ start: false });
    store.setSong(window.App.core.createSong({ rows: 32 }));
    store.set({ view: 'simple', stage: 'sounds' });
  });
  await expect(page.locator('section.sounds')).toBeVisible({ timeout: 8000 });
  await page.locator('section.sounds .sound-family', { hasText: 'My sounds' }).click();
  await expect(page.locator('section.sounds .mine-main')).toBeVisible();
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('tablet: every family chip in sight, Choose in the My sounds heading before Bring in sounds', async ({ page }) => {
  test.skip((await layout(page)) !== 'tablet', 'tablet layout only');
  // The families are whatever the library holds (mockups README, My sounds), more than the board's seven, so the
  // row scrolls: every chip can be brought fully into sight inside it.
  const row = await page.locator('section.sounds .sound-families').boundingBox();
  const chips = page.locator('section.sounds .sound-family');
  for (let i = 0; i < await chips.count(); i++) {
    await chips.nth(i).scrollIntoViewIfNeeded();
    const b = await chips.nth(i).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(row.x - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(row.x + row.width + 1);
  }
  const gap = await page.locator('section.sounds .family-list').evaluate((e) => getComputedStyle(e).columnGap);
  expect(gap).toBe('4px');
  const sw = page.locator('section.sounds .mine-head .ia-choose');
  await expect(sw).toBeVisible();
  await expect(page.locator('section.sounds .families-choose')).toBeHidden();
  const a = await sw.boundingBox();
  const bring = await page.locator('section.sounds .mine-import').boundingBox();
  expect(a.x + a.width).toBeLessThanOrEqual(bring.x + 1);
  expect(a.height).toBeGreaterThanOrEqual(44);
});

test('phone: Choose at the right end of the families row; none in the heading', async ({ page }) => {
  test.skip((await layout(page)) !== 'phone', 'phone layout only');
  await expect(page.locator('section.sounds .families-choose')).toBeVisible();
  await expect(page.locator('section.sounds .mine-head .ia-choose')).toBeHidden();
});

test('desktop: no families switch', async ({ page }) => {
  test.skip((await layout(page)) !== 'desktop', 'desktop layout only');
  await expect(page.locator('section.sounds .families-choose')).toBeHidden();
});
