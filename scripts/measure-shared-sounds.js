// SPDX-License-Identifier: GPL-3.0-or-later
// Measures sounds per note in the songs with parts (asked for on 26
// November 2026): how many of the sounds the compact fitter makes for each
// Simple test song are a later part of another sound (the same lines from
// some line on, looping at the same place), so that the note could use the
// other sound started at that line (#E2, start the sound at a line), and
// the most bytes that could save before the #E2 items (two bytes a note)
// and the #E2 part of the player. A measuring tool only.
//
//   node scripts/measure-shared-sounds.js
'use strict';

const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const simple = require('../tests/helpers/simple-songs.js');
const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;
for (const [name, o] of Object.entries(simple.SONGS)) {
  const song = simple.simpleSong(App, o);
  const fit = F.fitCompactSong(song);
  if (!fit.ok) { console.log(name, 'no fit', fit.reason); continue; }
  const S = fit.song.samples.map((s) => ({ loop: s.loop, lines: s.frames.map((l) => JSON.stringify(l)) }));
  let pairs = 0, bytes = 0;
  S.forEach((b, j) => {
    for (let a = 0; a < S.length; a++) {
      if (a === j) continue;
      const A = S[a];
      const k = A.lines.length - b.lines.length;
      if (k <= 0 || k > 255) continue;
      if (b.loop !== A.loop - k) continue;
      let ok = true;
      for (let i = 0; i < b.lines.length; i++) if (b.lines[i] !== A.lines[k + i]) { ok = false; break; }
      if (ok) { pairs++; bytes += 2 + b.lines.length * 2; break; }
    }
  });
  console.log(name, 'sounds', S.length, 'suffix sounds', pairs, '~bytes', bytes);
}
