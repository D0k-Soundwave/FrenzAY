// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-004, NFR-007, NFR-008, NFR-009. The About screen in a real browser,
// from a folder and from a web address (docs/design/about.md, help text AQ):
// opened from the Help menu of Simple view and of Pro view and from command
// search; its files load the first time; the name, version and source link
// are the identity file's; each component of the notices is listed with its
// licence text; Read the licence shows the GPL from a string; Escape and
// Close close it; nothing is fetched.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { reviewDir } = require('../helpers/review-dir.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');
const identity = require('../helpers/identity.js');
const { layoutOf } = require('../helpers/window-sizes.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

async function open(page) {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
}
// Help on a desktop, More on touch.
async function openMenu(page) {
  const help = page.getByRole('button', { name: 'Help' });
  if (await help.count()) await help.first().click(); else await page.getByRole('button', { name: 'More', exact: true }).click();
}
const dialog = (page) => page.getByRole('dialog', { name: 'About ' + identity.name });

test('Simple view: Help ends with About, which opens the screen and loads its files only then', PLATFORM, async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.App.loaded('about'))).toBe(false);
  await page.getByRole('button', { name: 'Help' }).click();
  const items = page.getByRole('menu', { name: 'Help' }).getByRole('menuitem');
  await expect(items.last()).toHaveText('About ' + identity.name);
  await items.last().click();
  await expect(dialog(page)).toBeVisible();
  expect(await page.evaluate(() => window.App.loaded('about'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
});

test('the screen: name, version, tagline, made by, promise, licence, built with, thanks', PLATFORM, async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Help' }).click();
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  const d = dialog(page);
  await expect(d.locator('.about-name')).toHaveText(identity.name);
  const version = await page.evaluate(() => window.App.version);
  await expect(d.locator('.about-version')).toHaveText(new RegExp('^Version ' + version.replace(/\./g, '\\.')));
  await expect(d.locator('.about-tagline')).toHaveText('Music for the ZX Spectrum\'s sound chip, free and open for everyone.');
  await expect(d.locator('.about-made-by')).toHaveText('Made by D0k (Raww Arse)');
  await expect(d.locator('.about-made-by a')).toHaveAttribute('href', 'https://github.com/D0k-Soundwave');
  await expect(d.locator('.about-made-by a')).toHaveAttribute('target', '_blank');
  await expect(d.locator('.about-made-by a')).toHaveAttribute('rel', /\bnoopener\b/);
  await expect(d.locator('.about-yours')).toHaveText('Your music is yours. Files you export hold only your music and ' + identity.name + '\'s own player, which you may use for anything, with no credit needed.');
  await expect(d.locator('.about-licence p')).toHaveText(identity.name + ' is free software under the GNU General Public License, version 3 or later. You may use it, change it and share it.');
  await expect(d.getByRole('link', { name: 'Source code' })).toHaveAttribute('href', identity.sourceAddress);
  await expect(d.getByRole('link', { name: 'Source code' })).toHaveAttribute('target', '_blank');
  const rows = await page.evaluate(() => window.App.ui.notices.components.map((c) => c.name));
  expect(rows.length >= 6).toBe(true);
  await expect(d.locator('.about-component-name')).toHaveText(rows);
  await expect(d.locator('.about-read').filter({ hasText: 'Licence text' })).toHaveCount(rows.length);
  await expect(d.locator('.about-thanks li').last()).toHaveText('Sound Tracker (STC) format knowledge from avray.ru and RAMSOFT.');
  await expect(d.locator('.about-thanks-to')).toHaveText('With thanks, respect and love to Agent-X, LaesQ, oRs, Yerzmyey and Gasman – you guys are the greatest!');
  await expect(d.locator('.about-component-name').filter({ hasText: /vexflow/i }).first()).toHaveText('VexFlow');
});

test('a component\'s licence text shows in the dialog and Back returns', PLATFORM, async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Help' }).click();
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  const d = dialog(page);
  await d.getByRole('button', { name: 'ayumi: licence text' }).click();
  await expect(d.locator('.about-text')).toContainText('Permission is hereby granted, free of charge');
  await d.getByRole('button', { name: 'Back' }).click();
  await expect(d.locator('.about-built')).toBeVisible();
});

