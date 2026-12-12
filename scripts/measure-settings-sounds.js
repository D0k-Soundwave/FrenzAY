// SPDX-License-Identifier: GPL-3.0-or-later
// Measures whether sounds made from settings (docs/specs/compact-player-spec.md
// 15.3) could pay now that songs with parts reach the compact form
// (ADR-0023; asked for again on 26 November 2026). A sound made from
// settings is 8 bytes in place of its lines. This counts, in the compact
// data the exporter keeps for each Simple test song on both machines, every
// sound whose lines 15.3's fields could at most describe: one mixer for
// every line, no tone offsets (15.3's vibrato is in steps of the note
// table's period, which the app's vibrato in cents is not), no noise or
// envelope offset that moves, and a loudness that rises in a straight line
// to a peak, then only falls or holds, looping on its last line. It gives
// the most bytes such sounds could save. The player code 15.3 needs is
// 150 to 250 bytes [A: the size study's estimate], included only in songs
// that use it; a song pays only where its saving is larger. A measuring
// tool only.
//
//   node scripts/measure-settings-sounds.js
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
const word = (d, at) => d[at] | (d[at + 1] << 8);

function describable(d, at) {
  const kind = d[at] >> 6;
  if (kind === 2 || kind === 3) return false;          // tone offsets, or already settings
  const size = [1, 2][kind];
  const lines = (d[at] & 0x3f) + 1;
  const loop = d[at + 1];
  const vol = [];
  let mixer = null;
  for (let l = 0; l < lines; l++) {
    const b0 = d[at + 2 + l * size];
    const b1 = size > 1 ? d[at + 3 + l * size] : 0;
    const mix = b0 & 0x70;
    if (mixer === null) mixer = mix;
    if (mix !== mixer) return false;
    if (b1 & 0x20) return false;                         // an offset that moves
    if (b1 & 0xc0) return false;                         // a volume slide
    vol.push(b0 & 15);
  }
  if (loop !== lines - 1) return false;
  let i = 0;
  while (i + 1 < vol.length && vol[i + 1] > vol[i]) i++;
  if (i > 1) {
    const step = vol[1] - vol[0];
    for (let k = 1; k <= i; k++) if (vol[k] - vol[k - 1] !== step) return false;
  }
  for (let k = i + 1; k < vol.length; k++) if (vol[k] > vol[k - 1]) return false;
  return true;
}

let total = 0;
console.log('song (machine): form kept, sounds, sounds 15.3 could at most describe, the most bytes they could save');
for (const [name, o] of Object.entries(simple.SONGS)) {
  for (const machine of ['ZX128', 'PENTAGON']) {
    const song = simple.simpleSong(App, Object.assign({ machine }, o));
    const sp = F.buildSpectrum(song, { target: machine });
    const best = F.bestCompact(song, { target: machine });
    if (!best.ok) { console.log(`${name} (${machine}): no compact form: ${best.reason}`); continue; }
    const d = best.built.data;
    const T = { sounds: 0 };
    const u = F.compactUses(d);
    void u;
    // The sound table, read as the player reads it.
    const plain = !(d[4] & 0x80);
    const off = plain ? 0 : 1;
    const soundTable = word(d, 7 + off);
    const ornamentTable = word(d, 9 + off);
    let n = 0;
    let saving = 0;
    for (let s = soundTable; s < ornamentTable; s += 2) {
      T.sounds++;
      const at = word(d, s);
      if (!describable(d, at)) continue;
      n++;
      const size = [1, 2][d[at] >> 6];
      saving += Math.max(0, 2 + ((d[at] & 0x3f) + 1) * size - 8);
    }
    total += saving;
    console.log(`${name} (${machine}): ${sp.form}, ${T.sounds}, ${n}, ${saving}`);
  }
}
console.log('all: the most bytes 15.3 could save on these songs: ' + total);
