// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. `node tests/helpers/make-paced-midi.js
// [bars] [beats a minute]` writes tests/fixtures/midi/paced-long.mid: a
// standard MIDI file (format 1, 96 ticks a quarter, 4/4) of our own making,
// long and slow enough that importing it keeps the app working for a while
// (the import's time follows the song's length in frames more than its
// notes), so the paced-import browser test can see its progress and click
// during it.
// Five channels: a tune in eighths, two chord voices in halves, a bass in
// quarters and drums on channel 10, one track each after the tempo track.
// The notes come from fixed rules (no randomness), so the file is the same
// every time it is made. The music is released CC0 1.0, as everything in a
// user's song is.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const PPQ = 96;
// 512 bars at 10 beats a minute: about 2.6 s to import in Chromium and 7 s in
// Firefox from the folder [M, 4 Dec 2026, one run each, quiet machine]; a
// 60-note file took about 44 ms, gone before the test could look.
const BARS = 512;
const BPM = 10;

function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const long = (n) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];

function chunk(id, body) {
  return [...Buffer.from(id, 'latin1'), ...long(body.length), ...body];
}

// A track from a list of [tick, bytes] events (any order).
function track(events) {
  events.sort((a, b) => a[0] - b[0] || (a[1][0] & 0xf0) - (b[1][0] & 0xf0));
  const body = [];
  let at = 0;
  for (const [tick, bytes] of events) {
    body.push(...vlq(tick - at), ...bytes);
    at = tick;
  }
  body.push(0x00, 0xff, 0x2f, 0x00);
  return chunk('MTrk', body);
}

function note(events, ch, tick, len, n, vel) {
  events.push([tick, [0x90 | ch, n, vel]]);
  events.push([tick + len, [0x80 | ch, n, 0]]);
}

// Chord roots for each bar, round a I-vi-IV-V in C and its relatives.
const ROOTS = [48, 45, 41, 43, 48, 52, 41, 43];
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12];

function makeMidi(bars, bpm) {
  const us = Math.round(60e6 / bpm);
  const tempo = track([[0, [0xff, 0x51, 0x03, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]], [0, [0xff, 0x58, 0x04, 4, 2, 24, 8]]]);
  const tune = [];
  const chordA = [];
  const chordB = [];
  const bass = [];
  const drums = [];
  for (let bar = 0; bar < bars; bar++) {
    const root = ROOTS[bar % ROOTS.length];
    const start = bar * 4 * PPQ;
    for (let i = 0; i < 8; i++) {
      const step = SCALE[(bar * 3 + i * 5) % SCALE.length];
      note(tune, 0, start + i * (PPQ / 2), PPQ / 2 - 4, root + 24 + step, 96);
    }
    for (let h = 0; h < 2; h++) {
      note(chordA, 1, start + h * 2 * PPQ, 2 * PPQ - 8, root + 12 + 4, 70);
      note(chordB, 2, start + h * 2 * PPQ, 2 * PPQ - 8, root + 12 + 7, 70);
    }
    for (let q = 0; q < 4; q++) note(bass, 3, start + q * PPQ, PPQ - 8, root - 12 + (q % 2 ? 7 : 0), 100);
    for (let q = 0; q < 4; q++) {
      note(drums, 9, start + q * PPQ, PPQ / 4, q % 2 ? 38 : 36, 110);
      note(drums, 9, start + q * PPQ + PPQ / 2, PPQ / 4, 42, 80);
    }
  }
  const tracks = [tempo, track(tune), track(chordA), track(chordB), track(bass), track(drums)];
  const head = chunk('MThd', [0, 1, 0, tracks.length, 0, PPQ]);
  return Buffer.from([...head, ...tracks.flat()]);
}

if (require.main === module) {
  const bars = Number(process.argv[2]) || BARS;
  const bpm = Number(process.argv[3]) || BPM;
  const out = path.join(__dirname, '..', 'fixtures', 'midi', 'paced-long.mid');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const bytes = makeMidi(bars, bpm);
  fs.writeFileSync(out, bytes);
  console.log(out + ': ' + bars + ' bars at ' + bpm + ' beats a minute, ' + bytes.length + ' bytes');
}

module.exports = { makeMidi };
