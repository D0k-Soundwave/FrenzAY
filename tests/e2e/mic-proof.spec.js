// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-013, PLT-016, NFR-006, SND-020. The microphone must work when the
// app is opened from a folder and when the same folder is on a web page, in
// Chrome, Edge and Firefox (before Make a sound is built). The proof
// page records 3 seconds from the microphone and plays them back; here the
// browser is given a fake microphone (a test tone from the browser itself),
// so the whole route runs without a person: the permission, the samples, the
// level meter and the play-back. A real microphone is tried by hand.
'use strict';
const { test, expect, chromium, firefox } = require('../helpers/clean-page.js');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', '..', 'test-results', 'mic-proof');
const PAGE = 'tests/folder-run/mic-proof.html';

// A browser started with a fake microphone and the permission question
// answered "allow". Each browser has its own switches for this.
async function withFakeMic(testInfo, browserName, run) {
  const use = testInfo.project.use;
  const exe = use.launchOptions && use.launchOptions.executablePath;
  const options = browserName === 'firefox'
    ? { firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } }
    : { channel: use.channel, executablePath: exe, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] };
  const browser = await (browserName === 'firefox' ? firefox : chromium).launch(options);
  try {
    const context = await browser.newContext({ baseURL: use.baseURL, viewport: use.viewport });
    if (browserName !== 'firefox') await context.grantPermissions(['microphone']).catch(() => {});
    const page = await context.newPage();
    return await run(page, browser);
  } finally {
    await browser.close();
  }
}

test('the microphone records and plays back (fake device), from here', async ({ browserName }, testInfo) => {
  await withFakeMic(testInfo, browserName, async (page, browser) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));

    await page.goto(PAGE);
    await expect(page.locator('body')).toHaveAttribute('data-state', 'idle');
    await expect(page.getByRole('button', { name: 'Allow the microphone and record 3 seconds' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Play it back' })).toBeDisabled();

    // While it records, the level meter moves. The widest the bar gets while
    // the page says "recording" is kept by the page itself: the fake device
    // sends short beeps, and on a busy machine (a full browser run at four
    // workers) polling from the test every 100 ms could miss every one of
    // them (it did, in a full run on 26 November 2026, and passed alone).
    await page.evaluate(() => {
      window.meterWidest = 0;
      const bar = document.getElementById('bar');
      new window.MutationObserver(() => {
        if (document.body.getAttribute('data-state') !== 'recording') return;
        window.meterWidest = Math.max(window.meterWidest, parseFloat(bar.style.width) || 0);
      }).observe(bar, { attributes: true, attributeFilter: ['style'] });
    });
    await page.getByRole('button', { name: 'Allow the microphone and record 3 seconds' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'recording', { timeout: 10000 });
    await expect(page.locator('body')).not.toHaveAttribute('data-state', 'recording', { timeout: 20000 });
    const moved = await page.evaluate(() => window.meterWidest > 0);
    expect(moved, 'the level meter moved while recording').toBe(true);

    await expect(page.locator('body')).toHaveAttribute('data-done', 'true', { timeout: 20000 });
    const rec = await page.evaluate(() => window.micResults);
    expect(rec.state, rec.message).toBe('recorded');
    expect(rec.recording.rate).toBeGreaterThanOrEqual(8000);
    expect(rec.recording.seconds).toBeGreaterThan(2.7);
    expect(rec.recording.seconds).toBeLessThan(3.6);
    expect(rec.recording.peak).toBeGreaterThan(0.0005);
    await expect(page.locator('#status')).toContainText('Recorded ' + rec.recording.samples + ' samples at ' + rec.recording.rate + ' Hz');

    await expect(page.getByRole('button', { name: 'Play it back' })).toBeEnabled();
    await page.getByRole('button', { name: 'Play it back' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'played', { timeout: 15000 });

    const results = await page.evaluate(() => window.micResults);
    results.project = testInfo.project.name;
    results.browserVersion = browser.version();
    results.report = await page.locator('#report').innerText();
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, testInfo.project.name + '.json'), JSON.stringify(results, null, 2));
    expect(results.played).toBe(true);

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
});

test.describe('the script node route', () => {
  // The test page forces the old route on purpose, and Chromium says it is deprecated.
  test.use({ expect: [{ browser: 'chromium', kind: 'console warning', pattern: /ScriptProcessorNode is deprecated/, why: 'the test page forces the script node route to prove it still records' }] });
  test('if the audio worklet is refused, the microphone is still recorded by the script node', async ({ browserName }, testInfo) => {
  await withFakeMic(testInfo, browserName, async (page) => {
    await page.goto(PAGE + '?force=worklet-off');
    await page.getByRole('button', { name: 'Allow the microphone and record 3 seconds' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-done', 'true', { timeout: 20000 });
    const rec = await page.evaluate(() => window.micResults);
    expect(rec.state, rec.message).toBe('recorded');
    expect(rec.recording.route).toBe('script node');
    expect(rec.recording.samples).toBeGreaterThan(rec.recording.rate * 2.5);
  });
});
});

// The report starts with the browser's plain name and main version, then
// the full identity string the browser gives; "Mozilla/5.0" at the start
// was read as the wrong browser.
test('the report names the browser plainly before its full identity string', async ({ page, browserName }) => {
  await page.goto(PAGE);
  const lines = (await page.locator('#report').innerText()).split('\n');
  const agent = await page.evaluate(() => navigator.userAgent);
  const plain = browserName === 'firefox' ? /^Browser: Firefox \d+$/ : /^Browser: (Chrome|Edge|Brave|Opera|Chromium) \d+$/;
  expect(lines[0]).toMatch(plain);
  expect(lines[1]).toBe('Identity string: ' + agent);
  const name = (ua, extra) => page.evaluate(([u, x]) => window.micBrowserName(u, x), [ua, extra || {}]);
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
  expect(await name(chrome)).toBe('Chrome 158');
  expect(await name(chrome + ' Edg/158.0.3000.1')).toBe('Edge 158');
  expect(await name(chrome + ' OPR/120.0.0.0')).toBe('Opera 120');
  expect(await name(chrome, { brave: true })).toBe('Brave 158');
  expect(await name(chrome.replace('Chrome/', 'HeadlessChrome/'))).toBe('Chromium 158');
  expect(await name('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0')).toBe('Firefox 159');
  expect(await name('Something else entirely')).toBe('not known');
});

test('a refusal and a missing microphone are each said plainly', async ({ page }) => {
  const cases = [['refused', 'Refused'], ['nodevice', 'No microphone found']];
  for (const [force, words] of cases) {
    await page.goto(PAGE + '?force=' + force);
    await page.getByRole('button', { name: 'Allow the microphone and record 3 seconds' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-state', force, { timeout: 5000 });
    await expect(page.locator('#status')).toContainText(words);
    await expect(page.getByRole('button', { name: 'Play it back' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Allow the microphone and record 3 seconds' })).toBeEnabled();
    await expect(page.locator('#report')).toContainText('Result: ' + (await page.locator('#status').innerText()));
  }
});
