// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, ENG-008. One song, one format (docs/design/foundation.md
// section 1): a tracker cell may carry a drum's turn before its note (`hit`)
// and may start k frames into its step (`delay`), each played exactly as the
// planner plays the same thing today, on the 128K and the Pentagon. A kit
// drum may be named as a cell's sound. For each case a block of cells and a
// block of parts holding the same notes and hits play the same frames, every
// register of every frame, with the allowance of cell-sounds.test.js: a
// channel at level 0 has its two mixer bits off in a block of parts and on in
// a block of cells, which the chip never plays (docs/02-architecture.md, "A
// drum's turn and a late start in a cell"). The project file holds such a
// cell from layout 14.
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
  s.loops = false;
  s.palette = { name: '', sounds: Object.keys(SOUNDS).map((id) => ({ id, name: id, kind: 'tone', sound: clone(SOUNDS[id]) }))
    .concat([{ id: 'thud', name: 'thud', kind: 'drum', drum: core.soundForm.storedDrumAt({ role: 'kick', frames: [{ hz: 90, noise: 2, level: 15 }, { hz: 80, noise: null, level: 13 }, { hz: 70, noise: null, level: 11 }, { hz: null, noise: 4, level: 9 }] }, s.target.clock) }]) };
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
        const cells = { [A]: { 2: { note: 62, sound: { palette: 'plain' }, hit: { drum } }, 8: { note: 'off' } } };
        const r = compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A);
        same(r);
      });
    }
    it('a soft snare and a strong kick (the drum grid\'s levels 1 and 3), before notes of a sound with vibrato' + on, () => {
      const parts = { tune: [{ row: 1, length: 4, note: 69, sound: 'vibrato' }, { row: 7, length: 6, note: 64, sound: 'vibrato' }], drums: [{ row: 1, drum: 'snare', level: 1 }, { row: 7, drum: 'kick', level: 3 }] };
      const cells = { [A]: { 1: { note: 69, sound: { palette: 'vibrato' }, hit: { drum: 'snare', level: 1 } }, 5: { note: 'off' }, 7: { note: 64, sound: { palette: 'vibrato' }, hit: { drum: 'kick', level: 3 } }, 13: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
    it('a drum of the song\'s own (the palette) before a note' + on, () => {
      const parts = { tune: [{ row: 3, length: 5, note: 60, sound: 'plain' }], drums: [{ row: 3, drum: 'kick', sound: 'thud' }] };
      const cells = { [A]: { 3: { note: 60, sound: { palette: 'plain' }, hit: { palette: 'thud' } }, 8: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }), cellsSong(machine, cells), A));
    });
  }
});

