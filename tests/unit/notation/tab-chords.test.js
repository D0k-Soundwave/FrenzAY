// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-013; roadmap M4.19. Spec: docs/design/tab-song-building.md
// sections 3 and 4. Chords in a tab part apart from the page: a chord's
// strings and frets, its name, the ornament a chord shape makes and its
// reuse, the count of chord shapes against the limit, a chord written to
// a channel as Strum or Power chord without changing what the next note
// plays, and the part's chords switched between the two.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/notation/frets.js');
load('src/notation/tab.js');
const App = load('src/notation/tab-chords.js');
const n = App.notation;

const guitar = { instrument: 'guitar', tuning: 'guitar', strings: [64, 59, 55, 50, 45, 40], names: ['e', 'B', 'G', 'D', 'A', 'E'], capo: 0, pins: {} };
const AM = [45, 52, 57, 60, 64];          // x02210
// The most ornaments a song holds (FMT-039), and an ornament that is not a chord's shape to fill a song with.
const FULL = App.core.SONG_LIMITS.ornaments;
const filler = (s) => { const k = s.ornaments.length, a = 5 + (k % 20), b = a + 2 + Math.floor(k / 20); return { name: 'x', loop: 0, steps: [0, 0, a, a, b, b] }; };
const ev = (row, rows, midi) => ({ kind: 'note', row, rows, notes: [{ midi }] });
const staff = (id, events) => ({ id, kind: 'pitched', clef: 'treble', measures: [{ voices: [{ events }] }] });

// A song of one 16-row block: channel A with notes on rows 0, 4, 8 and 12.
function song(more) {
  const cells = [];
  for (let r = 0; r < 16; r++) cells.push(null);
  [57, 52, 55, 57].forEach((note, i) => { cells[i * 4] = { note, sample: 1 }; });
  const s = {
    samples: [{ name: '', loop: 0, frames: [{ tone: true, volume: 15 }] }, { name: 'Lead', loop: 0, frames: [{ tone: true, volume: 15 }] }],
    ornaments: [{ name: '', loop: 0, steps: [0] }],
    positions: [0],
    patterns: [{ rows: 16, channels: App.core.songChips.cellsFrom([cells, [], []]) }]
  };
  return Object.assign(s, more || {});
}
const cellsA = (s) => s.patterns[0].channels['1A'];

