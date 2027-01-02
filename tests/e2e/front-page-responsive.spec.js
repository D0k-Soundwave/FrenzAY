// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-046. The front page and Choices at the boards' sizes (desktop-221: 1440 x 900; the same at 1024 x 768 touch): two equal
// cards side by side and centred, inside the screen, the tick under them at a finger's size on a touch screen. Runs at each
// project's own window. Review pictures go to capture-out/review/front-page/.
'use strict';
const path = require('path');
const { test, expect } = require('../helpers/clean-page.js');
const { MARK } = require('../helpers/start-choice-answered.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function first(page) {
  await page.goto('index.html' + MARK);
  await page.evaluate(() => window.App.ui.app.ready);
}
const front = (page) => page.locator('.dialog.front-page');
const tracker = (page) => front(page).locator('.front-card[data-card="tracker"]');
const choices = (page) => front(page).locator('.front-card[data-card="choices"]');

test('two equal cards side by side, centred, inside the screen; the tick under them, a finger\'s size on touch', async ({ page }, testInfo) => {
  test.skip(/phone/.test(testInfo.project.name), 'the desktop and tablet sizes');
  await first(page);
  await expect(front(page)).toBeVisible();
  const { w, h } = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const touch = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  const a = await tracker(page).boundingBox();
  const b = await choices(page).boundingBox();
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  expect(Math.abs(a.width - b.width)).toBeLessThan(1);
  expect(a.x + a.width).toBeLessThanOrEqual(b.x);
  for (const r of [a, b]) { expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(w); expect(r.y + r.height).toBeLessThanOrEqual(h); }
  expect(Math.abs((a.x + b.x + b.width) / 2 - w / 2)).toBeLessThan(2);
  const foot = await front(page).locator('.front-remember').boundingBox();
  expect(foot.y).toBeGreaterThan(a.y + a.height);
  if (touch) expect(foot.height).toBeGreaterThanOrEqual(43.5);
  // Choices, the same touch: the three ways of the top row are inside the screen and a finger's size.
  await choices(page).click();
  const ways = await page.locator('.start-ways .start-way').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height }; }));
  expect(ways).toHaveLength(3);
  for (const r of ways) { expect(r.l).toBeGreaterThanOrEqual(0); expect(r.r).toBeLessThanOrEqual(w); if (touch) expect(r.h).toBeGreaterThanOrEqual(43.5); }
});

test('review pictures: the front page and Choices at the boards\' sizes', async ({ page }, testInfo) => {
  test.skip(!/^folder-(chromium|tablet-landscape)$/.test(testInfo.project.name), 'one set of pictures');
  const dir = path.join(__dirname, '..', '..', 'capture-out', 'review', 'front-page');
  const size = await page.evaluate(() => window.innerWidth + 'x' + window.innerHeight);
  await first(page);
  await expect(front(page)).toBeVisible();
  await page.mouse.move(1, 1);
  await page.screenshot({ path: path.join(dir, 'front-' + testInfo.project.name + '-' + size + '.png') });
  await choices(page).click();
  await expect(page.locator('.start-ways')).toBeVisible();
  await page.screenshot({ path: path.join(dir, 'choices-' + testInfo.project.name + '-' + size + '.png') });
});
