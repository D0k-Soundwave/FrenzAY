// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, UIX-026, FMT-030, FMT-032. A cell naming a sound plays the cell's
// portamento: the glide from the note before on its column, frame for frame as
// the planner plays a part note's portamento (scene-plan.js portaState): from
// the note before in the run, from an unfinished glide's start with the amount
// it slid, from the last note of the block before (a block of parts or of
// cells), and at the song's start, with no note before, the note's own pitch.
// The song check takes a portamento beside a sound, and no other effect but a
// speed. Every block of the block fixture with a glide (the demo tune's), written
// by core.planCells.write, plays the recorded frames on each channel a glide is
// written on.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const B = require('../../helpers/block-fixture.js');
const { held } = require('../../helpers/song-held.js');

const App = C.app();
const core = App.core;
const clone = (x) => JSON.parse(JSON.stringify(x));
const GLIDE = { delay: 1, step: 6 };
const SLOW = { delay: 2, step: 3 };

// Parts and cells of the same notes: [{ row, length, note, portamento? }] per block.
function partsSong(machine, blocks, positions) {
  const s = C.blank(machine, 16, 3, blocks.length, positions);
  blocks.forEach((notes, b) => {
    s.patterns[b].parts = { tune: notes.map((n) => Object.assign({ row: n.row, length: n.length, note: n.note, sound: 'plain' }, n.portamento ? { portamento: n.portamento } : {})) };
  });
  return s;
}
// The cells on the channel the planner plays the Tune on: a head names its
// sound, a note ending before the next starts ends with a release (the planner's fade).
function cellsSong(machine, blocks, positions, asCells, channel) {
  const s = C.blank(machine, 16, 3, blocks.length, positions);
  blocks.forEach((notes, b) => {
    if (asCells && !asCells[b]) {
      s.patterns[b].parts = { tune: notes.map((n) => Object.assign({ row: n.row, length: n.length, note: n.note, sound: 'plain' }, n.portamento ? { portamento: n.portamento } : {})) };
      return;
    }
    const col = core.positionCells(s.patterns[b])[channel];
    notes.forEach((n, i) => {
      const cell = { note: n.note, sound: { id: 'plain' }, volume: 15 };
      if (n.portamento) cell.effects = [{ type: 'portamento', delay: n.portamento.delay, step: n.portamento.step }];
      col[n.row] = cell;
      const next = notes[i + 1];
      const end = n.row + n.length;
      if (end < 16 && (!next || next.row > end)) col[end] = { note: 'release' };
    });
  });
  return s;
}
function tuneChannel(parts) {
  const k = parts.patterns.findIndex((p) => p.parts);
  const row = parts.patterns[k].parts.tune[0].row;
  return C.channelsOf(parts, k, row, ['tune:0']).channels['tune:0'];
}
function same(parts, cells) {
  const want = C.textOf(C.play(clone(parts)));
  const got = C.textOf(C.play(clone(cells)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at, parts: want[at], cells: got[at] }).toBe(null);
}
// The tone period of the Tune's channel on each frame.
const tones = (frames, ch) => frames.map((r) => r[2 * ch] | (r[2 * ch + 1] << 8));

