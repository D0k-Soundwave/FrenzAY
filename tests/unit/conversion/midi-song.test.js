// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-010, VCH-007, VCH-010; roadmap M4.27. A standard MIDI file made
// into a song of four parts (Tune, Chords, Bass, Drums): General MIDI
// channel 10 to the Drums, the other channels to the three parts by range
// and role, the tempo and time signature taken over, the notes put on the
// song's steps, in blocks of four bars; the parts are fitted to the chip
// by the planner when played, as every song's are. The report says what was
// merged, moved or left out, one item for each kind, with its count.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/formats/midi.js');
load('src/allocator/planner.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/engine/render.js');
load('src/optimise/balance.js');
load('src/ui/strings.js');
load('src/ui/strings-midi-en.js');
load('src/ui/strings-musicxml-en.js');
const App = load('src/conversion/midi-song.js');
// These files were written to be balanced with the earlier part defaults
// (Flute, Electric piano, Bass guitar): an imported song plays the defaults,
// so they stay the defaults here and each test keeps its premise.
App.presets.partSounds = App.presets.earlierPartSounds;
const { importMIDI } = App.formats;
const { validateSong } = App.core;

function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const word = (n) => [(n >> 8) & 0xff, n & 0xff];
const long = (n) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
const chunk = (id, body) => ascii(id).concat(long(body.length), body);
// A track from absolute events [tick, ...bytes], sorted, with its end.
function track(events) {
  const sorted = events.slice().sort((a, b) => a[0] - b[0]);
  let body = [];
  let last = 0;
  for (const [tick, ...bytes] of sorted) { body = body.concat(vlq(tick - last), bytes); last = tick; }
  return chunk('MTrk', body.concat([0, 0xff, 0x2f, 0]));
}
// notes [tick, length, note, velocity] on a channel.
const notes = (ch, list) => list.flatMap(([t, len, n, v]) => [[t, 0x90 | ch, n, v || 100], [t + len, 0x80 | ch, n, 0]]);
const program = (ch, p) => [0, 0xc0 | ch, p];
const tempo = (tick, bpm) => { const us = Math.round(60e6 / bpm); return [tick, 0xff, 0x51, 3, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]; };
const meter = (tick, beats, unit) => [tick, 0xff, 0x58, 4, beats, Math.log2(unit), 24, 8];
const midi = (ppq, tracks) => Uint8Array.from([].concat(chunk('MThd', word(1).concat(word(tracks.length), word(ppq))), ...tracks));
const S = 24;   // ticks a step at 96 to a beat
const reportIds = (r) => r.report.notes.map((n) => n.id);
const noteOf = (r, id) => r.report.notes.find((n) => n.id === id);

// A band: a flute tune, piano chords, a bass guitar and drums, one bar.
function band(extra) {
  return midi(96, [
    track([tempo(0, 120), meter(0, 4, 4)]),
    track([program(0, 73)].concat(notes(0, [[0, 2 * S, 76], [2 * S, 2 * S, 79], [4 * S, 4 * S, 81], [8 * S, 8 * S, 79]]))),
    track([program(1, 0)].concat(notes(1, [[0, 8 * S, 60], [0, 8 * S, 64], [0, 8 * S, 67], [8 * S, 8 * S, 57], [8 * S, 8 * S, 60], [8 * S, 8 * S, 64]]))),
    track([program(2, 33)].concat(notes(2, [[0, 4 * S, 36], [4 * S, 4 * S, 43], [8 * S, 8 * S, 33]]))),
    track(notes(9, [[0, S, 36, 120], [4 * S, S, 38, 100], [2 * S, S, 42, 40], [6 * S, S, 42, 40], [8 * S, S, 36, 120], [12 * S, S, 38, 100]]))
  ].concat(extra || []));
}

