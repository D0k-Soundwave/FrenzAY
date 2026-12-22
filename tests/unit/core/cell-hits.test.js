// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, ENG-008, FMT-035, FMT-038. One song, one format (docs/design/foundation.md
// section 1): a tracker cell may carry a drum's turn before its note (`hit`)
// and may start k frames into its step (`delay`), each played exactly as the
// planner plays the same thing today, on the 128K and the Pentagon. A kit
// drum may be named as a cell's sound. For each case a block of cells and a
// block of parts holding the same notes and hits play the same frames, every
// register of every frame, with the allowance of cell-sounds.test.js: a
// channel at level 0 has its two mixer bits off in a block of parts and on in
// a block of cells, which the chip never plays (docs/02-architecture.md, "A
// drum's turn and a late start in a cell"). The project file holds such a
// cell from layout 14. A hit may hold a roll of 2, 3 or 4 quick hits
// (FMT-035), played as the planner plays a rolled hit, and the hits of one
// run may mix their restart rules, each frame under the last hit's rules.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const F = App.formats;
const MACHINES = ['ZX128', 'PENTAGON'];
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };
const ROWS = 16;
const clone = (x) => JSON.parse(JSON.stringify(x));
const A = 0;

// The sounds of the cases, each as a part keeps it.
const SOUNDS = {
  plain: { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } },
  vibrato: { volume: 'DDDD|C', fade: 3, vibrato: { cents: 25, hz: 6, from: 3 } }
};
// Drums taking turns with the Tune on one channel (A): the part order whose
// last two parts share a channel, the drums first (four-parts.md 4).
const TURNS = ['chords', 'bass', 'drums', 'tune'];

// A song of one block of `rows` steps at `speed`, played once, on `machine`,
// its palette holding a tone for each of SOUNDS and a drum of its own.
function blank(machine, rows, speed) {
  const s = core.createSong({ rows: rows || ROWS, target: { machine } });
  s.speed = speed || 3;
  core.setPlaysOnce(s, true);
  s.palette = { name: '', sounds: Object.keys(SOUNDS).map((id) => ({ id, name: id, kind: 'tone', sound: clone(SOUNDS[id]) }))
    .concat([{ id: 'thud', name: 'thud', kind: 'drum', drum: core.soundForm.storedDrumAt({ role: 'kick', frames: [{ hz: 90, noise: 2, level: 15 }, { hz: 80, noise: null, level: 13 }, { hz: 70, noise: null, level: 11 }, { hz: null, noise: 4, level: 9 }] }, s.target.clock) }]) };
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
// Every register of a frame, a silent channel's mixer bits aside.
function asHeard(r) {
  const x = Array.from(r);
  for (let c = 0; c < 3; c++) if ((x[8 + c] & 0x1f) === 0) x[7] &= ~(9 << c);
  return x.join(',');
}
// Both songs played: the first frame that differs, or null; how many frames
// channel c sounds; the frames of the cells.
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
  return { differs: at === -1 ? null : { frame: at, parts: p[at], cells: q[at] }, sounds, frames: y.frames, parts: x.frames };
}
const same = (r) => { expect(r.sounds > 0).toBe(true); expect(r.differs).toBe(null); };
// The decisions the planner made for the block of parts.
const decisionsOf = (s) => App.allocator.plan(core.blockPlan(s, 0, core.songPace(s))).report.decisions;