describe('a chord\'s strings and frets (NOT-013)', () => {
  it('each note on a string of its own, lower notes on lower strings, the hand kept as still as it can be', () => {
    expect(n.chordFrets(AM, guitar, 0).map((p) => [p.midi, p.string, p.fret])).toEqual([[45, 5, 0], [52, 4, 2], [57, 3, 2], [60, 2, 1], [64, 1, 0]]);
    // With the hand at the 5th fret, the chord an octave up is played up the neck.
    expect(n.chordFrets([57, 64, 69, 72, 76], guitar, 5).map((p) => [p.string, p.fret])).toEqual([[5, 12], [4, 14], [3, 14], [2, 13], [1, 12]]);
  });

  it('strings chosen by hand are kept when they reach the notes; a note no string is left for is not placed', () => {
    expect(n.chordFrets([45, 52], guitar, 0, [6, 5]).map((p) => [p.string, p.fret])).toEqual([[6, 5], [5, 7]]);
    expect(n.chordFrets([45, 52], guitar, 0, [1, 2]).map((p) => [p.string, p.fret])).toEqual([[5, 0], [4, 2]]);
    const crowd = n.chordFrets([40, 45, 50, 55, 59, 64, 69], guitar, 0);
    expect(crowd.filter((p) => p.string === null).length).toBe(1);
    expect(new Set(crowd.filter((p) => p.string !== null).map((p) => p.string)).size).toBe(6);
  });

  it('a chord\'s name when the app knows it: major, minor, seventh, power and the rest; null when not', () => {
    expect(n.chordName(AM)).toBe('Am');
    expect(n.chordName([48, 52, 55, 60, 64])).toBe('C');
    expect(n.chordName([43, 47, 50, 53])).toBe('G7');
    expect(n.chordName([40, 47])).toBe('E5');
    expect(n.chordName([50, 57, 62, 66])).toBe('D');
    expect(n.chordName([52, 59, 62, 67])).toBe('Em7');
    expect(n.chordName([48, 52, 55, 59])).toBe('Cmaj7');
    expect(n.chordName([60, 61])).toBe(null);
  });

  it('the tab of a channel staff shows its chords: a fret on each string, the name, the lead the highest note', () => {
    const st = staff('A', [ev(0, 4, 45), ev(4, 4, 57)]);
    const out = n.tabFrets(st, guitar, 16, { 0: [0, 7, 12, 15, 19] });
    expect(out[0].chord.map((p) => [p.midi, p.string, p.fret])).toEqual([[45, 5, 0], [52, 4, 2], [57, 3, 2], [60, 2, 1], [64, 1, 0]]);
    expect([out[0].name, out[0].midi, out[0].string, out[0].fret]).toEqual(['Am', 64, 1, 0]);
    expect(out[1].chord).toBe(null);
    // A pin for a chord is its strings, lowest note first.
    const pinned = n.tabFrets(st, Object.assign({}, guitar, { pins: { 0: [6, 5, 4, 3, 2] } }), 16, { 0: [0, 7, 12, 15, 19] });
    expect(pinned[0].chord.map((p) => [p.string, p.fret])).toEqual([[6, 5], [5, 7], [4, 7], [3, 5], [2, 5]]);
  });
});

describe('chord shapes as ornaments (NOT-013)', () => {
  it('a strum is the chord\'s notes low to high, each held for the strum\'s frames, over and over; a power chord root and fifth, one frame each', () => {
    expect(n.STRUM_FRAMES).toBe(2);
    expect(n.POWER_SHAPE).toEqual([0, 7]);
    expect(n.strumSteps([0, 7, 12], 2)).toEqual([0, 0, 7, 7, 12, 12]);
    expect(n.chordShape({ name: '', loop: 0, steps: [0, 0, 7, 7, 12, 12] })).toEqual({ offsets: [0, 7, 12], frames: 2 });
    expect(n.chordShape({ name: 'Minor 7th', loop: 0, steps: [0, 3, 7, 10] })).toEqual({ offsets: [0, 3, 7, 10], frames: 1 });
    expect(n.chordShape({ name: '', loop: 0, steps: [0, 1, 2, 3] })).toBe(null);       // a slide, not a chord
    expect(n.chordShape({ name: '', loop: 2, steps: [0, 4, 7] })).toBe(null);
    expect(n.chordShape({ name: '', loop: 0, steps: [0] })).toBe(null);
  });

  // The song's own limit (FMT-039: 255 ornaments, the empty one included; core.SONG_LIMITS), not PT3's 16.
  it('the same shape gives the same ornament; a new shape a new one; a shape past the song\'s 255 ornaments is refused, not dropped, and the song is unchanged', () => {
    const s = song();
    const a = n.chordOrnament(s, [0, 7, 12, 15, 19], 2);
    expect(a).toBe(1);
    expect(s.ornaments[1]).toEqual({ name: '0 7 12 15 19', loop: 0, steps: [0, 0, 7, 7, 12, 12, 15, 15, 19, 19] });
    expect(n.chordOrnament(s, [0, 7, 12, 15, 19], 2)).toBe(1);
    expect(n.chordOrnament(s, [0, 4, 7], 2)).toBe(2);
    expect(FULL).toBe(255);
    for (let i = 3; i < FULL; i++) expect(n.chordOrnament(s, [0, 2 + (i % 40), 50 + Math.floor(i / 40)], 2)).toBe(i);
    const before = JSON.stringify(s);
    expect(n.chordOrnament(s, [0, 5, 7], 2)).toBe(null);
    expect(JSON.stringify(s)).toBe(before);
    expect(n.chordOrnament(s, [0, 4, 7], 2)).toBe(2);
  });

  it('counts the chord shapes against the limit: 254 less the ornaments that are not chords', () => {
    const s = song();
    expect(n.CHORD_SHAPES_MAX).toBe(FULL - 1);
    expect(n.chordShapes(s)).toEqual({ used: 0, max: 254, full: false });
    n.chordOrnament(s, [0, 7, 12], 2);
    s.ornaments.push({ name: 'slide', loop: 0, steps: [0, 1, 2] });
    expect(n.chordShapes(s)).toEqual({ used: 1, max: 253, full: false });
    while (s.ornaments.length < 16) s.ornaments.push(filler(s));
    expect(n.chordShapes(s).full).toBe(false);
    while (s.ornaments.length < FULL) s.ornaments.push(filler(s));
    expect(n.chordShapes(s).full).toBe(true);
  });
});

