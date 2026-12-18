// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-005, PLT-008, PLT-016, PLT-018. Roadmap M0.3. The app's file and
// storage code in a real browser, from a folder and from a web address:
// what the browser will keep, recovery after a restart, saving and opening.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const fs = require('node:fs');
const path = require('node:path');
const { holdToolCancel } = require('../helpers/file-chooser.js');

const OUT = path.join(__dirname, '..', '..', 'test-results', 'platform-proof');
const PAGE = 'tests/folder-run/platform-proof.html';

async function open(page, query) {
  await page.goto(PAGE + (query || ''));
  try {
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  } catch (e) {
    // Once seen in web Firefox with eight test browsers at once, and not since
    // in 135 runs: say which step the page was waiting on (the platform not
    // ready: no info; the database reads: info but no offer) and when each
    // file arrived, so the next time names its cause.
    const state = await page.evaluate(() => ({
      proof: window.proof,
      now: Math.round(performance.now()),
      files: performance.getEntriesByType('resource').map((r) => r.name.split('/').pop() + ' ' + Math.round(r.responseEnd)),
    })).catch((x) => String(x));
    throw new Error(e.message + '\nPage state: ' + JSON.stringify(state), { cause: e });
  }
}
const proof = (page) => page.evaluate(() => window.proof);
const waitFor = (page, name) => page.waitForFunction((n) => window.proof.events.includes(n), name);

test('recovery copies and settings survive a restart, and can be forgotten', PLATFORM, async ({ page, browser }, testInfo) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await open(page);
  const first = await proof(page);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, testInfo.project.name + '.json'), JSON.stringify({
    project: testInfo.project.name, browserVersion: browser.version(), info: first.info,
  }, null, 2));

  // A clean start offers nothing.
  expect(first.offer).toEqual([]);

  await page.getByRole('button', { name: 'Keep a recovery copy' }).click();
  await waitFor(page, 'afterAutosave');
  const saved = await proof(page);
  expect(saved.autosaved.ok).toBe(true);

  // "Restart": load the page again from nothing.
  await open(page);
  const after = await proof(page);
  if (after.info.storagePersistent) {
    // The browser keeps data: the work is offered back, by name, with its text.
    expect(after.offer.length).toBe(1);
    expect(after.offer[0]).toMatchObject({ songId: 'proof-song', title: 'Proof song', copies: 1 });
    expect(after.restored).toBe(saved.autosaveText);
    expect(after.setting).toBe('kept');
  } else {
    // The browser keeps nothing: the app must know, so it can offer a file.
    expect(after.info.storage).toBe('none');
    expect(after.offer).toEqual([]);
  }

  await page.getByRole('button', { name: 'Forget recovery copies' }).click();
  await waitFor(page, 'forgotten');
  await open(page);
  expect((await proof(page)).offer).toEqual([]);
  expect(errors).toEqual([]);
});

test('a file saves as a download with exactly the bytes given', PLATFORM, async ({ page }) => {
  await open(page, '?save=download');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save a test file' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('proof.bin');
  const bytes = fs.readFileSync(await download.path());
  expect(bytes.length).toBe(256);
  expect(Array.from(bytes)).toEqual(Array.from({ length: 256 }, (_, i) => i));
  await waitFor(page, 'saved');
  expect((await proof(page)).saved).toMatchObject({ ok: true, how: 'download' });
});

test('a file opens through the ordinary file input with exactly its bytes', PLATFORM, async ({ page }) => {
  await open(page);
  // The browser's own file picker cannot be driven by a test, so take it
  // away here; this is the route every browser has.
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  await holdToolCancel(page);
  const content = Buffer.from([0, 1, 2, 250, 255, 13, 10, 0]);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open a file' }).click(),
  ]);
  await chooser.setFiles({ name: 'sample.bin', mimeType: 'application/octet-stream', buffer: content });
  await waitFor(page, 'opened');
  expect((await proof(page)).opened).toEqual({ name: 'sample.bin', bytes: Array.from(content), hasHandle: false });
});
