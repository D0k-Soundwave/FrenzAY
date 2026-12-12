// SPDX-License-Identifier: GPL-3.0-or-later
// A sound file made for the Copy a sound browser tests and review pictures:
// plucked notes and noise hits, 16 bits, one channel, 44,100 Hz, our own
// sounds made each time. `events` are { at, hz } for a note and { at } for a
// hit, `at` in seconds; the file is `seconds` long.
'use strict';

const RATE = 44100;
const DEFAULT = [{ at: 0.2, hz: 220 }, { at: 0.7, hz: 329.63 }, { at: 1.2 }];

function makeWav(events, seconds) {
  const list = events || DEFAULT;
  const n = Math.round((seconds || 1.8) * RATE);
  const x = new Float32Array(n);
  let s = 12345;
  for (const e of list) {
    const base = Math.round(e.at * RATE);
    if (e.hz) {
      for (let i = 0; i < 0.35 * RATE && base + i < n; i++) {
        const t = i / RATE;
        let v = 0;
        for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * h * e.hz * t) / h;
        x[base + i] += 0.3 * v * Math.min(1, t / 0.005) * Math.exp(-t / 0.08);
      }
    } else {
      for (let i = 0; i < 0.25 * RATE && base + i < n; i++) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        x[base + i] += 0.5 * (s / 0x40000000 - 1) * Math.exp(-(i / RATE) / 0.04);
      }
    }
  }
  const bytes = Buffer.alloc(44 + n * 2);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(36 + n * 2, 4); bytes.write('WAVE', 8); bytes.write('fmt ', 12);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return bytes;
}

module.exports = { makeWav, RATE };
