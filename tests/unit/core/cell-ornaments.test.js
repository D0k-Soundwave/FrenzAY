// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-038, UIX-026, ARC-001, ENG-008. A chord played in turn on one
// channel is its cell's note plus an ornament of the chord's steps (D0k,
// 22 December 2026): a cell naming a song sound takes an `ornament`, and the
// engine plays it for every sound. Each frame of the note plays as the note
// plus the ornament's step there would (its tone, its buzz that follows the
// note, its range and Lite version), one step a frame from the note's start,
// from its first step again where the note starts again after a drum's
// turn; a later cell of the note with no note (the ornament alone, a drum's
// turn or a release) changes the ornament from its frame. The ornament the
// note takes is its own: the column's ornament, which a note an instrument
// plays goes on with, is not changed by it.
// Held here against the planner: a block of cells naming the Chords' sound
// with the ornament plays the same frames, every register of every frame
// (a silent channel's two mixer bits aside), as the same song's block of
// parts holding the chord, on the 128K and the Pentagon; for each kind of
// sound (a plain tone with hiss, a vibrato, a buzz at a free ratio, a
// one-shot buzz struck again, a buzz at the note whose Lite version stands in
// where its buzz is out of tune, a sound the lanes do not hold yet and the
// planner plays), with a drum's turn, and with a chord of 2, 3 and 4 notes.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);

const App = G.app();
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };
const ROWS = 16;
const clone = (x) => JSON.parse(JSON.stringify(x));

const LITE = { volume: 'CB|A', fade: 1 };
const SOUNDS = {
  plain: { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } },
  vibrato: { volume: 'DDDD|C', fade: 3, vibrato: { cents: 25, hz: 6, from: 3 } },
  freeRatio: { volume: 'F', buzz: { shape: 10, ratio: 2.37, free: true, tone: true }, lite: LITE },
  oneShot: { volume: 'F', buzz: { shape: 9, seconds: 0.3, restarts: [{ at: 6 }] }, lite: LITE },
  atNote: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'DC|B', fade: 2, vibrato: { cents: 10, hz: 5, from: 2 } } },
  glide: { volume: 'EDC|B', fade: 2, glide: 4 }
};

