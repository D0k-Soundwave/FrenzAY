// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. A row of controls folds the items it has no room for into its More menu
// (layout.md section 3; src/ui/fold-row.js), so a test that wants "the Layout choice Timeline" or "Snap" finds it on
// its row at one window size and in More at another. Folding happens only when the row does not fit, so which one
// a test meets depends on its window size and the browser's text widths. choice() and reach() give the control
// wherever it is now: the one on the row if that is on the screen, else the copy in its row's More (opened if it is
// not), which acts on the real one.
/* global window */
'use strict';

// The rows that fold today, with the More menu each opens (src/ui/fold-orders.js, built: true).
const ROWS = [
  { row: '.editor-pro > .toolbar', menu: '.pattern-tools' },
  { row: '.write-bar', menu: '.write-folded' },
  { row: '.drum-head', menu: '.write-folded' },
  { row: '.song-head', menu: '.write-folded' },
  { row: '.lanes-head', menu: '.write-folded' },
  { row: '.notation-bar', menu: '.write-folded' },
  { row: '.studio-chips', menu: '.write-folded' },
];

async function openMore(page, r) {
  const menu = page.locator(r.menu);
  if (!(await menu.count())) {
    await page.locator(`${r.row} [data-fold~="more"]:visible`).first().click();
    await menu.waitFor();
  }
  return menu;
}

// The Pro editor toolbar's control.
async function choice(page, selector) {
  const inRow = page.locator('.editor-pro > .toolbar ' + selector).first();
  if (await inRow.isVisible()) return inRow;
  return (await openMore(page, ROWS[0])).locator(selector).first();
}

// Any row's control: the one on the screen, else the copy in More of the row that holds it.
async function reach(page, selector) {
  // A screen switched on by the store is drawn a frame or two later, so the control may not be there yet: wait until
  // it is on the screen or the More of a row holding it is, before choosing between them. Deciding first saw no
  // control, then waited on a More the row never showed once it was drawn whole.
  const either = [selector + ':visible'].concat(ROWS.map((r) => `${r.row}:has(${selector}) [data-fold~="more"]:visible`));
  await page.locator(either.join(', ')).first().waitFor();
  const shown = page.locator(selector + ':visible').first();
  if (await shown.count()) return shown;
  for (const r of ROWS) {
    if (!(await page.locator(r.row).first().isVisible())) continue;
    if (!(await page.locator(`${r.row} ${selector}`).count())) continue;
    const copy = (await openMore(page, r)).locator(selector).first();
    // A mouse press on a touch screen gives the controls their mouse sizes, so the row fits again and the control
    // may be back on it: then More has no copy, and the one on the row is the one to press.
    await page.evaluate(() => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(done))));
    if (await copy.count()) return copy;
    await putAway(page);
    return page.locator(selector + ':visible').first();
  }
  throw new Error(`reach: no row holds ${selector}`);
}

// Puts an open More away again, as a user does before going on with the work area.
async function putAway(page) {
  for (const r of ROWS) if (await page.locator(r.menu).count()) { await page.keyboard.press('Escape'); return; }
}

// Presses a choice and puts More away again.
async function clickChoice(page, selector) {
  await (await choice(page, selector)).click();
  await putAway(page);
}

// Zoom to the choice shows only while it can act (UIX-037), and it is the first item its row folds: the button on
// the row if it is there, else the copy in that row's More.
async function zoomChoice(page, name) {
  const inRow = page.locator(`[data-ia-zoom="${name}"] .ia-zoom-choice`);
  if (await inRow.isVisible()) return inRow;
  for (const r of ROWS) {
    if (!(await page.locator(r.row).first().isVisible())) continue;
    if (!(await page.locator(`${r.row} [data-ia-zoom="${name}"]`).count())) continue;
    return (await openMore(page, r)).locator('.ia-zoom-choice').first();
  }
  return (await openMore(page, ROWS[0])).locator('.ia-zoom-choice').first();
}

// A "Start from" chip of the Sound stage by its name: the chip on the row if it is shown, else its copy in the row's More
// (the last chips are the first to fold). Press it, then putAway().
async function chip(page, name) {
  const inRow = page.locator('.studio-chips button.chip', { hasText: new RegExp('^' + name + '$') }).first();
  if (await inRow.isVisible()) return inRow;
  const r = ROWS.find((x) => x.row === '.studio-chips');
  return (await openMore(page, r)).getByRole('button', { name, exact: true });
}

module.exports = { choice, clickChoice, zoomChoice, reach, putAway, chip };