describe('a cell naming a sound plays its portamento as the planner plays a part note\'s', () => {
  for (const m of C.MACHINES) {
    const on = ' (' + C.NAME[m] + ')';
    it('glides from the note before in its run, up and down' + on, () => {
      const blocks = [[{ row: 0, length: 6, note: 57 }, { row: 6, length: 5, note: 64, portamento: GLIDE }, { row: 11, length: 5, note: 59, portamento: SLOW }]];
      const parts = partsSong(m, blocks, [0]);
      const ch = tuneChannel(parts);
      const cells = cellsSong(m, blocks, [0], null, ch);
      expect(core.validateSong(C.held(clone(cells))).errors).toEqual([]);
      same(parts, cells);
      // It glides: the tone on the glide's second frame is neither note's.
      const t = tones(C.play(clone(cells)), ch);
      const f = 6 * 3 + 1;
      expect(t[f] !== t[0] && t[f] !== t[6 * 3 + 14]).toBe(true);
    });
    it('a glide that has not arrived when the next starts: the next glides from its start, with the amount slid' + on, () => {
      const blocks = [[{ row: 0, length: 4, note: 50 }, { row: 4, length: 1, note: 74, portamento: SLOW }, { row: 5, length: 11, note: 62, portamento: GLIDE }]];
      const parts = partsSong(m, blocks, [0]);
      same(parts, cellsSong(m, blocks, [0], null, tuneChannel(parts)));
    });
    it('the first note of the song has no note before: it plays its own note' + on, () => {
      const blocks = [[{ row: 0, length: 8, note: 64, portamento: GLIDE }, { row: 8, length: 8, note: 60 }]];
      const parts = partsSong(m, blocks, [0]);
      same(parts, cellsSong(m, blocks, [0], null, tuneChannel(parts)));
    });
    it('the first note of a block of cells glides from the last note of the block of parts before it' + on, () => {
      const blocks = [[{ row: 0, length: 8, note: 57 }, { row: 8, length: 4, note: 62, portamento: SLOW }], [{ row: 0, length: 16, note: 69, portamento: GLIDE }]];
      const parts = partsSong(m, blocks, [0, 1]);
      same(parts, cellsSong(m, blocks, [0, 1], [false, true], tuneChannel(parts)));
    });
    it('the first note of a block of cells glides from the last note of the block of cells before it' + on, () => {
      const blocks = [[{ row: 0, length: 8, note: 57 }, { row: 8, length: 3, note: 62 }], [{ row: 0, length: 16, note: 52, portamento: GLIDE }]];
      const parts = partsSong(m, blocks, [0, 1, 1]);
      same(parts, cellsSong(m, blocks, [0, 1, 1], null, tuneChannel(parts)));
    });
  }
  it('the song check takes a portamento beside a sound, and still refuses any other effect there', () => {
    const s = cellsSong(C.MACHINES[0], [[{ row: 0, length: 8, note: 57 }, { row: 8, length: 8, note: 64, portamento: GLIDE }]], [0], null, 0);
    expect(core.validateSong(C.held(clone(s))).errors).toEqual([]);
    const bad = clone(s);
    core.positionCells(bad.patterns[0])[0][8].effects = [{ type: 'slide', delay: 1, step: 2 }];
    expect(core.validateSong(C.held(bad)).errors.join(' ')).toContain('only a speed or a portamento goes beside a sound');
  });
  it('every block of the block fixture with a glide, written as cells, plays the recorded frames on each channel a glide is written on, at every position', () => {
    const songs = new Map(B.songs());
    const fixture = B.read();
    const bytes = (h) => h.match(/../g).map((x) => parseInt(x, 16));
    let checked = 0;
    Object.keys(fixture.songs).forEach((id) => {
      B.MACHINES.forEach((machine) => {
        const seen = new Set();
        fixture.songs[id][machine].forEach((p0) => {
          if (seen.has(p0.pattern)) return;
          seen.add(p0.pattern);
          if (!/portamento/.test(fixture.inputs[p0.input])) return;
          const on = held(core, App.ui.exportModel.songFor(songs.get(id), machine));
          const pace = JSON.parse(p0.pace);
          const made = core.planCells.fromParts(on, p0.pattern, pace, JSON.parse(p0.before));
          made.starts = core.rowStarts(on, p0.pattern, pace);
          const song = clone(on);
          core.planCells.write(song, p0.pattern, made);
          delete song.patterns[p0.pattern].parts;
          const glided = core.positionCells(song.patterns[p0.pattern]).map((col, k) => (col.some((c) => c && Array.isArray(c.effects) && c.effects.some((fx) => fx.type === 'portamento')) ? k : -1)).filter((k) => k >= 0);
          expect(glided.length > 0, id + ' ' + machine + ' block ' + p0.pattern).toBe(true);
          const heard = core.sequenceSong(song).chips[0];
          fixture.songs[id][machine].filter((p) => p.pattern === p0.pattern).forEach((p) => {
            const want = B.unpack(fixture.frames[p.frames]);
            let wrong = null;
            for (let i = 0; i < p.count && !wrong; i++) {
              const g = Array.from(heard[p.from + i]);
              const w = bytes(want[i].split('/')[0]);
              glided.forEach((k) => {
                const vol = (x) => x[8 + k] & 0x1f;
                const same = vol(g) === vol(w) && (vol(w) === 0 || (g[2 * k] === w[2 * k] && g[2 * k + 1] === w[2 * k + 1] && ((g[7] >> k) & 9) === ((w[7] >> k) & 9)));
                if (!same && !wrong) wrong = { position: p.position, frame: i, channel: k };
              });
            }
            expect(wrong, id + ' ' + machine + ' block ' + p0.pattern).toBe(null);
            checked += 1;
          });
        });
      });
    });
    // The demo tune's two blocks in the shipped starter, Start and its lesson, on both machines [M, 22 December 2026].
    expect(checked).toBe(12);
  });
});