describe('a drum\'s turn before a note (`hit`) plays exactly as the planner plays a drum taking turns with a part note', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    for (const drum of ['kick', 'snare', 'hat']) {
      it('a ' + drum + ' then the note, on the same step (the drum keeps its attack, the note starts again from its attack)' + on, () => {
        const parts = { tune: [{ row: 2, length: 6, note: 62, sound: 'plain' }], drums: [{ row: 2, drum }] };
        const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: drum } }, 8: { note: 'release' } } };
        const r = compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A);
        same(r);
      });
    }
    it('a soft snare and a strong kick (the drum grid\'s levels 1 and 3), before notes of a sound with vibrato' + on, () => {
      const parts = { tune: [{ row: 1, length: 4, note: 69, sound: 'vibrato' }, { row: 7, length: 6, note: 64, sound: 'vibrato' }], drums: [{ row: 1, drum: 'snare', level: 1 }, { row: 7, drum: 'kick', level: 3 }] };
      const cells = { [A]: { 1: { note: 69, sound: { id: 'vibrato' }, hit: { id: 'snare', level: 1 } }, 5: { note: 'release' }, 7: { note: 64, sound: { id: 'vibrato' }, hit: { id: 'kick', level: 3 } }, 13: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
    it('a drum of the song\'s own (the palette) before a note' + on, () => {
      const parts = { tune: [{ row: 3, length: 5, note: 60, sound: 'plain' }], drums: [{ row: 3, drum: 'kick', sound: 'thud' }] };
      const cells = { [A]: { 3: { note: 60, sound: { id: 'plain' }, hit: { id: 'thud' } }, 8: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
  }
});

describe('the planner\'s restart rules, carried by the hit', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    it('the whole drum over the held note (drums take turns, attack only: off), then the note from its attack' + on, () => {
      const parts = { tune: [{ row: 2, length: 8, note: 62, sound: 'plain' }], drums: [{ row: 2, drum: 'snare' }] };
      const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'snare', whole: true } }, 10: { note: 'release' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { drums: { drumsAttackOnly: false } } });
      same(compare(s, cellsSong(machine, cells), A));
      // The rule makes a difference here: with the attack only, the frames differ.
      const cut = compare(s, cellsSong(machine, { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'snare' } }, 10: { note: 'release' } } }), A);
      expect(cut.differs === null).toBe(false);
    });
    it('the note carries on under the drum (chord carries on after a drum: on)' + on, () => {
      const parts = { tune: [{ row: 2, length: 8, note: 62, sound: 'vibrato' }], drums: [{ row: 2, drum: 'kick' }] };
      const cells = { [A]: { 2: { note: 62, sound: { id: 'vibrato' }, hit: { id: 'kick', carryOn: true } }, 10: { note: 'release' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { tune: { chordCarriesOn: true } } });
      same(compare(s, cellsSong(machine, cells), A));
      expect(decisionsOf(s).some((d) => d.what === 'turn' && d.carry !== undefined)).toBe(true);
    });
    for (const carryOn of [false, true]) {
      it('a drum in the middle of a held note (a cell with the hit and no note): the note ' + (carryOn ? 'carries on' : 'starts again from its attack') + on, () => {
        const parts = { tune: [{ row: 1, length: 12, note: 57, sound: 'vibrato' }], drums: [{ row: 5, drum: 'snare' }, { row: 9, drum: 'hat' }] };
        const hit = (drum) => (carryOn ? { id: drum, carryOn: true } : { id: drum });
        const cells = { [A]: { 1: { note: 57, sound: { id: 'vibrato' } }, 5: { hit: hit('snare') }, 9: { hit: hit('hat') }, 13: { note: 'release' } } };
        const planner = carryOn ? { order: TURNS, partWays: { tune: { chordCarriesOn: true } } } : { order: TURNS };
        same(compare(partsSong(machine, parts, planner), cellsSong(machine, cells), A));
      });
    }
    it('a drum longer than its note: the note started again after it has ended stays silent' + on, () => {
      const parts = { tune: [{ row: 2, length: 1, note: 64, sound: 'plain' }], drums: [{ row: 2, drum: 'kick' }] };
      const cells = { [A]: { 2: { note: 64, sound: { id: 'plain' }, hit: { id: 'kick', whole: true } }, 3: { note: 'release' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { drums: { drumsAttackOnly: false } } });
      const r = compare(s, cellsSong(machine, cells), A);
      same(r);
    });
    it('a drum on a rest (a note-off with the hit): the whole drum, nothing held to cut it' + on, () => {
      const parts = { tune: [{ row: 1, length: 4, note: 60, sound: 'plain' }, { row: 10, length: 4, note: 62, sound: 'plain' }], drums: [{ row: 5, drum: 'snare' }] };
      const cells = { [A]: { 1: { note: 60, sound: { id: 'plain' } }, 5: { note: 'release', hit: { id: 'snare' } }, 10: { note: 62, sound: { id: 'plain' } }, 14: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
    it('the Bass with the drums on its channel (drums on the Bass channel: the whole drum, the note from its attack)' + on, () => {
      const parts = { bass: [{ row: 2, length: 8, note: 40, sound: 'plain' }], drums: [{ row: 2, drum: 'kick' }, { row: 6, drum: 'kick' }] };
      const s = partsSong(machine, parts, { partWays: { drums: { drumsOnBass: true } } });
      const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
      const at = plan.sources.findIndex((x) => x.indexOf('bass:0') >= 0);
      const c = plan.sources[at].indexOf('bass:0');
      expect(c >= 0).toBe(true);
      expect(decisionsOf(s).some((d) => d.what === 'turn' && d.part === 'bass')).toBe(true);
      const cells = { [c]: { 2: { note: 40, sound: { id: 'plain' }, hit: { id: 'kick', whole: true } }, 6: { hit: { id: 'kick', whole: true } }, 10: { note: 'release' } } };
      same(compare(s, cellsSong(machine, cells), c));
    });
    it('a kit drum named as a cell\'s sound: the drum hit where nothing else starts, its level the cell\'s volume' + on, () => {
      const parts = { drums: [{ row: 2, drum: 'kick' }, { row: 6, drum: 'snare', level: 3 }] };
      const s = partsSong(machine, parts);
      const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
      const c = plan.sources[core.rowStarts(s, 0, core.songPace(s))[2]].findIndex((x) => /drums/.test(x || ''));
      expect(c >= 0).toBe(true);
      const cells = { [c]: { 2: { note: 48, sound: { id: 'kick' }, volume: 13 }, 6: { note: 48, sound: { id: 'snare' }, volume: 15 } } };
      same(compare(s, cellsSong(machine, cells), c));
    });
  }
});

describe('a late start (`delay`) plays exactly as the planner plays a note starting inside a step', () => {
  // The reference: the same block at one frame a step, the note on the frame
  // k frames into the step (rows x 3 steps at speed 1 last as long as rows
  // steps at speed 3).
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    for (const k of [1, 2]) {
      it('a note ' + k + ' frame' + (k > 1 ? 's' : '') + ' into its step, the note before held to it' + on, () => {
        const parts = { tune: [{ row: 0, length: 6 + k, note: 60, sound: 'plain' }, { row: 6 + k, length: 18 - k, note: 67, sound: 'vibrato' }] };
        const cells = { [A]: { 0: { note: 60, sound: { id: 'plain' } }, 2: { note: 67, sound: { id: 'vibrato' }, delay: k }, 8: { note: 'release' } } };
        same(compare(partsSong(machine, parts, null, ROWS * 3, 1), cellsSong(machine, cells), A));
      });
    }
    for (const k of [3, 4]) {
      it('a note ' + k + ' frames into a step of 6' + on, () => {
        const parts = { tune: [{ row: 12 + k, length: 24 - k, note: 64, sound: 'vibrato' }] };
        const cells = { [A]: { 2: { note: 64, sound: { id: 'vibrato' }, delay: k }, 6: { note: 'release' } } };
        same(compare(partsSong(machine, parts, null, ROWS * 6, 1), cellsSong(machine, cells, ROWS, 6), A));
      });
    }
    for (const k of [1, 2]) {
      it('a note with its sound and a drum\'s turn together, ' + k + ' frame' + (k > 1 ? 's' : '') + ' into the step' + on, () => {
        const parts = { tune: [{ row: 6 + k, length: 18 - k, note: 62, sound: 'plain' }], drums: [{ row: 6 + k, drum: 'snare' }] };
        const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'snare' }, delay: k }, 8: { note: 'release' } } };
        same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 3, 1), cellsSong(machine, cells), A));
      });
    }
    it('a drum\'s turn alone, 2 frames into the step, inside a held note' + on, () => {
      const parts = { tune: [{ row: 3, length: 30, note: 59, sound: 'vibrato' }], drums: [{ row: 17, drum: 'hat' }] };
      const cells = { [A]: { 1: { note: 59, sound: { id: 'vibrato' } }, 5: { hit: { id: 'hat' }, delay: 2 }, 11: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 3, 1), cellsSong(machine, cells), A));
    });
    it('a cell of an instrument, 2 frames into its step, plays as the same cell on that frame' + on, () => {
      const a = cellsSong(machine, { [A]: { 8: { note: 60, sample: 0, volume: 14 }, 30: { note: 'off' } } }, ROWS * 3, 1);
      const b = cellsSong(machine, { [A]: { 2: { note: 60, sample: 0, volume: 14, delay: 2 }, 10: { note: 'off' } } });
      same(compare(a, b, A));
    });
  }
});

