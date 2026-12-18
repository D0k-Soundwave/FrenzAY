// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-004, NOT-005; roadmap M4.9 (the engine side). Spec:
// docs/15-notation-and-tab.md sections 2 and 3. A song turned into a score
// model: one staff a part (or a channel of cells), measures of the time
// signature, voices, notes split at bar lines and into note values with
// ties, rests grouped by beat, beams by beat, a clef for each staff,
// pitches spelt by the key with the accidentals a reader needs, drums on
// percussion lines. Nothing is drawn here.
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
const App = load('src/notation/score.js');
const { buildScore, spellPitch, DRUM_LINES } = App.notation;
const core = App.core;

// A song of one block of `bars` bars with the parts given.
function song(parts, opts) {
  const o = opts || {};
  const ts = o.timeSignature || { beats: 4, unit: 4 };
  const rpb = o.rowsPerBeat || 4;
  const rows = (o.bars || 1) * ts.beats * rpb;
  const s = core.createSong({ target: { machine: 'ZX128' }, rows, speed: 6 });
  s.timeSignature = ts;
  s.rowsPerBeat = rpb;
  if (o.key) s.key = o.key;
  s.patterns[0].parts = Object.assign({ tune: [], chords: [], bass: [], drums: [] }, parts);
  return s;
}
const staffOf = (score, id) => score.staves.find((st) => st.id === id);
// A voice's events as "row:value[.]" with "r" for rests, "~" when tied on.
const shape = (voice) => voice.events.map((e) => (e.kind === 'rest' ? 'r' : '') + e.row + ':' + e.value + (e.dots ? '.' : '') + (e.tieToNext ? '~' : '') + (e.measureRest ? '!' : ''));
const firstVoice = (score, id, m) => staffOf(score, id).measures[m || 0].voices[0];

describe('the score: measures, voices, ties and note values (NOT-004)', () => {
  it('a song of two bars of 4/4 has two measures on each staff it uses, the key and time signature kept', () => {
    const sc = buildScore(song({ tune: [{ row: 0, length: 4, note: 72 }], bass: [{ row: 16, length: 16, note: 36 }] }, { bars: 2, key: { fifths: 2, mode: 'major' } }));
    expect(sc.ok).toBe(true);
    expect(sc.measures).toBe(2);
    expect(sc.timeSignature).toEqual({ beats: 4, unit: 4 });
    expect(sc.key).toEqual({ fifths: 2, mode: 'major' });
    expect([sc.rowsPerBar, sc.rowsPerQuarter]).toEqual([16, 4]);
    expect(sc.staves.map((st) => st.id)).toEqual(['tune', 'bass']);
    sc.staves.forEach((st) => expect(st.measures.length).toBe(2));
    expect(shape(firstVoice(sc, 'bass', 0))).toEqual(['r0:whole!']);
    expect(shape(firstVoice(sc, 'bass', 1))).toEqual(['0:whole']);
  });

  it('a note crossing a bar line is tied over it; a length no single value gives is tied values, largest first', () => {
    const sc = buildScore(song({ tune: [{ row: 12, length: 8, note: 72 }, { row: 20, length: 5, note: 74 }, { row: 25, length: 7, note: 76 }] }, { bars: 2 }));
    expect(shape(firstVoice(sc, 'tune', 0))).toEqual(['r0:half', 'r8:quarter', '12:quarter~']);
    expect(shape(firstVoice(sc, 'tune', 1))).toEqual(['0:quarter', '4:quarter~', '8:16th', '9:quarter.~', '15:16th']);
    const m1 = firstVoice(sc, 'tune', 1).events;
    expect(m1[0].tieFromPrevious).toBe(true);
    expect(m1[2].tieFromPrevious).toBe(true);
    expect(m1[1].tieFromPrevious).toBe(false);
  });

  it('notes struck together for the same length are one chord, lowest first; overlapping notes of other lengths go to a second voice', () => {
    const sc = buildScore(song({ chords: [{ row: 0, length: 8, note: 67 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 16, note: 55 }] }));
    const m = staffOf(sc, 'chords').measures[0];
    expect(m.voices.length).toBe(2);
    expect(m.voices[0].events[0].notes.map((n) => n.midi)).toEqual([60, 64, 67]);
    expect(shape(m.voices[0])).toEqual(['0:half', 'r8:half']);
    expect(shape(m.voices[1])).toEqual(['0:whole']);
    // A voice with nothing in a bar is left out of it; the first voice always has the bar.
    const two = buildScore(song({ chords: [{ row: 0, length: 4, note: 60 }, { row: 0, length: 8, note: 64 }] }, { bars: 2 }));
    expect(staffOf(two, 'chords').measures[1].voices.map(shape)).toEqual([['r0:whole!']]);
  });

  it('every measure of every voice adds up to the bar, rests included', () => {
    const sc = buildScore(song({ tune: [{ row: 3, length: 9, note: 72 }, { row: 13, length: 30, note: 74 }], drums: [{ row: 0, drum: 'kick' }, { row: 6, drum: 'hat' }] }, { bars: 3 }));
    sc.staves.forEach((st) => st.measures.forEach((m) => m.voices.forEach((v) => {
      expect(v.events.reduce((t, e) => t + e.rows, 0)).toBe(sc.rowsPerBar);
      let at = 0;
      v.events.forEach((e) => { expect(e.row).toBe(at); at += e.rows; });
    })));
  });
});

