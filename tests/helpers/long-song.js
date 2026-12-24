// SPDX-License-Identifier: GPL-3.0-or-later
// A song long enough for the memory banks (stream-player-spec.md 7,
// mixed-player-spec.md 9): n patterns of 64 rows at speed 1, every row a
// different note, volume and noise on every channel, so nothing repeats
// for a packer to find; one part, so the stream form is the one the
// automatic choice measures. Seeded, so every run makes the same song.
// Used with the App object the test has loaded.
'use strict';
const { rng } = require('./frames.js');

function longSong(core, seed, n) {
  const song = core.createSong({ rows: 64, speed: 1 });
  const next = rng(seed);
  for (let p = 1; p < n; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = Array.from({ length: n }, (_, i) => i);
  song.patterns.forEach((pat) => core.positionCells(pat).forEach((list) => {
    for (let r = 0; r < 64; r++) list[r] = { note: 24 + Math.floor(next() * 90), volume: 1 + Math.floor(next() * 15), noise: Math.floor(next() * 32) };
  }));
  song.parts = [{ id: 'p1', name: 'x', priority: 0 }];   // so the stream form is used
  return require('./song-held.js').held(core, song);
}

module.exports = { longSong };
