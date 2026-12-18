// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-004. When the browser suspends sound after start, the header's
// message place says so and offers the button that turns sound back on; the
// line goes when sound runs again.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');

test('a suspended sound output shows the line and its button; resuming removes it', async ({ page }) => {
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(() => window.App.ui.app.transport.prepare());
  const line = page.locator('.audio-line');
  await expect(line).toBeHidden();
  await page.evaluate(() => window.App.ui.app.transport.player().context.suspend());
  await expect(line).toBeVisible();
  await expect(line.locator('.audio-text')).not.toHaveText('');
  const button = line.getByRole('button');
  await expect(button).toBeVisible();
  await button.click();
  await expect(line).toBeHidden();
});