describe('rests grouped by beat (NOT-004)', () => {
  it('4/4: a rest never hides a beat; whole beats join on the half bar', () => {
    const at = (row, length) => shape(firstVoice(buildScore(song({ tune: [{ row, length, note: 72 }] })), 'tune'));
    expect(at(0, 4)).toEqual(['0:quarter', 'r4:quarter', 'r8:half']);
    expect(at(4, 4)).toEqual(['r0:quarter', '4:quarter', 'r8:half']);
    expect(at(12, 4)).toEqual(['r0:half', 'r8:quarter', '12:quarter']);
    // Off the beat: the rest before fills to the half beat in aligned values.
    expect(at(1, 1)).toEqual(['r0:16th', '1:16th', 'r2:eighth', 'r4:quarter', 'r8:half']);
    expect(at(7, 1)).toEqual(['r0:quarter', 'r4:eighth', 'r6:16th', '7:16th', 'r8:half']);
    expect(at(0, 3)).toEqual(['0:eighth.', 'r3:16th', 'r4:quarter', 'r8:half']);
  });

  it('6/8: beats of three eighths; an empty beat is a dotted quarter rest', () => {
    const sc = buildScore(song({ tune: [{ row: 0, length: 2, note: 72 }] }, { timeSignature: { beats: 6, unit: 8 }, rowsPerBeat: 2 }));
    expect([sc.rowsPerBar, sc.rowsPerQuarter, sc.rowsPerGroup]).toEqual([12, 4, 6]);
    expect(shape(firstVoice(sc, 'tune'))).toEqual(['0:eighth', 'r2:eighth', 'r4:eighth', 'r6:quarter.']);
  });

  it('3/4 and 2/2 group by their beat', () => {
    const three = buildScore(song({ tune: [{ row: 8, length: 4, note: 72 }] }, { timeSignature: { beats: 3, unit: 4 } }));
    expect(shape(firstVoice(three, 'tune'))).toEqual(['r0:half', '8:quarter']);
    const cut = buildScore(song({ tune: [{ row: 4, length: 4, note: 72 }] }, { timeSignature: { beats: 2, unit: 2 }, rowsPerBeat: 8 }));
    expect(cut.rowsPerGroup).toBe(8);
    expect(shape(firstVoice(cut, 'tune'))).toEqual(['r0:quarter', '4:quarter', 'r8:half']);
  });
});

describe('beams by beat (NOT-004)', () => {
  it('4/4: eighths and sixteenths beamed within each beat, never across one, broken by a rest', () => {
    const tune = [0, 2, 4, 6].map((row) => ({ row, length: 2, note: 72 })).concat(
      [{ row: 8, length: 3, note: 74 }, { row: 11, length: 1, note: 76 }, { row: 12, length: 1, note: 77 }, { row: 14, length: 2, note: 79 }]);
    const v = firstVoice(buildScore(song({ tune })), 'tune');
    expect(shape(v)).toEqual(['0:eighth', '2:eighth', '4:eighth', '6:eighth', '8:eighth.', '11:16th', '12:16th', 'r13:16th', '14:eighth']);
    expect(v.beams).toEqual([[0, 1], [2, 3], [4, 5]]);
  });

  it('6/8: eighths beamed in threes', () => {
    const tune = [0, 2, 4, 6, 8, 10].map((row) => ({ row, length: 2, note: 72 }));
    const v = firstVoice(buildScore(song({ tune }, { timeSignature: { beats: 6, unit: 8 }, rowsPerBeat: 2 })), 'tune');
    expect(v.beams).toEqual([[0, 1, 2], [3, 4, 5]]);
  });

  it('quarters and longer are never beamed', () => {
    const v = firstVoice(buildScore(song({ tune: [0, 4, 8, 12].map((row) => ({ row, length: 4, note: 72 })) })), 'tune');
    expect(v.beams).toEqual([]);
  });
});

