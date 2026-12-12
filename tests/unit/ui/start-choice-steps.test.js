// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, BGN-015. The first-start choice says how many steps the first tune has, taken from the
// lesson's own steps (D0k, 11 December 2026; every Simple lesson has 8), never a number written in the words.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

load('src/ui/work-ways.js');
const App = load('src/ui/strings-en.js');
load('src/presets/lessons.js');
const ui = App.ui;
const steps = App.presets.lessons.steps.length;

describe('the first-start choice: the first tune\'s step count', () => {
  it('every Simple lesson shares one list of steps, and it has 8', () => {
    expect(steps).toBe(8);
  });

  it('the words take the number from the lesson, in the mouse and the touch form', () => {
    for (const id of ['start-choice.new.points', 'start-choice.new.points.touch']) {
      const raw = ui.t(id);
      expect(raw).toContain('{n}-step first tune');
      expect(raw).not.toMatch(/\b7-step/);
      const shown = ui.t(id, { n: steps }).split('|');
      expect(shown[2]).toBe('A ' + steps + '-step first tune');
    }
  });

  it('the choice loads the lessons data with it, so the number is the lesson\'s own', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'app.js'), 'utf8');
    const group = /startChoice: Object\.freeze\(\[([^\]]*)\]/.exec(app)[1];
    expect(group).toContain('src/presets/lessons.js');
    const code = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'ui', 'start-choice.js'), 'utf8');
    expect(code).toContain('App.presets.lessons.steps.length');
  });
});
