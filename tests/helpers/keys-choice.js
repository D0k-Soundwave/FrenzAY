// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The Keys selector (UIX-042, layout.md 10) is the one place the keys' job is
// chosen: Try out, Write or (Simple) Record. chooseKeys() presses the choice as a person does: the choice's own button
// in the play bar, or on a phone the one Keys button and then the choice in its menu.
'use strict';

async function chooseKeys(page, which) {
  const direct = page.locator(`.keys-box .keys-${which}`);
  if (await direct.isVisible()) { await direct.click(); return; }
  await page.locator('.keys-box .keys-current').click();
  await page.locator(`.keys-menu .keys-menu-${which}`).click();
}

module.exports = { chooseKeys };