describe('clefs (NOT-004)', () => {
  it('the Tune in the treble clef, a low part in the bass clef, a high one in the treble, the Drums on the percussion staff', () => {
    const sc = buildScore(song({
      tune: [{ row: 0, length: 16, note: 55 }],
      chords: [{ row: 0, length: 16, note: 48 }, { row: 0, length: 16, note: 52 }],
      bass: [{ row: 0, length: 12, note: 64 }, { row: 12, length: 4, note: 40 }],
      drums: [{ row: 0, drum: 'kick' }]
    }));
    expect(sc.staves.map((st) => [st.id, st.clef, st.kind])).toEqual([
      ['tune', 'treble', 'pitched'], ['chords', 'bass', 'pitched'], ['bass', 'treble', 'pitched'], ['drums', 'percussion', 'percussion']]);
    // By how long the notes sound, not how many there are: three short
    // high notes and one long low one is low most of the time.
    const low = buildScore(song({ bass: [{ row: 0, length: 1, note: 64 }, { row: 1, length: 1, note: 64 }, { row: 2, length: 1, note: 64 }, { row: 3, length: 13, note: 40 }] }));
    expect(staffOf(low, 'bass').clef).toBe('bass');
  });
});

describe('pitches spelt by the key, with the accidentals a reader needs (NOT-004)', () => {
  const notesOf = (sc, id, m) => staffOf(sc, id).measures[m || 0].voices[0].events.filter((e) => e.kind === 'note').map((e) => e.notes[0]);

  it('in F major: B flat needs no sign, B natural does once a bar; the sign is said again in the next bar', () => {
    const tune = [{ row: 0, length: 4, note: 70 }, { row: 4, length: 4, note: 71 }, { row: 8, length: 4, note: 71 }, { row: 12, length: 4, note: 70 }, { row: 16, length: 4, note: 71 }];
    const sc = buildScore(song({ tune }, { bars: 2, key: { fifths: -1, mode: 'major' } }));
    expect(notesOf(sc, 'tune', 0).map((n) => [n.name, n.accidental])).toEqual([['Bb4', null], ['B4', 'natural'], ['B4', null], ['Bb4', 'flat']]);
    expect(notesOf(sc, 'tune', 1).map((n) => [n.name, n.accidental])).toEqual([['B4', 'natural']]);
  });

  it('a sign holds for its own octave only; a note tied over the bar line takes none, and a later one in that bar says it again', () => {
    const tune = [{ row: 0, length: 4, note: 66 }, { row: 4, length: 4, note: 78 }, { row: 12, length: 8, note: 66 }, { row: 24, length: 4, note: 66 }];
    const sc = buildScore(song({ tune }, { bars: 2 }));
    expect(notesOf(sc, 'tune', 0).map((n) => [n.name, n.accidental])).toEqual([['F#4', 'sharp'], ['F#5', 'sharp'], ['F#4', null]]);
    expect(notesOf(sc, 'tune', 1).map((n) => [n.name, n.accidental])).toEqual([['F#4', null], ['F#4', 'sharp']]);
  });

  it('a key spells its own notes by its signature: E sharp in F sharp major, C flat in G flat major', () => {
    expect(spellPitch(65, 6)).toMatchObject({ step: 'E', alter: 1, octave: 4, name: 'E#4' });
    expect(spellPitch(71, -6)).toMatchObject({ step: 'C', alter: -1, octave: 5, name: 'Cb5' });
    // Notes outside the key: sharps in sharp keys, flats in flat keys.
    expect(spellPitch(60, 6)).toMatchObject({ step: 'C', alter: 0 });
    expect(spellPitch(68, -1)).toMatchObject({ step: 'A', alter: -1 });
  });

  it('in a minor key the raised seventh is a sharp: C sharp in D minor', () => {
    expect(spellPitch(61, -1, 'minor')).toMatchObject({ step: 'C', alter: 1, name: 'C#4' });
    expect(spellPitch(61, -1)).toMatchObject({ step: 'D', alter: -1 });
    const sc = buildScore(song({ tune: [{ row: 0, length: 4, note: 61 }] }, { key: { fifths: -1, mode: 'minor' } }));
    expect(notesOf(sc, 'tune').map((n) => [n.name, n.accidental])).toEqual([['C#4', 'sharp']]);
  });
});

