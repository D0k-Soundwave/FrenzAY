// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, FMT-032, FMT-033, UIX-026, ARC-001, ENG-008. One song, one format
// (docs/design/foundation.md section 1): no converter writes cells from a block of
// parts, so what a block of parts plays that a block of cells must play too is held
// as cell tests. Each case's block of cells (written by hand, as the cell writer will
// write them: tests/helpers/cell-cases.js) plays the same frames as the case's block
// of parts, every register of every frame, on the 128K and the Pentagon, with the one
// allowance of the cell tests (a channel at level 0: its two mixer bits and its tone
// period, which the chip never plays;). The parts block's frames are
// kept in tests/golden/cell-cases/frames.json.gz, so the cells are held to them after
// the parts path goes. The six gaps of the every-view work (a volume table, a buzz's
// period with noise, Thicken, a glide into a note, Lite, the envelope state) and the 18
// blocks of the shipped songs that follow a different block at different positions.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');

const App = C.app();
const core = App.core;
const kept = C.read();
const isBlock = (c) => c.key.startsWith('block ');

describe('every case of the cell cases is kept in the fixture', () => {
  it('holds the frames of each case on each machine', () => {
    expect(kept !== null).toBe(true);
    for (const c of C.cases) for (const m of C.MACHINES) expect(kept[C.keyOf(c, m)] !== undefined).toBe(true);
    expect(Object.keys(kept).length).toBe(C.cases.length * C.MACHINES.length);
  });
  it('holds the 18 blocks of the shipped songs that follow a different block at different positions', () => {
    expect(C.cases.filter(isBlock).length).toBe(18);
  });
});

describe('a block of cells plays the frames of the same block of parts, every register of every frame', () => {
  for (const c of C.cases) {
    for (const m of C.MACHINES) {
      it(c.key + ' (' + C.NAME[m] + ')', () => {
        const s = c.songs(m);
        const parts = C.textOf(C.play(s.parts));
        const cells = C.textOf(C.play(s.cells));
        expect(cells.length).toBe(parts.length);
        const at = parts.findIndex((v, i) => v !== cells[i]);
        expect(at === -1 ? null : { frame: at, parts: parts[at], cells: cells[at] }).toBe(null);
        // Every channel the case is about sounds, in the parts and so in the cells.
        const frames = C.play(s.cells);
        s.sounding.forEach((ch) => expect(frames.some((r) => (r[8 + ch] & 0x1f) !== 0)).toBe(true));
        // And the frames are the ones kept from the block of parts.
        expect(C.pack(cells)).toBe(kept[C.keyOf(c, m)]);
      });
    }
  }
});

describe('the cases hear what they are about', () => {
  for (const m of C.MACHINES) {
    const on = ' (' + C.NAME[m] + ')';
    const caseOf = (key) => C.cases.find((c) => c.key === key).songs(m);
    it('the volume table scales every sounding frame through core.channelLevel, and is not the plain rule' + on, () => {
      const s = caseOf('volume table');
      const song = C.held(s.cells);
      const frames = core.sequenceSong(song).frames;
      const lane = (a) => 'FEDCBA98'.split('').map((x) => parseInt(x, 16))[a] || 7;
      let plain = 0;
      // The note starts on row 2 of a block at speed 3 and is held to row 8: 18 frames.
      for (let a = 0; a < 18; a++) {
        expect(frames[6 + a][8] & 15).toBe(core.channelLevel(song, 9, lane(a)));
        if ((frames[6 + a][8] & 15) !== Math.round(9 * lane(a) / 15)) plain++;
      }
      expect(plain > 0).toBe(true);
      // The block of parts is held to the same: the song's table, not the plain rule.
      const parts = core.sequenceSong(C.held(s.parts)).frames;
      for (let a = 0; a < 18; a++) expect(parts[6 + a][8] & 15).toBe(core.channelLevel(song, 9, lane(a)));
    });
    it('a Lite note plays no buzz, and a buzz with a drum on another channel plays its buzz' + on, () => {
      const lite = core.sequenceSong(C.held(caseOf('lite where the buzz is out of tune').cells)).frames;
      expect(lite.some((r) => (r[8] & 0x10) !== 0)).toBe(false);
      const buzz = core.sequenceSong(C.held(caseOf('buzz period with a drum\'s noise on another channel').cells)).frames;
      expect(buzz.some((r) => (r[8] & 0x10) !== 0 || (r[9] & 0x10) !== 0 || (r[10] & 0x10) !== 0)).toBe(true);
    });
    it('Thicken: the second layer sounds on another channel, a level softer than the note' + on, () => {
      const s = caseOf('thicken on a note');
      const frames = core.sequenceSong(C.held(s.cells)).frames;
      const [a, b] = s.sounding;
      const f = frames.filter((r) => (r[8 + a] & 0x1f) !== 0 && (r[8 + b] & 0x1f) !== 0);
      expect(f.length > 10).toBe(true);
      f.forEach((r) => expect((r[8 + b] & 15) <= (r[8 + a] & 15) - 1).toBe(true));
    });
    it('the envelope state: the buzz is written at each note that has one, and not under a note that has none' + on, () => {
      const frames = core.sequenceSong(C.held(caseOf('envelope state across notes').cells)).frames;
      const buzzing = frames.map((r) => (r[8] & 0x10) !== 0);
      expect(buzzing.some((x) => x) && buzzing.some((x, i) => !x && frames[i][8] !== 0)).toBe(true);
    });
  }
  it('a block that follows a different block plays differently at each of its positions (it starts at the pace the block before it ended at)', () => {
    for (const m of C.MACHINES) {
      for (const c of C.cases.filter(isBlock)) {
        const song = C.held(c.songs(m).cells);
        const result = core.sequenceSong(song);
        const starts = song.positions.map((p, i) => result.rows.find((r) => r.position === i).frame);
        const long = (i) => (i + 1 < starts.length ? starts[i + 1] : result.frames.length) - starts[i];
        const block = +c.key.split(' ')[1];
        const where = song.positions.map((p, i) => (p === block ? i : -1)).filter((i) => i >= 0);
        const before = new Set(where.map((i) => (i > 0 ? song.positions[i - 1] : -1)));
        expect(before.size > 1).toBe(true);
        expect(new Set(where.map(long)).size).toBe(before.size);
      }
    }
  });
});
