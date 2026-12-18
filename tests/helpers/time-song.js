// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. A song for the time bar's browser tests:
// blocks of Simple view's parts at a real tempo, the way a user writes them.
// Run in the page: pass the function's source to page.evaluate.
'use strict';
/* global window */

// Runs in the page. blocks: how many; rows: rows a block; bpm: tempo.
function buildSong(blocks, rows, bpm) {
  const core = window.App.core;
  const song = core.createSong({ rows: rows, speed: 6 });
  song.bpm = bpm;
  song.patterns = [];
  song.positions = [];
  const names = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Outro', 'Bridge'];
  for (let b = 0; b < blocks; b++) {
    const tune = [], chords = [], bass = [], drums = [];
    for (let r = 0; r < rows; r += 4) tune.push({ row: r, length: 2, note: 60 + ((r / 4 + b) % 7) });
    chords.push({ row: 0, length: rows / 2, note: 57 }, { row: rows / 2, length: rows / 2, note: 53 });
    for (let r = 0; r < rows; r += 8) bass.push({ row: r, length: 8, note: 45 });
    for (let r = 0; r < rows; r += 4) drums.push({ row: r, drum: 'kick' });
    for (let r = 2; r < rows; r += 4) drums.push({ row: r, drum: 'hat' });
    song.patterns.push({
      name: names[b % names.length], rows: rows,
      channels: Object.fromEntries(['1A', '1B', '1C'].map((a) => [a, new Array(rows).fill(null)])),
      parts: { tune: tune, chords: chords, bass: bass, drums: drums }
    });
    song.positions.push(b);
  }
  return song;
}

module.exports = { buildSong };
