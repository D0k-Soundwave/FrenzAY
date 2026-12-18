// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-026, SND-011, BGN-001. My sounds and the Sounds found sheet on a
// phone held on its side (boards phone-35 to phone-38): the family
// is reached, its sounds and the side's buttons are on screen, and the
// sheet's Keep button can be pressed. Review pictures go to
// the review folder (tests/helpers/review-dir.js).
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const path = require('node:path');

const REVIEW = reviewDir();
const SOUNDS = [
  { id: 'mine-1', name: 'Glass lead', category: 'lead', added: 3, heart: true, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } },
  { id: 'mine-2', name: 'Bell tune', category: 'lead', added: 2, from: { how: 'made' }, range: [60, 79], sound: { volume: 'FDB97|5' } },
  { id: 'mine-3', name: 'Deep buzz bass', category: 'bass', added: 1, from: { how: 'made' }, range: [33, 45], sound: { volume: 'F|D', buzz: { shape: 8 }, lite: { volume: 'F|D' } } }
];

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  test.skip(await page.evaluate(() => document.getElementById('app').dataset.layout) !== 'phone', 'phone layout only');
  await page.evaluate((l) => window.App.platform.ready().then((a) => Promise.all([
    a.setSetting('tips', { seen: {}, enabled: false }), a.setSetting('my-sounds', l), a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
  ])), SOUNDS);
  await page.reload();
  await page.evaluate(() => window.App.ui.app.ready);
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.App.ui.app.store.set({ start: false });
    const song = window.App.core.createSong({ rows: 32 });
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ stage: 'sounds' });
  });
  await expect(page.locator('section.sounds')).toBeVisible({ timeout: 8000 });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('My sounds on a phone: its sounds and the chosen sound\'s buttons; the Sounds found sheet', PLATFORM, async ({ page }, testInfo) => {
  const stage = page.locator('section.sounds');
  await stage.locator('.sound-family', { hasText: 'My sounds' }).click();
  const main = stage.locator('.mine-main');
  await expect(main).toBeVisible();
  await expect(main.locator('.mine-card .sound-name')).toHaveText(['Glass lead', 'Bell tune', 'Deep buzz bass']);
  await main.locator('.mine-card', { hasText: 'Bell tune' }).locator('.mine-pick').click();
  await expect(stage.locator('.mine-side').getByRole('button', { name: 'Use for the Tune' })).toBeAttached();
  const landscape = testInfo.project.name.indexOf('landscape') !== -1;
  await page.screenshot({ path: path.join(REVIEW, landscape ? 'phone-37-landscape-my-sounds.png' : 'phone-35-my-sounds.png') });

  const text = await page.evaluate(() => window.App.ui.mySoundsModel.writeSoundFile([
    { name: 'Rubber bass', category: 'bass', sound: { volume: 'FE|9' } },
    { name: 'Tick hat', category: 'hat', sound: { volume: 'C61|0', noise: { period: 1, all: true }, toneOff: { all: true } } }
  ]).text);
  const ext = await page.evaluate(() => window.App.identity.soundFileExtension);
  await main.locator('input.mine-picker').setInputFiles([{ name: 'night' + ext, mimeType: 'application/json', buffer: Buffer.from(text) }]);
  const sheet = page.getByRole('dialog', { name: 'Sounds found' });
  await expect(sheet.locator('.found-name')).toHaveText(['Rubber bass', 'Tick hat']);
  await page.screenshot({ path: path.join(REVIEW, landscape ? 'phone-38-landscape-sounds-found.png' : 'phone-36-sounds-found.png') });
  await sheet.getByRole('button', { name: 'Keep the ticked sounds' }).click();
  await expect(main.locator('.mine-card')).toHaveCount(5);
});

// UIX-021: every card of the list can be reached on a phone's side
// (844 x 390): brought into view, its middle is the card itself, not the
// search box, the heading or the chosen sound's panel over it.
test('every My sounds card can be reached and pressed, on a phone held sideways', PLATFORM, async ({ page }) => {
  const stage = page.locator('section.sounds');
  await stage.locator('.sound-family', { hasText: 'My sounds' }).click();
  const main = stage.locator('.mine-main');
  await main.locator('.mine-card', { hasText: 'Bell tune' }).locator('.mine-pick').click();
  await expect(stage.locator('.mine-side').getByRole('button', { name: 'Use for the Tune' })).toBeAttached();
  const cards = main.locator('.mine-card');
  await expect(cards).toHaveCount(3);
  const vp = page.viewportSize();
  for (let i = 0; i < 3; i++) {
    const card = cards.nth(i);
    await card.scrollIntoViewIfNeeded();
    const b = await card.boundingBox();
    expect(b.height, 'card ' + i + ' has room to be seen').toBeGreaterThanOrEqual(44);
    expect(b.y >= 0 && b.y + b.height / 2 <= vp.height, 'card ' + i + ' on screen').toBe(true);
    const own = await card.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 22));
      return !!at && el.contains(at);
    });
    expect(own, 'card ' + i + ' is not covered').toBe(true);
    await card.locator('.mine-pick').click();
    await expect(card).toHaveClass(/current/);
  }
});

test('the Choose switch at the right end of the families row, as the approved board draws it; not in the heading', PLATFORM, async ({ page }) => {
  const stage = page.locator('section.sounds');
  await expect(stage.locator('.families-choose')).toBeHidden();
  await stage.locator('.sound-family', { hasText: 'My sounds' }).click();
  await expect(stage.locator('.mine-main')).toBeVisible();
  const sw = stage.locator('.sound-families .families-choose');
  await expect(sw).toBeVisible();
  await expect(stage.locator('.mine-head .ia-choose')).toBeHidden();
  const row = await stage.locator('.sound-families').boundingBox();
  const b = await sw.boundingBox();
  expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeLessThanOrEqual(row.x + row.width + 1);
  expect(b.x + b.width).toBeGreaterThan(row.x + row.width - 24);
  await sw.click();
  await expect(sw).toHaveAttribute('aria-pressed', 'true');
  await stage.locator('.mine-card', { hasText: 'Glass lead' }).locator('.mine-pick').click();
  await stage.locator('.mine-card', { hasText: 'Bell tune' }).locator('.mine-pick').click();
  expect(await page.evaluate(() => window.App.ui.interact.probe('my-sounds').chosen.length)).toBe(2);
});
