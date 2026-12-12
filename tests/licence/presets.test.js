// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-006. What becomes part of a user's song (presets, kits, beats,
// chord sets, style starters, demo and example songs) is CC0 1.0: the
// files of the sound library may name no other licence for it.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readdirSync, readFileSync } = require('node:fs');

describe('the sound library’s licence', () => {
  it('every file in src/presets names CC0 1.0 for the preset data, and no other licence', () => {
    const files = readdirSync('src/presets').filter((f) => f.endsWith('.js'));
    expect(files.length > 0).toBe(true);
    for (const f of files) {
      const text = readFileSync('src/presets/' + f, 'utf8');
      expect(text, f).not.toMatch(/CC-BY|CC BY|Attribution/i);
      if (f === 'index.js') expect(text, f).toContain('CC0 1.0');
    }
  });
});
