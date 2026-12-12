// SPDX-License-Identifier: GPL-3.0-or-later
// A recording for the Copy a whole song browser tests and review pictures:
// a tune of plucked notes over a bass with a beat of kick, snare and hi-hat,
// 16 bits, one channel, 44,100 Hz, our own sounds made each time (the band of
// tests/helpers/recordings.js). `silent` makes the same length of nothing.
'use strict';
const R = require('./recordings.js');

function bandWav(seconds, silent) {
  const bpm = 120;
  const stepS = 60 / bpm / 4;
  const steps = Math.floor(seconds / stepS) - 4;
  const melody = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69];
  const tune = [], bass = [], beat = [];
  for (let bar = 0; bar * 16 < steps - 16; bar++) {
    melody.forEach((n, i) => tune.push([bar * 16 + i, 1, n]));
    const root = [45, 41, 43, 40][bar % 4];
    bass.push([bar * 16, 8, root]);
    bass.push([bar * 16 + 8, 8, root + 7]);
    for (let s = 0; s < 16; s += 4) { beat.push([bar * 16 + s, s % 8 === 0 ? 'kick' : 'snare']); beat.push([bar * 16 + s + 2, 'hat']); }
  }
  const x = silent ? R.silence(seconds) : R.band({ bpm, steps, tune, bass, beat }).samples;
  const n = x.length;
  const bytes = new Uint8Array(44 + n * 2);
  const v = new DataView(bytes.buffer);
  const text = (at, t) => { for (let i = 0; i < t.length; i++) bytes[at + i] = t.charCodeAt(i); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R.RATE, true);
  v.setUint32(28, R.RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return bytes;
}

module.exports = { bandWav };
