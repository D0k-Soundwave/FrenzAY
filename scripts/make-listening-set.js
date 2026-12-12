// SPDX-License-Identifier: GPL-3.0-or-later
// Makes the listening set: each real song in tests/golden/pt3 as sound, to
// play beside the same song in another player. Run with
//   node scripts/make-listening-set.js
//
// Written to capture-out/ (not kept in the repository):
//   <song>.ours.wav      the song once through and its loop once more, no
//                        fade, 16 bits, in the song's own stereo spread
//   moonlight.mono.wav   one song in mono
//
// A song's loop is played once more so that the join at the loop point can
// be heard. Prints one line per file: length, size, loudest sample.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, ROOT } = require('./app-loader.js');

const App = loadApp(['formats']);
const { importPT3, exportWAV } = App.formats;
const { sequenceSong } = App.core;

const SONGS = path.join(ROOT, 'tests', 'golden', 'pt3');
const OUT = path.join(ROOT, 'capture-out');
const MONO = 'moonlight';

function write(name, song, frames, loop, stereo) {
  const made = exportWAV(frames, {
    ...App.core.soundOf(song), stereo: stereo.stereo, stereoWidth: stereo.stereoWidth,
    loopFrame: loop, loops: 1,
  });
  if (!made.ok) throw new Error(name + ': ' + made.error);
  fs.writeFileSync(path.join(OUT, name), made.bytes);
  console.log([
    name, stereo.stereo, frames.length + ' frames', 'loop from ' + loop,
    made.seconds.toFixed(1) + ' s', (made.bytes.length / 1048576).toFixed(1) + ' MB',
    'loudest ' + made.peak.toFixed(3), made.clipped + ' held',
  ].join(' | '));
}

fs.mkdirSync(OUT, { recursive: true });
for (const file of fs.readdirSync(SONGS).filter((f) => f.endsWith('.pt3')).sort()) {
  const name = path.basename(file, '.pt3');
  const song = importPT3(fs.readFileSync(path.join(SONGS, file))).song;
  const played = sequenceSong(song);
  const loop = played.loopFrame;
  write(name + '.ours.wav', song, played.frames, loop, App.core.stereoOf(song));
  if (name === MONO) write(name + '.mono.wav', song, played.frames, loop, { stereo: 'MONO' });
}
