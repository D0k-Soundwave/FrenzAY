// SPDX-License-Identifier: GPL-3.0-or-later
// The measure that judges a whole-song copy against the notes known to be in
// the recording (scripts/score-notes.js): a measuring tool only, nothing of
// it is shipped. Proves on hand-made cases that a perfect copy scores 1, one
// wrong note out of four scores what it should, an onset 60 ms late or a
// note an octave off is not a match, a note held too short fails only the
// offset figure, one estimated note never matches two known ones, chords
// are named per beat by root and quality, tempo and key are judged by the
// usual rules, a steady drift in tempo is taken out before notes are
// matched, the tune and bass are told from the known notes, and a copied
// song's blocks read back as timed notes.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const S = require('../../../scripts/score-notes.js');

const n = (on, off, pitch) => ({ on, off, pitch });
const scale = [n(0, 0.5, 60), n(0.5, 1, 62), n(1, 1.5, 64), n(1.5, 2, 65)];

describe('note scores', () => {
  it('a perfect copy scores 1 on every figure', () => {
    const s = S.noteScores(scale, scale.map((x) => ({ ...x })));
    expect(s.p).toBe(1);
    expect(s.r).toBe(1);
    expect(s.f).toBe(1);
    expect(s.fOff).toBe(1);
    expect(s.fChroma).toBe(1);
  });
  it('one wrong note out of four scores 0.75', () => {
    const est = scale.map((x) => ({ ...x }));
    est[2].pitch = 63;
    const s = S.noteScores(scale, est);
    expect(s.p).toBe(0.75);
    expect(s.r).toBe(0.75);
    expect(s.f).toBe(0.75);
  });
  it('a missing note lowers recall only; an extra note lowers precision only', () => {
    const missing = S.noteScores(scale, scale.slice(0, 3));
    expect(missing.p).toBe(1);
    expect(missing.r).toBe(0.75);
    expect(Math.abs(missing.f - 6 / 7) < 1e-9).toBe(true);
    const extra = S.noteScores(scale, scale.concat([n(2, 2.5, 67)]));
    expect(extra.p).toBe(0.8);
    expect(extra.r).toBe(1);
  });
  it('an onset 40 ms late matches; 60 ms late does not', () => {
    expect(S.noteScores([n(1, 2, 60)], [n(1.04, 2, 60)]).f).toBe(1);
    expect(S.noteScores([n(1, 2, 60)], [n(1.06, 2, 60)]).f).toBe(0);
  });
  it('an octave off is wrong by pitch, right by note name', () => {
    const s = S.noteScores([n(0, 1, 60)], [n(0, 1, 72)]);
    expect(s.f).toBe(0);
    expect(s.fChroma).toBe(1);
  });
  it('a note held far too short fails the offset figure only', () => {
    const s = S.noteScores([n(0, 1, 60)], [n(0, 0.5, 60)]);
    expect(s.f).toBe(1);
    expect(s.fOff).toBe(0);
    // Within 20% of the length is right.
    expect(S.noteScores([n(0, 1, 60)], [n(0, 0.85, 60)]).fOff).toBe(1);
  });
  it('one estimated note matches one known note at most', () => {
    const s = S.noteScores([n(0, 1, 60), n(0.02, 1, 60)], [n(0.01, 1, 60)]);
    expect(s.p).toBe(1);
    expect(s.r).toBe(0.5);
  });
  it('matching finds the most pairs, not the first that fit', () => {
    // Greedy pairing of est 0.03 with ref 0 would leave ref 0.07 alone.
    const ref = [n(0, 1, 60), n(0.07, 1, 60)];
    const est = [n(0.03, 1, 60), n(-0.04, 1, 60)];
    expect(S.noteScores(ref, est).r).toBe(1);
  });
  it('nothing known and nothing found scores 1; something missed scores 0', () => {
    expect(S.noteScores([], []).f).toBe(1);
    expect(S.noteScores(scale, []).f).toBe(0);
    expect(S.noteScores([], scale).f).toBe(0);
  });
});

describe('chords', () => {
  it('names a triad by root and quality whatever its spread', () => {
    expect(S.chordOf([n(0, 1, 48), n(0, 1, 64), n(0, 1, 67), n(0, 1, 72)], 0, 1)).toBe('C:maj');
    expect(S.chordOf([n(0, 1, 57), n(0, 1, 60), n(0, 1, 64)], 0, 1)).toBe('A:min');
    expect(S.chordOf([n(0, 1, 55), n(0, 1, 59), n(0, 1, 62), n(0, 1, 65)], 0, 1)).toBe('G:maj');
    expect(S.chordOf([], 0, 1)).toBe('N');
  });
  it('scores the share of beats named the same', () => {
    const ref = [n(0, 2, 60), n(0, 2, 64), n(0, 2, 67), n(2, 4, 57), n(2, 4, 60), n(2, 4, 64)];
    const est = [n(0, 4, 60), n(0, 4, 64), n(0, 4, 67)];
    const s = S.chordScore(ref, est, [0, 1, 2, 3, 4]);
    expect(s.share).toBe(0.5);
    expect(s.beats).toBe(4);
  });
});

