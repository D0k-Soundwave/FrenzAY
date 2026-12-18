// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-016; roadmap M4.21. Spec: docs/design/tab-song-building.md
// sections 6 and 12. Text tab apart from the page: groups of string lines
// read into notes with their tuning, the columns-a-beat guess from the bar
// lines, the lines that could not be read listed by number, a bass tab, a
// tab with no bar lines, chords and slides; the notes written to a
// channel; a staff written out as text and read back to the same notes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/notation/score.js');
load('src/notation/entry.js');
const App = load('src/notation/text-tab.js');
const n = App.notation;
const NEW_LINE = String.fromCharCode(10);
const BLANK_LINE = NEW_LINE + NEW_LINE;

const RIFF = [
  'Intro riff',
  'e|-------0-------|-------0-------|',
  'B|-----1---1-----|-----3---3-----|',
  'G|---2-------2---|---2-------2---|',
  'D|-2-----------2-|-0-----------0-|',
  'A|0--------------|---------------|',
  'E|---------------|3--------------|',
  '',
  'Am     C'
].join('\n');

describe('reading text tab (NOT-016)', () => {
  it('a guitar tab: its tuning from the names, every column a step, bar lines not steps, the guess from the bars', () => {
    const r = n.readTextTab(RIFF);
    expect(r.ok).toBe(true);
    expect(r.instrument).toBe('guitar');
    expect(r.tuning).toBe('guitar');
    expect(r.steps).toBe(30);
    expect(r.bars).toEqual([15, 30]);
    expect(r.guess).toBe(4);
    expect(r.notes.slice(0, 3).map((x) => [x.step, x.notes.map((p) => p.midi)])).toEqual([[0, [45]], [1, [52]], [3, [57]]]);
    expect(r.skipped).toEqual([]);
  });

  it('two digits make one fret; a chord is the frets of one column; / is a slide from the fret before', () => {
    const r = n.readTextTab(['e|--12---------|', 'B|--13--5/7----|', 'G|--12---------|', 'D|-------------|', 'A|-------------|', 'E|-------------|'].join('\n'));
    expect(r.notes[0].notes.map((p) => [p.string, p.fret])).toEqual([[3, 12], [2, 13], [1, 12]]);
    expect(r.notes[1]).toEqual({ step: 6, notes: [{ string: 2, fret: 5, midi: 64 }], slide: true });
    expect(r.notes[2].slide).toBe(false);
  });

  it('a bass tab of four lines; a tab with no names and no bar lines: standard tuning, the guess two columns a beat', () => {
    const bass = n.readTextTab(['G|-------------|', 'D|-------------|', 'A|-----3---5---|', 'E|-0-----------|'].join('\n'));
    expect([bass.instrument, bass.tuning]).toEqual(['bass', 'bass4']);
    expect(bass.notes.map((x) => x.notes[0].midi)).toEqual([28, 36, 38]);
    const plain = n.readTextTab(['-----0-----', '-----------', '-----------', '-----------', '-----------', '-3---------'].join('\n'));
    expect(plain.tuning).toBe('guitar');
    expect(plain.guess).toBe(2);
    expect(plain.notes.map((x) => x.notes[0].midi)).toEqual([43, 64]);
  });

  it('names alone give octaves from the top string down; drop D is found as a preset', () => {
    const drop = n.readTextTab(['e|------|', 'B|------|', 'G|------|', 'D|-0----|', 'A|------|', 'D|0-----|'].join('\n'));
    expect(drop.tuning).toBe('guitar-drop-d');
    const odd = n.readTextTab(['d|------|', 'A|------|', 'F|------|', 'D|-0----|', 'A|------|', 'D|0-----|'].join('\n'));
    expect(odd.tuning).toBe('custom');
    expect(odd.strings).toEqual([62, 57, 53, 50, 45, 38]);
  });

  it('a line that looks like tab but cannot be read is listed by its number; a group of another size too; techniques are counted', () => {
    const r = n.readTextTab(['Song', 'e|---0h2---|', 'B|----------|', 'G|--Q-------|', 'D|----------|', 'A|----------|', 'E|----------|', '', 'x|----------|', '|----------|'].join('\n'));
    expect(r.ok).toBe(false);
    expect(r.skipped.map((s) => s.line)).toEqual([2, 3, 4, 5, 6, 7, 9, 10]);
    const t = n.readTextTab(['e|---0h2---|', 'B|----------|', 'G|----------|', 'D|----------|', 'A|----------|', 'E|----------|'].join('\n'));
    expect(t.ok).toBe(true);
    expect(t.techniques).toBe(1);
    expect(n.readTextTab('no tab here').ok).toBe(false);
  });

  it('columns to rows: with 4 columns a beat at 4 rows a beat each column is a row; at 2 columns a beat two rows', () => {
    const r = n.readTextTab(RIFF);
    const one = n.textTabEvents(r, 4, 4);
    expect(one.rows).toBe(30);
    expect(one.events.slice(0, 2)).toEqual([{ row: 0, rows: 1, notes: [45], strings: [5], slide: false }, { row: 1, rows: 2, notes: [52], strings: [4], slide: false }]);
    expect(n.textTabEvents(r, 2, 4).events[2].row).toBe(6);
  });
});

