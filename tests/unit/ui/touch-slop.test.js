// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-019. One movement allowance for every touch long press: 8 px, Android's touch slop of 8 dp
// [P: ViewConfiguration, as src/ui/index.js records]. It is one constant (App.ui.TOUCH_SLOP) and
// every file with a long press reads it; none keeps its own figure.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const App = load('src/ui/index.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
// Every file in src/ui with a touch long press (a timer that opens something after a finger rests).
const LONG_PRESS_FILES = ['src/ui/help-open.js', 'src/ui/pro-touch.js', 'src/ui/tracker.js', 'src/ui/song-stage.js'];

describe('the long-press movement allowance', () => {
  it('is one constant of 8 px', () => {
    expect(App.ui.TOUCH_SLOP).toBe(8);
  });

  it('is read by every file with a long press, which keeps no figure of its own', () => {
    for (const f of LONG_PRESS_FILES) {
      const src = read(f);
      expect(src.includes('ui.TOUCH_SLOP')).toBe(true);
      expect(/\bSLOP\s*=\s*\d|MOVE_PX\s*=|TOUCH_SLOP\s*\|\|/.test(src)).toBe(false);
    }
  });
});