describe('the planner\'s restart rules, carried by the hit', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    it('the whole drum over the held note (drums take turns, attack only: off), then the note from its attack' + on, () => {
      const parts = { tune: [{ row: 2, length: 8, note: 62, sound: 'plain' }], drums: [{ row: 2, drum: 'snare' }] };
      const cells = { [A]: { 2: { note: 62, sound: { palette: 'plain' }, hit: { drum: 'snare', whole: true } }, 10: { note: 'off' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { drums: { drumsAttackOnly: false } } });
      same(compare(s, cellsSong(machine, cells), A));
      // The rule makes a difference here: with the attack only, the frames differ.
      const cut = compare(s, cellsSong(machine, { [A]: { 2: { note: 62, sound: { palette: 'plain' }, hit: { drum: 'snare' } }, 10: { note: 'off' } } }), A);
      expect(cut.differs === null).toBe(false);
    });
    it('the note carries on under the drum (chord carries on after a drum: on)' + on, () => {
      const parts = { tune: [{ row: 2, length: 8, note: 62, sound: 'vibrato' }], drums: [{ row: 2, drum: 'kick' }] };
      const cells = { [A]: { 2: { note: 62, sound: { palette: 'vibrato' }, hit: { drum: 'kick', carryOn: true } }, 10: { note: 'off' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { tune: { chordCarriesOn: true } } });
      same(compare(s, cellsSong(machine, cells), A));
      expect(decisionsOf(s).some((d) => d.what === 'turn' && d.carry !== undefined)).toBe(true);
    });
    for (const carryOn of [false, true]) {
      it('a drum in the middle of a held note (a cell with the hit and no note): the note ' + (carryOn ? 'carries on' : 'starts again from its attack') + on, () => {
        const parts = { tune: [{ row: 1, length: 12, note: 57, sound: 'vibrato' }], drums: [{ row: 5, drum: 'snare' }, { row: 9, drum: 'hat' }] };
        const hit = (drum) => (carryOn ? { drum, carryOn: true } : { drum });
        const cells = { [A]: { 1: { note: 57, sound: { palette: 'vibrato' } }, 5: { hit: hit('snare') }, 9: { hit: hit('hat') }, 13: { note: 'off' } } };
        const planner = carryOn ? { order: TURNS, partWays: { tune: { chordCarriesOn: true } } } : { order: TURNS };
        same(compare(partsSong(machine, parts, planner), cellsSong(machine, cells), A));
      });
    }
    it('a drum longer than its note: the note started again after it has ended stays silent' + on, () => {
      const parts = { tune: [{ row: 2, length: 1, note: 64, sound: 'plain' }], drums: [{ row: 2, drum: 'kick' }] };
      const cells = { [A]: { 2: { note: 64, sound: { palette: 'plain' }, hit: { drum: 'kick', whole: true } }, 3: { note: 'off' } } };
      const s = partsSong(machine, parts, { order: TURNS, partWays: { drums: { drumsAttackOnly: false } } });
      const r = compare(s, cellsSong(machine, cells), A);
      same(r);
    });
    it('a drum on a rest (a note-off with the hit): the whole drum, nothing held to cut it' + on, () => {
      const parts = { tune: [{ row: 1, length: 4, note: 60, sound: 'plain' }, { row: 10, length: 4, note: 62, sound: 'plain' }], drums: [{ row: 5, drum: 'snare' }] };
      const cells = { [A]: { 1: { note: 60, sound: { palette: 'plain' } }, 5: { note: 'off', hit: { drum: 'snare' } }, 10: { note: 62, sound: { palette: 'plain' } }, 14: { note: 'off' } } };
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
      const cells = { [c]: { 2: { note: 40, sound: { palette: 'plain' }, hit: { drum: 'kick', whole: true } }, 6: { hit: { drum: 'kick', whole: true } }, 10: { note: 'off' } } };
      same(compare(s, cellsSong(machine, cells), c));
    });
    it('a kit drum named as a cell\'s sound: the drum hit where nothing else starts, its level the cell\'s volume' + on, () => {
      const parts = { drums: [{ row: 2, drum: 'kick' }, { row: 6, drum: 'snare', level: 3 }] };
      const s = partsSong(machine, parts);
      const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
      const c = plan.sources[core.rowStarts(s, 0, core.songPace(s))[2]].findIndex((x) => /drums/.test(x || ''));
      expect(c >= 0).toBe(true);
      const cells = { [c]: { 2: { note: 48, sound: { drum: 'kick' }, volume: 13 }, 6: { note: 48, sound: { drum: 'snare' }, volume: 15 } } };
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
        const cells = { [A]: { 0: { note: 60, sound: { palette: 'plain' } }, 2: { note: 67, sound: { palette: 'vibrato' }, delay: k }, 8: { note: 'off' } } };
        same(compare(partsSong(machine, parts, null, ROWS * 3, 1), cellsSong(machine, cells), A));
      });
    }
    for (const k of [3, 4]) {
      it('a note ' + k + ' frames into a step of 6' + on, () => {
        const parts = { tune: [{ row: 12 + k, length: 24 - k, note: 64, sound: 'vibrato' }] };
        const cells = { [A]: { 2: { note: 64, sound: { palette: 'vibrato' }, delay: k }, 6: { note: 'off' } } };
        same(compare(partsSong(machine, parts, null, ROWS * 6, 1), cellsSong(machine, cells, ROWS, 6), A));
      });
    }
    for (const k of [1, 2]) {
      it('a note with its sound and a drum\'s turn together, ' + k + ' frame' + (k > 1 ? 's' : '') + ' into the step' + on, () => {
        const parts = { tune: [{ row: 6 + k, length: 18 - k, note: 62, sound: 'plain' }], drums: [{ row: 6 + k, drum: 'snare' }] };
        const cells = { [A]: { 2: { note: 62, sound: { palette: 'plain' }, hit: { drum: 'snare' }, delay: k }, 8: { note: 'off' } } };
        same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 3, 1), cellsSong(machine, cells), A));
      });
    }
    it('a drum\'s turn alone, 2 frames into the step, inside a held note' + on, () => {
      const parts = { tune: [{ row: 3, length: 30, note: 59, sound: 'vibrato' }], drums: [{ row: 17, drum: 'hat' }] };
      const cells = { [A]: { 1: { note: 59, sound: { palette: 'vibrato' } }, 5: { hit: { drum: 'hat' }, delay: 2 }, 11: { note: 'off' } } };
      same(compare(partsSong(machine, parts, { order: TURNS }, ROWS * 3, 1), cellsSong(machine, cells), A));
    });
    it('a cell of an instrument, 2 frames into its step, plays as the same cell on that frame' + on, () => {
      const a = cellsSong(machine, { [A]: { 8: { note: 60, sample: 0, volume: 14 }, 30: { note: 'off' } } }, ROWS * 3, 1);
      const b = cellsSong(machine, { [A]: { 2: { note: 60, sample: 0, volume: 14, delay: 2 }, 10: { note: 'off' } } });
      same(compare(a, b, A));
    });
  }
});

