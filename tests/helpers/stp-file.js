// SPDX-License-Identifier: GPL-3.0-or-later
// Compiled Sound Tracker Pro (.stp) files built by hand, for tests: laid
// out as the ported decoder reads them (src/formats/zxtune/stp.js): the
// header and its optional title, the channel data (pattern 0's channel A
// first), ornaments and samples, the positions, then the pattern,
// ornament and sample tables at the end.
'use strict';

const ID = 'KSA SOFTWARE COMPILATION OF ';

// One sample line: level, tone off, noise off, noise period, envelope on, vibrato.
function pline(level, toneOff, noiseOff, noise, env, vibrato) {
  const v = (vibrato || 0) & 0xffff;
  return [(level & 15) | (toneOff ? 16 : 0) | (noiseOff ? 128 : 0), ((noise & 31) << 1) | (env ? 1 : 0), v & 0xff, v >> 8];
}

//   tempo, title (optional), loop
//   patterns: [[bytes A, bytes B, bytes C]]   (numbered from 0; A ends with 0)
//   ornaments: [{ loop, steps }]             (numbered from 0; loop -1 for none)
//   samples: [{ loop, lines: [pline] }]      (numbered from 0; loop -1 for none)
//   positions: [[pattern, transposition]]
function build(o) {
  const head = 10 + (o.title !== undefined ? 53 : 0);
  const body = [];
  const at = () => head + body.length;
  const chanAt = o.patterns.map((p) => p.map((bytes) => { const a = at(); body.push(...bytes); return a; }));
  const ornAt = o.ornaments.map((orn) => { const a = at(); body.push(orn.loop & 0xff, orn.steps.length, ...orn.steps.map((s) => s & 0xff)); return a; });
  const smpAt = o.samples.map((s) => { const a = at(); body.push(s.loop & 0xff, s.lines.length); s.lines.forEach((l) => body.push(...l)); return a; });
  while (at() < 140) body.push(0);
  const positionsAt = at();
  body.push(o.positions.length, o.loop || 0);
  o.positions.forEach((p) => body.push(p[0] * 6, p[1] & 0xff));
  const patternsAt = at();
  chanAt.forEach((p) => p.forEach((a) => body.push(a & 0xff, a >> 8)));
  const ornamentsAt = at();
  for (let i = 0; i < 16; i++) { const a = ornAt[i] === undefined ? ornAt[0] : ornAt[i]; body.push(a & 0xff, a >> 8); }
  const samplesAt = at();
  for (let i = 0; i < 15; i++) { const a = smpAt[i] === undefined ? smpAt[0] : smpAt[i]; body.push(a & 0xff, a >> 8); }
  const out = new Uint8Array(head + body.length);
  out[0] = o.tempo;
  const word = (i, v) => { out[i] = v & 0xff; out[i + 1] = v >> 8; };
  word(1, positionsAt); word(3, patternsAt); word(5, ornamentsAt); word(7, samplesAt);
  out[9] = 0;
  if (o.title !== undefined) {
    const text = (ID + o.title).padEnd(53, ' ');
    for (let i = 0; i < 53; i++) out[10 + i] = text.charCodeAt(i);
  }
  out.set(body, head);
  return out;
}

module.exports = { pline, build };
