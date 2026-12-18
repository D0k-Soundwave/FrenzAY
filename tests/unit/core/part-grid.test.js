// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. Every display edits every song, build job 5
// (docs/design/every-view.md 2.3, section 10): Pro's tracker reads a block
// of parts. The grid draws the cells the block would hold if it were written
// as a tracker song of what is heard (core.partCells.drawn): one note cell
// per head, R-- exactly where a written end leaves the channel silent, the
// demo song's Tune on A, Chords and drums on B, Bass on C. Nothing is
// stored: drawing changes no song.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const P = core.partCells;
load('src/ui/tracker-model.js');
const model = App.ui.tracker;

const ROLES_WITH_HEAD = ['head', 'counter'];

// Every drawn entry of a cell: the cell's own and those listed beside it.
function entries(d) {
  const out = [];
  d.channels.forEach((col, c) => col.forEach((x, r) => {
    if (!x) return;
    out.push(Object.assign({ channel: c, row: r }, x));
    (x.also || []).forEach((a) => out.push(Object.assign({ channel: c, row: r }, a)));
  }));
  return out;
}
function partsBlocks() {
  const list = [];
  G.songs().forEach(([name, song]) => song.patterns.forEach((p, pi) => { if (core.blockKind(song, pi) === 'parts') list.push({ name, song, pi }); }));
  return list;
}
const BLOCKS = partsBlocks();