describe('a chord written to a channel (NOT-013)', () => {
  it('Strum: the lowest note with the shape\'s ornament; the next note keeps playing what it played', () => {
    const s = song();
    expect(n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'strum')).toEqual({ done: true, full: false });
    expect(cellsA(s)[0]).toEqual({ note: 45, sample: 1, ornament: 1 });
    expect(cellsA(s)[4]).toEqual({ note: 52, sample: 1, ornament: 0 });
    expect(n.tabChords(s, 0)).toEqual({ 0: [0, 7, 12, 15, 19] });
    // The same shape at another note reuses the ornament.
    n.writeTabChord(s, { position: 0, row: 8 }, 0, [43, 50, 55, 58, 62], 'strum');
    expect(cellsA(s)[8].ornament).toBe(1);
    expect(cellsA(s)[12].ornament).toBe(0);
    expect(s.ornaments.length).toBe(2);
  });

  it('back to one note: the chord\'s ornament goes; a note\'s own ornament that is not a chord is kept', () => {
    const s = song();
    n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'strum');
    expect(n.writeTabChord(s, { position: 0, row: 0 }, 0, [47], 'strum').done).toBe(true);
    expect(cellsA(s)[0]).toEqual({ note: 47, sample: 1 });
    expect(n.tabChords(s, 0)).toEqual({});
    // The shape no note uses any more goes from the song.
    expect(s.ornaments.length).toBe(1);
    s.ornaments.push({ name: 'slide', loop: 0, steps: [0, 1, 2] });
    const slide = s.ornaments.length - 1;
    cellsA(s)[4].ornament = slide;
    n.writeTabChord(s, { position: 0, row: 4 }, 0, [50], 'strum');
    expect(cellsA(s)[4]).toEqual({ note: 50, sample: 1, ornament: slide });
  });

  it('Power chord: root and fifth, one shape for every chord of the part', () => {
    const s = song();
    n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'power');
    n.writeTabChord(s, { position: 0, row: 8 }, 0, [43, 50, 55, 59], 'power');
    expect([cellsA(s)[0].ornament, cellsA(s)[8].ornament]).toEqual([1, 1]);
    expect(s.ornaments[1].steps).toEqual([0, 7]);
    expect(n.tabChords(s, 0)).toEqual({ 0: [0, 7], 8: [0, 7] });
  });

  it('when the shapes are all used a new one is refused and the song is unchanged', () => {
    const s = song();
    while (s.ornaments.length < FULL) s.ornaments.push(filler(s));
    const before = JSON.stringify(s);
    expect(n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'strum')).toEqual({ done: false, full: true });
    expect(JSON.stringify(s)).toBe(before);
  });

  it('switching the part\'s chords: Strum to Power chord and back, every chord of the channel; the setting kept', () => {
    const s = song();
    n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'strum');
    n.writeTabChord(s, { position: 0, row: 8 }, 0, [48, 52, 55], 'strum');
    expect(n.setChordWay(s, 'A', 'power')).toBe(true);
    expect(s.tab.A.chords).toBe('power');
    expect(n.tabChords(s, 0)).toEqual({ 0: [0, 7], 8: [0, 7] });
    expect(s.ornaments.length).toBe(2);
    expect(n.setChordWay(s, 'A', 'power')).toBe(false);
    // The shapes typed are kept while the part plays power chords, and the tab still shows them.
    expect(s.tab.A.shapes).toEqual({ 0: [0, 7, 12, 15, 19], 8: [0, 4, 7] });
    expect(n.tabChords(s, 0, { kept: true })).toEqual({ 0: [0, 7, 12, 15, 19], 8: [0, 4, 7] });
    expect(n.setChordWay(s, 'A', 'strum')).toBe(true);
    // Going back to Strum restores them.
    expect(n.tabChords(s, 0)).toEqual({ 0: [0, 7, 12, 15, 19], 8: [0, 4, 7] });
    expect(s.ornaments[cellsA(s)[8].ornament].steps).toEqual([0, 0, 4, 4, 7, 7]);
    expect(n.tabOptions(s, 'A').chords).toBe('strum');
    expect(s.tab.A.shapes).toBe(undefined);
  });

  it('a chord typed while the part plays power chords keeps its shape for Strum; one note again forgets it', () => {
    const s = song({ tab: { A: { instrument: 'guitar', chords: 'power' } } });
    n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'power');
    expect(s.ornaments[cellsA(s)[0].ornament].steps).toEqual([0, 7]);
    expect(s.tab.A.shapes).toEqual({ 0: [0, 7, 12, 15, 19] });
    n.writeTabChord(s, { position: 0, row: 0 }, 0, [45], 'power');
    expect(s.tab.A.shapes).toBe(undefined);
  });

  it('strum speed: a setting of the part, 2 frames a note unless set, 1 to 8; changing it rewrites the part strums', () => {
    const s = song();
    expect(n.tabOptions(s, 'A').strum).toBe(2);
    n.writeTabChord(s, { position: 0, row: 0 }, 0, [48, 52, 55], 'strum');
    expect(n.setStrumSpeed(s, 'A', 3)).toBe(true);
    expect(n.tabOptions(s, 'A').strum).toBe(3);
    expect(s.ornaments[cellsA(s)[0].ornament].steps).toEqual([0, 0, 0, 4, 4, 4, 7, 7, 7]);
    expect(s.ornaments.length).toBe(2);
    expect(n.setStrumSpeed(s, 'A', 3)).toBe(false);
    expect(n.setStrumSpeed(s, 'A', 0)).toBe(false);
    expect(n.setStrumSpeed(s, 'A', 9)).toBe(false);
    // A new chord takes the part's speed.
    n.writeTabChord(s, { position: 0, row: 8 }, 0, AM, 'strum');
    expect(n.chordShape(s.ornaments[cellsA(s)[8].ornament]).frames).toBe(3);
    // Power chords keep one frame a note.
    n.setChordWay(s, 'A', 'power');
    expect(n.chordShape(s.ornaments[cellsA(s)[0].ornament]).frames).toBe(1);
    expect(n.setStrumSpeed(s, 'A', 2)).toBe(true);
    expect(n.chordShape(s.ornaments[cellsA(s)[0].ornament]).frames).toBe(1);
    n.setChordWay(s, 'A', 'strum');
    expect(n.chordShape(s.ornaments[cellsA(s)[0].ornament]).frames).toBe(2);
  });

  it('a full song: a strum speed whose shapes have no room changes nothing', () => {
    const s = song();
    n.writeTabChord(s, { position: 0, row: 0 }, 0, [48, 52, 55], 'strum');
    s.patterns[0].channels['1B'] = [{ note: 48, sample: 1, ornament: 1 }];
    while (s.ornaments.length < FULL) s.ornaments.push(filler(s));
    const before = JSON.stringify(s);
    expect(n.setStrumSpeed(s, 'A', 4)).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('a full song: switching to Power chord goes on when the part\'s own shapes make room, and changes nothing when they cannot', () => {
    const s = song();
    n.writeTabChord(s, { position: 0, row: 0 }, 0, AM, 'strum');
    while (s.ornaments.length < FULL) s.ornaments.push(filler(s));
    expect(n.setChordWay(s, 'A', 'power')).toBe(true);
    expect(s.ornaments[cellsA(s)[0].ornament].steps).toEqual([0, 7]);
    expect(s.ornaments.length).toBe(FULL);
    const t = song();
    while (t.ornaments.length < FULL) t.ornaments.push(filler(t));
    cellsA(t)[0].ornament = 3;
    const before = JSON.stringify(t);
    expect(n.setChordWay(t, 'A', 'power')).toBe(false);
    expect(JSON.stringify(t)).toBe(before);
  });

  it('a chord\'s strings are kept as its pin', () => {
    const s = {};
    expect(n.setTab(s, 'A', { pin: { step: 8, strings: [5, 4, 3] } })).toBe(true);
    expect(s.tab.A.pins).toEqual({ 8: [5, 4, 3] });
    expect(n.setTab(s, 'A', { pin: { step: 8, string: 2 } })).toBe(true);
    expect(s.tab.A.pins).toEqual({ 8: 2 });
  });

  it('chord names are spelt by the key, as the notes are', () => {
    expect(n.chordName([46, 50, 53])).toBe('A#');
    expect(n.chordName([46, 50, 53], { fifths: -2, mode: 'major' })).toBe('Bb');
    expect(n.chordName([49, 52, 56], { fifths: -4, mode: 'major' })).toBe('Dbm');
    expect(n.chordName([49, 52, 56], { fifths: 4, mode: 'major' })).toBe('C#m');
    expect(n.chordName([42, 49], { fifths: 2, mode: 'major' })).toBe('F#5');
  });
});

