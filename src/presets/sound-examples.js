// SPDX-License-Identifier: CC0-1.0
// Hear an example (SND-026; docs/design/my-sounds.md 3.2): one short pattern
// for each kind of sound, so a sound is heard doing its job. Our own
// patterns, none taken from a recording. This data is CC0 1.0: an example
// may be put into a user's song.
//
// `steps` is the length, four steps a beat (16 a bar). A melodic example is
// a list of notes: the row it starts on, its length in steps, and its pitch
// in semitones from the sound's root (the key's home note in the sound's
// own good range; in a minor key a major third or sixth is lowered). A
// `chord` row holds notes struck together; `minor` is
// the third and sixth a minor key takes. A drum example lists the rows the
// drum falls on, played at the sound's own note. A kit is a beat in the
// drum grid's letters (K kick, S snare, H hi-hat). Loaded with the Sounds
// stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  var n = function (row, length, pitch) { return { row: row, length: length, pitch: pitch }; };
  var c = function (row, length, pitches, minor) { return { row: row, length: length, chord: pitches, minor: minor }; };

  presets.soundExamples = Object.freeze({
    // A short tune of one bar, steps and a leap, ending on a held note.
    lead: { part: 'tune', steps: 16, notes: [n(0, 2, 0), n(2, 2, 2), n(4, 2, 4), n(6, 2, 2), n(8, 2, 7), n(10, 6, 4)] },
    // A one-bar bass line on the root and fifth, with an octave jump.
    bass: { part: 'bass', steps: 16, notes: [n(0, 3, 0), n(4, 2, 7), n(6, 2, 12), n(8, 3, 0), n(12, 2, 7), n(14, 2, 0)] },
    // Two held chords, one bar each: home, then the chord a fourth up.
    pad: { part: 'chords', steps: 32, notes: [c(0, 16, [0, 4, 7], [0, 3, 7]), c(16, 16, [5, 9, 12], [5, 8, 12])] },
    // One bar of chords as the sound plays them (its own arpeggio): home, then a fourth up.
    chord: { part: 'tune', steps: 16, notes: [n(0, 8, 0), n(8, 8, 5)] },
    // A one-bar broken chord.
    pluck: { part: 'tune', steps: 16, notes: [n(0, 2, 0), n(2, 2, 4), n(4, 2, 7), n(6, 2, 12), n(8, 2, 7), n(10, 2, 4), n(12, 4, 0)] },
    // A plain beat, this drum in its usual place, the rest silent.
    kick: { part: 'tune', steps: 16, hits: [0, 8] },
    snare: { part: 'tune', steps: 16, hits: [4, 12] },
    hat: { part: 'tune', steps: 16, hits: [0, 2, 4, 6, 8, 10, 12, 14] },
    tom: { part: 'tune', steps: 16, hits: [10, 12, 14] },
    // The sound played once, then once more a fifth higher.
    effect: { part: 'tune', steps: 16, notes: [n(0, 8, 0), n(8, 8, 7)] },
    // One bar of a plain beat on the whole kit.
    kit: { steps: 16, beat: { K: 'x.......x.......', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' } },
    // Three notes, low, middle and high in its range.
    other: { part: 'tune', steps: 16, notes: [n(0, 4, -12), n(5, 4, 0), n(10, 6, 12)] }
  });
})();
