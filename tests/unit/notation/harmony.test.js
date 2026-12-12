// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-004; roadmap M4.9. Board desktop-15-notation; help text AZ.
// Chord names over the score: the chord track's names where a block has
// one, never a guess there; for the bars of a block without one, a major
// or minor chord guessed from the bar's notes, marked as a guess, named by
// the chord reader and spelt by the key; nothing guessed with the setting
// off. Measured against the shipped songs' chord tracks.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/sound-library.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/sounds-model.js');
load('src/ui/start-model.js');
load('src/notation/drum-sound.js');
load('src/notation/draw-model.js');
load('src/notation/frets.js');
load('src/notation/tab.js');
load('src/notation/score.js');
const App = load('src/notation/harmony.js');
const { buildScore, chordSymbols, guessChord, barWeights } = App.notation;
const core = App.core;

// Twelve weights from { pitch class: rows }.
const w = (o) => { const a = new Array(12).fill(0); Object.keys(o).forEach((k) => { a[Number(k)] = o[k]; }); return a; };

// A song of blocks of `bars` bars of 4/4 at 4 rows a beat, each with the parts given.
function song(blocks, key) {
  const rows = (blocks[0].bars || 1) * 16;
  const s = core.createSong({ target: { machine: 'ZX128' }, rows, speed: 6 });
  s.timeSignature = { beats: 4, unit: 4 };
  s.rowsPerBeat = 4;
  if (key) s.key = key;
  s.patterns = blocks.map((b) => {
    const p = JSON.parse(JSON.stringify(s.patterns[0]));
    p.rows = (b.bars || 1) * 16;
    p.parts = Object.assign({ tune: [], chords: [], bass: [], drums: [] }, b.parts);
    if (b.chords) p.chords = b.chords;
    return p;
  });
  s.positions = blocks.map((b, i) => i);
  return s;
}
const symbols = (s, o) => chordSymbols(s, buildScore(s, {}), o);
const brief = (list) => list.map((c) => c.step + ':' + c.name + (c.guessed ? '?' : ''));
// A bar's chord held on the Chords.
const held = (bar, notes) => notes.map((n) => ({ row: bar * 16, length: 16, note: n }));

describe('the guess from a bar\'s notes (NOT-004, help text AZ)', () => {
  it('the major or minor chord whose three notes sound longest', () => {
    expect(guessChord(w({ 0: 8, 4: 8, 7: 8 }), null, { fifths: 0, mode: 'major' }, null)).toEqual({ root: 0, quality: 'major' });
    expect(guessChord(w({ 9: 8, 0: 8, 4: 8, 2: 2 }), null, { fifths: 0, mode: 'major' }, null)).toEqual({ root: 9, quality: 'minor' });
  });

  it('the bass tells apart chords that share two notes: C, E, G and A over a low A is A minor, over a low C is C', () => {
    const notes = w({ 0: 8, 4: 8, 7: 4, 9: 4 });
    expect(guessChord(notes, w({ 9: 16 }), { fifths: 0, mode: 'major' }, null)).toEqual({ root: 9, quality: 'minor' });
    expect(guessChord(notes, w({ 0: 16 }), { fifths: 0, mode: 'major' }, null)).toEqual({ root: 0, quality: 'major' });
  });

  it('no name for an empty bar, or for one whose best chord covers under half of what sounds', () => {
    expect(guessChord(w({}), null, { fifths: 0, mode: 'major' }, null)).toBe(null);
    // A chromatic run: each note one row, no three of them half the bar.
    expect(guessChord(w({ 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1 }), null, { fifths: 0, mode: 'major' }, null)).toBe(null);
  });

  it('a tie goes to the chord of the bar before, then to the chord inside the key', () => {
    // E and G alone: C major and E minor both cover them.
    const eg = w({ 4: 8, 7: 8 });
    expect(guessChord(eg, null, { fifths: 0, mode: 'major' }, { root: 4, quality: 'minor' })).toEqual({ root: 4, quality: 'minor' });
    expect(guessChord(eg, null, { fifths: 0, mode: 'major' }, { root: 0, quality: 'major' })).toEqual({ root: 0, quality: 'major' });
    // C and G alone in C: C major (in the key) before C minor.
    expect(guessChord(w({ 0: 8, 7: 8 }), null, { fifths: 0, mode: 'major' }, null)).toEqual({ root: 0, quality: 'major' });
  });

  it('the lowest note counts only from a bass-clef staff: a tune\'s own low note is not a bass', () => {
    const s = song([{ parts: { tune: [{ row: 0, length: 8, note: 69 }, { row: 8, length: 4, note: 72 }, { row: 12, length: 4, note: 76 }] } }]);
    const sc = buildScore(s, {});
    const b = barWeights(sc, 0);
    expect(b.weights[9]).toBe(8);
    expect(b.low.every((x) => x === 0)).toBe(true);
    const s2 = song([{ parts: { tune: [{ row: 0, length: 16, note: 72 }], bass: [{ row: 0, length: 16, note: 33 }] } }]);
    const b2 = barWeights(buildScore(s2, {}), 0);
    expect(b2.low[9]).toBe(16);
  });
});

