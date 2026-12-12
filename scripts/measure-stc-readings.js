// SPDX-License-Identifier: GPL-3.0-or-later
// Settles the open readings of the STC specification (stc-spec.md section
// 8.1) by parsing real files: for each open point, how many files parse
// cleanly under each choice, the other points held at the readings kept.
// Also prints facts about the files that bear on the readings.
//
//   node scripts/measure-stc-readings.js <folder of STC files, searched recursively>
//
// A measuring tool: nothing here is shipped.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('../tests/helpers/harness.js');
const App = load('src/formats/stc.js');
const { stcCheck, stcParse, stcReadings, importSTC } = App.formats;

const dir = process.argv[2];
if (!dir || !fs.existsSync(dir)) {
  console.error('usage: node scripts/measure-stc-readings.js <folder>');
  process.exit(2);
}

function walk(d) {
  const out = [];
  for (const name of fs.readdirSync(d)) {
    const full = path.join(d, name);
    if (fs.statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.stc$/i.test(name)) out.push(full);
  }
  return out.sort();
}
const files = walk(dir);
const bytesOf = files.map((f) => new Uint8Array(fs.readFileSync(f)));
console.log('STC files: ' + files.length);

const OPEN = {
  byteOrder: ['low-first', 'high-first'],
  addresses: ['offsets', 'load-address'],
  positionCount: ['less-one', 'count'],
  positionOrder: ['pattern-first', 'transposition-first'],
  patternEnd: ['ff', 'first-data'],
  skipBytes: ['a1-e0', 'a1-fe'],
  skipCarry: ['pattern', 'carried']
};

console.log('\nClean parses for each reading (others as kept):');
for (const point of Object.keys(OPEN)) {
  for (const choice of OPEN[point]) {
    const readings = Object.assign({}, stcReadings, { [point]: choice });
    let clean = 0;
    const why = {};
    bytesOf.forEach((b) => {
      const c = stcCheck(b, readings);
      if (c.clean) clean++;
      else c.problems.forEach((p) => { why[p.what] = (why[p.what] || 0) + 1; });
    });
    const kept = stcReadings[point] === choice ? ' (kept)' : '';
    const reasons = Object.keys(why).length ? '  first problems: ' + Object.entries(why).map(([k, v]) => k + ' ' + v).join(', ') : '';
    console.log('  ' + point + ' = ' + choice + kept + ': ' + clean + ' of ' + files.length + reasons);
  }
}

// Facts under the kept readings.
const facts = {
  headerLengthRight: 0, sampleNumbers: {}, samplesUsed: {}, sampleZeroUsed: 0,
  skipBytes: {}, transpositions: {}, ornamentNegatives: 0, ornamentRange: [0, 0],
  repeatZero: 0, repeatPast: 0, repeatLines: 0, envelopeShapes: {}, loopDiffers: 0,
  notesBeforeSample: 0, ornamentsUsed: 0, unusedBytes: 0, patternRows: {}
};
bytesOf.forEach((b, i) => {
  const p = stcParse(b, stcReadings);
  if ((b[25] | (b[26] << 8)) === b.length) facts.headerLengthRight++;
  Object.values(p.samples).forEach((s) => {
    facts.sampleNumbers[s.number] = (facts.sampleNumbers[s.number] || 0) + 1;
    if (s.repeat === 0) facts.repeatZero++;
    else { facts.repeatLines++; if (s.repeat - 1 + s.length > 32) facts.repeatPast++; }
  });
  Object.values(p.ornaments).forEach((o) => o.steps.forEach((v) => {
    if (v < 0) facts.ornamentNegatives++;
    facts.ornamentRange[0] = Math.min(facts.ornamentRange[0], v);
    facts.ornamentRange[1] = Math.max(facts.ornamentRange[1], v);
  }));
  p.positions.forEach((pos) => { facts.transpositions[pos.transposition] = (facts.transpositions[pos.transposition] || 0) + 1; });
  Object.values(p.patterns).forEach((pat) => {
    facts.patternRows[pat.channels[0].length] = (facts.patternRows[pat.channels[0].length] || 0) + 1;
    pat.channels.forEach((rows) => rows.forEach((row) => {
      if (row.sample !== undefined) { facts.samplesUsed[row.sample] = true; if (row.sample === 0) facts.sampleZeroUsed++; }
      if (row.envelope && row.envelope.shape) facts.envelopeShapes[row.envelope.shape] = (facts.envelopeShapes[row.envelope.shape] || 0) + 1;
    }));
  });
  // The skip bytes as they stand in the channel data.
  Object.values(p.patternTable).forEach((ptrs) => ptrs.forEach((q) => {
    for (let j = q; j < b.length && b[j] !== 0xff; j++) {
      const v = b[j];
      if (v >= 0x83 && v <= 0x8e) { j++; continue; }
      if (v >= 0xa1 && v <= 0xfe) facts.skipBytes[v.toString(16)] = (facts.skipBytes[v.toString(16)] || 0) + 1;
    }
  }));
  const r = importSTC(b);
  if (r.ok && r.report.loopDiffers) facts.loopDiffers++;
  if (r.ok) r.report.notes.forEach((n) => { if (n.id === 'no-sample') facts.notesBeforeSample += n.values.n; });
  if (!r.ok) console.log('  import failed: ' + path.basename(files[i]) + ': ' + r.error);
});
console.log('\nFacts under the kept readings:');
console.log('  header length (offset 25) equal to the file length: ' + facts.headerLengthRight + ' of ' + files.length);
console.log('  sample numbers stored (number: files): ' + JSON.stringify(facts.sampleNumbers));
console.log('  sample numbers chosen in channel data: ' + Object.keys(facts.samplesUsed).join(' ') + '; sample 0 chosen ' + facts.sampleZeroUsed + ' times');
console.log('  samples with repeat position 0: ' + facts.repeatZero + '; with a repeat: ' + facts.repeatLines + ', of which running past line 32: ' + facts.repeatPast);
console.log('  skip bytes seen (hex: count): ' + JSON.stringify(facts.skipBytes));
console.log('  transpositions (semitones: positions): ' + JSON.stringify(facts.transpositions));
console.log('  ornament steps: ' + facts.ornamentNegatives + ' negative, range ' + facts.ornamentRange.join(' to '));
console.log('  envelope shapes set (shape: count): ' + JSON.stringify(facts.envelopeShapes));
console.log('  pattern lengths in rows (rows: patterns): ' + JSON.stringify(facts.patternRows));
console.log('  songs whose start means something else when the song plays again: ' + facts.loopDiffers);
console.log('  notes played before any sample is chosen: ' + facts.notesBeforeSample);