describe('a MIDI file becomes a song of four parts (FMT-010)', () => {
  it('each channel to its part by range and role, channel 10 to the Drums, on the song\'s steps', () => {
    const r = importMIDI(band(), { title: 'Band' });
    expect(r.ok).toBe(true);
    expect(validateSong(r.song).ok).toBe(true);
    const p = r.song.patterns[0].parts;
    expect(p.tune).toEqual([{ row: 0, length: 2, note: 76 }, { row: 2, length: 2, note: 79 }, { row: 4, length: 4, note: 81 }, { row: 8, length: 8, note: 79 }]);
    expect(p.chords).toEqual([{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 },
      { row: 8, length: 8, note: 57 }, { row: 8, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }]);
    expect(p.bass).toEqual([{ row: 0, length: 4, note: 36 }, { row: 4, length: 4, note: 43 }, { row: 8, length: 8, note: 33 }]);
    expect(p.drums).toEqual([{ row: 0, drum: 'kick', level: 3 }, { row: 2, drum: 'hat', level: 1 }, { row: 4, drum: 'snare' },
      { row: 6, drum: 'hat', level: 1 }, { row: 8, drum: 'kick', level: 3 }, { row: 12, drum: 'snare' }]);
    expect(r.report.parts).toEqual({ tune: [1], chords: [2], bass: [3], drums: [10] });
    expect(r.song.title).toBe('Band');
    expect(r.song.scaleLock).toBe(false);
  });

  it('takes the tempo and the time signature: 120 beats a minute is 6 frames a step on the 128K', () => {
    const r = importMIDI(band());
    expect(r.song.speed).toBe(6);
    expect(r.song.timeSignature).toEqual({ beats: 4, unit: 4 });
    expect(r.song.rowsPerBeat).toBe(4);
    expect(r.song.patterns[0].rows).toBe(64);
    // 50.02 frames a second / (120 / 60 x 4 steps) = 6.25 [C]: the song plays
    // the file's tempo true (EDT-020), its steps 6, 6, 6, 7 frames.
    expect(r.song.bpm).toBe(120);
    expect(App.core.tempoSpeeds(r.song, 120)).toEqual([6, 6, 6, 7]);
    expect(noteOf(r, 'tempo').values).toEqual({ bpm: 120, file: 120, speed: 6 });
    expect(noteOf(r, 'tempo-nearest')).toBe(undefined);
    const slow = importMIDI(midi(96, [track([tempo(0, 80)]), track(notes(0, [[0, S, 72]]))]));
    // 50.02 x 60 / (80 x 4) = 9.38 frames a step: 9s and 10s [C]
    expect(slow.song.speed).toBe(9);
    expect(slow.song.bpm).toBe(80);
    expect(noteOf(slow, 'tempo').values).toEqual({ bpm: 80, file: 80, speed: 9 });
    // 150: 50.02 / 10 steps a second = 5.002 -> 5; 50.02 x 60 / 20 = 150.06 -> 150 [C], as in the file.
    const exact = importMIDI(midi(96, [track([tempo(0, 150)]), track(notes(0, [[0, S, 72]]))]));
    expect(exact.song.speed).toBe(5);
    expect(noteOf(exact, 'tempo').values).toEqual({ bpm: 150, file: 150, speed: 5 });
    expect(noteOf(exact, 'tempo-nearest')).toBe(undefined);
    // On the Pentagon, 48.83 frames a second: 6.10 -> 6; at 80, 9.16 -> 9 [C]
    expect(importMIDI(band(), { machine: 'PENTAGON' }).song.target.machine).toBe('PENTAGON');
    // No tempo in the file: MIDI's own 120.
    expect(importMIDI(midi(96, [track(notes(0, [[0, S, 72]]))])).song.speed).toBe(6);
  });

  it('the report gives the tempo in the beats the tempo box counts: eighth notes a minute in 6/8, half notes in 2/2', () => {
    // 6/8 at 90 quarter notes a minute: 6 steps a second, 50.02 / 6 = 8.34 -> 8 frames a step [C].
    // Two steps an eighth: played 50.02 x 60 / (8 x 2) = 187.58 -> 188 eighths a minute;
    // the file's 90 quarters are 180 eighths [C].
    const six = importMIDI(midi(96, [track([tempo(0, 90), meter(0, 6, 8)]), track(notes(0, [[0, S, 72]]))]));
    expect(six.song.rowsPerBeat).toBe(2);
    expect(six.song.speed).toBe(8);
    expect(six.song.bpm).toBe(180);
    expect(noteOf(six, 'tempo').values).toEqual({ bpm: 180, file: 180, speed: 8 });
    // 2/2 at 120 quarters: 6 frames a step; eight steps a half note:
    // 50.02 x 60 / (6 x 8) = 62.53 -> 63 halves a minute; the file's 60 [C].
    const cut = importMIDI(midi(96, [track([tempo(0, 120), meter(0, 2, 2)]), track(notes(0, [[0, S, 72]]))]));
    expect(cut.song.rowsPerBeat).toBe(8);
    expect(cut.song.bpm).toBe(60);
    expect(noteOf(cut, 'tempo').values).toEqual({ bpm: 60, file: 60, speed: 6 });
    // 6/8 at 75 quarters: 5 steps a second, 50.02 / 5 = 10.004 -> 10;
    // 50.02 x 60 / 20 = 150.06 -> 150 eighths, as in the file (150) [C].
    const exact = importMIDI(midi(96, [track([tempo(0, 75), meter(0, 6, 8)]), track(notes(0, [[0, S, 72]]))]));
    expect(noteOf(exact, 'tempo').values).toEqual({ bpm: 150, file: 150, speed: 10 });
  });

  it('a tempo change becomes a tempo change on its step; a time signature of three beats makes blocks of 48 steps', () => {
    const r = importMIDI(midi(96, [track([tempo(0, 120), meter(0, 3, 4), tempo(12 * S, 60)]), track(notes(0, [[0, 60 * S, 72]]))]));
    expect(r.song.timeSignature).toEqual({ beats: 3, unit: 4 });
    expect(r.song.patterns[0].rows).toBe(48);
    // Played true (EDT-020): 12.5 frames a step, 12 and 13 in turn.
    expect(r.song.patterns[0].channels['1A'][12]).toEqual({ effects: [{ type: 'speed', frames: 12, bpm: 60 }] });
    expect(noteOf(r, 'tempo-changes').values).toEqual({ n: 1 });
    // The long note is cut at the end of its block.
    expect(r.song.patterns[0].parts.tune).toEqual([{ row: 0, length: 48, note: 72 }]);
    expect(noteOf(r, 'cut').values).toEqual({ n: 1 });
    expect(r.song.positions).toEqual([0, 1]);
  });
  it('builds every block by address, at the song\'s own channels in order (FMT-030)', () => {
    const r = importMIDI(midi(96, [track([tempo(0, 120), meter(0, 3, 4), tempo(12 * S, 60)]), track(notes(0, [[0, 60 * S, 72]]))]));
    expect(r.song.patterns.length).toBeGreaterThan(1);
    r.song.patterns.forEach((p) => expect(Object.keys(p.channels)).toEqual(App.core.songChips.addresses(r.song)));
  });

  it('notes between steps are put on the nearest step, and counted', () => {
    const r = importMIDI(midi(96, [track(notes(0, [[0, S, 72], [S + 10, S, 74], [3 * S - 5, S, 76]]))]));
    expect(r.song.patterns[0].parts.tune.map((n) => n.row)).toEqual([0, 1, 3]);
    expect(noteOf(r, 'quantised').values).toEqual({ n: 2 });
  });

  it('notes played together in the Tune keep the highest, in the Bass the lowest; a chord keeps three notes', () => {
    const r = importMIDI(midi(96, [
      track([program(0, 73)].concat(notes(0, [[0, 4 * S, 72], [0, 4 * S, 76], [4 * S, 4 * S, 74]]))),
      track([program(1, 0)].concat(notes(1, [[0, 8 * S, 55], [0, 8 * S, 60], [0, 8 * S, 64], [0, 8 * S, 67], [4 * S, S, 62]]))),
      track([program(2, 33)].concat(notes(2, [[0, 4 * S, 36], [0, 4 * S, 48]])))
    ]));
    const p = r.song.patterns[0].parts;
    expect(p.tune).toEqual([{ row: 0, length: 4, note: 76 }, { row: 4, length: 4, note: 74 }]);
    expect(p.bass).toEqual([{ row: 0, length: 4, note: 36 }]);
    expect(p.chords.filter((n) => n.row === 0).map((n) => n.note)).toEqual([55, 60, 64]);
    expect(noteOf(r, 'together').values).toEqual({ n: 2 });
    expect(noteOf(r, 'chord-notes').values).toEqual({ n: 1 });
  });

  it('more channels than parts: each extra one merged into the part nearest in range, and said', () => {
    const r = importMIDI(band([track([program(3, 40)].concat(notes(3, [[12 * S, 2 * S, 84]]))),
      track([program(4, 34)].concat(notes(4, [[12 * S, 2 * S, 31]])))]));
    expect(r.report.parts.tune).toEqual([1, 4]);
    expect(r.report.parts.bass).toEqual([3, 5]);
    expect(r.song.patterns[0].parts.tune.some((n) => n.note === 84)).toBe(true);
    expect(noteOf(r, 'merged').values).toEqual({ n: 2 });
  });

  it('notes the chip cannot play are moved by octaves; drums General MIDI does not name a kit drum for are left out', () => {
    const r = importMIDI(midi(96, [track(notes(0, [[0, S, 124], [S, S, 72]])), track(notes(9, [[0, S, 36], [S, S, 81], [2 * S, S, 49]]))]));
    expect(r.song.patterns[0].parts.tune[0].note).toBe(112);
    expect(noteOf(r, 'octave').values).toEqual({ n: 1 });
    expect(r.song.patterns[0].parts.drums).toEqual([{ row: 0, drum: 'kick' }, { row: 2, drum: 'crash' }]);
    expect(noteOf(r, 'drums-left-out').values).toEqual({ n: 1 });
  });

  it('a long song is several blocks, played in order', () => {
    const many = [];
    for (let bar = 0; bar < 10; bar++) many.push([bar * 16 * S, 4 * S, 72 + (bar % 5)]);
    const r = importMIDI(midi(96, [track(notes(0, many))]));
    expect(r.song.patterns.length).toBe(3);
    expect(r.song.positions).toEqual([0, 1, 2]);
    expect(r.song.patterns[2].parts.tune).toEqual([{ row: 0, length: 4, note: 75 }, { row: 16, length: 4, note: 76 }]);
    expect(validateSong(r.song).ok).toBe(true);
  });

  it('plays: the planner fits the four parts on the chip, every block, and the drums are heard', () => {
    const r = importMIDI(band());
    const played = App.core.sequenceSong(r.song);
    // One block of 64 steps at 120 played true, 6.25 frames a step [C: 400 frames].
    expect(played.frames.length).toBe(64 * 6.25);
    // The tune's first note on channel A, the bass sounding on C, noise from the kick or snare.
    const toneA = (f) => f[0] | (f[1] << 8);
    expect(toneA(played.frames[0])).toBeGreaterThan(0);
    expect(played.frames.some((f) => (f[7] & 0x38) !== 0x38)).toBe(true);
    expect(played.frames.slice(0, 48).some((f) => f[10] > 0)).toBe(true);
  });

  it('a file with no notes is refused, and the reader\'s refusals come through', () => {
    expect(importMIDI(midi(96, [track([tempo(0, 100)])])).id).toBe('midi.refuse.no-notes');
    expect(importMIDI(Uint8Array.from(ascii('nope'))).id).toBe('midi.refuse.not-midi');
    expect(reportIds(importMIDI(band()))).toEqual(['tempo']);
  });
});