describe('the song model checks `hit` and `delay` (validateSong)', () => {
  const errs = (c, rows) => core.validateSong(cellsSong('ZX128', { 0: Object.assign({ 2: c }, rows || {}) })).errors;
  it('takes a hit with a note naming a sound, with a note-off, or alone; a kit drum as a sound; a delay', () => {
    expect(errs({ note: 60, sound: { palette: 'plain' }, hit: { drum: 'kick' } })).toEqual([]);
    expect(errs({ note: 60, sound: { part: 'tune' }, hit: { drum: 'snare', level: 1, whole: true, carryOn: true } })).toEqual([]);
    expect(errs({ note: 'off', hit: { drum: 'hat', level: 3 } })).toEqual([]);
    expect(errs({ hit: { palette: 'thud' }, volume: 9 })).toEqual([]);
    expect(errs({ note: 48, sound: { drum: 'kick' }, volume: 13 })).toEqual([]);
    expect(errs({ note: 60, sample: 0, delay: 1 })).toEqual([]);
    expect(errs({ note: 60, sound: { palette: 'plain' }, hit: { drum: 'kick' }, delay: 254 })).toEqual([]);
    expect(errs({ hit: { drum: 'kick' }, delay: 2, effects: [{ type: 'speed', frames: 4 }] })).toEqual([]);
    // Beside a note an instrument plays too (D0k, 18 December 2026: nothing
    // typed is refused, foundation 1.3; cell-hit-instruments.test.js plays it).
    expect(errs({ note: 60, sample: 0, hit: { drum: 'kick' } })).toEqual([]);
    expect(errs({ note: 60, hit: { drum: 'kick' } })).toEqual([]);
    const s = cellsSong('ZX128', { 0: { 2: { note: 60, sound: { palette: 'plain' }, hit: { drum: 'kick' } } } });
    s.palette.sounds.push({ id: 'lanes', name: 'lanes', kind: 'instrument', sample: 0 });
    s.patterns[0].channels['1A'][2].sound = { palette: 'lanes' };
    expect(core.validateSong(s).errors).toEqual([]);
  });
  it('refuses a hit of an unknown shape, drum or level, or before a kit drum named as a note\'s sound', () => {
    for (const bad of [{ hit: 'kick' }, { hit: {} }, { hit: { drum: 'kick', palette: 'thud' } }, { hit: { drum: 'cowbell' } }, { hit: { palette: 'plain' } },
      { hit: { palette: 'nothing' } }, { hit: { drum: 'kick', level: 0 } }, { hit: { drum: 'kick', level: 4 } }, { hit: { drum: 'kick', whole: false } },
      { hit: { drum: 'kick', carryOn: 1 } }, { hit: { drum: 'kick', loud: 2 } },
      { note: 48, sound: { drum: 'kick' }, hit: { drum: 'snare' } }]) {
      expect(errs(bad).length, JSON.stringify(bad)).toBe(1);
    }
  });
  it('refuses beside a hit what the cell machine plays: an instrument, ornament, buzz, base noise, effects other than a speed', () => {
    for (const extra of [{ sample: 0 }, { ornament: 0 }, { envelope: 'off' }, { noise: 3 }, { effects: [{ type: 'vibrato', frames: 1, depth: 9 }] }]) {
      expect(errs(Object.assign({ hit: { drum: 'kick' } }, extra)).length, JSON.stringify(extra)).toBe(1);
    }
  });
  it('refuses a kit drum as a sound that is not a kit drum, with a Lite version, or without a note', () => {
    expect(errs({ note: 48, sound: { drum: 'cowbell' } }).length).toBe(1);
    expect(errs({ note: 48, sound: { drum: 'kick', lite: true } }).length).toBe(1);
    expect(errs({ sound: { drum: 'kick' } }).length).toBe(1);
    expect(errs({ note: 48, sound: { drum: 'kick', palette: 'plain' } }).length).toBe(1);
  });
  it('refuses a delay that is not a whole number of frames, 1 to 254', () => {
    for (const d of [0, -1, 1.5, 255, '2', true]) expect(errs({ note: 60, sample: 0, delay: d }).length, String(d)).toBe(1);
  });
  it('a part note\'s own cells hold neither (the note is planned as a part)', () => {
    const s = partsSong('ZX128', { tune: [{ row: 2, length: 6, note: 60, cells: [{ at: 1, delay: 1, volume: 9 }] }] });
    expect(core.validateSong(s).errors.length).toBe(1);
    const t = partsSong('ZX128', { tune: [{ row: 2, length: 6, note: 60, cells: [{ at: 1, hit: { drum: 'kick' } }] }] });
    expect(core.validateSong(t).errors.length).toBe(1);
  });
});

