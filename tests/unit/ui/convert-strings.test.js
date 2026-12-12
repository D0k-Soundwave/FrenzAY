// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-022. The Pro Convert stage's final wording (help text BE): the stand-in ids are gone, the changed
// words are in, the drum swap has its own note, and the five hover cards are help rows the stage points at.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');

const App = load('src/ui/strings-convert-en.js');
const ui = App.ui;
const source = readFileSync('src/ui/strings-convert-en.js', 'utf8');
const stage = readFileSync('src/ui/convert-stage.js', 'utf8');

describe('the Convert stage wording', () => {
  it('has no stand-in ids left, in the strings or in the stage', () => {
    expect(source).not.toMatch(/placeholder\.convert/);
    expect(stage).not.toMatch(/placeholder\.convert/);
  });
  it('carries the four changed sentences and the new one for drum swaps', () => {
    expect(ui.t('convert.samples.use.note', { part: 'Bass' })).toBe('The whole Bass part plays this sound from now on. One undo step.');
    expect(ui.t('convert.samples.use.note.drum')).toBe('Every hit of this sample plays this drum from now on. One undo step.');
    expect(ui.t('convert.chip.switch.note')).toBe('One undo step. Exports still follow the machine you pick in Export.');
    expect(ui.t('convert.report.kept')).toBe('The report is saved with the song until another file is imported. Open the file again to start from the original.');
  });
  it('points the tabs, the retune row and the Closest tab at their hover cards', () => {
    for (const id of ['convert.tab.', 'convert.chip.retune', 'convert.samples.closest']) expect(stage).toContain("'" + id);
    for (const id of ['convert.tab.report', 'convert.tab.chip', 'convert.tab.samples', 'convert.chip.retune', 'convert.samples.closest']) {
      expect(Object.prototype.hasOwnProperty.call(load('src/ui/help/registry-data.js').ui.help.ENTRIES, id)).toBe(true);
    }
  });
});
