// SPDX-License-Identifier: GPL-3.0-or-later
// Compiled STC (Sound Tracker) files built by hand from the tables of
// docs/specs/stc-spec.md, for tests.
'use strict';

// One sample line: volume, pitch shift (0 to 4095), shift added to the
// period (true) or taken from it, noise period, tone off, noise off.
function line(volume, shift, add, noise, toneOff, noiseOff) {
  return [((shift >> 8) & 0x0f) << 4 | (volume & 0x0f),
    (noise & 0x1f) | (add ? 0x20 : 0) | (toneOff ? 0x40 : 0) | (noiseOff ? 0x80 : 0),
    shift & 0xff];
}

// A compiled STC file from its parts, laid out as the specification's
// header says: samples from byte 27, then the positions, the ornaments,
// the pattern table (ended by 255) and the channel data.
//   samples: [{ number, lines: [32 x line], repeat, length }]
//   ornaments: [{ number, steps: [32 x semitones] }]
//   positions: [[pattern, transposition]]
//   patterns: [{ number, channels: [bytes A, bytes B, bytes C] }]
function build(o) {
  const out = [];
  const word = (v) => { out.push(v & 0xff, (v >> 8) & 0xff); };
  out.push(o.delay || 3);
  word(0); word(0); word(0);   // filled in below
  const text = (o.text || 'SONG BY ST COMPILE').padEnd(18, ' ');
  for (let i = 0; i < 18; i++) out.push(text.charCodeAt(i) & 0xff);
  word(0);                     // total length: ignored by readers
  o.samples.forEach((s) => {
    out.push(s.number);
    for (let i = 0; i < 32; i++) out.push(...(s.lines[i] || line(0, 0, false, 0, true, true)));
    out.push(s.repeat, s.length);
  });
  const positionsAt = out.length;
  out.push(o.positions.length - 1);
  o.positions.forEach(([pattern, transposition]) => out.push(pattern, transposition & 0xff));
  const ornamentsAt = out.length;
  (o.ornaments || [{ number: 0, steps: [] }]).forEach((orn) => {
    out.push(orn.number);
    for (let i = 0; i < 32; i++) out.push((orn.steps[i] || 0) & 0xff);
  });
  const patternsAt = out.length;
  const records = [];
  o.patterns.forEach((p) => { records.push(out.length); out.push(p.number, 0, 0, 0, 0, 0, 0); });
  out.push(255);
  o.patterns.forEach((p, pi) => {
    p.channels.forEach((bytes, c) => {
      const at = out.length;
      out[records[pi] + 1 + c * 2] = at & 0xff;
      out[records[pi] + 2 + c * 2] = at >> 8;
      out.push(...bytes);
    });
  });
  out[1] = positionsAt & 0xff; out[2] = positionsAt >> 8;
  out[3] = ornamentsAt & 0xff; out[4] = ornamentsAt >> 8;
  out[5] = patternsAt & 0xff; out[6] = patternsAt >> 8;
  out[25] = out.length & 0xff; out[26] = out.length >> 8;
  return new Uint8Array(out);
}

module.exports = { line, build };
