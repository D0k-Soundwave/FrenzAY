// SPDX-License-Identifier: GPL-3.0-or-later
// Compares two PSG register streams frame by frame and says where they first
// differ. Used to check the app's playback against a capture from a
// reference player.
//
//   node scripts/compare-psg.js ours.psg reference.psg [--offset n] [--strict-mixer] [--list]
//
// --offset n      skip the first n frames of the reference, for a capture that
//                 starts before the tune does. Not needed for a file that
//                 marks the start of each frame: the reader handles both.
// --list          print every difference, not only the first; frames in a
//                 row that differ the same way are joined into one line
// --strict-mixer  compare all 8 bits of the mixer register. By default only
//                 its low 6 bits are compared: the top two are the chip's
//                 port directions, which players set differently and which
//                 make no sound.
//
// The envelope shape register is compared as "written or not" on each frame
// and, when written by both, by value.
'use strict';
const fs = require('node:fs');
const { loadApp } = require('./app-loader.js');

const NO_WRITE = 0xff;
const NAMES = ['tone A low', 'tone A high', 'tone B low', 'tone B high', 'tone C low', 'tone C high', 'noise',
  'mixer', 'volume A', 'volume B', 'volume C', 'envelope low', 'envelope high', 'envelope shape'];

// ours, reference: lists of 14-value frames.
// options: { offset, strictMixer }
// -> { same, framesCompared, lengthOurs, lengthReference, differingFrames,
//      first: { frame, register, name, ours, reference } or null, byRegister: [14 counts],
//      runs: [{ register, name, from, to, ours, reference }] in order of first frame }
function compareFrames(ours, reference, options) {
  const o = options || {};
  const offset = o.offset || 0;
  const mixerMask = o.strictMixer ? 0xff : 0x3f;
  const count = Math.max(0, Math.min(ours.length, reference.length - offset));
  const byRegister = new Array(14).fill(0);
  let differingFrames = 0;
  let first = null;
  const runs = [];
  const open = new Array(14).fill(null);                  // the run still growing, per register
  for (let i = 0; i < count; i++) {
    const a = ours[i];
    const b = reference[i + offset];
    let differs = false;
    for (let r = 0; r < 14; r++) {
      let x = a[r];
      let y = b[r];
      if (r === 7) { x &= mixerMask; y &= mixerMask; }
      if (x !== y) {
        differs = true;
        byRegister[r] += 1;
        if (!first) first = { frame: i, register: r, name: NAMES[r], ours: a[r], reference: b[r] };
        const run = open[r];
        if (run && run.to === i - 1 && run.ours === a[r] && run.reference === b[r]) {
          run.to = i;
        } else {
          open[r] = { register: r, name: NAMES[r], from: i, to: i, ours: a[r], reference: b[r] };
          runs.push(open[r]);
        }
      }
    }
    if (differs) differingFrames += 1;
  }
  const sameLength = ours.length === reference.length - offset;
  return {
    same: differingFrames === 0 && sameLength,
    framesCompared: count,
    lengthOurs: ours.length,
    lengthReference: reference.length - offset,
    differingFrames,
    first,
    byRegister,
    runs,
  };
}

// options: { list } - also print every difference
function describe(result, options) {
  const lines = [];
  lines.push(`Frames compared: ${result.framesCompared} (ours ${result.lengthOurs}, reference ${result.lengthReference})`);
  if (result.same) {
    lines.push('IDENTICAL: every register of every frame matches.');
    return lines.join('\n');
  }
  if (result.lengthOurs !== result.lengthReference) lines.push('The two streams are not the same length.');
  lines.push(`Frames that differ: ${result.differingFrames}`);
  if (result.first) {
    const show = (v) => (v === NO_WRITE && result.first.register === 13 ? 'not written' : v);
    lines.push(`First difference: frame ${result.first.frame}, register ${result.first.register} (${result.first.name}): ` +
      `ours ${show(result.first.ours)}, reference ${show(result.first.reference)}`);
    lines.push('Differences by register:');
    result.byRegister.forEach((n, r) => { if (n) lines.push(`  ${String(r).padStart(2)} ${NAMES[r].padEnd(14)} ${n}`); });
    if (options && options.list) {
      lines.push('Every difference:');
      for (const run of result.runs) {
        const value = (v) => (v === NO_WRITE && run.register === 13 ? 'not written' : v);
        const where = run.from === run.to ? `frame ${run.from}` : `frames ${run.from} to ${run.to}`;
        lines.push(`  ${where}: register ${run.register} (${run.name}): ours ${value(run.ours)}, reference ${value(run.reference)}`);
      }
    }
  }
  return lines.join('\n');
}

const USAGE = 'usage: node scripts/compare-psg.js ours.psg reference.psg [--offset n] [--strict-mixer] [--list]';

// -> { paths: [ours, reference], offset, strictMixer, list } or { error }
function parseArgs(argv) {
  const paths = [];
  let offset = 0;
  let strictMixer = false;
  let list = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--strict-mixer') strictMixer = true;
    else if (arg === '--list') list = true;
    else if (arg === '--offset' || arg.startsWith('--offset=')) {
      // The number is the next word (or follows "="); it is never a file name.
      const text = arg === '--offset' ? argv[++i] : arg.slice('--offset='.length);
      if (text === undefined || !/^[0-9]+$/.test(text)) return { error: '--offset needs a whole number of frames, 0 or more' };
      offset = Number(text);
    } else if (arg.startsWith('--')) return { error: `unknown option ${arg}` };
    else paths.push(arg);
  }
  if (paths.length !== 2) return { error: 'two files are needed: ours, then the reference' };
  return { paths, offset, strictMixer, list };
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.error) {
    console.error(args.error);
    console.error(USAGE);
    process.exit(2);
  }
  const { formats } = loadApp(['formats']);
  const read = (p) => {
    const r = formats.importPSG(fs.readFileSync(p));
    if (!r.ok) { console.error(`${p}: ${r.error}`); process.exit(2); }
    for (const w of r.warnings) console.log(`${p}: ${w}`);
    return r.frames;
  };
  const result = compareFrames(read(args.paths[0]), read(args.paths[1]), args);
  console.log(describe(result, args));
  process.exit(result.same ? 0 : 1);
}

module.exports = { compareFrames, describe, parseArgs };

if (require.main === module) main(process.argv.slice(2));
