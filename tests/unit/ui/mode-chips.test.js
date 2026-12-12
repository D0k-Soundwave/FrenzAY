// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, UIX-021. Spec: docs/15-notation-and-tab.md section 1 (round
// chips on phones). The rules of the phone display-mode chips apart from the
// page: which chips each view offers, and what a stored mode shows as.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/mode-chips.js');
const ui = App.ui;

describe('the phone display-mode chips', () => {
  it('Pro offers Tracker, Piano roll, Notation and Tab; Simple offers Piano roll, Notation and Tab; neither offers Split', () => {
    expect(ui.phoneModes('pro')).toEqual(['tracker', 'roll', 'notation', 'tab']);
    expect(ui.phoneModes('simple')).toEqual(['roll', 'notation', 'tab']);
    expect(ui.phoneModes('pro')).not.toContain('split');
    expect(ui.phoneModes('simple')).not.toContain('tracker');
  });

  it('a mode the view has no chip for shows as the view\'s own: Split or Tracker become Piano roll in Simple; Split becomes Tracker in Pro', () => {
    expect(ui.phoneModeShown('simple', 'tracker')).toBe('roll');
    expect(ui.phoneModeShown('simple', 'split')).toBe('roll');
    expect(ui.phoneModeShown('simple', 'notation')).toBe('notation');
    expect(ui.phoneModeShown('pro', 'split')).toBe('tracker');
    expect(ui.phoneModeShown('pro', 'tab')).toBe('tab');
    expect(ui.phoneModeShown('pro', 'bogus')).toBe('tracker');
  });

  it('chips are at least 44 px high', () => {
    expect(ui.PHONE_CHIP_MIN).toBeGreaterThanOrEqual(44);
  });
});