function blank(machine) {
  const s = core.createSong({ rows: ROWS, target: { machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  heldSong(s);
  return s;
}
// The Chords' sound, held in the song's one sounds list under the id 'chordSound'.
function withChords(s, id) {
  s.partSounds = { chords: { id: 'chordSound', name: id, sound: clone(SOUNDS[id]) } };
  s.palette = { name: '', sounds: [{ id: 'chordSound', name: id, kind: 'tone', sound: clone(SOUNDS[id]) }] };
  return s;
}
// A block of parts: a chord of `notes` from step 2 for 6 steps (and a kick on step 2 with `drum`).
function partsSong(machine, id, notes, drum) {
  const s = withChords(blank(machine), id);
  s.patterns[0].parts = { chords: notes.map((note) => ({ row: 2, length: 6, note })) };
  if (drum) s.patterns[0].parts.drums = [{ row: 2, drum: 'kick' }];
  return core.soundForm.songAtClock(s);
}
// A block of cells on channel `c`: `cells` by row, and the song's ornaments after the empty one.
function cellsSong(machine, id, c, cells, ornaments) {
  const s = withChords(blank(machine), id);
  ornaments.forEach((o) => s.ornaments.push({ name: '', loop: o.loop || 0, steps: o.steps.slice() }));
  Object.keys(cells).forEach((row) => { core.positionCells(s.patterns[0])[c][row] = clone(cells[row]); });
  return core.soundForm.songAtClock(s);
}
function asHeard(r) {
  const x = Array.from(r);
  for (let c = 0; c < 3; c++) if ((x[8 + c] & 0x1f) === 0) x[7] &= ~(9 << c);
  return x.join(',');
}
const play = (s) => core.sequenceSong(heldSong(s));
// The one channel the parts song plays its chord on (and that it is one).
function chordChannel(heard) {
  const used = [0, 1, 2].filter((c) => heard.frames.some((r) => (r[8 + c] & 0x1f) !== 0));
  return used;
}
function firstDiffer(a, b) {
  const p = a.frames.map(asHeard);
  const q = b.frames.map(asHeard);
  expect(q.length).toBe(p.length);
  const at = p.findIndex((v, i) => v !== q[i]);
  return at === -1 ? null : { frame: at, parts: p[at], cells: q[at] };
}
// The chord's steps from its lowest note, one a frame, looping.
const stepsOf = (notes) => notes.map((n) => n - notes[0]);

describe('the song check: an ornament is the note\'s own (FMT-038)', () => {
  const errs = (cells) => {
    const s = cellsSong('ZX128', 'plain', 0, cells, [{ steps: [0, 4, 7] }]);
    return core.validateSong(heldSong(s)).errors;
  };
  it('takes an ornament beside a sound, on a later cell alone, beside a drum\'s turn with no note and on a release', () => {
    expect(errs({ 2: { note: 60, sound: { id: 'chordSound' }, ornament: 1 } })).toEqual([]);
    expect(errs({ 2: { note: 60, sound: { id: 'chordSound' } }, 4: { ornament: 1 } })).toEqual([]);
    expect(errs({ 2: { note: 60, sound: { id: 'chordSound' } }, 4: { hit: { id: 'kick' }, ornament: 1 } })).toEqual([]);
    expect(errs({ 2: { note: 60, sound: { id: 'chordSound' } }, 6: { note: 'release', ornament: 0 } })).toEqual([]);
  });
  it('still refuses beside a sound what the sound decides: an instrument, a buzz, base noise, the keep-slide mark', () => {
    for (const extra of [{ sample: 0 }, { envelope: 'off' }, { noise: 3 }, { keepSlide: true }]) {
      expect(errs({ 2: Object.assign({ note: 60, sound: { id: 'chordSound' } }, extra) }).length, JSON.stringify(extra)).toBe(1);
    }
    expect(errs({ 2: { note: 60, sound: { id: 'chordSound' }, ornament: 2 } }).length).toBe(1);
  });
});

describe('a chord played in turn as a cell\'s note and ornament plays as the planner plays the chord', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    for (const id of Object.keys(SOUNDS)) {
      it('a chord of three notes in the sound ' + id + ', every register of every frame' + on, () => {
        const notes = [60, 64, 67];
        const parts = play(partsSong(machine, id, notes));
        const used = chordChannel(parts);
        expect(used.length, 'the chord plays on one channel').toBe(1);
        const cells = play(cellsSong(machine, id, used[0], { 2: { note: notes[0], sound: { id: 'chordSound' }, ornament: 1 }, 8: { note: 'release' } }, [{ steps: stepsOf(notes) }]));
        expect(firstDiffer(parts, cells)).toBe(null);
        // And it is a turn: three pitches heard on the channel.
        const periods = new Set(cells.frames.filter((r) => (r[8 + used[0]] & 0x1f) !== 0 && !((r[7] >> used[0]) & 1)).map((r) => r[2 * used[0]] | (r[2 * used[0] + 1] << 8)));
        if (!SOUNDS[id].buzz) expect(periods.size >= 3, id + ': pitches heard ' + periods.size).toBe(true);
      });
    }
    for (const notes of [[57, 64], [62, 65, 69, 72]]) {
      it('a chord of ' + notes.length + ' notes' + on, () => {
        const parts = play(partsSong(machine, 'plain', notes));
        const used = chordChannel(parts);
        expect(used.length).toBe(1);
        const cells = play(cellsSong(machine, 'plain', used[0], { 2: { note: notes[0], sound: { id: 'chordSound' }, ornament: 1 }, 8: { note: 'release' } }, [{ steps: stepsOf(notes) }]));
        expect(firstDiffer(parts, cells)).toBe(null);
      });
    }
    it('after a drum\'s turn the note starts again from its attack and the ornament from its first step' + on, () => {
      const notes = [60, 63, 67];
      const parts = play(partsSong(machine, 'plain', notes, true));
      const used = chordChannel(parts);
      expect(used.length).toBe(1);
      const cells = play(cellsSong(machine, 'plain', used[0], { 2: { note: notes[0], sound: { id: 'chordSound' }, hit: { id: 'kick' }, ornament: 1 }, 8: { note: 'release' } }, [{ steps: stepsOf(notes) }]));
      expect(firstDiffer(parts, cells)).toBe(null);
    });
  }
});

describe('a later cell changes the ornament from its frame', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    // The tone period channel 0 plays on each frame.
    const tones = (s) => play(s).frames.map((r) => ((r[8] & 0x1f) !== 0 && !(r[7] & 1) ? r[0] | (r[1] << 8) : null));
    // The tone period of a plain note (the sound's pitch holds) at each note.
    const periodOf = (note) => {
      const t = tones(cellsSong(machine, 'plain', 0, { 2: { note, sound: { id: 'chordSound' } }, 8: { note: 'release' } }, []));
      return t[2 * 3];
    };
    it('the ornament alone, then a drum\'s turn with one, then a release with one: each from its first step there' + on, () => {
      const t = tones(cellsSong(machine, 'plain', 0, {
        2: { note: 60, sound: { id: 'chordSound' }, ornament: 1 },
        4: { ornament: 2 },
        6: { ornament: 0 },
        8: { note: 'release', ornament: 1 }
      }, [{ steps: [0, 4, 7] }, { steps: [12, 0], loop: 1 }]));
      const want = [];
      for (let f = 6; f < 12; f++) want.push(periodOf(60 + [0, 4, 7][(f - 6) % 3]));
      for (let f = 12; f < 18; f++) want.push(periodOf(f === 12 ? 72 : 60));
      for (let f = 18; f < 24; f++) want.push(periodOf(60));
      expect(t.slice(6, 24)).toEqual(want);
      // The release's fade plays on with its ornament, from its first step.
      expect(t.slice(24, 27)).toEqual([periodOf(60), periodOf(64), periodOf(67)]);
    });
  }
});

describe('the ornament a note naming a sound takes is its own', () => {
  it('a later cell\'s ornament taken by the note leaves the column\'s ornament as it was, for a note an instrument plays after it', () => {
    const make = (withOrnament) => {
      const cells = { 0: { note: 60, sound: { id: 'chordSound' }, ornament: 1 }, 6: { note: 62, sample: 0 }, 10: { note: 'off' } };
      if (withOrnament) cells[2] = { ornament: 1 };
      const s = cellsSong('ZX128', 'plain', 0, cells, [{ steps: [0, 7] }]);
      return play(s).frames.slice(6 * 3).map(asHeard);
    };
    expect(make(true)).toEqual(make(false));
  });
});
