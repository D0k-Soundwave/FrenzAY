// SPDX-License-Identifier: GPL-3.0-or-later
// What the mixed player's tests share (docs/specs/mixed-player-spec.md
// section 15): every song of test 1, the song and its loop three times, and
// test 2's check of the chip writes within each Play call. Used by
// tests/players/mixed-player.test.js, tests/players/mixed-tape.test.js and
// tests/players/mixed-banks.test.js,
// with the App object the test has loaded (src/formats/mixed.js included).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const G = require('./foundation-guard.js');
const { fixture, pt3 } = require('./golden-songs.js');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];

// Every song of test 1: the shipped songs (the demo, the examples, the
// starter tunes), the guard set's project files, the golden songs and the
// PT3 test songs. [[name, song]].
function songs() {
  const App = global.App;
  const out = G.shippedSongs().map(([id, song]) => ['shipped ' + id, song]);
  for (const [id, text] of G.projectFiles([])) {
    const r = App.core.readProject(text);
    if (r.ok) out.push(['project ' + id, r.song]);
  }
  FIXTURES.forEach((n) => out.push(['fixture ' + n, fixture(n)]));
  for (const name of fs.readdirSync(path.join(ROOT, 'tests/golden/pt3')).filter((n) => n.endsWith('.pt3')).sort()) out.push(['pt3 ' + name, pt3(name)]);
  for (const name of ['two-effects-probe.pt3', 'two-effects-probe-2.pt3']) {
    out.push(['pt3 ' + name, App.formats.importPT3(fs.readFileSync(path.join(ROOT, 'tests/fixtures/pt3', name))).song]);
  }
  return out;
}

// The song once, then its loop twice more.
const threePasses = (frames, loopFrame) => frames.concat(frames.slice(loopFrame), frames.slice(loopFrame));

// The Play calls that read a loop item (complete information): the loop
// frame on each of the three times through.
function loopCalls(frames, loopFrame) {
  const out = new Set();
  for (let k = 0; k < 3; k++) out.add(k === 0 ? loopFrame : frames.length + (k - 1) * (frames.length - loopFrame));
  return out;
}

// Test 2: within each Play call the registers in the order of 6.5, each
// at most once, R7 last; a register written only where its value differs
// from what the chip held, or R13 as the engine says, or on a loop frame
// (complete information), or the other tone byte of a note form or form 6.
const ORDER = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 13, 7];
function checkWrites(calls, loopFrames, startRegs, what) {
  const held = Uint8Array.from(startRegs);
  calls.forEach((w, i) => {
    let last = -1;
    const seen = new Set();
    for (const x of w) {
      const at = ORDER.indexOf(x.reg);
      if (at < 0) throw new Error(what + ': a register past R13');
      if (at <= last) throw new Error(`${what}: Play call ${i} writes R${x.reg} out of order`);
      last = at;
      seen.add(x.reg);
    }
    for (const x of w) {
      if (x.reg === 13 || loopFrames.has(i) || held[x.reg] !== x.value) continue;
      const other = x.reg < 6 ? x.reg ^ 1 : -1;
      if (other >= 0 && seen.has(other) && w.some((y) => y.reg === other && y.value !== held[other])) continue;
      throw new Error(`${what}: Play call ${i} writes R${x.reg} = ${x.value}, which the chip already held`);
    }
    for (const x of w) held[x.reg] = x.value;
  });
}

// The frames of a tape's run from the first Play call: frame 0 (before the
// first interrupt) is never kept; a packed tape unpacks first, so Start's
// writes may stand in a frame of their own, and a frame with no writes may
// follow before the first Play.
// Start's writes (6.2): R0 to R12 in order, R7 = #3F, the rest 0.
const START_WRITES = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0].map((v, r) => r + ':' + v).join(' ');
function fromFirstPlay(run) {
  let f = 0;
  while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  if (f < run.frameWrites.length && run.frameWrites[f].map((x) => x.reg + ':' + x.value).join(' ') === START_WRITES) {
    f++;
    while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  }
  return { frames: run.frames.slice(f), writes: run.frameWrites.slice(f) };
}

module.exports = { songs, threePasses, loopCalls, checkWrites, fromFirstPlay, ORDER };
