// SPDX-License-Identifier: GPL-3.0-or-later
// The allow-list of the shared page watcher (tests/helpers/clean-page-allowed.js;
// QAL-001): only messages the browser itself makes and the app cannot change.
// Every entry names its browser, a pattern and a reason, and no entry may
// match the address of one of the app's own files: what the app causes is
// fixed in the app, never listed.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const { ALLOWED } = require('../../helpers/clean-page-allowed.js');

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(p.split(path.sep).join('/'));
  }
  return out;
}
const APP_FILES = ['index.html', ...walk('src', []), ...walk('shells', []), ...(fs.existsSync('vendor') ? walk('vendor', []) : [])];
const ADDRESSES = APP_FILES.flatMap((f) => ['/' + f, f, 'file:///H:/app/' + f, 'http://127.0.0.1:3000/' + f]);

describe('the page watcher allow-list', () => {
  it('has entries, and each has a browser, a pattern and a reason', () => {
    expect(ALLOWED.length).toBeGreaterThan(0);
    for (const e of ALLOWED) {
      expect(['chromium', 'firefox', '*'].includes(e.browser), String(e.pattern)).toBe(true);
      expect(e.pattern instanceof RegExp, 'a pattern is a regular expression').toBe(true);
      expect(typeof e.why === 'string' && e.why.trim().length >= 20, 'a reason of a sentence: ' + e.pattern).toBe(true);
    }
  });
  it('no entry matches the address of a file of the app', () => {
    expect(APP_FILES.length).toBeGreaterThan(50);
    for (const e of ALLOWED) {
      const hit = ADDRESSES.find((a) => e.pattern.test(a));
      expect(hit, 'allow-list entry ' + e.pattern + ' matches the app file ' + hit).toBe(undefined);
    }
  });
  it('no entry is a catch-all', () => {
    for (const e of ALLOWED) {
      expect(e.pattern.test(''), 'matches nothing at all: ' + e.pattern).toBe(false);
      expect(e.pattern.test('x'), 'matches anything: ' + e.pattern).toBe(false);
    }
  });
});
