// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-002, EDT-002, LIC-004. Runs in Chromium and Firefox.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { chooseKeys } = require('../helpers/keys-choice.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const { startInPro } = require('../helpers/start-in-pro.js');

// These are Pro view's screens; Simple is the default for a new user.
startInPro(test);
const identity = require('../helpers/identity.js');

test('app loads without console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('index.html');
  await expect(page.getByRole('application', { name: identity.name })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a new song can be played and stopped', async ({ page }) => {
  await page.goto('index.html');
  // "Play (Space)": from the start of the name, because "Follow playback" holds the same letters.
  await page.getByRole('button', { name: /^Play/ }).click();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
});

test('typing a note in the pattern editor adds it', async ({ page }) => {
  await page.goto('index.html');
  const grid = page.getByRole('grid', { name: /pattern/i });
  await chooseKeys(page, 'write');
  // A click puts the cursor on the part of the cell clicked. Clicking the
  // middle of the grid used to land on a part that could not be typed in,
  // which sent the cursor to the note; now every part but the effect is
  // typed in, so the click is on a note, and the note lands there and
  // nowhere else.
  await grid.locator('#cell-8-1 .f-note').click();
  await page.keyboard.press('q'); // tracker keyboard: q = C in the octave above the chosen one
  await expect(grid.getByRole('gridcell').filter({ hasText: /C-/ })).toHaveCount(1);
});

test('Help > About shows who made it and the version', PLATFORM, async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  const help = page.getByRole('button', { name: 'Help', exact: true });
  if (await help.count()) await help.first().click(); else await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'About ' + identity.name }).click();
  const dialog = page.getByRole('dialog', { name: 'About ' + identity.name });
  await expect(dialog).toContainText('Made by D0k (Raww Arse)');
  await expect(dialog).toContainText(require('../../package.json').version);
});