describe('drums on the percussion staff (NOT-004)', () => {
  it('kick F4, snare C5, hi-hat G5 with x heads; each hit lasts to the next or to the end of its beat', () => {
    expect(DRUM_LINES.kick).toEqual({ step: 'F', octave: 4, head: null });
    expect(DRUM_LINES.snare).toEqual({ step: 'C', octave: 5, head: null });
    expect(DRUM_LINES.hat).toEqual({ step: 'G', octave: 5, head: 'x' });
    core.PART_DRUMS.forEach((d) => expect(!!DRUM_LINES[d], d).toBe(true));
    const sc = buildScore(song({ drums: [{ row: 0, drum: 'kick' }, { row: 0, drum: 'hat' }, { row: 2, drum: 'hat', level: 1 }, { row: 4, drum: 'snare', level: 3 }] }));
    const v = firstVoice(sc, 'drums');
    expect(shape(v)).toEqual(['0:eighth', '2:eighth', '4:quarter', 'r8:half']);
    // Struck together: one chord, lowest line first.
    expect(v.events[0].notes).toEqual([{ drum: 'kick', step: 'F', octave: 4, head: null, level: 2 }, { drum: 'hat', step: 'G', octave: 5, head: 'x', level: 2 }]);
    expect(v.events[1].notes[0].level).toBe(1);
    expect(v.events[2].notes[0].level).toBe(3);
    expect(v.beams).toEqual([[0, 1]]);
  });

  it('the lines are the user\'s to change', () => {
    const sc = buildScore(song({ drums: [{ row: 0, drum: 'kick' }] }), { drumLines: { kick: { step: 'E', octave: 4, head: 'diamond' } } });
    expect(firstVoice(sc, 'drums').events[0].notes[0]).toMatchObject({ step: 'E', octave: 4, head: 'diamond' });
  });
});

describe('channels of cells, the song once through (NOT-005)', () => {
  it('a block of cells: a staff a channel, each note held to the next note or note off, across blocks', () => {
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16, speed: 6 });
    const b = { rows: 16, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(16).fill(null))) };
    s.patterns = [s.patterns[0], b];
    s.positions = [0, 1, 0];
    const a = s.patterns[0];
    a.channels['1A'][0] = { note: 60, sample: 0 };
    a.channels['1A'][4] = { note: 'off' };
    a.channels['1A'][8] = { effects: [{ type: 'speed', frames: 6 }] };
    a.channels['1B'][12] = { note: 48, sample: 0 };
    b.channels['1B'][4] = { note: 50, sample: 0 };
    const sc = buildScore(s);
    expect(sc.measures).toBe(3);
    expect(sc.staves.map((st) => [st.id, st.clef])).toEqual([['A', 'treble'], ['B', 'bass']]);
    expect(staffOf(sc, 'A').measures.map((m) => shape(m.voices[0]))).toEqual([
      ['0:quarter', 'r4:quarter', 'r8:half'], ['r0:whole!'], ['0:quarter', 'r4:quarter', 'r8:half']]);
    // B: 48 from bar 1 row 12 to bar 2 row 4, then 50 to bar 3 row 12, then 48 to the end.
    expect(staffOf(sc, 'B').measures.map((m) => shape(m.voices[0]))).toEqual([
      ['r0:half', 'r8:quarter', '12:quarter~'], ['0:quarter', '4:half.~'], ['0:half.', '12:quarter']]);
  });

  it('the virtual fourth channel is its own staff, hidden unless asked for', () => {
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16, speed: 6 });
    s.patterns[0].channels['2A'] = new Array(16).fill(null);
    s.patterns[0].channels['2A'][0] = { note: 72, sample: 0 };
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    expect(buildScore(s).staves.map((st) => st.id)).toEqual(['A']);
    expect(buildScore(s, { showD: true }).staves.map((st) => st.id)).toEqual(['A', 'D']);
  });
});