// Range fitting (OPT-001, docs/08-sound-optimisation.md "Import
// optimisation"): a part with notes outside the chip's good range (tone
// periods 16 to 4095) moves by whole octaves, only as far as it must, and
// the report says so. The song's tuning is never detuned by the import.
describe("a MIDI part outside the chip's good range moves by whole octaves (OPT-001)", () => {
  it('a tune up to note 118 moves down one octave, the bass stays; the report names the part and the octaves', () => {
    // On the 128K, note 117 and up have periods under 16 [C: 1,773,400 / (16 x 440 x 2^((117 - 69) / 12)) = 15.7].
    const r = importMIDI(midi(96, [
      track(notes(0, [[0, 4 * S, 118], [4 * S, 4 * S, 100], [8 * S, 4 * S, 96]])),
      track([program(1, 33)].concat(notes(1, [[0, 8 * S, 36], [8 * S, 8 * S, 40]])))
    ]));
    expect(r.song.patterns[0].parts.tune.map((n) => n.note)).toEqual([106, 88, 84]);
    expect(r.song.patterns[0].parts.bass.map((n) => n.note)).toEqual([36, 40]);
    expect(noteOf(r, 'range-down').values).toEqual({ part: 'tune', n: 1 });
    expect(reportIds(r).filter((id) => id === 'range-down' || id === 'range-up')).toEqual(['range-down']);
    expect(validateSong(r.song).ok).toBe(true);
  });

  it('a part already in range is never moved, and the import never detunes the song', () => {
    const r = importMIDI(band());
    expect(reportIds(r).some((id) => /^range-/.test(id))).toBe(false);
    expect(r.song.patterns[0].parts.tune.map((n) => n.note)).toEqual([76, 79, 81, 79]);
    expect(r.song.tuning.detune).toBe(undefined);
    const high = importMIDI(midi(96, [track(notes(0, [[0, S, 119], [S, S, 118]]))]));
    expect(high.song.tuning.detune).toBe(undefined);
  });

  it('on the Pentagon the same rule holds at its own clock', () => {
    // At 1,750,000 Hz note 119 has a period of 13.8 and note 107 one of 27.7 [C: 1,750,000 / (16 x 7,902) and / (16 x 3,951)],
    // so one octave down brings both into range.
    const r = importMIDI(midi(96, [track(notes(0, [[0, S, 119], [S, S, 107]]))]), { machine: 'PENTAGON' });
    expect(noteOf(r, 'range-down').values).toEqual({ part: 'tune', n: 1 });
    expect(r.song.patterns[0].parts.tune.map((n) => n.note)).toEqual([107, 95]);
  });

  it('every sentence the report can hold has its words, and the one-item forms', () => {
    expect(App.ui.hasString('midi.import.balanced')).toBe(true);
    expect(App.ui.hasString('midi.import.balanced.one')).toBe(true);
    const ui = App.ui;
    ['range-down', 'range-up', 'range-down.one', 'range-up.one', 'part.tune', 'part.chords', 'part.bass']
      .forEach((id) => expect(ui.hasString('midi.import.' + id)).toBe(true));
  });
});

