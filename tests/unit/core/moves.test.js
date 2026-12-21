// SPDX-License-Identifier: GPL-3.0-or-later
// Moves (EDT-021, docs/design/pro-grid.md section 6, compact-player-spec.md
// 19.1 and 19.3): the Moves list and the four effects in the song model and
// the project file, the built-in vibrato curve, and how the sequencer plays
// a move on the note or on the buzz period, frame by frame. REQ: EDT-021,
// EXP-012.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { songWith } = require('../../helpers/compact-songs.js');

const App = load('src/core/sequencer.js');
load('src/core/project.js');
const core = App.core;

const tone = (f) => f[0] | (f[1] << 8);
const env = (f) => f[11] | (f[12] << 8);
// A song with the moves given, the cells on one pattern, at speed 1.
function songOf(cells, moves, o) {
  const opts = o || {};
  const song = songWith(core, {}, { rows: opts.rows || 32, speed: 1 });
  if (moves) song.moves = moves;
  for (const [ch, rows] of Object.entries(cells)) {
    const k = 'ABC'.indexOf(ch);
    for (const [r, cell] of Object.entries(rows)) App.core.positionCells(song.patterns[0])[k][Number(r)] = cell;
  }
  const check = core.validateSong(heldSong(song), { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return song;
}
const frames = (song) => core.sequenceSong(heldSong(song)).frames;
const move = (steps, loop) => (loop === 'hold' ? { name: 'm', steps, hold: true } : { name: 'm', steps, loop: loop || 0 });
const fx = (type, frames, n) => ({ type, frames, [type === 'move' || type === 'buzzMove' ? 'move' : 'depth']: n });
// The tone period of channel A with no move, frame by frame.
function plain(cells, o) { return frames(songOf(cells, null, o)).map(tone); }
// What a move of steps adds on each frame, `per` frames a step.
function curve(steps, loop, per, n) {
  const out = [];
  let pos = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    out.push(steps[pos]);
    count += 1;
    if (count >= per) {
      count = 0;
      if (pos < steps.length - 1) pos += 1;
      else if (loop !== 'hold') pos = loop;
    }
  }
  return out;
}

describe('the Moves list and the four effects in the song model (pro-grid.md 6)', () => {
  it('a song may hold a Moves list: each move 1 to 64 steps of offsets, with a loop step or a hold', () => {
    const song = songOf({ A: { 0: { note: 60, effects: [fx('move', 2, 1)] } } }, [move([0, 5, -5], 1), move([300, -32768, 32767], 'hold')]);
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    const bad = (moves) => core.moveErrors(moves).map((e) => e.at);
    expect(bad([move([], 0)])).toEqual(['[0].steps']);
    expect(bad([move(new Array(65).fill(0), 0)])).toEqual(['[0].steps']);
    expect(bad([move([1, 2], 2)])).toEqual(['[0].loop']);
    expect(bad([{ name: 'm', steps: [1], hold: true, loop: 0 }])).toEqual(['[0].loop']);
    expect(bad([move([32768], 0)])).toEqual(['[0].steps[0]']);
    expect(bad([{ name: 3, steps: [0], loop: 0 }])).toEqual(['[0].name']);
    expect(bad([{ name: 'm', steps: [0], loop: 0, keep: true }])).toEqual(['[0]']);
    expect(bad(new Array(256).fill(move([0], 0)))).toEqual(['']);
    expect(core.moveErrors('none')).toEqual([{ at: '', why: 'must be a list of moves' }]);
  });

  it('the four effects: frames per step 1 to 16; depth or move 0 to 255, 0 stopping; a move effect names a move of the list', () => {
    const ok = (effect, moves) => {
      const song = songOf({}, moves);
      song.patterns[0].channels['1A'][0] = { note: 60, sample: 0, effects: [effect] };
      return core.validateSong(heldSong(song)).ok;
    };
    for (const type of ['vibrato', 'buzzVibrato']) {
      expect(ok(fx(type, 1, 0))).toBe(true);
      expect(ok(fx(type, 16, 255))).toBe(true);
      expect(ok(fx(type, 0, 4))).toBe(false);
      expect(ok(fx(type, 17, 4))).toBe(false);
      expect(ok(fx(type, 2, 256))).toBe(false);
    }
    for (const type of ['move', 'buzzMove']) {
      expect(ok(fx(type, 3, 0))).toBe(true);
      expect(ok(fx(type, 3, 2), [move([1], 0), move([2], 0)])).toBe(true);
      expect(ok(fx(type, 3, 3), [move([1], 0), move([2], 0)])).toBe(false);
      expect(ok(fx(type, 3, 1))).toBe(false);
    }
    expect(core.cellErrors({ effects: [fx('move', 1, 2)] }, { moves: 1 }).length).toBe(1);
    expect(core.cellErrors({ effects: [fx('move', 1, 2)] }, {})).toEqual([]);
  });

  it('keeps its Moves list through the project file', () => {
    const song = songOf({ A: { 0: { note: 60, sample: 0, effects: [fx('buzzMove', 4, 2)] } } }, [move([1, 2], 0), move([-7, 0, 7], 'hold')]);
    const back = core.readProject(core.writeProject(song).text);
    expect(back.ok).toBe(true);
    expect(back.song.moves).toEqual(song.moves);
    expect(back.song.patterns[0].channels['1A'][0]).toEqual(song.patterns[0].channels['1A'][0]);
  });

  it('PT3 cannot hold any of the four (EXP-012)', () => {
    for (const effect of [fx('vibrato', 2, 8), fx('buzzVibrato', 2, 8), fx('move', 2, 1), fx('buzzMove', 2, 1), fx('move', 2, 0)]) {
      const song = songOf({ A: { 0: { note: 60, sample: 0, effects: [effect] } } }, [move([1, 2], 0)]);
      const c = core.pt3Compatibility(song);
      expect(c.compatible, effect.type).toBe(false);
      expect(c.issues.some((s) => /move|vibrato/i.test(s)), effect.type).toBe(true);
    }
    expect(core.pt3Compatibility(songOf({ A: { 0: { note: 60, sample: 0 } } }, [move([1], 0)])).compatible).toBe(true);
  });
});

describe('the vibrato curve (pro-grid.md 6: 16 steps up and down, depth in periods)', () => {
  it('rises to the depth on step 4, back through 0 on step 8, down to minus the depth on step 12, and loops on step 0', () => {
    for (const depth of [1, 2, 7, 16, 100, 255]) {
      const v = core.vibratoCurve(depth);
      expect(v.steps.length).toBe(16);
      expect(v.loop).toBe(0);
      expect(v.steps[0]).toBe(0);
      expect(v.steps[4]).toBe(depth);
      expect(v.steps[8]).toBe(0);
      expect(v.steps[12]).toBe(-depth);
      for (let i = 1; i < 8; i++) expect(v.steps[i + 8], depth + ' ' + i).toBe(-v.steps[i]);
      for (let i = 0; i <= 4; i++) expect(v.steps[8 - i]).toBe(v.steps[i]);
      for (let i = 0; i < 4; i++) expect(v.steps[i + 1] >= v.steps[i]).toBe(true);
      expect(core.moveErrors([Object.assign({ name: '' }, v)])).toEqual([]);
    }
  });
});

describe('how a move plays, frame by frame (compact-player-spec.md 19.3)', () => {
  it('a note move adds its step to the tone period, one step every x frames, looping to its loop step', () => {
    for (const per of [1, 2, 3, 7, 16]) {
      const steps = [10, 20, 30, -40];
      const got = frames(songOf({ A: { 0: { note: 60, effects: [fx('move', per, 1)] } } }, [move(steps, 1)], { rows: 48 })).map(tone);
      const base = plain({ A: { 0: { note: 60 } } }, { rows: 48 });
      const want = curve(steps, 1, per, 48).map((d, i) => base[i] + d);
      expect(got, 'per ' + per).toEqual(want);
    }
  });

  it('a move that holds stays on its last step', () => {
    const got = frames(songOf({ A: { 0: { note: 60, effects: [fx('move', 2, 1)] } } }, [move([5, -5, 9], 'hold')], { rows: 12 })).map(tone);
    const base = plain({ A: { 0: { note: 60 } } }, { rows: 12 });
    expect(got.map((p, i) => p - base[i])).toEqual([5, 5, -5, -5, 9, 9, 9, 9, 9, 9, 9, 9]);
  });

  it('vibrato is the curve on the note; 7.00 stops it from its row', () => {
    const got = frames(songOf({ A: { 0: { note: 60, effects: [fx('vibrato', 1, 40)] }, 20: { effects: [fx('vibrato', 3, 0)] } } }, null, { rows: 24 })).map(tone);
    const base = plain({ A: { 0: { note: 60 } } }, { rows: 24 });
    const v = core.vibratoCurve(40).steps;
    const want = curve(v, 0, 1, 20).concat([0, 0, 0, 0]);
    expect(got.map((p, i) => p - base[i])).toEqual(want);
  });

  it('a move on a target is replaced by the next move effect on that target, from its step 0; C.00 stops it', () => {
    const cells = { A: { 0: { note: 60, effects: [fx('move', 1, 1)] }, 3: { effects: [fx('vibrato', 1, 20)] }, 6: { effects: [fx('move', 2, 2)] }, 10: { effects: [fx('move', 1, 0)] } } };
    const got = frames(songOf(cells, [move([1, 2, 3, 4, 5, 6, 7], 0), move([100, 200], 0)], { rows: 14 })).map(tone);
    const base = plain({ A: { 0: { note: 60 } } }, { rows: 14 });
    const v = core.vibratoCurve(20).steps;
    expect(got.map((p, i) => p - base[i])).toEqual([1, 2, 3, v[0], v[1], v[2], 100, 100, 200, 200, 0, 0, 0, 0]);
  });

  it('new notes, sounds and a note off do not restart or stop it; it keeps stepping while the channel is silent', () => {
    const cells = { A: { 0: { note: 60, effects: [fx('move', 1, 1)] }, 2: { note: 64 }, 4: { note: 'off' }, 6: { note: 67, sample: 0 } } };
    const got = frames(songOf(cells, [move([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0)], { rows: 9 })).map(tone);
    const base = plain({ A: { 0: { note: 60 }, 2: { note: 64 }, 4: { note: 'off' }, 6: { note: 67, sample: 0 } } }, { rows: 9 });
    // Silent on rows 4 and 5: the tone period stays as last sent.
    expect(got.map((p, i) => p - base[i])).toEqual([1, 2, 3, 4, 4, 4, 7, 8, 9]);
  });

  it('a move on the note leaves the buzz period alone, and a buzz move the tone period', () => {
    const e = { shape: 8, period: 500 };
    const song = songOf({ A: { 0: { note: 60, envelope: e, effects: [fx('buzzMove', 1, 1)] } }, B: { 0: { note: 48, effects: [fx('move', 1, 2)] } } }, [move([3, -3], 0), move([50], 0)], { rows: 6 });
    const f = frames(song);
    expect(f.map(env)).toEqual([503, 497, 503, 497, 503, 497]);
    const base = frames(songOf({ A: { 0: { note: 60, envelope: e } }, B: { 0: { note: 48 } } }, null, { rows: 6 }));
    expect(f.map(tone)).toEqual(base.map(tone));
    expect(f.map((x) => x[2] | (x[3] << 8))).toEqual(base.map((x) => (x[2] | (x[3] << 8)) + 50));
  });

  it('a buzz move is added after the envelope slide and the sound\'s own buzz offsets', () => {
    const e = { shape: 10, period: 300 };
    const cells = { A: { 0: { note: 60, envelope: e, effects: [{ type: 'envelopeSlide', delay: 1, step: 2 }, fx('buzzVibrato', 2, 10)] } } };
    const got = frames(songOf(cells, null, { rows: 20 })).map(env);
    const base = frames(songOf({ A: { 0: { note: 60, envelope: e, effects: [{ type: 'envelopeSlide', delay: 1, step: 2 }] } } }, null, { rows: 20 })).map(env);
    expect(got.map((p, i) => p - base[i])).toEqual(curve(core.vibratoCurve(10).steps, 0, 2, 20));
  });

  it('a buzz move follows the note\'s buzz: an instrument whose buzz follows the note', () => {
    const song = songOf({}, [move([7, 0], 0)], { rows: 6 });
    song.samples.push({ name: 'bass', loop: 0, frames: [{ tone: true, noise: false, env: true, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }], envelope: { shape: 8, followsNote: true } });
    song.patterns[0].channels['1A'][0] = { note: 36, sample: 1, effects: [fx('buzzMove', 1, 1)] };
    song.patterns[0].channels['1A'][3] = { note: 40 };
    const f = frames(song);
    const bare = JSON.parse(JSON.stringify(song));
    delete bare.patterns[0].channels['1A'][0].effects;
    const b = frames(bare);
    expect(f.map((x, i) => env(x) - env(b[i]))).toEqual([7, 0, 7, 0, 7, 0]);
  });

  it('two channels with buzz moves: the last of A, B and C that has one wins', () => {
    const e = { shape: 8, period: 1000 };
    const moves = [move([100], 0), move([7], 0), move([-3], 0)];
    const ab = frames(songOf({ A: { 0: { note: 60, envelope: e, effects: [fx('buzzMove', 1, 1)] } }, B: { 0: { note: 50, effects: [fx('buzzMove', 1, 2)] } } }, moves, { rows: 4 }));
    expect(ab.map(env)).toEqual([1007, 1007, 1007, 1007]);
    const all = frames(songOf({ A: { 0: { note: 60, envelope: e, effects: [fx('buzzMove', 1, 1)] } }, B: { 0: { note: 50, effects: [fx('buzzMove', 1, 2)] }, 2: { effects: [fx('buzzMove', 1, 0)] } }, C: { 1: { effects: [fx('buzzMove', 1, 3)] } } }, moves, { rows: 4 }));
    expect(all.map(env)).toEqual([1007, 997, 997, 997]);
    const r = core.sequenceSong(songOf({ A: { 0: { note: 60, envelope: e, effects: [fx('buzzMove', 1, 1)] } }, B: { 0: { note: 50, effects: [fx('buzzMove', 1, 2)] }, 2: { effects: [fx('buzzMove', 1, 0)] } } }, moves, { rows: 4 }));
    expect(r.buzzMovesShared).toBe(2);
    expect(core.sequenceSong(songOf({ A: { 0: { note: 60 } } }, null, { rows: 4 })).buzzMovesShared).toBe(0);
  });

  it('the song\'s loop back to its loop position stops every move (moves reset there)', () => {
    const song = songOf({}, [move([4, 8], 0)], { rows: 4 });
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.patterns[0].channels['1A'][0] = { note: 60 };
    song.patterns[1].channels['1A'][1] = { effects: [fx('move', 1, 1)] };
    song.positions = [0, 1];
    song.loopPosition = 0;
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    const r = core.sequenceSong(heldSong(song));
    const base = r.frames[0];
    const d = r.frames.map((f) => tone(f) - tone(base));
    expect(d.slice(0, 8)).toEqual([0, 0, 0, 0, 0, 4, 8, 4]);
    expect(r.loop.carried).toBe(false);
    expect(r.frames.length).toBe(8);
    // Looping to the second position: the move starts there each time.
    song.loopPosition = 1;
    const again = core.sequenceSong(heldSong(song));
    expect(again.loop.carried).toBe(false);
  });
});
