// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-021, VCH-010, EXP-012. Moves in blocks played from Simple parts:
// a part's note, or a part's sound, may carry a move (docs/design/
// pro-grid.md section 6: "Simple's sounds and starters may use moves"),
// and the whole-song planner plays it as the sequencer plays a move
// (compact-player-spec.md 19.3): one step every x frames, added to the
// tone period (note) or the envelope period (buzz), looping or holding.
// Here a move belongs to its note: it starts with the note and lasts as
// long as the note sounds. The song checks it; PT3 cannot hold it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
load('src/core/parts.js');
load('src/presets/part-sounds.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
const { plan } = App.allocator;
const core = App.core;

const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);
const envPeriod = (r) => r[11] | (r[12] << 8);
const ENV = 0x10;
const PLAIN = { volume: 'F' };
const SAW_BASS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } };

const one = (part, sound, notes, length) => {
  const parts = {};
  parts[part] = { sound, notes };
  return plan({ machine: 'ZX128', length: length || 40, parts }).frames;
};
// The step a move is on, `age` frames after its note started (19.3 point 3).
function stepAt(m, age) {
  const n = Math.floor(age / m.frames);
  if (n < m.steps.length) return m.steps[n];
  if (m.hold) return m.steps[m.steps.length - 1];
  return m.steps[m.loop + ((n - m.loop) % (m.steps.length - m.loop))];
}