describe('a roll on the hit (`roll`, FMT-035) plays exactly as the planner plays a rolled hit', () => {
  // Each quick hit starts the drum again from its first frame, on the
  // frames core.rollFrames gives, with the written hit's drum, level and
  // restart rules; the note goes on after each by those rules.
  const channelOf = (s, source) => {
    const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
    const at = plan.sources.findIndex((x) => x.indexOf(source) >= 0);
    return at === -1 ? -1 : plan.sources[at].indexOf(source);
  };
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    for (const speed of [3, 6]) {
      for (const roll of [2, 3, 4]) {
        const at = ' (roll ' + roll + ', speed ' + speed + ')' + on;
        it('with the note in the same cell' + at, () => {
          const parts = { tune: [{ row: 2, length: 6, note: 62, sound: 'plain' }], drums: [{ row: 2, drum: 'snare', roll }] };
          const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'snare', roll } }, 8: { note: 'release' } } };
          same(compare(partsSong(machine, parts, { order: TURNS }, ROWS, speed), cellsSong(machine, cells, ROWS, speed), A));
        });
        it('alone in the middle of a held note, the note started again after each quick hit' + at, () => {
          const parts = { tune: [{ row: 1, length: 12, note: 57, sound: 'vibrato' }], drums: [{ row: 5, drum: 'hat', roll }, { row: 9, drum: 'kick', level: 3, roll }] };
          const cells = { [A]: { 1: { note: 57, sound: { id: 'vibrato' } }, 5: { hit: { id: 'hat', roll } }, 9: { hit: { id: 'kick', level: 3, roll } }, 13: { note: 'release' } } };
          same(compare(partsSong(machine, parts, { order: TURNS }, ROWS, speed), cellsSong(machine, cells, ROWS, speed), A));
        });
        it('on a rest: every quick hit the whole drum' + at, () => {
          const parts = { tune: [{ row: 1, length: 4, note: 60, sound: 'plain' }, { row: 10, length: 4, note: 62, sound: 'plain' }], drums: [{ row: 5, drum: 'snare', roll }] };
          const cells = { [A]: { 1: { note: 60, sound: { id: 'plain' } }, 5: { note: 'release', hit: { id: 'snare', roll } }, 10: { note: 62, sound: { id: 'plain' } }, 14: { note: 'release' } } };
          same(compare(partsSong(machine, parts, { order: TURNS }, ROWS, speed), cellsSong(machine, cells, ROWS, speed), A));
        });
      }
    }
    it('a step shorter than the roll (speed 2, roll 4): one hit a frame' + on, () => {
      expect(core.rollFrames(2, 4)).toEqual([0, 1]);
      const parts = { tune: [{ row: 2, length: 6, note: 62, sound: 'plain' }], drums: [{ row: 2, drum: 'hat', roll: 4 }, { row: 4, drum: 'snare', roll: 4 }] };
      const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'hat', roll: 4 } }, 4: { hit: { id: 'snare', roll: 4 } }, 8: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }, ROWS, 2), cellsSong(machine, cells, ROWS, 2), A));
    });
    // With `delay`: the roll spreads over the frames left in the step,
    // counted from the delayed start, rollFrames(step - delay, roll). The
    // reference is the same block at one frame a step, each quick hit a
    // hit of its own on its frame (rows x 6 steps at speed 1 last as long
    // as rows steps at speed 6).
    for (const [k, roll] of [[1, 2], [2, 3], [2, 4], [3, 4]]) {
      it('with a delay of ' + k + ' in a step of 6, roll ' + roll + ', the note in the same cell' + on, () => {
        const from = 12 + k;
        const drums = core.rollFrames(6 - k, roll).map((f) => ({ row: from + f, drum: 'snare' }));
        // Three frames left play a roll of 4 as one hit a frame.
        expect(drums.length).toBe(Math.min(roll, 6 - k));
        const parts = { tune: [{ row: from, length: 36 - from, note: 62, sound: 'plain' }], drums };
        const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'snare', roll }, delay: k }, 6: { note: 'release' } } };
        same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 6, 1), cellsSong(machine, cells, ROWS, 6), A));
      });
    }
    it('with a delay of 2 in a step of 6, roll 3, alone inside a held note' + on, () => {
      const drums = core.rollFrames(4, 3).map((f) => ({ row: 32 + f, drum: 'hat' }));
      const parts = { tune: [{ row: 6, length: 60, note: 59, sound: 'vibrato' }], drums };
      const cells = { [A]: { 1: { note: 59, sound: { id: 'vibrato' } }, 5: { hit: { id: 'hat', roll: 3 }, delay: 2 }, 11: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 6, 1), cellsSong(machine, cells, ROWS, 6), A));
    });
    it('a step shorter than the delay (speed 2, delay 3): the cell read on the step\'s last frame plays one hit' + on, () => {
      const parts = { tune: [{ row: 5, length: 23, note: 62, sound: 'plain' }], drums: [{ row: 5, drum: 'snare' }] };
      const cells = { [A]: { 2: { note: 62, sound: { id: 'plain' }, hit: { id: 'snare', roll: 4 }, delay: 3 }, 14: { note: 'release' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 2, 1), cellsSong(machine, cells, ROWS, 2), A));
    });
    it('on the Bass channel (drums on the Bass channel: every quick hit the whole drum)' + on, () => {
      const parts = { bass: [{ row: 2, length: 8, note: 40, sound: 'plain' }], drums: [{ row: 2, drum: 'kick', roll: 2 }, { row: 6, drum: 'snare', roll: 3 }] };
      const s = partsSong(machine, parts, { partWays: { drums: { drumsOnBass: true } } });
      const c = channelOf(s, 'bass:0');
      expect(c >= 0).toBe(true);
      const cells = { [c]: { 2: { note: 40, sound: { id: 'plain' }, hit: { id: 'kick', whole: true, roll: 2 } }, 6: { hit: { id: 'snare', whole: true, roll: 3 } }, 10: { note: 'release' } } };
      same(compare(s, cellsSong(machine, cells), c));
    });
    // On the Chords channel (the part order's default: the drums share the
    // Chords' channel), under each restart rule.
    const RULES = [
      ['attack only, then the note from its attack', {}, {}],
      ['the whole drum, then the note from its attack', { drums: { drumsAttackOnly: false } }, { whole: true }],
      ['attack only, the note carrying on', { chords: { chordCarriesOn: true } }, { carryOn: true }]
    ];
    for (const [what, partWays, rules] of RULES) {
      it('on the Chords channel, ' + what + on, () => {
        const parts = { chords: [{ row: 1, length: 12, note: 64, sound: 'vibrato' }], drums: [{ row: 3, drum: 'snare', roll: 3 }, { row: 7, drum: 'hat', roll: 4 }, { row: 10, drum: 'kick', roll: 2 }] };
        const s = partsSong(machine, parts, { partWays }, ROWS, 6);
        const c = channelOf(s, 'chords:0');
        expect(c >= 0).toBe(true);
        const hit = (id, roll) => Object.assign({ id, roll }, rules);
        const cells = { [c]: { 1: { note: 64, sound: { id: 'vibrato' } }, 3: { hit: hit('snare', 3) }, 7: { hit: hit('hat', 4) }, 10: { hit: hit('kick', 2) }, 13: { note: 'release' } } };
        same(compare(s, cellsSong(machine, cells, ROWS, 6), c));
      });
    }
  }
});

