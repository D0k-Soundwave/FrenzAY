// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-003. Every runtime dependency must appear in THIRD_PARTY_NOTICES.md.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');

describe('THIRD_PARTY_NOTICES.md', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');

  it('lists every runtime dependency in package.json', () => {
    const deps = Object.keys(pkg.dependencies || {});
    const missing = deps.filter((d) => !notices.includes(d));
    expect(missing).toEqual([]);
  });

  it('declares the app licence as GPL-3.0-or-later', () => {
    expect(pkg.license).toBe('GPL-3.0-or-later');
  });
});