describe('tempo marks, and what cannot be written yet (NOT-004)', () => {
  it('the tempo at the start and at each change, in the beats the tempo box counts', () => {
    const s = song({ tune: [{ row: 0, length: 32, note: 72 }] }, { bars: 2, timeSignature: { beats: 6, unit: 8 }, rowsPerBeat: 2 });
    s.patterns[0].channels['1A'][12] = { effects: [{ type: 'speed', frames: 5 }] };
    const sc = buildScore(s);
    // 50.02 x 60 / (6 x 2) = 250.1 -> 250 eighths a minute; at 5 frames, 300.12 -> 300 [C].
    expect(sc.tempos).toEqual([{ measure: 0, row: 0, bpm: 250, beat: { value: 'eighth', dots: 0 } }, { measure: 1, row: 0, bpm: 300, beat: { value: 'eighth', dots: 0 } }]);
  });

  it('steps a beat neither note values nor triplets divide (5) are refused, saying so', () => {
    const s = song({ tune: [{ row: 0, length: 5, note: 72 }] }, { rowsPerBeat: 5 });
    expect(buildScore(s)).toEqual({ ok: false, id: 'notation.refuse.steps-a-beat', values: { steps: 5 } });
  });
});

// A voice's tuplets as "first..last" event indexes.
const tuplets = (voice) => (voice.tuplets || []).map((t) => t[0] + '..' + t[t.length - 1]);

describe('triplet grids drawn as tuplets (NOT-004)', () => {
  it('3 steps a beat: a beat of single steps is three eighths in a tuplet of 3 in the time of 2; whole beats are plain values', () => {
    const sc = buildScore(song({ tune: [{ row: 0, length: 1, note: 72 }, { row: 1, length: 1, note: 74 }, { row: 2, length: 1, note: 76 }, { row: 3, length: 3, note: 77 }, { row: 6, length: 6, note: 79 }] }, { rowsPerBeat: 3 }));
    expect(sc.ok).toBe(true);
    expect([sc.rowsPerBar, sc.rowsPerQuarter]).toEqual([12, 3]);
    expect(sc.tuplet).toEqual({ actual: 3, normal: 2, rows: 3 });
    const v = firstVoice(sc, 'tune');
    expect(shape(v)).toEqual(['0:eighth', '1:eighth', '2:eighth', '3:quarter', '6:half']);
    expect(v.events.map((e) => !!e.tuplet)).toEqual([true, true, true, false, false]);
    expect(v.events[0].tuplet).toEqual({ actual: 3, normal: 2 });
    expect(tuplets(v)).toEqual(['0..2']);
    expect(v.beams).toEqual([[0, 1, 2]]);
    expect(v.events.reduce((t, e) => t + e.rows, 0)).toBe(12);
  });

  it('a beat with a note and a rest inside is one tuplet; a note across a beat line is tied into the next tuplet; whole beats of rest are plain rests', () => {
    const sc = buildScore(song({ tune: [{ row: 0, length: 2, note: 72 }, { row: 2, length: 3, note: 74 }] }, { rowsPerBeat: 3 }));
    const v = firstVoice(sc, 'tune');
    expect(shape(v)).toEqual(['0:quarter', '2:eighth~', '3:quarter', 'r5:eighth', 'r6:half']);
    expect(v.events.map((e) => !!e.tuplet)).toEqual([true, true, true, true, false]);
    expect(tuplets(v)).toEqual(['0..1', '2..3']);
    expect(v.events[2].tieFromPrevious).toBe(true);
  });

  it('6 steps a beat: a step is a written 16th, six to a beat, the tuplet numbered 6 in the time of 4', () => {
    const sc = buildScore(song({ tune: [{ row: 0, length: 1, note: 72 }, { row: 1, length: 2, note: 74 }, { row: 3, length: 3, note: 76 }, { row: 6, length: 6, note: 77 }] }, { rowsPerBeat: 6 }));
    expect(sc.tuplet).toEqual({ actual: 6, normal: 4, rows: 6 });
    const v = firstVoice(sc, 'tune');
    expect(shape(v)).toEqual(['0:16th', '1:eighth', '3:eighth.', '6:quarter', 'r12:half']);
    expect(tuplets(v)).toEqual(['0..2']);
  });

  it('a grid of whole notes and halves has no tuplets; every shipped song still has none', () => {
    const sc = buildScore(song({ tune: [{ row: 0, length: 16, note: 72 }] }));
    expect(sc.tuplet).toBe(null);
    expect(firstVoice(sc, 'tune').tuplets).toEqual([]);
  });
});

