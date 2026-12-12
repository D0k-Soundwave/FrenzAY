// SPDX-License-Identifier: GPL-3.0-or-later
// Test helpers: deterministic register-stream generators.
'use strict';

/** Mulberry32 seeded PRNG */
function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random but valid AY register frames (R1/R3/R5 4-bit, R6 5-bit, R8-10 5-bit, R13 4-bit or 0xFF = no write) */
function randomFrames(count, seed = 1) {
  const r = rng(seed);
  const b = (max) => Math.floor(r() * (max + 1));
  const frames = [];
  for (let i = 0; i < count; i++) {
    frames.push(Uint8Array.from([
      b(255), b(15), b(255), b(15), b(255), b(15),
      b(31), b(63), b(31), b(31), b(31), b(255), b(255),
      r() < 0.8 ? 0xff : b(15),
    ]));
  }
  return frames;
}

/** A frame playing one tone on channel A */
function toneFrame(period, volume = 15) {
  return Uint8Array.from([period & 0xff, (period >> 8) & 0x0f, 0, 0, 0, 0, 0, 0b111110, volume, 0, 0, 0, 0, 0xff]);
}

const ascii = (bytes, start, len) => String.fromCharCode(...bytes.slice(start, start + len));
const be32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const be16 = (b, o) => (b[o] << 8) | b[o + 1];

module.exports = { rng, randomFrames, toneFrame, ascii, be32, be16 };
