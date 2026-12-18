// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: QAL-001. Every browser spec takes its test and expect from the shared
// page watcher (tests/helpers/clean-page.js), never straight from the browser
// test tool, so a new spec cannot slip past the gate. Only the watcher's own
// self-test may take the plain test, to prove the watcher fails.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const fs = require('node:fs');

const DIR = 'tests/e2e';
const specs = fs.readdirSync(DIR).filter((f) => f.endsWith('.js'));
const read = (f) => fs.readFileSync(`${DIR}/${f}`, 'utf8');

describe('browser specs and the page watcher', () => {
  it('there are browser specs to check', () => {
    expect(specs.length).toBeGreaterThan(100);
  });
  it('no spec imports the browser test tool directly', () => {
    const direct = specs.filter((f) => /['"]@playwright\/test['"]/.test(read(f)));
    expect(direct).toEqual([]);
  });
  it('every spec takes its test from the page watcher', () => {
    const missing = specs.filter((f) => f.endsWith('.spec.js') && !/require\('\.\.\/helpers\/clean-page\.js'\)/.test(read(f)));
    expect(missing).toEqual([]);
  });
  it('only the watcher self-test uses the plain test', () => {
    const plain = specs.filter((f) => /\brawTest\b/.test(read(f)));
    expect(plain).toEqual(['clean-page-self.spec.js']);
  });
  it('the shared watcher does not import the app', () => {
    const src = fs.readFileSync('tests/helpers/clean-page.js', 'utf8');
    expect(/require\('\.\.\/\.\.\/src/.test(src)).toBe(false);
  });
});