describe('mixed restart rules in one run: each frame follows the last hit\'s rules (FMT-035)', () => {
  // The planner holds one rule set a song, so each rule set's frames come
  // from a block of parts under it; a run of cells mixing them plays, from
  // each hit's frame to the next hit's, the frames of the block under that
  // hit's rules (the first hit's before it). Quick hits use their written
  // hit's rules.
  const WAYS = { w: { drums: { drumsAttackOnly: false } }, c: { tune: { chordCarriesOn: true } }, '': {} };
  const ruleOf = (key) => Object.assign({}, key.indexOf('w') >= 0 ? { whole: true } : {}, key.indexOf('c') >= 0 ? { carryOn: true } : {});
  // `hits`: [row, drum, rule key, roll]; `tune`: the part notes; the cells
  // hold the same, each note ended by a release where its part note ends.
  function mixed(machine, tune, hits, speed) {
    const parts = { tune, drums: hits.map(([row, drum, , roll]) => Object.assign({ row, drum }, roll ? { roll } : {})) };
    const list = {};
    tune.forEach((n) => {
      list[n.row] = { note: n.note, sound: { id: n.sound } };
      if (!tune.some((m) => m.row === n.row + n.length)) list[n.row + n.length] = { note: 'release' };
    });
    hits.forEach(([row, drum, key, roll]) => {
      const h = Object.assign({ id: drum }, ruleOf(key), roll ? { roll } : {});
      list[row] = Object.assign({}, list[row] || {}, { hit: h });
    });
    const cellSong = cellsSong(machine, { [A]: list }, ROWS, speed);
    expect(core.validateSong(cellSong).errors).toEqual([]);
    // Channel A's tone period where its mixer lets no tone through is the
    // period sent last, under the rules before, and never heard: it is not
    // compared (asHeard's level-0 allowance aside, every other register is).
    const alone = (r) => { const x = asHeard(r).split(','); if (Number(x[7]) & 1) { x[0] = '-'; x[1] = '-'; } return x.join(); };
    const heard = core.sequenceSong(cellSong).frames.map(alone);
    const starts = core.rowStarts(cellSong, 0, core.songPace(cellSong));
    const under = {};
    for (const key of new Set(hits.map((h) => h[2]))) {
      const s = partsSong(machine, parts, { order: TURNS, partWays: WAYS[key] }, ROWS, speed);
      expect(core.validateSong(s).errors).toEqual([]);
      under[key] = core.sequenceSong(s).frames.map(alone);
      expect(under[key].length).toBe(heard.length);
    }
    for (let f = 0; f < heard.length; f++) {
      let k = 0;
      while (k + 1 < hits.length && starts[hits[k + 1][0]] <= f) k++;
      expect(heard[f], 'frame ' + f + ' under hit ' + k + '\'s rules (' + hits[k][2] + ')').toBe(under[hits[k][2]][f]);
    }
    // The rules make a difference here: the blocks under each rule set differ.
    const keys = Object.keys(under);
    expect(keys.length > 1 && keys.some((a) => keys.some((b) => under[a].join() !== under[b].join()))).toBe(true);
  }
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    const tune = [{ row: 1, length: 3, note: 57, sound: 'vibrato' }, { row: 4, length: 5, note: 60, sound: 'plain' }, { row: 9, length: 5, note: 64, sound: 'vibrato' }];
    it('whole, then carryOn, then whole, with notes between' + on, () => {
      mixed(machine, tune, [[2, 'snare', 'w'], [6, 'kick', 'c'], [11, 'snare', 'w']], 3);
    });
    it('whole, then carryOn with a roll of 3, then whole with a roll of 2: the quick hits use their written hit\'s rules' + on, () => {
      mixed(machine, tune, [[2, 'snare', 'w'], [6, 'kick', 'c', 3], [11, 'snare', 'w', 2]], 6);
    });
    it('carryOn, then attack only with a roll of 4, then carryOn, one note held through' + on, () => {
      mixed(machine, [{ row: 1, length: 13, note: 59, sound: 'vibrato' }], [[3, 'hat', 'c'], [6, 'snare', '', 4], [10, 'hat', 'c']], 6);
    });
  }
  // A roll's quick hits over a note that is releasing: the
  // release carries on under carryOn as a held note does; a note started
  // again after a drum while it releases plays as today (the rule is made
  // in its own job). Both against the planner's frames.
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    const WAYS_OVER = [
      ['carries on under carryOn', { order: TURNS, partWays: { tune: { chordCarriesOn: true } } }, { carryOn: true }],
      ['without carryOn plays as today', { order: TURNS }, {}]
    ];
    for (const [what, planner, rules] of WAYS_OVER) {
      it('a roll over a note that is releasing: the release ' + what + on, () => {
        const parts = { tune: [{ row: 1, length: 3, note: 60, sound: 'plain' }, { row: 10, length: 4, note: 62, sound: 'plain' }], drums: [{ row: 5, drum: 'hat', roll: 3 }] };
        const cells = { [A]: { 1: { note: 60, sound: { id: 'plain' } }, 4: { note: 'release' }, 5: { hit: Object.assign({ id: 'hat', roll: 3 }, rules) }, 10: { note: 62, sound: { id: 'plain' } }, 14: { note: 'release' } } };
        same(compare(partsSong(machine, parts, planner, ROWS, 6), cellsSong(machine, cells, ROWS, 6), A));
      });
    }
  }
});

