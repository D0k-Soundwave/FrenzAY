// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, ENG-008. One song, one format (docs/design/foundation.md
// section 1.3: nothing typed is refused): a drum's turn (`hit`) beside a note
// an instrument plays (`sample`, or a palette instrument named as the cell's
// sound) is played as the planner plays a drum taking turns with a part note
// in that instrument, on the 128K and the Pentagon: the drum takes its turn
// on the channel, then the note goes on by the hit's rules (`whole`,
// `carryOn`). An instrument note held before a hit with no note goes on the
// same way, never cut. For each case a block of cells and a block of parts
// holding the same note (the same instrument, ornament and volume) and the
// same hits play the same frames, every register of every frame, with the
// allowance of cell-sounds.test.js for an instrument: a channel at level 0
// has its mixer bits and tone period as each machine leaves them, which the
// chip never plays (docs/02-architecture.md, "A drum's turn and a late start
// in a cell").
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };
const ROWS = 16;
const clone = (x) => JSON.parse(JSON.stringify(x));
const A = 0;
// Drums taking turns with the Tune on one channel (A), the drums first (four-parts.md 4).
const TURNS = ['chords', 'bass', 'drums', 'tune'];

// The instruments of the cases. `lanes`: level, pitch, hiss and a buzz
// restarted by its lanes (SND-027); `pluck`: a fading level with hiss on
// its first frame, then a held level.
const LANE_SAMPLE = {
  name: 'lanes',
  envelope: { shape: 10, followsNote: true },
  lanes: {
    volume: { steps: [{ volume: 15 }, { volume: 13 }, { volume: 11, slide: -1 }], loop: 2 },
    pitch: { steps: [0, 4, -4], loop: 1 },
    switches: { steps: [{ tone: true, buzz: true, restart: true }, { tone: true, buzz: true }, { tone: true, noise: true }], loop: 1 },
    noise: { steps: [0, 0, 5], loop: 2 }
  }
};
const line = (volume, extra) => Object.assign({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, extra || {});
const PLUCK_SAMPLE = {
  name: 'pluck',
  loop: 6,
  frames: [line(15, { noise: true, noiseOffset: 4 }), line(14), line(12, { pitch: 2 }), line(11), line(10), line(9), line(8)]
};
// An ornament: the note, a major third, a fifth.
const ARP = { name: 'arp', loop: 0, steps: [0, 4, 7] };

// A song of one block of `rows` steps at `speed`, played once, on
// `machine`: instruments 1 (lanes) and 2 (pluck), ornament 1, the palette
// naming both instruments, a tone and a drum of its own.
function blank(machine, rows, speed) {
  const s = core.createSong({ rows: rows || ROWS, target: { machine } });
  s.speed = speed || 3;
  core.setPlaysOnce(s, true);
  s.samples.push(clone(LANE_SAMPLE), clone(PLUCK_SAMPLE));
  s.ornaments.push(clone(ARP));
  s.palette = { name: '', sounds: [
    { id: 'lanes', name: 'lanes', kind: 'instrument', sample: 1 },
    { id: 'pluck', name: 'pluck', kind: 'instrument', sample: 2 },
    { id: 'plain', name: 'plain', kind: 'tone', sound: { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } } },
    { id: 'thud', name: 'thud', kind: 'drum', drum: core.soundForm.storedDrumAt({ role: 'kick', frames: [{ hz: 90, noise: 2, level: 15 }, { hz: 80, noise: null, level: 13 }, { hz: 70, noise: null, level: 11 }, { hz: null, noise: 4, level: 9 }] }, s.target.clock) }
  ] };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The block of parts: `parts` as Simple writes them; `planner` the song's planner settings.
function partsSong(machine, parts, planner, rows, speed) {
  const s = blank(machine, rows, speed);
  if (planner) s.planner = clone(planner);
  s.patterns[0].parts = clone(parts);
  return s;
}
// The block of cells: `cells` is { channel: { row: cell } }.
function cellsSong(machine, cells, rows, speed) {
  const s = blank(machine, rows, speed);
  Object.keys(cells).forEach((c) => Object.keys(cells[c]).forEach((row) => { App.core.positionCells(s.patterns[0])[c][row] = clone(cells[c][row]); }));
  return s;
}
// Every register of a frame, a silent channel's mixer bits and tone period
// aside (the planner keeps the last tone period at level 0, the cells write
// their own; the chip plays neither).
function asHeard(r) {
  const x = Array.from(r);
  for (let c = 0; c < 3; c++) {
    if ((x[8 + c] & 0x1f) !== 0) continue;
    x[7] &= ~(9 << c);
    x[2 * c] = 0;
    x[2 * c + 1] = 0;
  }
  return x.join(',');
}
// Both songs played: the first frame that differs, or null; how many frames channel c sounds.
function compare(a, b, c) {
  expect(core.validateSong(a).errors).toEqual([]);
  expect(core.validateSong(b).errors).toEqual([]);
  const x = core.sequenceSong(a);
  const y = core.sequenceSong(b);
  expect(y.frames.length).toBe(x.frames.length);
  const p = x.frames.map(asHeard);
  const q = y.frames.map(asHeard);
  const at = p.findIndex((v, i) => v !== q[i]);
  const sounds = x.frames.filter((r) => (r[8 + c] & 0x1f) !== 0).length;
  return { differs: at === -1 ? null : { frame: at, parts: p[at], cells: q[at] }, sounds, frames: y.frames };
}
const same = (r) => { expect(r.sounds > 0).toBe(true); expect(r.differs).toBe(null); };
// The planner's decisions for the block of parts.
const decisionsOf = (s) => App.allocator.plan(core.blockPlan(s, 0, core.songPace(s))).report.decisions;
// A part note in a palette instrument, with the ornament and volume a cell gives it.
const partNote = (row, length, note, sound, loudness, ornament) => {
  const n = { row, length, note, sound, loudness };
  if (ornament) n.cells = [{ at: 0, ornament }];
  return n;
};
// The two ways a cell plays an instrument: by its number, with the
// ornament; or naming the palette instrument as its sound (no ornament
// goes beside a sound, so the note's ornament is the column's, 0).
const bySample = (note, sample, volume, ornament, extra) => Object.assign({ note, sample, ornament: ornament || 0, volume }, extra || {});
const byName = (note, id, volume, extra) => Object.assign({ note, sound: { id: id }, volume }, extra || {});

describe('a drum\'s turn before an instrument note plays as the planner plays a drum before a part note in that instrument', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    for (const drum of ['kick', 'snare', 'hat']) {
      it('a ' + drum + ' then the note on the same step, the instrument by its number with an ornament' + on, () => {
        const parts = { tune: [partNote(2, 6, 62, 'pluck', 12, 1)], drums: [{ row: 2, drum }] };
        const cells = { [A]: { 2: bySample(62, 2, 12, 1, { hit: { id: drum } }), 8: { note: 'off' } } };
        same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
      });
    }
    it('a snare before a note of an instrument with a buzz, the instrument named as the cell\'s sound' + on, () => {
      const parts = { tune: [partNote(1, 7, 57, 'lanes', 15)], drums: [{ row: 1, drum: 'snare' }] };
      const s = partsSong(machine, parts, { order: TURNS });
      same(compare(s, cellsSong(machine, { [A]: { 1: byName(57, 'lanes', 15, { hit: { id: 'snare' } }), 8: { note: 'off' } } }), A));
      // By number too: the same frames.
      same(compare(s, cellsSong(machine, { [A]: { 1: bySample(57, 1, 15, 0, { hit: { id: 'snare' } }), 8: { note: 'off' } } }), A));
    });
    it('a palette drum, soft, before an instrument note' + on, () => {
      const parts = { tune: [partNote(3, 5, 60, 'pluck', 10)], drums: [{ row: 3, drum: 'kick', sound: 'thud', level: 1 }] };
      const cells = { [A]: { 3: byName(60, 'pluck', 10, { hit: { id: 'thud', level: 1 } }), 8: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
    it('a sound note, then an instrument note with a drum\'s turn, in one column' + on, () => {
      const parts = { tune: [{ row: 1, length: 4, note: 64, sound: 'plain' }, partNote(5, 6, 60, 'pluck', 13, 1)], drums: [{ row: 5, drum: 'snare' }] };
      const cells = { [A]: { 1: { note: 64, sound: { id: 'plain' } }, 5: bySample(60, 2, 13, 1, { hit: { id: 'snare' } }), 11: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
  }
});

describe('an instrument note goes on after the drum by the hit\'s rules (`whole`, `carryOn`)', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    it('the whole drum over the note' + on, () => {
      const parts = { tune: [partNote(2, 8, 62, 'pluck', 14, 1)], drums: [{ row: 2, drum: 'snare' }] };
      const cells = { [A]: { 2: bySample(62, 2, 14, 1, { hit: { id: 'snare', whole: true } }), 10: { note: 'off' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { drums: { drumsAttackOnly: false } } });
      same(compare(s, cellsSong(machine, cells), A));
      // The rule makes a difference here: with the attack only, the frames differ.
      const cut = compare(s, cellsSong(machine, { [A]: { 2: bySample(62, 2, 14, 1, { hit: { id: 'snare' } }), 10: { note: 'off' } } }), A);
      expect(cut.differs === null).toBe(false);
    });
    it('the note carries on under the drum' + on, () => {
      const parts = { tune: [partNote(2, 8, 62, 'lanes', 15)], drums: [{ row: 2, drum: 'kick' }] };
      const cells = { [A]: { 2: byName(62, 'lanes', 15, { hit: { id: 'kick', carryOn: true } }), 10: { note: 'off' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { tune: { chordCarriesOn: true } } });
      same(compare(s, cellsSong(machine, cells), A));
      expect(decisionsOf(s).some((d) => d.what === 'turn' && d.carry !== undefined)).toBe(true);
    });
    for (const carryOn of [false, true]) {
      for (const id of ['pluck', 'lanes']) {
        it('drums in the middle of a held ' + id + ' note (cells with the hit and no note): the note ' + (carryOn ? 'carries on' : 'goes on by the restart rule') + ', not cut' + on, () => {
          const sample = id === 'pluck' ? 2 : 1;
          const parts = { tune: [partNote(1, 12, 57, id, 13, 1)], drums: [{ row: 5, drum: 'snare' }, { row: 9, drum: 'hat' }] };
          const hit = (drum) => (carryOn ? { id: drum, carryOn: true } : { id: drum });
          const cells = { [A]: { 1: bySample(57, sample, 13, 1), 5: { hit: hit('snare') }, 9: { hit: hit('hat') }, 13: { note: 'off' } } };
          const planner = carryOn ? { order: TURNS, partWays: { tune: { chordCarriesOn: true } } } : { order: TURNS };
          const s = partsSong(machine, parts, planner);
          const r = compare(s, cellsSong(machine, cells), A);
          same(r);
          expect(decisionsOf(s).some((d) => d.what === 'turn' && d.part === 'tune')).toBe(true);
          // Not cut: the note sounds again after the snare's turn, before the hat.
          const starts = core.rowStarts(s, 0, core.songPace(s));
          expect(r.frames.slice(starts[5] + 2, starts[9]).some((x) => (x[8] & 0x1f) !== 0)).toBe(true);
        });
      }
    }
    it('a drum held on the column\'s instrument in force (a note with no instrument of its own)' + on, () => {
      const parts = { tune: [partNote(1, 4, 55, 'pluck', 15), partNote(5, 6, 60, 'pluck', 15)], drums: [{ row: 5, drum: 'kick' }] };
      const cells = { [A]: { 1: bySample(55, 2, 15), 5: { note: 60, hit: { id: 'kick' } }, 11: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
    it('the whole drum longer than its note: the note gone on after it has ended stays silent' + on, () => {
      const parts = { tune: [partNote(2, 1, 64, 'pluck', 15, 1)], drums: [{ row: 2, drum: 'kick' }] };
      const cells = { [A]: { 2: bySample(64, 2, 15, 1, { hit: { id: 'kick', whole: true } }), 3: { note: 'off' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { drums: { drumsAttackOnly: false } } });
      const r = compare(s, cellsSong(machine, cells), A);
      same(r);
      // The drum plays past the note's end.
      const starts = core.rowStarts(s, 0, core.songPace(s));
      expect((r.frames[starts[3] + 1][8] & 0x1f) !== 0).toBe(true);
    });
  }
});

describe('a late start (`delay`) with a drum\'s turn and an instrument note', () => {
  // The reference: the same block at one frame a step, the note on the frame
  // k frames into the step (rows x 3 steps at speed 1 last as long as rows
  // steps at speed 3).
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    for (const k of [1, 2]) {
      it('an instrument note with a drum\'s turn, ' + k + ' frame' + (k > 1 ? 's' : '') + ' into the step' + on, () => {
        const parts = { tune: [partNote(6 + k, 18 - k, 62, 'pluck', 12, 1)], drums: [{ row: 6 + k, drum: 'snare' }] };
        const cells = { [A]: { 2: bySample(62, 2, 12, 1, { hit: { id: 'snare' }, delay: k }), 8: { note: 'off' } } };
        same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 3, 1), cellsSong(machine, cells), A));
      });
    }
    it('a drum\'s turn alone, 2 frames into the step, inside a held instrument note' + on, () => {
      const parts = { tune: [partNote(3, 30, 59, 'lanes', 15)], drums: [{ row: 17, drum: 'hat' }] };
      const cells = { [A]: { 1: byName(59, 'lanes', 15), 5: { hit: { id: 'hat' }, delay: 2 }, 11: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 3, 1), cellsSong(machine, cells), A));
    });
  }
});

describe('the song model takes a drum\'s turn beside an instrument note (validateSong)', () => {
  const errs = (c) => core.validateSong(cellsSong('ZX128', { 0: { 2: c } })).errors;
  it('takes it beside a note by its instrument number, the column\'s instrument, or a palette instrument named as its sound', () => {
    expect(errs(bySample(60, 2, 12, 1, { hit: { id: 'kick' } }))).toEqual([]);
    expect(errs({ note: 60, hit: { id: 'snare', whole: true, carryOn: true } })).toEqual([]);
    expect(errs(byName(60, 'lanes', 15, { hit: { id: 'thud', level: 3 } }))).toEqual([]);
    expect(errs(bySample(60, 1, 15, 0, { envelope: 'off', noise: 3, hit: { id: 'hat' }, delay: 2 }))).toEqual([]);
  });
  it('still refuses a drum\'s turn before a kit drum named as a sound, and an instrument\'s fields beside a hit with no note', () => {
    expect(errs({ note: 48, sound: { id: 'kick' }, hit: { id: 'snare' } }).length).toBe(1);
    expect(errs({ sample: 2, hit: { id: 'kick' } }).length).toBe(1);
    expect(errs({ note: 60, sample: 9, hit: { id: 'kick' } }).length).toBe(1);
  });
});