// Loudness balance and auto stereo (OPT-003, docs/08-sound-optimisation.md
// "Import optimisation"): after range fitting, in the same import (one undo
// step), the Tune, the Chords and the Bass are moved by whole levels
// towards the middle of the three, measured as each part's RMS over the
// frames it sounds; the report says how many parts were moved. Auto stereo
// puts the Bass in the centre.
describe('a MIDI song is balanced and spread after range fitting (OPT-003)', () => {
  // A tune of two long notes, whose sound fades as it is held, over a bass
  // of short notes: the bass is the louder by about 3.7 dB [M: 29 November
  // 2026, -23.7 against -27.3 dB of full scale, App.optimise.partLoudness].
  const fadingTune = () => midi(96, [
    track(notes(0, [[0, 16 * S, 76], [16 * S, 16 * S, 79]])),
    track([program(2, 33)].concat(notes(2, Array.from({ length: 32 }, (_, i) => [i * S, S / 2, 36]))))
  ]);

  it('a part louder than the others is moved down a level, and the report says how many parts were moved', () => {
    const r = importMIDI(fadingTune());
    const p = r.song.patterns[0].parts;
    expect(p.bass.every((n) => n.loudness === 14)).toBe(true);
    // The tune, already at full level, cannot go up: it is not moved.
    expect(p.tune.every((n) => n.loudness === undefined)).toBe(true);
    expect(noteOf(r, 'balanced').values).toEqual({ n: 1 });
    expect(validateSong(r.song).ok).toBe(true);
  });

  it('a song already balanced is left as it was and the report says nothing of it', () => {
    const r = importMIDI(band());
    expect(noteOf(r, 'balanced')).toBe(undefined);
    expect(r.song.patterns[0].parts.tune.every((n) => n.loudness === undefined)).toBe(true);
  });

  it('the Bass is in the centre: the planner keeps it on C, so the spread is ACB', () => {
    expect(importMIDI(band()).song.target.stereo).toBe('ACB');
    expect(importMIDI(fadingTune(), { machine: 'PENTAGON' }).song.target.stereo).toBe('ACB');
  });
});