describe('the song model and the project file carry a cell\'s roll', () => {
  const errs = (hit) => core.validateSong(cellsSong('ZX128', { 0: { 2: { note: 60, sound: { id: 'plain' }, hit } } })).errors;
  it('takes a roll of 2, 3 or 4 on any hit; refuses any other', () => {
    for (const roll of [2, 3, 4]) expect(errs({ id: 'kick', roll })).toEqual([]);
    expect(errs({ id: 'thud', level: 3, whole: true, carryOn: true, roll: 4 })).toEqual([]);
    for (const roll of [0, 1, 5, 6, 2.5, '2', null, true]) expect(errs({ id: 'kick', roll }).length, String(roll)).toBe(1);
  });
  it('a project file keeps the roll exactly and opens playing the same frames; hasRolls sees it', () => {
    const cells = { [A]: { 1: { note: 57, sound: { id: 'vibrato' }, hit: { id: 'kick', roll: 3 } }, 5: { hit: { id: 'thud', whole: true, roll: 2 }, delay: 1 }, 13: { note: 'release' } } };
    const s = cellsSong('ZX128', cells);
    expect(core.hasRolls(s)).toBe(true);
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].channels['1A'][1]).toEqual(cells[A][1]);
    expect(back.song.patterns[0].channels['1A'][5]).toEqual(cells[A][5]);
    expect(core.writeProject(back.song).text).toBe(w.text);
    expect(core.sequenceSong(back.song).frames.map(asHeard)).toEqual(core.sequenceSong(s).frames.map(asHeard));
    expect(core.hasRolls(cellsSong('ZX128', { [A]: { 1: { hit: { id: 'kick' } } } }))).toBe(false);
  });
  it('a roll adds no PT3 rule of its own: a block with a hit is written from its frames, rolled or not', () => {
    const kinds = (x) => core.pt3Findings(x).map((f) => f.id + ':' + f.kind + ':' + f.block).sort().join();
    const plain = cellsSong('ZX128', { 0: { 2: { hit: { id: 'kick' } } } });
    for (const hit of [{ id: 'kick', roll: 2 }, { id: 'kick', roll: 4 }]) {
      const s = cellsSong('ZX128', { 0: { 2: { hit } } });
      expect(F.compactNeedsFit(s)).toBe(true);
      expect(kinds(s)).toBe(kinds(plain));
    }
  });
});