describe('layout 14: the project file holds `hit` and `delay`', () => {
  it('is written in layout 14 and opens playing the same frames', () => {
    const cells = { [A]: { 1: { note: 57, sound: { palette: 'vibrato' }, hit: { drum: 'kick', level: 3, carryOn: true } }, 5: { hit: { palette: 'thud', whole: true }, delay: 2 }, 13: { note: 'off' } },
      1: { 2: { note: 48, sound: { drum: 'snare' }, volume: 12 } }, 2: { 3: { note: 60, sample: 0, delay: 1 } } };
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
    expect(JSON.parse(core.writeProject(cellsSong('ZX128', { 0: { 2: { hit: { drum: 'kick' } } } })).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(cellsSong('ZX128', { 0: { 2: { note: 60, sample: 0 } } })).text).version).toBe(core.PROJECT_VERSION);
  });
});

describe('what you hear is what exports: a song with a hit or a delay is written from its frames', () => {
  it('goes through the fitter for the compact form and PT3, never cell for cell', () => {
    for (const c of [{ hit: { drum: 'kick' } }, { note: 60, sample: 0, delay: 2 }]) {
      const s = cellsSong('ZX128', { 0: { 2: c } });
      expect(F.compactNeedsFit(s), JSON.stringify(c)).toBe(true);
      expect(core.pt3Findings(s).some((f) => f.id === 'sounds' && f.kind === 'written' && f.block === 0)).toBe(true);
    }
  });
});
