// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-011; roadmap M4.10. docs/15-notation-and-tab.md section 6.1:
// what prints. The score as the view shows it or the whole song's notation,
// always the Paper look, the first page's header words, the item switched
// off for a song with no notes, the printed lines kept whole on a page.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/strings-notation-en.js');
load('src/ui/strings-menus-en.js');
load('src/ui/print-model.js');
const m = App.ui.printModel;
const t = App.ui.t;

function emptySong() {
  return { title: '', author: '', positions: [0], patterns: [{ rows: 8, channels: App.core.songChips.cellsFrom([[], [], [], []]), parts: {} }] };
}

describe('what a song prints', () => {
  it('nothing for a song with no notes, in any pattern of the order', () => {
    expect(m.songHasNotes(emptySong())).toBe(false);
    const s = emptySong();
    s.patterns[0].channels['1A'][2] = { note: 'off' };
    expect(m.songHasNotes(s)).toBe(false);
    s.patterns[0].parts = { tune: [], drums: [] };
    expect(m.songHasNotes(s)).toBe(false);
  });
  it('a note on a channel, a note of a part, or a drum hit is something to print', () => {
    const a = emptySong(); a.patterns[0].channels['1B'][3] = { note: 40 };
    expect(m.songHasNotes(a)).toBe(true);
    const b = emptySong(); b.patterns[0].parts = { bass: [{ row: 0, length: 2, note: 30 }] };
    expect(m.songHasNotes(b)).toBe(true);
    const c = emptySong(); c.patterns[0].parts = { drums: [{ row: 0, drum: 'kick' }] };
    expect(m.songHasNotes(c)).toBe(true);
  });
  it('a pattern outside the song order does not count', () => {
    const s = emptySong();
    s.patterns.push({ rows: 8, channels: App.core.songChips.cellsFrom([[{ note: 40 }], [], [], []]), parts: {} });
    expect(m.songHasNotes(s)).toBe(false);
  });
  it('the hidden fourth channel does not count by itself', () => {
    const s = emptySong(); s.patterns[0].channels['2A'][0] = { note: 40 };
    expect(m.songHasNotes(s)).toBe(false);
  });
});

describe('the staves printed', () => {
  const score = { ok: true, staves: [{ id: 'tune' }, { id: 'A' }, { id: 'B' }, { id: 'drums' }] };
  it('the whole song: every staff of the score', () => {
    expect(m.staffIds(score, null)).toEqual(['tune', 'A', 'B', 'drums']);
  });
  it('from a view: the staves it shows, in the score\'s order, and only ones the score has', () => {
    expect(m.staffIds(score, ['drums', 'A', 'Z'])).toEqual(['A', 'drums']);
  });
  it('a view showing none of them falls back to the whole song', () => {
    expect(m.staffIds(score, [])).toEqual(['tune', 'A', 'B', 'drums']);
  });
});

describe('the Paper look', () => {
  const base = { width: 300, staves: ['A'], colour: () => '#ff0000', background: '#223344', scale: 0.5, label: (id) => id, header: (id) => id, extra: 7 };
  const o = m.paperOptions(base);
  it('has no channel colours and a white ground, whatever the screen had', () => {
    expect(o.colour('A')).toBe(null);
    expect(o.background).toBe('#ffffff');
  });
  it('is drawn at the printable width, not shrunk', () => {
    expect(o.width).toBe(m.PAGE_WIDTH);
    expect(o.scale).toBe(undefined);
  });
  it('keeps the staves, names and headers the view chose, and leaves the view\'s options as they were', () => {
    expect(o.staves).toEqual(['A']);
    expect(o.label('A')).toBe('A');
    expect(o.header('A')).toBe('A');
    expect(o.extra).toBe(7);
    expect(base.width).toBe(300);
    expect(base.colour('A')).toBe('#ff0000');
  });
  it("numbers a bar by its number alone, at each line's start only", () => {
    expect(o.measureLabel(0)).toBe('1');
    expect(o.measureLabel(11)).toBe('12');
    expect(o.lineStartLabels).toBe(true);
  });
  it('names the fonts the drawing needs, the music font first', () => {
    expect(m.FONTS[0]).toMatch(/Bravura/);
    expect(m.FONTS.some((f) => /Inter/.test(f))).toBe(true);
  });
  it('the printable width is 180 mm of an A4 page at 96 pixels an inch', () => {
    expect(m.PAGE_WIDTH).toBe(Math.round(180 / 25.4 * 96));
  });
});

describe('the first page header', () => {
  it('the song\'s title, and "by" its author when there is one', () => {
    expect(m.header({ title: 'Tune one', author: 'Ann' }, t)).toEqual({ title: 'Tune one', by: 'by Ann' });
    expect(m.header({ title: 'Tune one', author: '' }, t)).toEqual({ title: 'Tune one', by: null });
  });
  it('an untitled song says so', () => {
    expect(m.header({ title: '', author: '' }, t).title).toBe('Untitled song');
    expect(m.header({ title: '   ', author: 'Ann' }, t)).toEqual({ title: 'Untitled song', by: 'by Ann' });
  });
  it('words come from the string table, and the item and button have their words', () => {
    expect(t('print.status.preparing')).toBe('Getting the score ready to print...');
    expect(t('menu.item.file.print')).toBe('Print score…');
    expect(t('menu.key.file.print')).toBe('Ctrl+P');
    expect(t('notation.print')).toBe('Print / PDF');
  });
});

describe('the lines kept whole', () => {
  const drawing = { systems: 3, systemHeight: 200, height: 36 + 3 * 200, svg: null };
  it('one slice for each line of music, each as tall as a line and its gap', () => {
    const s = m.slices(drawing);
    expect(s.length).toBe(3);
    expect(s.map((x) => x.h)).toEqual([200, 200, 200 + 36]);
    expect(s.map((x) => x.y)).toEqual([0, 200, 400]);
  });
  it('the slices cover the drawing from top to bottom with no gap and no overlap', () => {
    const s = m.slices(drawing);
    let at = 0;
    s.forEach((x) => { expect(x.y).toBe(at); at += x.h; });
    expect(at).toBe(drawing.height);
  });
  it('a drawing of one line is one slice, all of it', () => {
    const s = m.slices({ systems: 1, systemHeight: 150, height: 190 });
    expect(s).toEqual([{ y: 0, h: 190 }]);
  });
});

describe('the status line while a long score is drawn', () => {
  it('is said for a score over the size that takes half a second, not for a short one', () => {
    expect(m.isLong({ measures: 8, staves: [1, 2] })).toBe(false);
    expect(m.isLong({ measures: 400, staves: [1, 2, 3] })).toBe(true);
  });
});