// Merged channels keep their extra notes (VCH-007, VCH-010): where notes are
// struck together in the Tune or the Bass, the part keeps one and the others
// go to the Chords, where the Chords have room on that step; the planner
// then plays them as the chord (its arpeggio or shared notes). A chord the
// planner gives no frame and no shared note is not placed.
describe('notes struck together in the Tune or the Bass are kept as chord notes', () => {
  // A tune of two-note intervals, a bass with an octave on its first note,
  // no chord channel.
  const dyads = () => midi(96, [
    track([program(0, 73)].concat(notes(0, [[0, 4 * S, 76], [0, 4 * S, 72], [4 * S, 4 * S, 79], [4 * S, 4 * S, 74], [8 * S, 8 * S, 77]]))),
    track([program(2, 33)].concat(notes(2, [[0, 8 * S, 36], [0, 8 * S, 48], [8 * S, 8 * S, 41]])))
  ]);

  it('the Tune keeps the highest and the Bass the lowest; the others are the chord on that step, each to the next', () => {
    const r = importMIDI(dyads());
    expect(validateSong(r.song).ok).toBe(true);
    const p = r.song.patterns[0].parts;
    expect(p.tune.map((n) => [n.row, n.note])).toEqual([[0, 76], [4, 79], [8, 77]]);
    expect(p.bass.map((n) => [n.row, n.note])).toEqual([[0, 36], [8, 41]]);
    // Step 0: the Tune's 72 and the Bass's 48; step 4: the Tune's 74.
    expect(p.chords.map((n) => [n.row, n.length, n.note])).toEqual([[0, 4, 48], [0, 4, 72], [4, 4, 74]]);
    expect(noteOf(r, 'together-kept').values).toEqual({ n: 3 });
    expect(noteOf(r, 'together')).toBe(undefined);
  });

  it('they join a chord starting on the same step up to three notes; the rest, and any on a chord still sounding, are left out', () => {
    const r = importMIDI(midi(96, [
      track([program(0, 73)].concat(notes(0, [[0, 4 * S, 76], [0, 4 * S, 72], [4 * S, 4 * S, 79], [4 * S, 4 * S, 74]]))),
      track([program(1, 0)].concat(notes(1, [[0, 8 * S, 60], [0, 8 * S, 64], [0, 8 * S, 55], [S, 6 * S, 50], [S, 6 * S, 53], [S, 6 * S, 57]]))),
      track([program(2, 33)].concat(notes(2, [[0, 8 * S, 36], [0, 8 * S, 43]])))
    ]));
    const p = r.song.patterns[0].parts;
    // Step 0's chord already has three notes: 72 and 43 are left out. The
    // chord channel's own chord at step 1 ends the first; step 4's 74 is
    // inside it and left out.
    expect(p.chords.filter((n) => n.row === 0).map((n) => n.note)).toEqual([55, 60, 64]);
    expect(p.chords.some((n) => n.note === 74 || n.note === 72 || n.note === 43)).toBe(false);
    expect(noteOf(r, 'together').values).toEqual({ n: 3 });
    expect(noteOf(r, 'together-kept')).toBe(undefined);
  });

  it('a chord with room on its step takes them, still three notes at most', () => {
    const r = importMIDI(midi(96, [
      track([program(0, 73)].concat(notes(0, [[0, 4 * S, 79], [0, 4 * S, 72], [0, 4 * S, 67]]))),
      track([program(1, 0)].concat(notes(1, [[0, 4 * S, 60], [0, 4 * S, 64], [8 * S, 4 * S, 62], [8 * S, 4 * S, 65]])))
    ]));
    const p = r.song.patterns[0].parts;
    // 67 and 72 struck under the Tune's 79; the chord of 60 and 64 has room
    // for one: the lowest, 67, as a chord keeps its three lowest.
    expect(p.chords.filter((n) => n.row === 0).map((n) => n.note)).toEqual([60, 64, 67]);
    expect(noteOf(r, 'together-kept').values).toEqual({ n: 1 });
    expect(noteOf(r, 'together').values).toEqual({ n: 1 });
  });

  it('a note struck with its own copy is one note: not kept twice', () => {
    const r = importMIDI(midi(96, [track([program(0, 73)].concat(notes(0, [[0, 4 * S, 76], [0, 4 * S, 76], [0, 4 * S, 72], [0, 4 * S, 72]])))]));
    const p = r.song.patterns[0].parts;
    expect(p.tune.map((n) => n.note)).toEqual([76]);
    expect(p.chords.map((n) => n.note)).toEqual([72]);
    expect(noteOf(r, 'together-kept').values).toEqual({ n: 1 });
    expect(noteOf(r, 'together').values).toEqual({ n: 2 });
  });

  it('a chord the planner gives no frame and no shared note is not placed, and is counted as left out', () => {
    const plan = App.allocator.plan;
    // A planner that gives the Chords nothing.
    App.allocator.plan = (input) => {
      const out = plan(input);
      out.lanes = out.lanes.map((l) => l.map((x) => (x && x.split('+').indexOf('chords') !== -1 ? null : x)));
      out.report.decisions = out.report.decisions.filter((d) => d.part !== 'chords');
      return out;
    };
    let r;
    try { r = importMIDI(dyads()); } finally { App.allocator.plan = plan; }
    expect(r.song.patterns[0].parts.chords).toEqual([]);
    expect(noteOf(r, 'together-kept')).toBe(undefined);
    expect(noteOf(r, 'together').values).toEqual({ n: 3 });
    expect(validateSong(r.song).ok).toBe(true);
  });

  // A chord still sounding with fewer than three notes: the kept notes join
  // it from that step where they are at least as many as its notes still
  // sounding, which are struck again there. The chord is split at the step
  // into its own notes plus the kept ones, so its length and its own notes
  // stay. A full chord is never cut short or changed.
  const sounding = (chord, tune) => midi(96, [
    track([program(0, 73)].concat(notes(0, tune))),
    track([program(1, 0)].concat(notes(1, chord.concat([[12 * S, 4 * S, 62], [12 * S, 4 * S, 65], [12 * S, 4 * S, 69]]))))
  ]);
  const held = [[0, 8 * S, 60], [0, 2 * S, 64]];
  const chordsOf = (r, rows) => r.song.patterns[0].parts.chords.filter((n) => rows(n.row)).map((n) => [n.row, n.length, n.note]);

  it('they join a chord still sounding with room: the chord is split at the step, keeping its length and its own notes', () => {
    const r = importMIDI(sounding(held, [[0, 4 * S, 76], [4 * S, 4 * S, 79], [4 * S, 4 * S, 72], [4 * S, 4 * S, 67], [8 * S, 4 * S, 74]]));
    expect(validateSong(r.song).ok).toBe(true);
    expect(r.song.patterns[0].parts.tune.map((n) => [n.row, n.note])).toEqual([[0, 76], [4, 79], [8, 74]]);
    // 60 still sounds at step 4 (64 has ended): 67 and 72 join it there.
    expect(chordsOf(r, (row) => row < 12)).toEqual([[0, 4, 60], [0, 2, 64], [4, 4, 60], [4, 4, 67], [4, 4, 72]]);
    expect(noteOf(r, 'together-kept').values).toEqual({ n: 2 });
    expect(noteOf(r, 'together')).toBe(undefined);
  });

  it('a sounding chord takes only what it has room for, the lowest first; fewer kept notes than notes struck again, and a full chord, are left alone', () => {
    const r = importMIDI(sounding(held, [[0, 2 * S, 76], [2 * S, 2 * S, 79], [2 * S, 2 * S, 72], [2 * S, 2 * S, 67], [2 * S, 2 * S, 65], [8 * S, 4 * S, 77], [12 * S, 2 * S, 81], [12 * S, 2 * S, 74]]));
    // Step 2: room for two beside 60; 65 and 67 join, 72 is left out.
    expect(chordsOf(r, (row) => row < 12)).toEqual([[0, 2, 60], [0, 2, 64], [2, 6, 60], [2, 2, 65], [2, 2, 67]]);
    // Step 12's chord is full: 74 is left out and the chord keeps its length.
    expect(chordsOf(r, (row) => row >= 12)).toEqual([[12, 4, 62], [12, 4, 65], [12, 4, 69]]);
    expect(noteOf(r, 'together-kept').values).toEqual({ n: 2 });
    expect(noteOf(r, 'together').values).toEqual({ n: 2 });

    // Two notes still sounding and one kept note: striking two again for
    // one is not done; the chord stays whole and the note is left out.
    const two = importMIDI(sounding([[0, 8 * S, 60], [0, 8 * S, 64]], [[0, 4 * S, 76], [4 * S, 4 * S, 79], [4 * S, 4 * S, 67], [8 * S, 4 * S, 74]]));
    expect(chordsOf(two, (row) => row < 12)).toEqual([[0, 8, 60], [0, 8, 64]]);
    expect(noteOf(two, 'together').values).toEqual({ n: 1 });
    expect(noteOf(two, 'together-kept')).toBe(undefined);
  });

  it('a sounding chord takes kept notes at each step with room, its own notes running on to their end', () => {
    const r = importMIDI(sounding(held, [[0, 2 * S, 76], [2 * S, 2 * S, 79], [2 * S, 2 * S, 71], [2 * S, 2 * S, 67], [5 * S, 2 * S, 77], [5 * S, 2 * S, 69], [8 * S, 4 * S, 74]]));
    expect(validateSong(r.song).ok).toBe(true);
    expect(chordsOf(r, (row) => row < 12)).toEqual([
      [0, 2, 60], [0, 2, 64], [2, 3, 60], [2, 2, 67], [2, 2, 71], [5, 3, 60], [5, 2, 69]
    ]);
    expect(noteOf(r, 'together-kept').values).toEqual({ n: 3 });
  });

  it('every report line has its words, with the one-item form', () => {
    const words = {
      'together-kept': ['{n} notes played with another in the Tune or the Bass are kept in the Chords.', '{n} notes played at the same time in the tune or the bass are kept in the chords.'],
      'together-kept.one': ['1 note played with another in the Tune or the Bass is kept in the Chords.', '1 note played at the same time in the tune or the bass is kept in the chords.'],
      'together': ['{n} notes played with another in the Tune or the Bass are left out, because the Chords had no room for them.', '{n} notes played at the same time in the tune or the bass are left out: there was no room for them.'],
      'together.one': ['1 note played with another in the Tune or the Bass is left out, because the Chords had no room for it.', '1 note played at the same time in the tune or the bass is left out: there was no room for it.']
    };
    ['midi', 'musicxml'].forEach((f) => {
      Object.keys(words).forEach((id) => {
        expect(App.ui.hasString(f + '.import.' + id), f + ' ' + id).toBe(true);
        expect(App.ui.hasString('placeholder.' + f + '.import.' + id), f + ' ' + id).toBe(false);
        expect(['pro', 'simple'].map((v) => App.ui.t(f + '.import.' + id, { n: 3 }, v))).toEqual(words[id].map((w) => w.replace('{n}', '3')));
      });
    });
  });
});

