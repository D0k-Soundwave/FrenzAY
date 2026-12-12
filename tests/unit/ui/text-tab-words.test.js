// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-016, NFR-007. Bringing in text tab and the STC import report in
// their settled words (help text W.17, W.18): no stand-in id is left, a count
// of 1 reads in its own form, and the report is the same from File, Import
// and from the Tab's own paste (one shared flow).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/strings-en.js');
load('src/ui/strings-notation-en.js');
load('src/ui/text-tab-flow.js');
const ui = App.ui;

describe('text tab words: the stand-ins are gone', () => {
  it('no placeholder.tab.text or placeholder.import id is left', () => {
    expect(ui.stringIds('en').filter((id) => /^placeholder\.(tab\.text|import)\./.test(id))).toEqual([]);
  });
  it('the settled wording of W.17 is in the table', () => {
    expect(ui.t('tab.text.left', { n: 3 })).toBe("3 notes didn't fit, even after adding blocks, and were left out.");
    expect(ui.t('tab.text.skipped', { line: 4, text: 'x' })).toBe("Line 4 couldn't be read: x");
    expect(ui.t('tab.text.blocks-added.one')).toBe('1 block was added to fit the tab.');
  });
});

describe('the report: 1 reads in its own form', () => {
  const read = { strings: [1, 2, 3, 4, 5, 6], tuning: 'standard', techniques: 1, skipped: [] };
  it('one of each', () => {
    const lines = ui.textTab.reportLines(read, { notes: 1, left: 1, chordsLeft: 1, blocksAdded: 1 });
    expect(lines.length).toBe(5);
    expect(lines[0].startsWith('Brought in 1 note for 6 strings')).toBe(true);
    expect(lines[1]).toBe('1 block was added to fit the tab.');
    expect(lines[2]).toBe("1 note didn't fit, even after adding blocks, and was left out.");
    expect(lines[3]).toBe('1 chord had no room for its shape and plays as its lowest note.');
    expect(lines[4]).toBe('1 technique letter (h, p, b or the like) was played as an ordinary note.');
  });
  it('several of each', () => {
    const lines = ui.textTab.reportLines(Object.assign({}, read, { techniques: 3 }), { notes: 12, left: 2, chordsLeft: 2, blocksAdded: 2 });
    expect(lines[0].startsWith('Brought in 12 notes')).toBe(true);
    expect(lines[1]).toBe('2 blocks were added to fit the tab.');
    expect(lines[4]).toBe('3 technique letters (h, p, b and the like) were played as ordinary notes.');
  });
});

describe('the STC report words (W.18)', () => {
  it('the picker hint names STC and guitar tab', () => {
    expect(ui.t('import.formats')).toContain('guitar tab (.txt)');
    expect(ui.hasString('import.stc.no-sample.one')).toBe(true);
    expect(ui.t('import.stc.speed-zero')).toBe('The file gave a speed of 0, so 1 is used.');
  });
});