describe('the chord names over the score (NOT-004, board desktop-15)', () => {
  it('a block with a chord track shows its chords, one a bar and two in a split bar, never a guess', () => {
    const s = song([{ bars: 2,
      parts: { chords: held(0, [60, 64, 67]).concat(held(1, [62, 65, 69])) },
      chords: [{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 5, quality: 'major' }, { bar: 1, half: 1, root: 7, quality: 'major' }] }]);
    expect(brief(symbols(s))).toEqual(['0:Am', '16:F', '24:G']);
    expect(symbols(s).every((c) => !c.guessed && c.measure === Math.floor(c.step / 16) && c.row === c.step % 16)).toBe(true);
  });

  it('a song without a chord track: each bar with notes guessed and marked; nothing with the setting off', () => {
    const s = song([{ bars: 3, parts: {
      chords: held(0, [57, 60, 64]).concat(held(1, [53, 57, 60])),
      bass: [{ row: 0, length: 16, note: 33 }, { row: 16, length: 16, note: 41 }]
    } }]);
    expect(brief(symbols(s))).toEqual(['0:Am?', '16:F?']);
    expect(symbols(s, { guess: false })).toEqual([]);
  });

  it('a song with a chord track in some blocks: those blocks keep theirs, the others are guessed', () => {
    const s = song([
      { parts: { chords: held(0, [60, 64, 67]) }, chords: [{ bar: 0, root: 0, quality: 'major' }] },
      { parts: { chords: held(0, [55, 59, 62]) } }
    ]);
    expect(brief(symbols(s))).toEqual(['0:C', '16:G?']);
  });

  it('names spelt by the key: B flat in F major, A sharp minor\'s home as written in F sharp major', () => {
    const s = song([{ parts: { chords: held(0, [58, 62, 65]) } }], { fifths: -1, mode: 'major' });
    expect(brief(symbols(s))).toEqual(['0:B♭?']);
    const s2 = song([{ parts: {}, chords: [{ bar: 0, root: 10, quality: 'minor' }] }], { fifths: 6, mode: 'major' });
    expect(brief(symbols(s2))).toEqual(['0:A♯m']);
  });
});

describe('the guess measured against the shipped songs\' chord tracks (NOT-004)', () => {
  it('every part heard: at least 288 of the 295 bars named as their chord track names them [M, 3 December 2026]', () => {
    let bars = 0, right = 0;
    [App.presets.songs.demo].concat(App.presets.songs.examples).forEach((def) => {
      const s = App.ui.startModel.buildSong(def);
      const truth = chordSymbols(s, buildScore(s, {}), { guess: false }).filter((c) => c.row === 0);
      s.patterns.forEach((p) => { p.chords = []; });
      const guessed = {};
      chordSymbols(s, buildScore(s, {}), {}).forEach((g) => { guessed[g.measure] = g; });
      expect(Object.values(guessed).every((g) => g.guessed), def.id).toBe(true);
      const seen = {};
      truth.forEach((c) => {
        if (seen[c.measure]) return;
        seen[c.measure] = true;
        bars++;
        if (guessed[c.measure] && guessed[c.measure].name === c.name) right++;
      });
    });
    expect(bars).toBe(295);
    expect(right).toBeGreaterThanOrEqual(288);
  });
});
