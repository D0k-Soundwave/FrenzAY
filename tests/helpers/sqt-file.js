// SPDX-License-Identifier: GPL-3.0-or-later
// Compiled SQ-Tracker (.sqt) files built by hand, for tests: laid out as
// the ported decoder reads them (src/formats/zxtune/sqt.js), with the
// module at address 0, so every address in it is a place in the file.
'use strict';

// One sample line: level 0 to 15, noise 0 to 31, tone on, noise on, and the
// tone deviation (-4095 to 4095) added to the period.
function sline(level, noise, tone, noiseOn, deviation) {
  const d = Math.abs(deviation || 0);
  return [((noise >> 1) << 4) | (level & 15),
    ((noise & 1) << 7) | (tone ? 64 : 0) | (noiseOn ? 32 : 0) | ((deviation || 0) > 0 ? 16 : 0) | ((d >> 8) & 15),
    d & 0xff];
}

// A position channel: pattern number, transposition (-7 to 8), attenuation, effects on.
function chan(pattern, transposition, attenuation, effects) {
  const t = transposition || 0;
  const tr = t >= 0 ? t : 9 - t - 1;
  return [(pattern & 127) | (effects === false ? 0 : 128), ((tr & 15) << 4) | ((attenuation || 0) & 15)];
}

//   samples: [{ loop, loopSize, lines: [32 x sline] }]       (numbered from 1)
//   ornaments: [{ loop, loopSize, steps: [32 x semitones] }] (numbered from 1)
//   patterns: [[size, ...bytes]]                            (numbered from 1)
//   positions: [{ tempo, a: chan, b: chan, c: chan }]
//   loop: the position the song loops to
function build(o) {
  const S = o.samples.length, O = (o.ornaments || []).length, P = o.patterns.length;
  const samplesAt = 10;                       // the table's entry n is at samplesAt + 2n
  const ornamentsAt = samplesAt + 2 * S;      // its entries from ornamentsAt + 2
  const patternsAt = ornamentsAt + 2 * O;
  let at = patternsAt + 2 + 2 * P;
  const sampleData = o.samples.map(() => { const a = at; at += 98; return a; });
  const ornamentData = (o.ornaments || []).map(() => { const a = at; at += 34; return a; });
  const patternData = o.patterns.map((p) => { const a = at; at += p.length; return a; });
  const positionsAt = Math.max(at, 256 + 2);
  const loopAt = positionsAt + 7 * (o.loop || 0);
  const size = positionsAt + 7 * o.positions.length + 7;
  const out = new Uint8Array(size);
  const word = (i, v) => { out[i] = v & 0xff; out[i + 1] = (v >> 8) & 0xff; };
  word(0, size); word(2, samplesAt); word(4, ornamentsAt); word(6, patternsAt); word(8, positionsAt); word(10, loopAt);
  sampleData.forEach((a, i) => word(samplesAt + 2 * (i + 1), a));
  ornamentData.forEach((a, i) => word(ornamentsAt + 2 * (i + 1), a));
  patternData.forEach((a, i) => word(patternsAt + 2 * (i + 1), a));
  o.samples.forEach((s, i) => {
    const a = sampleData[i];
    out[a] = s.loop; out[a + 1] = s.loopSize;
    s.lines.forEach((l, j) => { out[a + 2 + j * 3] = l[0]; out[a + 3 + j * 3] = l[1]; out[a + 4 + j * 3] = l[2]; });
  });
  (o.ornaments || []).forEach((s, i) => {
    const a = ornamentData[i];
    out[a] = s.loop; out[a + 1] = s.loopSize;
    s.steps.forEach((v, j) => { out[a + 2 + j] = v & 0xff; });
  });
  o.patterns.forEach((p, i) => out.set(p, patternData[i]));
  o.positions.forEach((p, i) => {
    const a = positionsAt + 7 * i;
    out.set(p.c, a); out.set(p.b, a + 2); out.set(p.a, a + 4); out[a + 6] = p.tempo;
  });
  return out;
}

module.exports = { sline, chan, build };