describe('Pro tracker reads a block of parts (every-view.md 2.3)', () => {
  it('the test songs have blocks of parts to read', () => {
    expect(BLOCKS.length > 50).toBe(true);
  });

  it('one note cell per head: every head piece, on its row and channel, and no note cell without one', () => {
    const bad = [];
    BLOCKS.forEach(({ name, song, pi }) => {
      const h = core.partColumns.heard(song, pi);
      const all = entries(P.drawn(song, pi));
      const heads = h.pieces.filter((q) => q.heard !== false && ROLES_WITH_HEAD.indexOf(q.role) !== -1 && q.row < song.patterns[pi].rows);
      heads.forEach((q) => {
        const n = all.filter((x) => x.channel === q.channel && x.row === q.row && x.key === q.key && x.role === q.role).length;
        if (n !== 1) bad.push(name + ' block ' + pi + ' ' + q.key + ' row ' + q.row + ': ' + n);
      });
      all.filter((x) => ROLES_WITH_HEAD.indexOf(x.role) !== -1).forEach((x) => {
        if (!heads.some((q) => q.channel === x.channel && q.row === x.row && q.key === x.key)) bad.push(name + ' block ' + pi + ' drawn without a head: ' + x.key);
      });
    });
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('R-- exactly where a written end leaves the channel silent before anything else starts', () => {
    const bad = [];
    let offs = 0;
    BLOCKS.forEach(({ name, song, pi }) => {
      const p = song.patterns[pi];
      const h = core.partColumns.heard(song, pi);
      const d = P.drawn(song, pi);
      // The frames each channel hears, by the planner's own sources (another route than the pieces).
      const expectOff = {};
      const lastOf = {};
      h.pieces.forEach((q) => {
        if (q.heard === false || !q.key || ['head', 'rest', 'counter'].indexOf(q.role) === -1) return;
        if (!lastOf[q.key] || q.to > lastOf[q.key].to) lastOf[q.key] = q;
      });
      Object.keys(lastOf).forEach((key) => {
        const q = lastOf[key];
        const s = q.source;
        const n = s.part === 'chords' ? p.parts.chords[s.indexes[0]] : p.parts[s.part][s.index];
        const end = n.row + (n.length === undefined ? 1 : n.length);
        if (end <= q.row || end >= p.rows) return;
        const frame = h.starts[end];
        const heardThere = (h.sources[frame] || [])[q.channel];
        const silent = heardThere === null || heardThere === undefined || heardThere === key;
        const starts = h.pieces.some((o) => o.channel === q.channel && o.heard !== false && o.role !== 'shared' && o.row === end && !(o.role === 'drum' && o.source.roll));
        if (silent && !starts) expectOff[q.channel + ':' + end] = true;
      });
      d.channels.forEach((col, c) => col.forEach((x, r) => {
        const want = !!expectOff[c + ':' + r];
        const is = !!x && x.role === 'off';
        if (is) offs++;
        if (want !== is) bad.push(name + ' block ' + pi + ' channel ' + c + ' row ' + r + (is ? ': R-- not wanted' : ': R-- missing'));
      }));
    });
    expect(bad.slice(0, 5)).toEqual([]);
    expect(offs > 0).toBe(true);
  });

  it('the demo song: the Tune on A, the Chords and the drums on B, the Bass on C', () => {
    const song = G.songs().find((x) => x[0] === 'demo')[1];
    const where = {};
    song.patterns.forEach((p, pi) => {
      if (core.blockKind(song, pi) !== 'parts') return;
      entries(P.drawn(song, pi)).forEach((x) => {
        if (!x.part || x.role === 'off' || x.role === 'tempo') return;
        const part = x.role === 'echo' || x.role === 'thicken' ? x.role : x.part;
        where[part] = where[part] || {};
        where[part][x.channel] = true;
      });
    });
    expect(Object.keys(where.tune)).toEqual(['0']);
    expect(Object.keys(where.bass)).toEqual(['2']);
    expect(Object.keys(where.chords)).toEqual(['1']);
    expect(Object.keys(where.drums)).toEqual(['1']);
  });

  it('drawing changes nothing stored, and a block of cells draws nothing', () => {
    BLOCKS.slice(0, 20).forEach(({ song, pi }) => {
      const before = JSON.stringify(song);
      P.drawn(song, pi);
      expect(JSON.stringify(song)).toBe(before);
    });
    const s = core.createSong({ rows: 8 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    const d = P.drawn(s, 0);
    expect(d.kind).toBe('cells');
    expect(d.channels.every((col) => col.every((x) => x === null))).toBe(true);
  });

  it('a note\'s sound, loudness, effect and chord as the grid\'s texts', () => {
    const s = core.createSong({ rows: 16 });
    s.patterns[0].parts = {
      tune: [{ row: 0, length: 4, note: 74, loudness: 12, toneSlide: { delay: 1, step: -2 } }, { row: 8, length: 4, note: 77, toneSlide: { delay: 1, step: 2 }, cells: [{ at: 0, effects: [{ type: 'onOff', on: 2, off: 1 }] }] }],
      chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }],
      bass: [{ row: 0, length: 4, note: 38, cells: [{ at: 0, sample: 0, ornament: 1 }] }]
    };
    s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
    const d = P.drawn(s, 0);
    const tune = d.channels[0][0];
    const text = model.drawnText(tune, '');
    expect(text.note).toBe(model.noteName(74));
    expect(text.instrument).toBe('T1');
    expect(text.volume).toBe('C');
    expect(text.effect.startsWith('1')).toBe(true);
    // Two effects: the first, then '+'; the note's own on and off is a held note, drawn as nothing.
    const two = model.drawnText(d.channels[0][8], '');
    expect(two.effect.startsWith('2')).toBe(true);
    expect(two.effect.endsWith('+')).toBe(true);
    for (let r = 9; r < 12; r++) expect(d.channels[0][r]).toBe(null);
    // The Tune's written end at row 4 leaves A silent until row 8: R--.
    expect(model.drawnText(d.channels[0][4], '').note).toBe('R--');
    const chord = model.drawnText(d.channels[1][0], '');
    expect(chord.ornament).toBe('*');
    expect(chord.note).toBe(model.noteName(60));
    expect(chord.instrument).toBe('C1');
    // A note playing a song instrument shows its number, as a cell does; its ornament is its own.
    const bass = model.drawnText(d.channels[2][0], '');
    expect(bass.instrument).toBe('01');
    expect(bass.ornament).toBe('1');
    expect(model.drawnText(d.channels[2][0], '').volume).toBe('F');
  });
});
