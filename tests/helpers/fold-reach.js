// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. Presses a control of a bar where it is now: on the bar, or, where the bar has
// folded it (layout.md 3: every Text size on every screen; a tablet's whole Keys box), its copy in the bar's More.
'use strict';

// sel: the control's selector on the page; how: 'click' or 'tap'.
async function pressInBar(page, sel, how) {
  const act = how || 'click';
  const own = page.locator('#app ' + sel).first();
  if (await own.isVisible()) { await own[act](); return; }
  const tabletMore = page.locator('#app .topbar .more-button');
  const more = (await tabletMore.isVisible()) ? tabletMore : page.locator('#app .transport .play-more');
  await more[act]();
  await page.locator('.popover [data-fold-section] ' + sel).first()[act]();
}

module.exports = { pressInBar };
