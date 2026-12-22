// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The Pro editor toolbar folds the choices it has no room for into its More menu
// (layout.md section 3; src/ui/fold-row.js), so a test that wants "the Layout choice Timeline" finds it on the
// toolbar at one window size and in More at another. choice() gives the control wherever it is now: the one in the
// toolbar if that is on the screen, else the copy in More (opened if it is not), which acts on the real one.
'use strict';

async function choice(page, selector) {
  const inRow = page.locator('.editor-pro > .toolbar ' + selector).first();
  if (await inRow.isVisible()) return inRow;
  const menu = page.locator('.pattern-tools');
  if (!(await menu.count())) {
    await page.locator('.editor-pro > .toolbar [data-fold~="more"]').click();
    await menu.waitFor();
  }
  return menu.locator(selector).first();
}

// Presses a choice and puts More away again, as a user does before going on with the work area.
async function clickChoice(page, selector) {
  await (await choice(page, selector)).click();
  if (await page.locator('.pattern-tools').count()) await page.keyboard.press('Escape');
}

// Zoom to the choice shows only while it can act (UIX-037), and it is the first item the toolbar folds: the button
// on the row if it is there, else the copy in More.
async function zoomChoice(page, name) {
  const inRow = page.locator(`[data-ia-zoom="${name}"] .ia-zoom-choice`);
  if (await inRow.isVisible()) return inRow;
  const menu = page.locator('.pattern-tools');
  if (!(await menu.count())) {
    await page.locator('.editor-pro > .toolbar [data-fold~="more"]').click();
    await menu.waitFor();
  }
  return menu.locator('.ia-zoom-choice').first();
}

module.exports = { choice, clickChoice, zoomChoice };
