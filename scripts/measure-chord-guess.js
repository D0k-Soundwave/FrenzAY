// SPDX-License-Identifier: GPL-3.0-or-later
// The chord-name guess (src/notation/harmony.js) measured against the
// chord tracks of the demo and example songs: each song's chord track taken
// away, its bars guessed, and each bar's guess set beside the chord the
// track had there (a bar's own chord, the first half's where it is split).
// Three listenings: every part; the Chords part taken away too (the Tune
// and the Bass, as a song written by hand often is); the Tune alone.
// A measuring tool only: nothing here is shipped.
//
//   node scripts/measure-chord-guess.js
'use strict';
const { load } = require('../tests/helpers/harness.js');

['src/presets/beats.js', 'src/presets/chord-sets.js', 'src/presets/sound-library.js', 'src/presets/styles.js', 'src/presets/songs.js',
  'src/ui/sounds-model.js', 'src/ui/start-model.js', 'src/notation/drum-sound.js', 'src/notation/draw-model.js',
  'src/notation/rhythm.js', 'src/notation/pitch.js', 'src/notation/frets.js', 'src/notation/tab.js', 'src/notation/score.js'].forEach((f) => load(f));
const App = load('src/notation/harmony.js');
const notation = App.notation;

// Each listening: the parts kept.
const LISTENINGS = {
  all: null,
  'no chords part': ['tune', 'bass', 'drums'],
  'tune alone': ['tune', 'drums']
};

function measure(keep) {
  const rows = [];
  [App.presets.songs.demo].concat(App.presets.songs.examples).forEach((def) => {
    const song = App.ui.startModel.buildSong(def);
    const truth = notation.chordSymbols(song, notation.buildScore(song, {}), { guess: false });
    song.patterns.forEach((p) => {
      p.chords = [];
      if (keep) Object.keys(p.parts || {}).forEach((k) => { if (keep.indexOf(k) === -1) p.parts[k] = []; });
      if (keep) Object.keys(p.channels || {}).forEach((a) => { p.channels[a] = p.channels[a].map(() => null); });
    });
    const score = notation.buildScore(song, {});
    const guessed = notation.chordSymbols(song, score, {});
    const byMeasure = {};
    guessed.forEach((g) => { byMeasure[g.measure] = g.name; });
    let bars = 0, right = 0, unnamed = 0;
    const seen = {};
    truth.forEach((c) => {
      if (seen[c.measure] || c.row !== 0) return;   // a bar's own chord, once
      seen[c.measure] = true;
      bars++;
      const g = byMeasure[c.measure];
      if (g === undefined) unnamed++;
      else if (g === c.name) right++;
    });
    rows.push({ id: def.id, bars, right, unnamed });
  });
  return rows;
}

Object.keys(LISTENINGS).forEach((name) => {
  const rows = measure(LISTENINGS[name]);
  const total = rows.reduce((t, r) => ({ bars: t.bars + r.bars, right: t.right + r.right, unnamed: t.unnamed + r.unnamed }), { bars: 0, right: 0, unnamed: 0 });
  console.log(name + ': ' + total.right + ' of ' + total.bars + ' bars right (' + (100 * total.right / total.bars).toFixed(1) + '%), '
    + total.unnamed + ' left unnamed, ' + (total.bars - total.right - total.unnamed) + ' wrong');
  if (process.argv.includes('--songs')) rows.forEach((r) => console.log('  ' + r.id + ' ' + r.right + '/' + r.bars + ' unnamed ' + r.unnamed));
});