describe('the song model checks `hit` and `delay` (validateSong)', () => {
  const errs = (c, rows) => core.validateSong(cellsSong('ZX128', { 0: Object.assign({ 2: c }, rows || {}) })).errors;
  it('takes a hit with a note naming a sound, with a note-off, or alone; a kit drum as a sound; a delay', () => {
    expect(errs({ note: 60, sound: { id: 'plain' }, hit: { id: 'kick' } })).toEqual([]);
    expect(errs({ note: 60, sound: { id: 'plain' }, hit: { id: 'snare', level: 1, whole: true, carryOn: true } })).toEqual([]);
    expect(errs({ note: 'off', hit: { id: 'hat', level: 3 } })).toEqual([]);
    expect(errs({ hit: { id: 'thud' }, volume: 9 })).toEqual([]);
    expect(errs({ note: 48, sound: { id: 'kick' }, volume: 13 })).toEqual([]);
    expect(errs({ note: 60, sample: 0, delay: 1 })).toEqual([]);
    expect(errs({ note: 60, sound: { id: 'plain' }, hit: { id: 'kick' }, delay: 254 })).toEqual([]);
    expect(errs({ hit: { id: 'kick' }, delay: 2, effects: [{ type: 'speed', frames: 4 }] })).toEqual([]);
    // Beside a note an instrument plays too (D0k, 18 December 2026: nothing
    // typed is refused, foundation 1.3; cell-hit-instruments.test.js plays it).
    expect(errs({ note: 60, sample: 0, hit: { id: 'kick' } })).toEqual([]);
    expect(errs({ note: 60, hit: { id: 'kick' } })).toEqual([]);
    const s = cellsSong('ZX128', { 0: { 2: { note: 60, sound: { id: 'plain' }, hit: { id: 'kick' } } } });
    s.palette.sounds.push({ id: 'lanes', name: 'lanes', kind: 'instrument', sample: 0 });
    s.patterns[0].channels['1A'][2].sound = { id: 'lanes' };
    expect(core.validateSong(s).errors).toEqual([]);
  });
  it('refuses a hit of an unknown shape, drum or level, or before a kit drum named as a note\'s sound', () => {
    for (const bad of [{ hit: 'kick' }, { hit: {} }, { hit: { id: 'kick', palette: 'thud' } }, { hit: { id: 'cowbell' } }, { hit: { id: 'plain' } },
      { hit: { id: 'nothing' } }, { hit: { id: 'kick', level: 0 } }, { hit: { id: 'kick', level: 4 } }, { hit: { id: 'kick', whole: false } },
      { hit: { id: 'kick', carryOn: 1 } }, { hit: { id: 'kick', loud: 2 } },
      { note: 48, sound: { id: 'kick' }, hit: { id: 'snare' } }]) {
      expect(errs(bad).length, JSON.stringify(bad)).toBe(1);
    }
  });
  it('refuses beside a hit what the cell machine plays: an instrument, buzz, base noise, effects other than a speed', () => {
    for (const extra of [{ sample: 0 }, { envelope: 'off' }, { noise: 3 }, { effects: [{ type: 'vibrato', frames: 1, depth: 9 }] }]) {
      expect(errs(Object.assign({ hit: { id: 'kick' } }, extra)).length, JSON.stringify(extra)).toBe(1);
    }
  });
  it('takes an ornament beside a hit: it is the held note\'s, the steps of a chord in turn from the drum\'s turn on (FMT-038)', () => {
    expect(errs({ hit: { id: 'kick' }, ornament: 0 })).toEqual([]);
  });
  it('refuses a kit drum as a sound that is not a kit drum, with a Lite version, or without a note', () => {
    expect(errs({ note: 48, sound: { id: 'cowbell' } }).length).toBe(1);
    expect(errs({ note: 48, sound: { id: 'kick', lite: true } }).length).toBe(1);
    expect(errs({ sound: { id: 'kick' } }).length).toBe(1);
    expect(errs({ note: 48, sound: { id: 'kick', palette: 'plain' } }).length).toBe(1);
  });
  it('refuses a delay that is not a whole number of frames, 1 to 254', () => {
    for (const d of [0, -1, 1.5, 255, '2', true]) expect(errs({ note: 60, sample: 0, delay: d }).length, String(d)).toBe(1);
  });
  it('a part note\'s own cells hold neither (the note is planned as a part)', () => {
    const s = partsSong('ZX128', { tune: [{ row: 2, length: 6, note: 60, cells: [{ at: 1, delay: 1, volume: 9 }] }] });
    expect(core.validateSong(s).errors.length).toBe(1);
    const t = partsSong('ZX128', { tune: [{ row: 2, length: 6, note: 60, cells: [{ at: 1, hit: { id: 'kick' } }] }] });
    expect(core.validateSong(t).errors.length).toBe(1);
  });
});