describe('the Chords part takes chords (NOT-013)', () => {
  const partSong = () => ({
    samples: [{ name: '', loop: 0, frames: [{ tone: true, volume: 15 }] }],
    ornaments: [{ name: '', loop: 0, steps: [0] }],
    positions: [0],
    patterns: [{ rows: 16, channels: App.core.songChips.cellsFrom([[], [], []]), parts: { chords: [{ row: 0, length: 8, note: 57 }, { row: 8, length: 8, note: 55 }], tune: [{ row: 0, length: 4, note: 69 }] } }]
  });
  it('a chord at a step is more notes of the part there, each as long as the note it joins; one note again is a single note', () => {
    const s = partSong();
    expect(n.writePartChord(s, { position: 0, row: 0, staff: 'chords' }, [57, 60, 64])).toBe(true);
    expect(s.patterns[0].parts.chords).toEqual([{ row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 8, length: 8, note: 55 }]);
    expect(n.writePartChord(s, { position: 0, row: 0, staff: 'chords' }, [57, 60, 64])).toBe(false);
    expect(n.writePartChord(s, { position: 0, row: 0, staff: 'chords' }, [60])).toBe(true);
    expect(s.patterns[0].parts.chords).toEqual([{ row: 0, length: 8, note: 60 }, { row: 8, length: 8, note: 55 }]);
  });
  it('the Tune and Bass parts stay one note at a time, and a step with no note of the part takes no chord', () => {
    const s = partSong();
    expect(n.writePartChord(s, { position: 0, row: 0, staff: 'tune' }, [69, 72])).toBe(false);
    expect(n.writePartChord(s, { position: 0, row: 4, staff: 'chords' }, [57, 60])).toBe(false);
    expect(n.partTakesChords('chords')).toBe(true);
    expect(n.partTakesChords('tune')).toBe(false);
    expect(n.partTakesChords('bass')).toBe(false);
  });
});
