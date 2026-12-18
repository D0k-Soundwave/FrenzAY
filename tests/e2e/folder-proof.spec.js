// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-005, PLT-016. Export step 4 (import-export.md 3): can several
// files be written into one folder the user chooses, from a folder and from
// a web address? Measured on a plain proof page before the app relies on it.
//
// What this does not show: no test tool can work the browser's own folder
// dialog. So it measures whether the dialog exists and needs a click, and
// whether the browser writes files into a folder handle (its private
// folder, which has the same calls and needs no dialog). The whole thing,
// dialog included, is for a person on tests/folder-run/folder-proof.html.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', '..', 'test-results', 'folder-proof');

test('what this browser offers for writing several files into one folder', async ({ page, browser }, testInfo) => {
  await page.goto('tests/folder-run/folder-proof.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 10000 });
  const proof = await page.evaluate(() => window.proof);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${testInfo.project.name}.json`),
    JSON.stringify({ project: testInfo.project.name, browserVersion: browser.version(), ...proof }, null, 2));
  console.log('FOLDER ' + testInfo.project.name + ' ' + browser.version() + ' ' + JSON.stringify(proof));
  // Recorded, not required: the answer decides which route the app takes.
  expect(typeof proof.picker).toBe('boolean');
});
