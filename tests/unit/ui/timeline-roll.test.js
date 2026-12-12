// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-015. The Timeline roll never looks empty while it hides notes
// (docs/design/pro-grid.md section 9; help text BI): the pitch rows it opens on hold the
// block's notes, lowest to highest where they fit, else the first notes; notes above or
// below the rows in view are counted for the marks at that edge; a block with no notes on
// the track says so. The words are the final ones of section BI.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/sequencer.js');
load('src/core/virtual.js');
load('src/ui/song-model.js');
const App = load('src/ui/timeline-model.js');
load('src/ui/strings.js');
load('src/ui/strings-en.js');
const m = App.ui.timelineModel;

const n = (row, note, length) => ({ row: row, note: note, length: length || 1, virtual: false });

describe('the rows the roll opens on (rollView)', () => {
  it('notes that fit are all in view, lowest to highest', () => {
    const v = m.rollView([n(0, 60), n(4, 67), n(8, 64)], { low: 40, high: 90 }, 20);
    expect(v.top >= 67).toBe(true);
    expect(v.top - 19 <= 60).toBe(true);
    expect(v.top <= 90).toBe(true);
  });
  it('notes that do not fit: the first notes are in view', () => {
    const v = m.rollView([n(0, 30), n(1, 31), n(2, 100)], { low: 28, high: 102 }, 10);
    expect(v.top >= 31 && v.top - 9 <= 30).toBe(true);
  });
  it('the view stays inside the range drawn', () => {
    const v = m.rollView([n(0, 101)], { low: 28, high: 102 }, 10);
    expect(v.top).toBe(102);
    const w = m.rollView([n(0, 29)], { low: 28, high: 102 }, 10);
    expect(w.top).toBe(37);
  });
  it('no notes: C4 sits in the middle of the rows in view', () => {
    expect(m.rollView([], { low: 36, high: 84 }, 20).top).toBe(70);
  });
  it('a range that fits whole shows it whole', () => {
    expect(m.rollView([n(0, 60)], { low: 54, high: 66 }, 20).top).toBe(66);
  });
});

describe('notes outside the rows in view are counted (outOfView)', () => {
  const notes = [n(0, 40), n(2, 41), n(4, 60), n(6, 80), n(8, 81), n(10, 82), n(40, 90)];
  it('counts those above and below, in the steps shown only', () => {
    expect(m.outOfView(notes, { top: 70, bottom: 50 }, 0, 16)).toEqual({ above: 3, below: 2 });
  });
  it('nothing hidden: zero both ways', () => {
    expect(m.outOfView(notes, { top: 95, bottom: 30 }, 0, 64)).toEqual({ above: 0, below: 0 });
  });
  it('a note held into the steps shown counts', () => {
    expect(m.outOfView([n(0, 90, 20)], { top: 70, bottom: 50 }, 16, 16)).toEqual({ above: 1, below: 0 });
  });
});

describe('help text BI: the final words', () => {
  const lines = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'design', 'help-text.md'), 'utf8').split(/\r?\n/);
  const rows = {};
  let on = false;
  for (const l of lines) {
    if (/^## BI\./.test(l)) { on = true; continue; }
    if (!on) continue;
    if (/^## /.test(l)) break;
    const r = /^\| `([^`]+)` \| (.*) \|$/.exec(l);
    if (r) rows[r[1]] = r[2];
  }
  const t = App.ui.t;
  it('every id of BI is in the string table with its words', () => {
    expect(Object.keys(rows).sort()).toEqual(['timeline.roll.above', 'timeline.roll.below', 'timeline.roll.empty']);
    expect(rows['timeline.roll.empty']).toBe('"' + t('timeline.roll.empty', { track: '{track}' }) + '"');
    for (const id of ['timeline.roll.above', 'timeline.roll.below']) {
      expect(rows[id]).toBe('"' + t(id, { n: '{n}' }) + '"; title "' + t(id + '.title', { n: '{n}' }) + '"');
    }
  });
  it('no stand-in remains for the roll', () => {
    const table = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'ui', 'strings-en.js'), 'utf8');
    expect(/placeholder\.timeline\.roll/.test(table)).toBe(false);
  });
});
