// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-011, UIX-037. Every menu is built by the one shared menu part. Until each menu has moved
// onto it, the places that still build a menu of their own are listed here with how many they build;
// the test fails on a new one, and on a count that has changed, so the list only shrinks, part by part.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const SHARED = 'menu-part.js';
// Still building their own menus [M: grep "role: 'menu'" in src/ui, 29 December 2026; menu-bar.js 3 and interact.js 1 moved onto the part the same day].
const OWN_BUILDERS = {
  'draw-wave.js': 1, 'drum-grid.js': 1, 'fold-row.js': 1, 'frame.js': 4, 'lesson.js': 1,
  'loop-places.js': 1, 'my-sounds.js': 1, 'pro-touch.js': 1, 'start.js': 1, 'tracker.js': 1
};

describe('menus are built in one place', () => {
  it('no file in src/ui builds a menu outside the shared part, but the ones still listed', () => {
    const dir = path.join(__dirname, '..', '..', 'src', 'ui');
    const found = {};
    readdirSync(dir).filter((f) => f.endsWith('.js') && f !== SHARED).forEach((f) => {
      const n = (readFileSync(path.join(dir, f), 'utf8').match(/role: *'menu'/g) || []).length;
      if (n) found[f] = n;
    });
    expect(found).toEqual(OWN_BUILDERS);
  });
});