describe('a move on a note, played by the planner', () => {
  const MOVE = { frames: 2, steps: [0, 5, -5, 9], loop: 1 };

  it('adds the move to the note\'s tone period frame by frame, looping to its loop step', () => {
    const plainF = one('tune', PLAIN, [{ note: 60, on: 0, off: 30 }]);
    const moved = one('tune', PLAIN, [{ note: 60, on: 0, off: 30, move: { note: MOVE } }]);
    for (let f = 0; f < 30; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(stepAt(MOVE, f));
    // Nothing else changes.
    for (let f = 0; f < 40; f++) for (const r of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) expect(moved[f][r]).toBe(plainF[f][r]);
  });

  it('a move that holds stays on its last step', () => {
    const m = { frames: 3, steps: [2, 4, 6], hold: true };
    const plainF = one('tune', PLAIN, [{ note: 62, on: 0, off: 30 }]);
    const moved = one('tune', PLAIN, [{ note: 62, on: 0, off: 30, move: { note: m } }]);
    for (let f = 0; f < 30; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(stepAt(m, f));
    expect(period(moved[29], 0) - period(plainF[29], 0)).toBe(6);
  });

  it('starts again with each note that carries it, and a note without one plays as written', () => {
    const notes = [{ note: 60, on: 0, off: 10, move: { note: MOVE } }, { note: 64, on: 10, off: 20 }, { note: 67, on: 20, off: 30, move: { note: MOVE } }];
    const plainF = one('tune', PLAIN, notes.map((n) => ({ note: n.note, on: n.on, off: n.off })));
    const moved = one('tune', PLAIN, notes);
    for (let f = 0; f < 10; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(stepAt(MOVE, f));
    for (let f = 10; f < 20; f++) expect(period(moved[f], 0)).toBe(period(plainF[f], 0));
    for (let f = 20; f < 30; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(stepAt(MOVE, f - 20));
  });

  it('the vibrato of a depth is the built-in curve of 16 steps (core.vibratoCurve)', () => {
    const v = { frames: 1, depth: 8 };
    const curve = core.vibratoCurve(8);
    const plainF = one('tune', PLAIN, [{ note: 57, on: 0, off: 36 }]);
    const moved = one('tune', PLAIN, [{ note: 57, on: 0, off: 36, move: { note: v } }]);
    for (let f = 0; f < 36; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(curve.steps[f % 16]);
  });

  it('a buzz move is added to the envelope period while the buzz plays', () => {
    const m = { frames: 1, steps: [0, 3, 6, 3], loop: 0 };
    const plainF = one('bass', SAW_BASS, [{ note: 36, on: 0, off: 20 }]);
    const moved = one('bass', SAW_BASS, [{ note: 36, on: 0, off: 20, move: { buzz: m } }]);
    let buzz = 0;
    for (let f = 0; f < 20; f++) {
      if (!(moved[f][10] & ENV)) continue;
      buzz++;
      expect(envPeriod(moved[f]) - envPeriod(plainF[f])).toBe(stepAt(m, f));
      expect(period(moved[f], 2)).toBe(period(plainF[f], 2));
    }
    expect(buzz).toBe(20);
  });

  it('a sound may carry a move: every note of the part plays it, and a note\'s own on that target replaces it', () => {
    const own = { frames: 1, steps: [0, -4], loop: 0 };
    const sound = { volume: 'F', move: { note: MOVE } };
    expect(core.soundErrors(sound)).toEqual([]);
    const notes = [{ note: 60, on: 0, off: 12 }, { note: 64, on: 12, off: 24, move: { note: own } }];
    const plainF = one('tune', PLAIN, notes.map((n) => ({ note: n.note, on: n.on, off: n.off })));
    const moved = one('tune', sound, notes);
    for (let f = 0; f < 12; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(stepAt(MOVE, f));
    for (let f = 12; f < 24; f++) expect(period(moved[f], 0) - period(plainF[f], 0)).toBe(stepAt(own, f - 12));
  });

  it('a move on a chord of the Chords part plays on the chord', () => {
    const plainF = plan({ machine: 'ZX128', length: 30, parts: { chords: { sound: PLAIN, chords: [{ notes: [60], on: 0, off: 30 }] } } }).frames;
    const moved = plan({ machine: 'ZX128', length: 30, parts: { chords: { sound: PLAIN, chords: [{ notes: [60], on: 0, off: 30, move: { note: MOVE } }] } } }).frames;
    for (let f = 0; f < 30; f++) expect(period(moved[f], 1) - period(plainF[f], 1)).toBe(stepAt(MOVE, f));
  });

  it('counts from the note\'s written start: a chord started again after a drum takes its turn does not start its move again', () => {
    const m = { frames: 1, steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29], hold: true };
    const kit = { snare: { role: 'snare', frames: [{ level: 15, hz: 200, noise: 5 }, { level: 12, hz: null, noise: 5 }, { level: 9, hz: null, noise: 5 }] } };
    const parts = (move) => ({
      chords: { sound: PLAIN, chords: [Object.assign({ notes: [60], on: 0, off: 30 }, move ? { move: { note: m } } : {})] },
      drums: { kit, hits: [{ drum: 'snare', on: 10 }] }
    });
    const plainF = plan({ machine: 'ZX128', length: 30, parts: parts(false) }).frames;
    const moved = plan({ machine: 'ZX128', length: 30, parts: parts(true) }).frames;
    // The chord has the channel again after the drum's first frames.
    const back = [];
    for (let f = 11; f < 30; f++) if ((moved[f][7] & 2) === 0 && (moved[f][7] & 16) !== 0) back.push(f);
    expect(back.length).toBeGreaterThan(10);
    for (const f of back) expect(period(moved[f], 1) - period(plainF[f], 1)).toBe(stepAt(m, f));
  });

  it('refuses a move that is not well formed', () => {
    const bad = (move) => () => one('tune', PLAIN, [{ note: 60, on: 0, off: 10, move }]);
    expect(bad({ note: { frames: 0, steps: [1], loop: 0 } })).toThrow(/move/);
    expect(bad({ note: { frames: 1, steps: [], loop: 0 } })).toThrow(/move/);
    expect(bad({ pitch: { frames: 1, depth: 4 } })).toThrow(/move/);
    expect(() => one('tune', { volume: 'F', move: { note: { frames: 17, depth: 4 } } }, [{ note: 60, on: 0, off: 10 }])).toThrow(/move/);
  });
});

describe('a Simple part note with a move: the song checks it and the block plays it', () => {
  function songWith(note, partSounds) {
    const s = core.createSong({ rows: 16 });
    s.speed = 3;
    s.patterns[0].parts = { tune: [Object.assign({ row: 0, length: 8, note: 72 }, note)] };
    if (partSounds) s.partSounds = partSounds;
    return s;
  }

  it('core.ownMoveErrors: the two shapes of a move, and what is refused', () => {
    expect(core.ownMoveErrors({ note: { frames: 1, depth: 6 } })).toEqual([]);
    expect(core.ownMoveErrors({ buzz: { frames: 16, steps: [1, -1], loop: 0 } })).toEqual([]);
    expect(core.ownMoveErrors({ note: { frames: 2, steps: [1, 2, 3], hold: true }, buzz: { frames: 1, depth: 255 } })).toEqual([]);
    expect(core.ownMoveErrors({}).length).toBeGreaterThan(0);
    expect(core.ownMoveErrors({ note: { frames: 1, depth: 0 } }).length).toBeGreaterThan(0);
    expect(core.ownMoveErrors({ note: { frames: 1, depth: 4, steps: [1], loop: 0 } }).length).toBeGreaterThan(0);
    expect(core.ownMoveErrors({ note: { frames: 1, steps: [1], loop: 1 } }).length).toBeGreaterThan(0);
    expect(core.ownMoveErrors({ note: { frames: 1, steps: [40000], loop: 0 } }).length).toBeGreaterThan(0);
    expect(core.ownMoveErrors({ other: { frames: 1, depth: 2 } }).length).toBeGreaterThan(0);
  });

  it('validateSong takes a move on a part note and on a chosen sound, and refuses a broken one', () => {
    expect(core.validateSong(songWith({ move: { note: { frames: 2, depth: 6 } } })).ok).toBe(true);
    const sound = { id: 'x', name: 'X', sound: { volume: 'F', move: { note: { frames: 1, steps: [0, 2], loop: 0 } } } };
    expect(core.validateSong(songWith({}, { tune: sound })).ok).toBe(true);
    expect(core.validateSong(songWith({ move: { note: { frames: 2 } } })).ok).toBe(false);
    expect(core.validateSong(songWith({}, { tune: { id: 'x', name: 'X', sound: { volume: 'F', move: 3 } } })).ok).toBe(false);
  });

  it('the block\'s plan carries the note\'s move, and the song plays it', () => {
    const m = { frames: 1, steps: [0, 7, -7], loop: 0 };
    const withMove = songWith({ move: { note: m } });
    const without = songWith({});
    expect(core.blockPlan(withMove, 0, 3).parts.tune.notes[0].move).toEqual({ note: m });
    const a = core.sequenceSong(withMove).frames;
    const b = core.sequenceSong(without).frames;
    for (let f = 0; f < 24; f++) expect(period(a[f], 0) - period(b[f], 0)).toBe(stepAt(m, f));
  });

  it('a chord carries the move of its notes; an Echo copy carries its note\'s', () => {
    const m = { frames: 1, steps: [0, 2], loop: 0 };
    const s = core.createSong({ rows: 16 });
    s.speed = 3;
    s.patterns[0].parts = {
      chords: [{ row: 0, length: 4, note: 60 }, { row: 0, length: 4, note: 64, move: { note: m } }],
      tune: [{ row: 4, length: 4, note: 72, moves: { echo: true }, move: { note: m } }]
    };
    const input = core.blockPlan(s, 0, 3);
    expect(input.parts.chords.chords[0].move).toEqual({ note: m });
    expect(input.parts.echo.notes[0].move).toEqual({ note: m });
  });

  it('the project file keeps a part note\'s move and a sound\'s', () => {
    load('src/core/project.js');
    const s = songWith({ move: { note: { frames: 2, depth: 6 }, buzz: { frames: 1, steps: [0, 1], hold: true } } },
      { tune: { id: 'x', name: 'X', sound: { volume: 'F', move: { note: { frames: 3, steps: [1, -1], loop: 0 } } } } });
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const r = core.readProject(w.text);
    expect(r.ok).toBe(true);
    expect(r.song.patterns[0].parts.tune[0].move).toEqual(s.patterns[0].parts.tune[0].move);
    expect(core.partSoundsOf(r.song).tune.sound.move).toEqual(s.partSounds.tune.sound.move);
  });

  it('core.partsUseMoves finds a move on a part note or a chosen sound; PT3 fits such a song from its frames, as any other (D0k, 8 December 2026)', () => {
    expect(core.partsUseMoves(songWith({}))).toBe(false);
    const s = songWith({ move: { note: { frames: 2, depth: 6 } } });
    expect(core.partsUseMoves(s)).toBe(true);
    expect(core.partsUseMoves(songWith({}, { tune: { id: 'x', name: 'X', sound: { volume: 'F', move: { buzz: { frames: 1, depth: 3 } } } } }))).toBe(true);
    // The song's own cells cannot carry a move: it goes to the frame fitter.
    expect(core.pt3Compatibility(s).compatible).toBe(false);
    // Before, refused as "PT3 cannot hold moves"; now written where its
    // frames fit PT3 exactly, as this one does.
    const r = App.formats.exportPT3Any(s);
    expect(r.ok).toBe(true);
    const back = App.formats.importPT3(r.bytes);
    expect(back.ok).toBe(true);
    const want = core.sequenceSong(core.withInstrumentEnvelopes(s)).chips[0];
    const got = core.sequenceSong(back.song).frames;
    expect(App.formats.comparePT3Frames(want, got, r.tuning ? r.tuning.largestCents : 0).exact).toBe(want.length);
    // Simple's own movements (Vibrato, Slide in, Fade out) are not moves: PT3 is as before.
    expect(core.partsUseMoves(songWith({ moves: { vibrato: true } }))).toBe(false);
  });
});

describe('the Simple test song with moves (tests/helpers/simple-songs.js) plays them', () => {
  it('its frames differ from the same song without its moves, on the tone, the buzz and the chord', () => {
    load('src/presets/sound-library.js');
    const simple = require('../../helpers/simple-songs.js');
    const name = 'moves on the note and the buzz, and a sound with its own move';
    const withMoves = simple.simpleSong(App, simple.SONGS[name]);
    const opts = Object.assign({}, simple.SONGS[name], { blocks: [{}], soundMoves: {} });
    const without = simple.simpleSong(App, opts);
    const a = core.sequenceSong(withMoves).frames;
    const b = core.sequenceSong(without).frames;
    const differs = (regs) => a.some((f, i) => regs.some((r) => f[r] !== b[i][r]));
    expect(differs([0, 1])).toBe(true);
    expect(differs([11, 12])).toBe(true);
    expect(differs([2, 3])).toBe(true);
  });
});
