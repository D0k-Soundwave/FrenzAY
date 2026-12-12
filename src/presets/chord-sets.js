// SPDX-License-Identifier: CC0-1.0
// Chord sets and what Fill for me writes (Simple slice 4b), as
// docs/design/presets/chord-sets.md (version 1, 23 November 2026) writes
// them. Common chord progressions are musical building blocks anyone may
// use; none is taken from a particular song. This data is CC0 1.0: it
// becomes part of users' songs (docs/09-licensing.md). Loaded the first
// time Fill for me or the chord sets are used (NFR-008).
//
// A set is four chords, one a bar, each as semitones up from the set's
// home note and its kind (chord-sets.md 1: I = 0, bIII = 3, IV = 5,
// V = 7, bVI = 8, vi = 9, bVII = 10): M major, m minor, and the seventh
// chords 7, maj7 and m7 (D0k, 7 December 2026; no set here uses them yet).
//
// A bass line is one bar of 16 steps: R the chord's root, 5 its fifth, 8
// the root an octave up, 3 the chord's third, 6 the key's sixth above the
// root, '.' nothing; each note lasts until the next or the bar's end. A
// line may have its own form for three beats to the bar (`waltz`).
//
// A chord part puts the chord's notes (three, or four for a seventh chord) on the Chords: `held`, one
// chord a bar; `stabs`, short chords on beats 2 and 4; `pulse`, a short
// chord every eighth note.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  var KINDS = { M: 'major', m: 'minor', 7: 'seventh', maj7: 'majorSeventh', m7: 'minorSeventh' };
  function set(id, name, mode, list) {
    return {
      id: id, name: name, mode: mode,
      chords: list.map(function (c) {
        if (!Object.prototype.hasOwnProperty.call(KINDS, c[1])) throw new Error('chord set ' + id + ': no chord kind ' + c[1]);
        return { step: c[0], quality: KINDS[c[1]] };
      })
    };
  }

  presets.chordSets = {
    // makeSet(id, name, mode, [[step, 'M'|'m'|'7'|'maj7'|'m7'], ...]) -> a set.
    makeSet: set,
    sets: [
      set('pop', 'Pop', 'major', [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']]),
      set('sadBallad', 'Sad ballad', 'minor', [[0, 'm'], [5, 'm'], [0, 'm'], [7, 'M']]),
      set('adventure', 'Adventure', 'major', [[0, 'M'], [10, 'M'], [5, 'M'], [0, 'M']]),
      set('bossFight', 'Boss fight', 'minor', [[0, 'm'], [8, 'M'], [10, 'M'], [7, 'M']]),
      set('synthwave', 'Synthwave', 'minor', [[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']]),
      set('darkwave', 'Darkwave', 'minor', [[0, 'm'], [8, 'M'], [5, 'm'], [7, 'm']]),
      // The twelve of docs/design/presets/more-styles.md 4: steps up from the
      // home note, as above (bII = 1, bIII = 3, iii = 4, IV = 5, V = 7).
      set('sciFi', 'Sci-fi', 'minor', [[0, 'm'], [1, 'M'], [0, 'm'], [10, 'M']]),
      set('trance', 'Trance', 'minor', [[0, 'm'], [10, 'M'], [8, 'M'], [10, 'M']]),
      set('drumAndBass', 'Drum and bass', 'minor', [[0, 'm'], [0, 'm'], [8, 'M'], [10, 'M']]),
      set('italo', 'Italo', 'minor', [[0, 'm'], [5, 'm'], [10, 'M'], [3, 'M']]),
      set('baroque', 'Baroque', 'major', [[0, 'M'], [7, 'M'], [9, 'm'], [4, 'm']]),
      set('spooky', 'Spooky', 'minor', [[0, 'm'], [8, 'M'], [5, 'm'], [7, 'M']]),
      set('fanfare', 'Fanfare', 'major', [[0, 'M'], [5, 'M'], [7, 'M'], [0, 'M']]),
      set('funk', 'Funk', 'minor', [[0, 'm'], [5, 'M'], [0, 'm'], [5, 'M']]),
      // The only set longer than four bars: twelve, one a bar.
      set('blues', '12-bar blues', 'major', [[0, 'M'], [0, 'M'], [0, 'M'], [0, 'M'], [5, 'M'], [5, 'M'], [0, 'M'], [0, 'M'], [7, 'M'], [5, 'M'], [0, 'M'], [7, 'M']]),
      set('reggae', 'Reggae', 'major', [[0, 'M'], [5, 'M'], [7, 'M'], [5, 'M']]),
      set('metal', 'Metal', 'minor', [[0, 'm'], [8, 'M'], [10, 'M'], [0, 'm']]),
      set('lofi', 'Lo-fi', 'major', [[2, 'm'], [7, 'M'], [0, 'M'], [9, 'm']])
    ],
    // The first of each is the one Fill for me writes until another is chosen.
    bass: [
      { id: 'steady', steps: 'R...R...R...R...' },
      { id: 'rootFifth', steps: 'R.......5.......', waltz: 'R...5...5...' },
      { id: 'eighths', steps: 'R.R.R.R.R.R.R.R.' },
      { id: 'octaves', steps: 'R.8.R.8.R.8.R.8.' },
      { id: 'walking', steps: 'R...3...5...6...' },
      // More styles (more-styles.md 5). Boogie is written for a bar of 12
      // steps; in a bar of 16 it is the same shape over four beats [A].
      { id: 'offbeat', steps: '..R...R...R...R.' },
      { id: 'rolling', steps: 'R..R..R.R..R..R.' },
      { id: 'funky', steps: 'R..R.8..R.R.8...' },
      { id: 'boogie', steps: 'R..3..5..6..5..3', waltz: 'R..3..5..6..' }
    ],
    chords: [
      { id: 'held' },
      { id: 'stabs' },
      { id: 'pulse' }
    ],
    // Which set, bass line and chord part each style starter uses
    // (chord-sets.md 3); the Empty starter has none.
    starters: {
      gameLoop: { set: 'adventure', bass: 'walking', chords: 'stabs' },
      demoTune: { set: 'bossFight', bass: 'octaves', chords: 'pulse' },
      sciFi: { set: 'sciFi', bass: 'steady', chords: 'held' },
      drumAndBass: { set: 'drumAndBass', bass: 'rolling', chords: 'held' },
      italoDisco: { set: 'italo', bass: 'octaves', chords: 'pulse' },
      blues: { set: 'blues', bass: 'boogie', chords: 'held' },
      reggaeSka: { set: 'reggae', bass: 'rootFifth', chords: 'stabs' },
      metal: { set: 'metal', bass: 'eighths', chords: 'stabs' },
      lofiBeats: { set: 'lofi', bass: 'rootFifth', chords: 'held' }
    }
  };
})();
