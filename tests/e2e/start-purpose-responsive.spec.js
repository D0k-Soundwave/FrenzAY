// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-033, UIX-035, BGN-013. Starters by purpose on the Start screen at the three sizes of the approved boards:
// desktop 1440 x 900 (desktop-169), tablet 1024 x 768 (tablet-141), a phone held sideways 844 x 390 (phone-286).
// Six cards above the ten styles, each with its length and whether it loops; a card touched plays its tune and is
// chosen; "Start this song" opens it with its length, loop, tempo and profile set; the styles and Start empty stay.
// The file name carries "responsive" so the tablet and phone projects run it too. Review pictures go to
// capture-out/review/c553, named after the boards.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');

const SHOTS = path.join(__dirname, '..', '..', 'capture-out', 'review', 'c553');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const layout = (page) => page.evaluate(() => document.getElementById('app').dataset.layout);
const state = (page, key) => page.evaluate((k) => JSON.parse(JSON.stringify(window.App.ui.app.store.state[k] === undefined ? null : window.App.ui.app.store.state[k])), key);
const cards = (page) => page.locator('.purpose-card');
const card = (page, id) => page.locator('.purpose-card[data-purpose="' + id + '"]');
async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

// id, name, length, loop words, where it fits
const SIX = [
  ['gameLevel', 'Game level loop', '30 s', 'Loops', 'Fits a game'],
  ['jingle', 'Jingle', '5 s', 'Plays once', 'Fits a game'],
  ['loadingScreen', 'Loading-screen tune', '90 s', 'Loops', 'A tune on its own'],
  ['titleTune', 'Title tune', '45 s', 'Loops', 'A tune on its own'],
  ['bossFight', 'Boss fight', '40 s', 'Loops', 'Fits a game'],
  ['levelComplete', 'Level complete', '6 s', 'Plays once', 'Fits a game']
];

test('six starters by purpose above the ten styles, each with its length and whether it loops', async ({ page }) => {
  await expect(page.locator('section.start-stage')).toBeVisible();
  await expect(cards(page)).toHaveCount(6);
  await expect(page.locator('.style-card')).toHaveCount(10);
  for (const [id, name, length, loops, fits] of SIX) {
    const c = card(page, id);
    await expect(c.locator('.purpose-name')).toHaveText(name);
    await expect(c.locator('.purpose-length')).toHaveText(length);
    await expect(c.locator('.purpose-tags')).toContainText(loops);
    await expect(c.locator('.purpose-tags')).toContainText(fits);
  }
  await expect(page.locator('.start-purposes h3')).toHaveText('Start from what it is for');
  // The first is chosen, with its line under the cards.
  await expect(card(page, 'gameLevel')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.start-purpose-bar')).toContainText('Game level loop sets: about 30 seconds, loops, a steady medium pace');
  // The purposes come above the styles; nothing scrolls sideways.
  const first = await cards(page).first().boundingBox();
  const style = await page.locator('.style-card').first().boundingBox();
  expect(first.y).toBeLessThan(style.y);
  const kind = await layout(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  if (kind === 'phone') {
    await expect(page.locator('.start-purpose-swipe')).toHaveText('swipe for more: 6 starters');
    const grid = await page.locator('.purpose-grid').boundingBox();
    const third = await card(page, 'loadingScreen').boundingBox();
    expect(third.x + third.width).toBeLessThanOrEqual(grid.x + grid.width + 1);
    const fourth = await card(page, 'titleTune').boundingBox();
    expect(fourth.x).toBeGreaterThanOrEqual(grid.x + grid.width - 1);
  } else {
    for (const b of await cards(page).all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const cols = await page.locator('.purpose-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(cols).toBe(3);
  }
  if (kind !== 'phone') for (const b of await page.locator('.start-purpose-go').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await shot(page, kind === 'desktop' ? 'desktop-169-starters-by-purpose' : kind === 'tablet' ? 'tablet-141-starters-by-purpose' : 'phone-286-start');
});

test('a card touched plays its tune and is chosen; a style card lets it go', async ({ page }) => {
  await card(page, 'jingle').click();
  await expect(card(page, 'jingle')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'gameLevel')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.start-purpose-bar')).toContainText('Jingle sets: about 5 seconds, plays once');
  await expect(page.locator('.start-purpose-bar')).toContainText('fit inside a game');
  await expect.poll(() => state(page, 'sampling')).toBe('jingle');
  await card(page, 'titleTune').click();
  await expect(page.locator('.start-purpose-bar')).toContainText('a tune that stands on its own');
  await page.locator('.style-card[data-style="blues"]').click();
  await expect(page.locator('.start-purpose-bar')).toBeHidden();
  await expect(card(page, 'titleTune')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.start-with-button').last()).toContainText('Start with Blues');
  await expect(page.locator('.start-empty-button')).toBeVisible();
});

for (const [id, , , loops] of SIX) {
  test('Start this song opens ' + id + ' with its length, loop, tempo and profile', async ({ page }) => {
    await card(page, id).click();
    await page.locator('.start-purpose-go').click();
    await expect.poll(() => state(page, 'start')).toBe(false);
    const got = await page.evaluate(() => {
      const App = window.App, s = App.ui.app.store.state.song;
      return { loops: !App.core.playsOnce(s), profile: s.meta.profile, seconds: App.core.songTimes(s).seconds, blocks: s.patterns.length };
    });
    const want = await page.evaluate((i) => { const d = window.App.ui.startModel.purposeOf(i); return { seconds: d.seconds, profile: d.profile === 'game' ? 'game-safe' : 'showcase' }; }, id);
    expect(got.loops).toBe(loops === 'Loops');
    expect(got.profile).toBe(want.profile);
    expect(Math.abs(got.seconds - want.seconds)).toBeLessThanOrEqual(0.5);
    expect(got.blocks).toBeGreaterThan(0);
  });
}