describe('quick drum notes inside one step (drum rolls, 7 December 2026)', () => {
  const drumsOf = (list) => importMIDI(midi(96, [track([tempo(0, 120), meter(0, 4, 4)]), track(notes(9, list))])).song.patterns[0].parts.drums;
  it('two, three or four evenly spaced snare notes in a step are one hit with that roll', () => {
    expect(drumsOf([[0, 6, 38], [6, 6, 38], [12, 6, 38], [18, 6, 38]])).toEqual([{ row: 0, drum: 'snare', roll: 4 }]);
    expect(drumsOf([[S, 8, 38], [S + 8, 8, 38], [S + 16, 8, 38]])).toEqual([{ row: 1, drum: 'snare', roll: 3 }]);
  });
  it('six evenly spaced notes in a step are no roll: rolls are 2, 3 or 4 hits', () => {
    const r = importMIDI(midi(96, [track([tempo(0, 120), meter(0, 4, 4)]), track(notes(9, [0, 4, 8, 12, 16, 20].map((t) => [t, 4, 38])))]));
    expect(r.ok).toBe(true);
    expect(validateSong(r.song).ok).toBe(true);
    expect(r.song.patterns[0].parts.drums.some((h) => h.roll !== undefined)).toBe(false);
  });
});

describe('a four-note chord that is exactly a seventh chord is kept (D0k, 7 December 2026)', () => {
  // The band, its chords channel playing the given chords (notes struck together), two bars.
  function withChords(list) {
    return importMIDI(midi(96, [
      track([tempo(0, 120), meter(0, 4, 4)]),
      track([program(0, 73)].concat(notes(0, [[0, 4 * S, 76], [4 * S, 4 * S, 79], [8 * S, 8 * S, 81], [16 * S, 16 * S, 79]]))),
      track([program(1, 0)].concat(notes(1, list.flatMap((c, i) => c.map((n) => [i * 16 * S, 16 * S, n]))))),
      track([program(2, 33)].concat(notes(2, [[0, 8 * S, 33], [8 * S, 8 * S, 40], [16 * S, 16 * S, 31]])))
    ]));
  }
  const chordRows = (r) => {
    const by = {};
    r.song.patterns[0].parts.chords.forEach((n) => (by[n.row] = by[n.row] || []).push(n.note));
    return Object.keys(by).map(Number).sort((a, b) => a - b).map((row) => by[row].sort((a, b) => a - b));
  };
  it('Am7, Cmaj7 and G7 keep all four notes, as written, in any order of their notes', () => {
    const r = withChords([[57, 60, 64, 67], [60, 64, 67, 71]]);
    expect(r.ok).toBe(true);
    expect(validateSong(r.song).ok).toBe(true);
    expect(chordRows(r)).toEqual([[57, 60, 64, 67], [60, 64, 67, 71]]);
    expect(reportIds(r)).not.toContain('chord-notes');
    // G7 with its third lowest (B D F G), and Am7 with its fifth lowest (E G A C).
    expect(chordRows(withChords([[59, 62, 65, 67], [64, 67, 69, 72]]))).toEqual([[59, 62, 65, 67], [64, 67, 69, 72]]);
  });
  it('any other chord of four notes keeps its three lowest, as before, and says so', () => {
    // Cdim7 (C Eb Gb A), Cadd9 (C D E G), and a C7 with its root doubled (five notes).
    const r = withChords([[60, 63, 66, 69], [60, 62, 64, 67]]);
    expect(chordRows(r)).toEqual([[60, 63, 66], [60, 62, 64]]);
    expect(noteOf(r, 'chord-notes').values.n).toBe(2);
    expect(chordRows(withChords([[48, 60, 64, 67, 70]]))).toEqual([[48, 60, 64]]);
  });
  it('C6 (C E G A) holds the notes of Am7, so it is kept whole as they are', () => {
    expect(chordRows(withChords([[60, 64, 67, 69]]))).toEqual([[60, 64, 67, 69]]);
  });
});