test('Read the licence shows the GNU General Public License without fetching anything', PLATFORM, async ({ page }) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await open(page);
  await page.getByRole('button', { name: 'Help' }).click();
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  const before = requests.length;
  const d = dialog(page);
  await d.getByRole('button', { name: 'Read the licence' }).click();
  await expect(d.locator('.about-text')).toContainText('GNU GENERAL PUBLIC LICENSE');
  await expect(d.locator('.about-text')).toContainText('Version 3, 29 June 2007');
  // The text is a string in a script that loaded with the screen: no file of the licence is asked for.
  expect(requests.slice(before).filter((u) => /licen[cs]e|\.txt/i.test(u))).toEqual([]);
  await d.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
});

test('Simple view: Find anything finds About', async ({ page }) => {
  await open(page);
  await page.locator('.simple-find').click();
  const find = page.getByRole('dialog', { name: 'Find anything' });
  await find.getByRole('searchbox').fill('licence');
  await find.getByRole('option', { name: 'About ' + identity.name }).click();
  await expect(dialog(page)).toBeVisible();
});

// 1024 x 600 is the shortest window that still shows About as a dialog: under 600 px tall the page is laid out as a
// phone (D0k, 23 December 2026), where About is a page of its own (board phone-285, menu-settings-pages-phone.spec.js).
const SIZES = [[1440, 900], [1024, 768], [1024, 600], [844, 390]];
for (const [w, hgt] of SIZES) {
  test('the dialog fits the window at ' + w + ' x ' + hgt + ', title and Close in view, Thanks reachable', async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await open(page);
    test.skip(await layoutOf(page) === 'phone', 'laid out as a phone: About is a page of its own (menu-settings-pages-phone.spec.js)');
    await openMenu(page);
    await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
    const d = dialog(page);
    await expect(d).toBeVisible();
    const win = page.viewportSize();
    const box = await d.boundingBox();
    expect(box.y >= 0).toBe(true);
    expect(box.y + box.height <= win.height + 0.5).toBe(true);
    const full = box.width >= win.width - 0.5;
    if (!full) expect(box.height <= win.height * 0.9 + 1).toBe(true);
    for (const sel of ['.dialog-title', '.about-close']) {
      const b = await d.locator(sel).boundingBox();
      expect(b.y >= box.y - 0.5 && b.y + b.height <= box.y + box.height + 0.5, sel).toBe(true);
    }
    // The middle scrolls: the Thanks line comes into view above the Close row.
    const thanks = d.locator('.about-thanks-to');
    await thanks.scrollIntoViewIfNeeded();
    const t = await thanks.boundingBox();
    const c = await d.locator('.about-close').boundingBox();
    expect(t.y + t.height <= c.y + 0.5).toBe(true);
  });
}

test('on opening, focus is on the title; Tab reaches Close', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Help' }).click();
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  const d = dialog(page);
  await expect(d.locator('.dialog-title')).toBeFocused();
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await d.locator('.about-close').evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
});

test('review pictures: top, end, tablet', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'web-chromium', 'pictures from one project');
  const out = reviewDir();
  async function shoot(file) {
    // The dialog must be on screen before the pointer moves off the menu.
    await expect(dialog(page)).toBeVisible();
    await page.mouse.move(2, 2);
    await expect(dialog(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: require('node:path').join(out, file) });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.getByRole('button', { name: 'Help' }).click();
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  const d = dialog(page);
  await shoot('desktop-36-about.png');
  await d.locator('.about-body').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await shoot('desktop-36-about-end.png');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(200);
  await openMenu(page);
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  await expect(d).toBeVisible();
  await shoot('tablet-28-about.png');
});

test.describe('Pro view', () => {
  startInPro(test);
  test('Help ends with About, after a rule; command search finds it too', async ({ page }) => {
    await open(page);
    const nav = page.getByRole('navigation', { name: 'Main menu' });
    await nav.getByRole('button', { name: 'Help', exact: true }).click();
    const items = page.getByRole('menu', { name: 'Help' }).getByRole('menuitem');
    // Board desktop-211's order, most likely first.
    await expect(items).toHaveText(['Your first tune', 'Lessons', 'How songs work', 'See the examples', 'Keys', 'Glossary', 'Tips again', 'About ' + identity.name]);
    await items.last().click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await page.keyboard.press('Control+k');
    const box = page.getByRole('dialog', { name: 'Search commands' });
    await box.locator('input').fill('about');
    await expect(box.getByRole('option', { name: /About/ }).first()).toBeVisible();
  });
});
