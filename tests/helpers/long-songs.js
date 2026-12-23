// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The long songs the timing tests of the
// labelled blocks use (scripts/measure-block-plan.js builds the same):
// - slowSong(): lesson metal on the 128K, every block of parts written as
//   labelled cells; its block 1 is the slowest of the guard songs to write
//   (39.2 ms in its own song [M: 22 December 2026, Chromium]);
// - repeated(song, pi, n): block pi copied into n blocks, played in order (85:
//   PT3's most [P: docs/specs/pt3-spec.md:215]; 255: the most an order holds);
// - doubledDemo(): the guard song with the most blocks (the shipped demo, 8
//   blocks) twice over, 16 blocks: the app has no block limit of its own, so
//   the size is an assumption [A], kept as the measuring script's second case.
'use strict';
const B = require('./block-fixture.js');
const W = require('./foundation-guard-wide.js');
const { held } = require('./song-held.js');

const clone = (x) => JSON.parse(JSON.stringify(x));

function labelledGuard(id, machine) {
  const A = W.app();
  const core = A.core;
  const song0 = B.songs().find(([k]) => k === id)[1];
  const copy = clone(held(core, A.ui.exportModel.songFor(song0, machine || 'ZX128')));
  for (let pi = 0; pi < copy.patterns.length; pi++) {
    if (core.blockKind(copy, pi) !== 'parts') continue;
    const ctx = core.planCells.contextsOf(copy, [pi])[0] || { pace: core.songPace(copy), before: null };
    copy.patterns[pi] = core.planCells.writtenAt(copy, pi, ctx);
  }
  return copy;
}
function slowSong(machine) { return labelledGuard('lesson metal', machine); }
function repeated(song, pi, n) {
  const s = clone(song);
  const one = s.patterns[pi];
  s.patterns = [];
  s.positions = [];
  for (let k = 0; k < n; k++) { s.patterns.push(clone(one)); s.positions.push(k); }
  return s;
}
function doubledDemo() {
  const s = labelledGuard('shipped demo');
  const n0 = s.patterns.length;
  s.patterns = s.patterns.concat(clone(s.patterns));
  s.positions = s.positions.concat(s.positions.map((p) => p + n0));
  return s;
}

module.exports = { slowSong, repeated, doubledDemo };