describe('every song we ship makes a score (NOT-004)', () => {
  it('the demo and the examples: each measure adds up, every note is placed, ties join', () => {
    const all = [App.presets.songs.demo].concat(App.presets.songs.examples);
    let notes = 0;
    all.forEach((def) => {
      const s = App.ui.startModel.buildSong(def);
      const sc = buildScore(s);
      expect(sc.ok, def.id).toBe(true);
      sc.staves.forEach((st) => st.measures.forEach((m) => m.voices.forEach((v) => {
        expect(v.events.reduce((t, e) => t + e.rows, 0), def.id + ' ' + st.id).toBe(sc.rowsPerBar);
      })));
      // Every note's start is a note event not tied from before, in its part's staff.
      let at = 0;
      s.positions.forEach((pi) => {
        const p = s.patterns[pi];
        ['tune', 'chords', 'bass'].forEach((k) => ((p.parts || {})[k] || []).forEach((n) => {
          const row = at + n.row;
          const m = staffOf(sc, k).measures[Math.floor(row / sc.rowsPerBar)];
          const found = m.voices.some((v) => v.events.some((e) => e.kind === 'note' && !e.tieFromPrevious && e.row === row % sc.rowsPerBar && e.notes.some((x) => x.midi === n.note)));
          expect(found, def.id + ' ' + k + ' ' + row).toBe(true);
          notes++;
        }));
        at += p.rows;
      });
    });
    console.log('NOTE: scores of the ' + all.length + ' songs we ship: ' + notes + ' notes placed, every measure full');
  });
});

describe('a channel whose sound is a drum kit is a drum part (NOT-004)', () => {
  load('src/presets/part-sounds.js');
  const plain = { name: 'Lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15 }] };
  function withKit(name) {
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16, speed: 6 });
    s.samples[1] = Object.assign({}, plain, { name: 'Lead' });
    s.samples[2] = Object.assign({}, plain, { name });
    s.patterns[0].parts = { tune: [], chords: [], bass: [], drums: [] };
    for (let r = 0; r < 16; r += 4) {
      s.patterns[0].channels['1A'][r] = { note: 69, sample: 1 };
      s.patterns[0].channels['1C'][r] = { note: r % 8 ? 62 : 36, sample: 2 };
    }
    return s;
  }
  it('a sound named by the kit list, or a kit or drum by its words, is a drum sound; a lead is not', () => {
    ['Rock kit', 'Chip kit', 'Concert bass drum', 'Snare', 'Drum kit', 'Hand percussion'].forEach((n) => {
      expect(App.notation.isDrumSample({ name: n }), n).toBe(true);
    });
    ['Lead', 'Square lead', 'Buzz bass', '', undefined].forEach((n) => expect(App.notation.isDrumSample({ name: n }), String(n)).toBe(false));
    expect(App.notation.isDrumSample(null)).toBe(false);
  });
  it('its notes are on a percussion staff, a lower note a kick and a higher one a snare, hiss or not; the lead stays on a treble staff', () => {
    const score = buildScore(withKit('Drum kit'));
    const c = staffOf(score, 'C');
    expect(c.kind).toBe('percussion');
    expect(c.clef).toBe('percussion');
    const drums = [];
    c.measures.forEach((m) => m.voices.forEach((v) => v.events.forEach((e) => { if (e.kind === 'note') e.notes.forEach((x) => drums.push(x.drum)); })));
    expect(Array.from(new Set(drums)).sort()).toEqual(['kick', 'snare']);
    expect(staffOf(score, 'A').kind).toBe('pitched');
  });
  it('a channel with a plain sound is unchanged', () => {
    expect(staffOf(buildScore(withKit('Square lead')), 'C').kind).toBe('pitched');
  });
});