describe('text tab into a song and out again (NOT-016)', () => {
  function emptySong() {
    const s = App.core.createSong({ rows: 32, speed: 6 });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1];
    return s;
  }
  it('the notes go on the channel from the place, the tab takes the tuning read, chords as strums, slides as glides', () => {
    const s = emptySong();
    const r = n.readTextTab(['e|--12---------|', 'B|--13--5/7----|', 'G|--12---------|', 'D|-------------|', 'A|-------------|', 'D|0------------|'].join('\n'));
    const got = n.placeTextTab(s, 'A', 0, r, 4, 0);
    expect(got).toEqual({ notes: 4, left: 0, chordsLeft: 0, blocksAdded: 0 });
    const col = s.patterns[0].channels['1A'];
    expect(col[0].note).toBe(38);
    expect(col[2].note).toBe(67);
    expect(n.chordShape(s.ornaments[col[2].ornament]).offsets).toEqual([0, 5, 9]);
    expect(col[8].effects[0].type).toBe('portamento');
    expect(n.tabSetting(s, { id: 'A', kind: 'pitched', clef: 'treble' }).tuning).toBe('guitar-drop-d');
    expect(App.core.validateSong(s).ok).toBe(true);
  });

  it('a paste past the end of the song adds blocks as needed, each as long as the last block, and counts them', () => {
    const s = App.core.createSong({ rows: 16, speed: 6 });
    const r = n.readTextTab(RIFF);
    const got = n.placeTextTab(s, 'A', 8, r, 4, 0);
    expect(got.left).toBe(0);
    expect(got.notes).toBe(n.textTabEvents(r, 4, 4).events.length);
    // 8 rows in, 32 rows of riff: rows 8 to 39, so three blocks of 16.
    expect(got.blocksAdded).toBe(2);
    expect(s.positions.length).toBe(3);
    expect(s.patterns[s.positions[2]].rows).toBe(16);
    expect(App.core.validateSong(s).ok).toBe(true);
    // A paste that fits adds none.
    const t = App.core.createSong({ rows: 64, speed: 6 });
    expect(n.placeTextTab(t, 'A', 0, r, 4, 0).blocksAdded).toBe(0);
    expect(t.positions.length).toBe(1);
  });

  it('round trip: a staff copied as text and read back gives the same notes', () => {
    const s = emptySong();
    const r = n.readTextTab(RIFF);
    n.placeTextTab(s, 'A', 0, r, 4, 0);
    const text = n.writeTextTab(s, 'A');
    const lines = text.split('\n');
    expect(lines.length).toBe(6);
    expect(lines[0].indexOf('e|')).toBe(0);
    const back = n.readTextTab(text);
    expect(back.tuning).toBe('guitar');
    const t = emptySong();
    n.placeTextTab(t, 'A', 0, back, 4, 0);
    const notes = (x) => x.patterns.map((p) => p.channels['1A'].map((c) => c && typeof c.note === 'number' ? c.note : null));
    expect(notes(t)).toEqual(notes(s));
  });

  it('a staff with frets of two digits writes two columns a row, and slides between frets', () => {
    const s = emptySong();
    const r = n.readTextTab(['e|--12---------|', 'B|--13--5/7----|', 'G|--12---------|', 'D|-------------|', 'A|-------------|', 'E|-------------|'].join('\n'));
    n.placeTextTab(s, 'A', 0, r, 4, 0);
    const text = n.writeTextTab(s, 'A');
    expect(text.split('\n')[1]).toMatch(/^B\|----13------5-\/-7/);
    const back = n.readTextTab(text);
    expect(back.notes.map((x) => x.notes.map((p) => p.midi))).toEqual(r.notes.map((x) => x.notes.map((p) => p.midi)));
    expect(back.notes[1].slide).toBe(true);
    expect(n.writeTextTab(s, 'drums')).toBe(null);
  });

  it('copy as text wraps every 4 bars, a blank line between systems, each system named and read back the same', () => {
    const s = App.core.createSong({ rows: 64, speed: 6 });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1];
    const r = n.readTextTab(RIFF);
    n.placeTextTab(s, 'A', 0, r, 4, 0);
    n.placeTextTab(s, 'A', 96, r, 4, 0);
    const text = n.writeTextTab(s, 'A');
    const systems = text.split(BLANK_LINE);
    // 128 rows at 16 a bar: 8 bars, two systems of four.
    expect(systems.length).toBe(2);
    systems.forEach((sys) => {
      const lines = sys.split(NEW_LINE);
      expect(lines.length).toBe(6);
      expect(lines[0].indexOf('e|')).toBe(0);
      expect(lines[0].split('|').length - 2).toBe(4);
    });
    const back = n.readTextTab(text);
    expect(back.notes.length).toBe(r.notes.length * 2);
  });
});