describe('tempo and key', () => {
  it('a tempo within 4% is right; double or half is the octave error', () => {
    expect(S.tempoScore(120, 123).ok).toBe(true);
    expect(S.tempoScore(120, 126).ok).toBe(false);
    expect(S.tempoScore(120, 240).octave).toBe(true);
    expect(S.tempoScore(120, 60).octave).toBe(true);
  });
  it('scores the key by the MIREX weights', () => {
    expect(S.keyScore({ tonic: 0, mode: 'major' }, { tonic: 0, mode: 'major' })).toBe(1);
    expect(S.keyScore({ tonic: 0, mode: 'major' }, { tonic: 7, mode: 'major' })).toBe(0.5);
    expect(S.keyScore({ tonic: 0, mode: 'major' }, { tonic: 9, mode: 'minor' })).toBe(0.3);
    expect(S.keyScore({ tonic: 0, mode: 'major' }, { tonic: 0, mode: 'minor' })).toBe(0.2);
    expect(S.keyScore({ tonic: 0, mode: 'major' }, { tonic: 2, mode: 'major' })).toBe(0);
  });
});

describe('alignment', () => {
  it('a copy played 3% slow and 0.3 s late is lined up before matching', () => {
    const ref = [];
    for (let i = 0; i < 64; i++) ref.push(n(i * 0.25, i * 0.25 + 0.2, 60 + (i * 5) % 12));
    const est = ref.map((x) => n(0.3 + x.on * 1.03, 0.3 + x.off * 1.03, x.pitch));
    expect(S.noteScores(ref, est).f < 0.5).toBe(true);
    const lined = S.align(ref, est);
    expect(S.noteScores(ref, lined.notes).f).toBe(1);
    expect(Math.abs(lined.scale - 1 / 1.03) < 0.005).toBe(true);
  });
  it('follows a tempo that changes through the piece', () => {
    const ref = [];
    let t = 0;
    for (let i = 0; i < 96; i++) { ref.push(n(t, t + 0.2, 60 + (i * 7) % 12)); t += i < 48 ? 0.25 : 0.3; }
    const est = ref.map((x) => n(x.on * 0.97 + 0.1, x.off * 0.97 + 0.1, x.pitch));
    // The second half drifts 40 ms more against a straight line through all.
    est.forEach((x, i) => { if (i >= 48) { x.on += 0.04 * (i - 48) / 48; x.off += 0.04 * (i - 48) / 48; } });
    expect(S.noteScores(ref, S.align(ref, est).notes).f > 0.95).toBe(true);
  });
  it('one map lines up every part alike', () => {
    const ref = [n(1, 2, 60), n(2, 3, 62), n(3, 4, 64), n(4, 5, 65)];
    const est = ref.map((x) => n(x.on + 0.2, x.off + 0.2, x.pitch));
    const lined = S.align(ref, est);
    const other = S.warp([n(2.2, 2.7, 40)], lined.map);
    expect(Math.abs(other[0].on - 2) < 0.01).toBe(true);
  });
});

describe('the parts of the known notes', () => {
  it('the tune is the top line, held until the next top note', () => {
    const notes = [n(0, 1, 48), n(0, 1, 64), n(0, 1, 72), n(0.5, 1, 74), n(1, 2, 60)];
    const top = S.topLine(notes);
    expect(top.map((x) => x.pitch)).toEqual([72, 74, 60]);
    expect(top[0].off).toBe(0.5);
  });
  it('the bass is the bottom line under C4', () => {
    const notes = [n(0, 1, 40), n(0, 1, 64), n(1, 2, 43), n(1, 2, 45), n(2, 3, 67)];
    expect(S.bottomLine(notes).map((x) => x.pitch)).toEqual([40, 43]);
  });
});

describe('a copied song read back as timed notes', () => {
  it('reads each part by block, row and length on the grid', () => {
    const song = {
      positions: [0, 1],
      patterns: [
        { rows: 64, parts: { tune: [{ row: 0, length: 4, note: 72 }], bass: [], chords: [], drums: [{ row: 4, drum: 'kick' }] } },
        { rows: 64, parts: { tune: [{ row: 2, length: 2, note: 74 }], bass: [{ row: 0, length: 8, note: 36 }], chords: [], drums: [] } }
      ]
    };
    const got = S.songNotes(song, { origin: 0.5, step: 0.125 });
    expect(got.tune).toEqual([n(0.5, 1, 72), n(0.5 + 66 * 0.125, 0.5 + 68 * 0.125, 74)]);
    expect(got.bass).toEqual([n(8.5, 9.5, 36)]);
    expect(got.drums).toEqual([{ on: 1, drum: 'kick' }]);
  });
  it('undoes range fitting by the report\'s octaves', () => {
    const song = { positions: [0], patterns: [{ rows: 64, parts: { tune: [{ row: 0, length: 1, note: 84 }], bass: [], chords: [], drums: [] } }] };
    const report = { approximated: [{ id: 'range-up', values: { part: 'tune', n: 1 } }] };
    expect(S.songNotes(song, { origin: 0, step: 0.1 }, report).tune[0].pitch).toBe(72);
  });
});

describe('drums', () => {
  it('scores kick, snare and hi-hat each on its own', () => {
    const ref = [{ on: 0, drum: 'kick' }, { on: 0.5, drum: 'snare' }, { on: 0.25, drum: 'hat' }, { on: 0.75, drum: 'hat' }];
    const est = [{ on: 0.01, drum: 'kick' }, { on: 0.5, drum: 'kick' }, { on: 0.26, drum: 'hat' }];
    const s = S.drumScores(ref, est);
    expect(s.kick.r).toBe(1);
    expect(s.kick.p).toBe(0.5);
    expect(s.snare.f).toBe(0);
    expect(s.hat.r).toBe(0.5);
  });
});