describe('layout 14: the project file holds `hit` and `delay`', () => {
  it('is written in layout 14 and opens playing the same frames', () => {
    const cells = { [A]: { 1: { note: 57, sound: { id: 'vibrato' }, hit: { id: 'kick', level: 3, carryOn: true } }, 5: { hit: { id: 'thud', whole: true }, delay: 2 }, 13: { note: 'release' } },
      1: { 2: { note: 48, sound: { id: 'snare' }, volume: 12 } }, 2: { 3: { note: 60, sample: 0, delay: 1 } } };
    const s = cellsSong('ZX128', cells);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].channels['1A'][1]).toEqual(cells[A][1]);
    expect(back.song.patterns[0].channels['1A'][5]).toEqual(cells[A][5]);
    expect(back.song.patterns[0].channels['1B'][2]).toEqual(cells[1][2]);
    expect(back.song.patterns[0].channels['1C'][3]).toEqual(cells[2][3]);
    expect(core.sequenceSong(back.song).frames.map(asHeard)).toEqual(core.sequenceSong(s).frames.map(asHeard));
  });
  it('a song with only a delay, or only a hit, is written in layout 14 too', () => {
    expect(JSON.parse(core.writeProject(cellsSong('ZX128', { 0: { 2: { note: 60, sample: 0, delay: 1 } } })).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(cellsSong('ZX128', { 0: { 2: { hit: { id: 'kick' } } } })).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(cellsSong('ZX128', { 0: { 2: { note: 60, sample: 0 } } })).text).version).toBe(core.PROJECT_VERSION);
  });
});

describe('what you hear is what exports: a song with a hit or a delay is written from its frames', () => {
  it('goes through the fitter for the compact form and PT3, never cell for cell', () => {
    for (const c of [{ hit: { id: 'kick' } }, { note: 60, sample: 0, delay: 2 }]) {
      const s = cellsSong('ZX128', { 0: { 2: c } });
      expect(F.compactNeedsFit(s), JSON.stringify(c)).toBe(true);
      expect(core.pt3Findings(s).some((f) => f.id === 'sounds' && f.kind === 'written' && f.block === 0)).toBe(true);
    }
  });
});
