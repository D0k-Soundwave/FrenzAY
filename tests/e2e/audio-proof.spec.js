// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-013, PLT-015, PLT-016. Roadmap M0.5. Sound must work when the app
// is opened from a folder and when the same folder is on a web page, in every
// browser. The proof page measures each route's real output (level and pitch);
// this test records the measurements and holds the guarantee.
'use strict';
const { test, expect, expectMessage } = require('../helpers/clean-page.js');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', '..', 'test-results', 'audio-proof');

test('sound still works when the audio thread is refused', async ({ page }) => {
  expectMessage({ browser: 'chromium', kind: 'console warning', pattern: /ScriptProcessorNode is deprecated/, why: 'the test page forces the script node route to prove it still makes sound' });
  await page.goto('tests/folder-run/audio-proof.html?force=fallback');
  await page.getByRole('button', { name: 'Run the sound test' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-done', 'true', { timeout: 60000 });
  const start = await page.evaluate(() => window.proofResults.routes['app-start']);
  expect(start.ok, start.error).toBe(true);
  expect(start.detail.method).toBe('queued buffers');
});

test('sound and background work start from here', async ({ page, browser }, testInfo) => {
  expectMessage({ browser: 'chromium', kind: 'console warning', pattern: /ScriptProcessorNode is deprecated/, why: 'the test page forces the script node route to prove it still makes sound' });

  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));

  await page.goto('tests/folder-run/audio-proof.html');
  await page.getByRole('button', { name: 'Run the sound test' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-done', 'true', { timeout: 60000 });

  const results = await page.evaluate(() => window.proofResults);
  results.project = testInfo.project.name;
  results.browserVersion = browser.version();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, testInfo.project.name + '.json'), JSON.stringify(results, null, 2));

  const ok = (id) => results.routes[id].ok;
  const why = (id) => `${id}: ${results.routes[id].error || 'ok'}`;

  // The chosen start method makes sound at the right pitch, by whichever route.
  expect(ok('app-start'), why('app-start')).toBe(true);
  // The audio thread starts from text the app holds, with no file to fetch.
  expect(ok('worklet-blob') || ok('worklet-data'), `${why('worklet-blob')}; ${why('worklet-data')}`).toBe(true);
  // Our own fallback must work everywhere, so sound never depends on one route.
  expect(ok('buffer-queue'), why('buffer-queue')).toBe(true);
  // Background work (conversion, analysis, export builds) starts from text too.
  expect(ok('worker-blob') || ok('worker-data'), `${why('worker-blob')}; ${why('worker-data')}`).toBe(true);

  // Nothing leaves the folder or the site the page came from (NFR-006).
  const origin = new URL(page.url());
  const outside = requests.filter((u) => {
    const x = new URL(u);
    if (x.protocol === 'blob:' || x.protocol === 'data:') return false;
    return x.protocol !== origin.protocol || x.host !== origin.host;
  });
  expect(outside).toEqual([]);
  expect(pageErrors).toEqual([]);
});
