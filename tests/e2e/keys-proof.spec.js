// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, PLT-013. The keys of the Pro grid that a browser might keep
// for itself (docs/design/pro-grid.md, section 3): each is pressed on a
// plain page, from a folder and from a web address, and the page must be
// given it and be able to stop the browser's own action.
//
// What this does not show: the test tool puts keys straight into the page,
// so a browser's own window shortcuts, which act before the page, are not
// exercised. The proof page (tests/folder-run/keys-proof.html) is also for
// a person at a real keyboard, which is the only full measurement.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', '..', 'test-results', 'keys-proof');
const PAGE = 'tests/folder-run/keys-proof.html';

// The name on the page, then how the test tool presses it. Its plain
// Numpad1 is the number pad with Num Lock off (it sends End); the Num Lock
// on case is put in by hand below.
const PRESSES = [
  ['Ctrl+I', 'Control+KeyI'],
  ['Ctrl+A', 'Control+KeyA'],
  ['Ctrl+Backspace', 'Control+Backspace'],
  ['Ctrl+Delete', 'Control+Delete'],
  ['Ctrl+Alt+V', 'Control+Alt+KeyV'],
  ['Ctrl+Insert', 'Control+Insert'],
  ['Shift+Insert', 'Shift+Insert'],
  ['Shift+Delete', 'Shift+Delete'],
  ['Alt+Backspace', 'Alt+Backspace'],
  ['Alt+Enter', 'Alt+Enter'],
  ['Ctrl+Left', 'Control+ArrowLeft'],
  ['Ctrl+Right', 'Control+ArrowRight'],
  ['Shift+Page Up', 'Shift+PageUp'],
  ['Shift+Page Down', 'Shift+PageDown'],
  ['Insert', 'Insert'],
  ['Backspace', 'Backspace'],
  ['Escape', 'Escape'],
  ['Number pad 1, Num Lock off', 'Numpad1'],
  ['Main row 1', 'Digit1'],
  ['Number pad +', 'NumpadAdd'],
  ['Number pad -', 'NumpadSubtract'],
  ['Ctrl + number pad +', 'Control+NumpadAdd'],
  ['Ctrl + number pad -', 'Control+NumpadSubtract'],
  ['Ctrl+O', 'Control+KeyO'],
  ['Ctrl+S', 'Control+KeyS'],
  ['Ctrl+Shift+S', 'Control+Shift+KeyS'],
  ['Ctrl+E', 'Control+KeyE'],
  ['Alt+1', 'Alt+Digit1'],
  ['Alt+2', 'Alt+Digit2'],
  ['Alt+3', 'Alt+Digit3'],
  ['Alt+4', 'Alt+Digit4'],
  ['Ctrl+Backslash', 'Control+Backslash'],
  ['Alt+F', 'Alt+KeyF'],
  ['Alt+E', 'Alt+KeyE'],
  ['Alt+S', 'Alt+KeyS'],
  ['Alt+V', 'Alt+KeyV'],
  ['Alt+P', 'Alt+KeyP'],
  ['Alt+I', 'Alt+KeyI'],
  ['Alt+T', 'Alt+KeyT'],
  ['Alt+H', 'Alt+KeyH'],
];

async function open(page, query) {
  await page.goto(PAGE + (query || ''));
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('#pad').focus();
}

test('every key the Pro grid needs is given to the page, and the page can stop the browser acting on it', async ({ page, browser }, testInfo) => {
  await open(page);
  const address = page.url();
  for (const [, press] of PRESSES) await page.keyboard.press(press);
  // The number pad's 1 with Num Lock on: a digit that says it is on the pad.
  await page.locator('#pad').dispatchEvent('keydown', { key: '1', code: 'Numpad1', location: 3, bubbles: true, cancelable: true });
  const proof = await page.evaluate(() => ({ got: window.proof.got, keys: window.proof.keys, names: window.proof.names, selected: window.proof.selected() }));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${testInfo.project.name}.json`),
    JSON.stringify({ project: testInfo.project.name, browserVersion: browser.version(), ...proof }, null, 2));

  for (const name of proof.names) {
    expect(proof.got[name], name + ' reached the page').toBeTruthy();
    expect(proof.got[name].stopped, name + ' could be stopped').toBe(true);
  }
  // The number pad is told from the main row by its code and its place.
  expect(proof.got['Number pad 1, Num Lock off']).toMatchObject({ code: 'Numpad1', location: 3 });
  expect(proof.got['Number pad 1, Num Lock off'].key).not.toBe('1');
  expect(proof.got['Main row 1']).toMatchObject({ key: '1', code: 'Digit1', location: 0 });
  expect(proof.got['Number pad +']).toMatchObject({ code: 'NumpadAdd', location: 3 });
  // Ctrl+A was stopped: nothing on the page is selected, and the page is still here.
  expect(proof.selected).toBe('');
  expect(page.url()).toBe(address);
});

test('which keys the browser itself turns into Copy, Cut and Paste (the everyday three are required, the rest recorded)', async ({ page, browser }, testInfo) => {
  await open(page, '?let=1');
  const seen = {};
  for (const press of ['Control+KeyC', 'Control+KeyX', 'Control+KeyV', 'Control+Insert', 'Shift+Delete', 'Shift+Insert', 'Control+Alt+KeyV']) {
    await page.evaluate(() => { window.proof.clipboard.length = 0; });
    await page.keyboard.press(press);
    await page.waitForTimeout(50);
    seen[press] = await page.evaluate(() => window.proof.clipboard.slice());
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${testInfo.project.name}-clipboard.json`),
    JSON.stringify({ project: testInfo.project.name, browserVersion: browser.version(), seen }, null, 2));
  // The three everyday keys are relied on already (EDT-002).
  expect(seen['Control+KeyC']).toEqual(['copy']);
  expect(seen['Control+KeyX']).toEqual(['cut']);
  expect(seen['Control+KeyV']).toEqual(['paste']);
});
