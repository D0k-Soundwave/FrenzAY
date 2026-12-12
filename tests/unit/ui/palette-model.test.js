// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-006, UIX-007, NFR-007. Command search (board
// desktop-10-command-search-history.png): finds a command from a few
// letters of its name or of the words people use for it, ranks the best
// match first, remembers what was run last, and gives each one its
// shortcut and stage. The History panel's rows: change and time.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/palette-model.js');
load('src/ui/strings-palette-en.js');
const m = App.ui.paletteModel;
const t = App.ui.t;

const entries = [
  { id: 'new-instrument', label: 'New instrument', words: 'sound create', stage: 'sounds', keys: 'Ctrl N', group: 'commands' },
  { id: 'new-song', label: 'New song', words: 'start fresh', stage: 'write', keys: 'Ctrl Alt N', group: 'commands' },
  { id: 'import-instrument', label: 'Import instrument from a MOD sample', words: 'convert', stage: 'sounds', group: 'commands' },
  { id: 'save', label: 'Save', words: 'keep write file', stage: 'song', keys: 'Ctrl S', group: 'commands' },
  { id: 'how-instruments', label: 'How instruments work on the AY', words: '', stage: 'help', group: 'help' }
];

describe('searching the commands', () => {
  it('finds by letters of the name, every word of the query having to match', () => {
    expect(m.search(entries, 'new instr', []).map((r) => r.entry.id)).toEqual(['new-instrument']);
    expect(m.search(entries, 'instr', []).map((r) => r.entry.id)).toEqual(['new-instrument', 'how-instruments', 'import-instrument']);
  });

  it('finds by the other words people use, ranked under a match in the name', () => {
    const found = m.search(entries, 'keep', []).map((r) => r.entry.id);
    expect(found).toEqual(['save']);
    expect(m.search(entries, 'fresh', []).map((r) => r.entry.id)).toEqual(['new-song']);
  });

  it('puts a name that starts with the query before one that only holds it', () => {
    const found = m.search(entries, 'save', []).map((r) => r.entry.id);
    expect(found[0]).toBe('save');
  });

  it('ignores case and stray spaces; nothing matches gives an empty list', () => {
    expect(m.search(entries, '  SAVE ', []).length).toBe(1);
    expect(m.search(entries, 'zzzz', [])).toEqual([]);
  });

  it('says which letters of the name matched, for the bold', () => {
    const r = m.search(entries, 'new instr', [])[0];
    expect(r.marks).toEqual([[0, 3], [4, 9]]);
  });

  it('with nothing typed, shows what was run last, then the rest', () => {
    const r = m.search(entries, '', ['save', 'new-song']);
    expect(r.slice(0, 2).map((x) => x.entry.id)).toEqual(['save', 'new-song']);
    expect(r[0].recent).toBe(true);
    expect(r.length).toBe(entries.length);
  });

  it('a command run lately comes before an equal match', () => {
    const r = m.search(entries, 'new', ['new-song']).map((x) => x.entry.id);
    expect(r[0]).toBe('new-song');
  });

  it('groups the list: best match, commands, help', () => {
    const g = m.sections(m.search(entries, 'instr', []));
    expect(g.map((s) => s.id)).toEqual(['best', 'commands', 'help']);
    expect(g[0].rows.length).toBe(1);
    expect(g[1].rows.map((r) => r.entry.id)).toEqual(['import-instrument']);
    expect(g[2].rows.map((r) => r.entry.id)).toEqual(['how-instruments']);
  });
});

describe('what is run last', () => {
  it('keeps the latest first, once each, up to eight', () => {
    let r = [];
    for (let i = 0; i < 10; i++) r = m.remember(r, 'c' + i);
    expect(r.length).toBe(8);
    expect(r[0]).toBe('c9');
    r = m.remember(r, 'c5');
    expect(r.slice(0, 2)).toEqual(['c5', 'c9']);
    expect(r.length).toBe(8);
  });
  it('puts right what was kept', () => {
    expect(m.cleanRecent(null)).toEqual([]);
    expect(m.cleanRecent(['a', 3, 'a', 'b'])).toEqual(['a', 'b']);
  });
});

describe('the History rows', () => {
  it('words a time as hours and minutes and a step by its label', () => {
    const d = new Date(2026, 10, 29, 16, 5).getTime();
    expect(m.clock(d)).toBe('16:05');
    expect(t('history.step.cell')).toBe('Edit notes');
  });
  it('the words from the help text', () => {
    expect(t('history.panel')).toBe('History');
    expect(t('history.snapshot')).toBe('Save a snapshot');
    expect(t('palette.box')).toBe('Search commands');
  });
});
