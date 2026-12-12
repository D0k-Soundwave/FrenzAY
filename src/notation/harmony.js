// SPDX-License-Identifier: GPL-3.0-or-later
// Chord names over the score (NOT-004, board desktop-15-notation, help
// text AZ): the chord track's names, and for the bars of a block with no
// chord track, names guessed from the notes in each bar, marked as
// guesses. Pure: no page. Loaded on first use (the notation group), after
// tab.js (the chord reader, chordName) and score.js.
//
//   App.notation.chordSymbols(song, score, { guess }) -> [{ step, measure,
//     row, name, guessed }] in song order: step is the row of the song
//     the name stands at, measure and row the same in the score's bars.
//     guess: false leaves the guessed names out (true when left out).
//   App.notation.guessChord(weights, low, key, before) -> { root,
//     quality } or null: the chord a bar's notes make. weights: twelve
//     numbers, the rows each pitch class sounds (C = 0); low: the same
//     for the lowest note sounding; before: the chord guessed for the bar
//     before, or null.
//   App.notation.barWeights(score, measure) -> { weights, low } of a
//     measure's pitched staves.
//
// Our own rules:
// - A chord track's names always win: a bar of the score that overlaps a
//   block with a chord track shows that block's chords (one a bar, or two
//   where the bar is split), never a guess.
// - A guess is a major or minor chord (a chord track may hold seventh
//   chords too, named as such; a guess stays one of the two). Each of
//   the 24 is scored by the rows its three notes sound in the bar, every
//   pitched staff counted, plus the rows its home note is the lowest note
//   sounding on a bass-clef staff (the bass names the chord: a C major
//   and an A minor share two notes, and the bass tells them apart).
// - A bar is named only when the best chord's notes sound for at least
//   MIN_SHARE of the bar's sounding rows; otherwise the bar is mostly
//   notes outside any one chord and no name is better than a wrong one.
// - Ties go to the chord of the bar before, then to a chord inside the
//   key, then to the lower home note, major before minor.
// - Names come from the chord reader (tab.js chordName), spelt by the key.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  // Measured against the 295 bars of the demo and example songs' chord
  // tracks, the tracks taken away [M, 3 December 2026,
  // scripts/measure-chord-guess.js]: every part 288 right, 7 wrong; the
  // Chords part taken away too 268 right, 27 wrong; the Tune alone 200
  // right, 75 wrong, 20 left unnamed.
  // The least share of a bar's sounding rows the guessed chord's notes
  // must cover [A: a half, a chord's notes sounding more than all the
  // others together; M, same date: 0.4 names nothing more, 0.6 leaves 26
  // more bars of the Tune alone unnamed and 5 of them were right].
  var MIN_SHARE = 0.5;
  // A row as the lowest note of a bass-clef staff counts this much again
  // for a chord's home note [A: once; M, same date: 0 gives 279 and 242
  // right where 1 gives 288 and 268, 2 gives 288 and 263]. Only bass-clef
  // staves count: a tune's lowest note is not a bass (counting it put the
  // Tune alone at 172 right, M, same date).
  var BASS = 1;
  var EPS = 1e-6;
  // The guess's two kinds; the chord track may hold seventh chords too,
  // named from App.core.chordShape.
  var SHAPES = { major: [0, 4, 7], minor: [0, 3, 7] };
  var MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  // A chord inside the key: its three notes on the key's scale (the
  // relative major's, so a minor key's natural seventh).
  function inKey(chord, key) {
    var major = mod12((key && key.fifths || 0) * 7);
    return SHAPES[chord.quality].every(function (i) { return MAJOR_SCALE.indexOf(mod12(chord.root + i - major)) !== -1; });
  }

  function barWeights(score, mi) {
    var weights = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var low = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var lowest = [];   // per row of the bar: the lowest note sounding
    score.staves.forEach(function (st) {
      if (st.kind !== 'pitched') return;
      var m = st.measures[mi];
      if (!m) return;
      m.voices.forEach(function (v) {
        v.events.forEach(function (e) {
          if (e.kind !== 'note') return;
          e.notes.forEach(function (n) {
            if (typeof n.midi !== 'number') return;
            weights[mod12(n.midi)] += e.rows;
            if (st.clef !== 'bass') return;
            for (var r = e.row; r < e.row + e.rows; r++) {
              if (lowest[r] === undefined || n.midi < lowest[r]) lowest[r] = n.midi;
            }
          });
        });
      });
    });
    lowest.forEach(function (midi) { if (midi !== undefined) low[mod12(midi)] += 1; });
    return { weights: weights, low: low };
  }

  function guessChord(weights, low, key, before) {
    var total = weights.reduce(function (t, w) { return t + w; }, 0);
    if (!(total > 0)) return null;
    var best = null;
    for (var root = 0; root < 12; root++) {
      ['major', 'minor'].forEach(function (quality) {
        var c = { root: root, quality: quality };
        var covered = SHAPES[quality].reduce(function (t, i) { return t + weights[mod12(root + i)]; }, 0);
        var score = covered + BASS * (low ? low[root] : 0);
        // Tie-breaks, each smaller than any row's worth.
        if (before && before.root === root && before.quality === quality) score += 4 * EPS;
        if (inKey(c, key)) score += 2 * EPS;
        if (!best || score > best.score + EPS / 2) best = { chord: c, score: score, covered: covered };
      });
    }
    return best.covered >= MIN_SHARE * total ? best.chord : null;
  }

  function nameOf(chord, key) {
    var shape = App.core && App.core.chordShape ? App.core.chordShape(chord.quality) : SHAPES[chord.quality];
    var notes = (shape || SHAPES.major).map(function (i) { return 60 + chord.root + i; });
    // The chord track's own signs for sharp and flat, not # and b.
    return notation.chordName(notes, key).replace(/^([A-G])(#+|b+)/, function (m, letter, marks) {
      return letter + marks.replace(/#/g, '♯').replace(/b/g, '♭');
    });
  }

  function chordSymbols(song, score, options) {
    var o = options || {};
    var guess = o.guess !== false;
    var bar = score.rowsPerBar;
    var key = score.key;
    var perBar = (song.rowsPerBeat > 0 ? song.rowsPerBeat : 4) * (song.timeSignature && song.timeSignature.beats > 0 ? song.timeSignature.beats : 4);
    var half = Math.floor(perBar / 2);
    var out = [];
    var tracked = {};   // measures that overlap a block with a chord track
    var at = 0;
    song.positions.forEach(function (pi) {
      var p = song.patterns[pi];
      var list = (p.chords || []).slice().sort(function (a, b) { return a.bar - b.bar || (a.half || 0) - (b.half || 0); });
      if (list.length) {
        for (var mi = Math.floor(at / bar); mi * bar < at + p.rows; mi++) tracked[mi] = true;
        list.forEach(function (c) {
          var row = c.bar * perBar + (c.half === 1 ? half : 0);
          if (row >= p.rows) return;
          var step = at + row;
          out.push({ step: step, measure: Math.floor(step / bar), row: step % bar, name: nameOf(c, key), guessed: false });
        });
      }
      at += p.rows;
    });
    if (guess) {
      var before = null;
      for (var mi = 0; mi < score.measures; mi++) {
        if (tracked[mi]) { before = null; continue; }
        var w = barWeights(score, mi);
        var c = guessChord(w.weights, w.low, key, before);
        before = c;
        if (c) out.push({ step: mi * bar, measure: mi, row: 0, name: nameOf(c, key), guessed: true });
      }
    }
    out.sort(function (a, b) { return a.step - b.step; });
    return out;
  }

  notation.chordSymbols = chordSymbols;
  notation.guessChord = guessChord;
  notation.barWeights = barWeights;
})();
