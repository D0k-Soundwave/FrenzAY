'use strict';
const { test } = require('@playwright/test');
const { buildSong } = require('../helpers/time-song.js');
test('scratch shots', async ({ page }, info) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  await page.evaluate(`window.__build = ${buildSong.toString()}`);
  await page.evaluate(() => { window.App.ui.app.store.set({ start: false }); window.App.ui.app.store.setSong(window.__build(5, 32, 125)); });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'capture-out/scratch-' + info.project.name + '-write.png' });
  console.log('ERRORS', JSON.stringify(errs));
});
