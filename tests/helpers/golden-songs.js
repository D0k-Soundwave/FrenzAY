// SPDX-License-Identifier: GPL-3.0-or-later
// Songs and comparisons the unit tests share: the recorded song fixtures,
// the PT3 test files read through the app's own reader, a song moved to
// another machine, the frames the app plays for a song (the loop's second
// and third pass included), and a frame-by-frame comparison against a
// player's output. They use the App object the test has loaded.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

// A recorded song fixture by name (tests/golden/fixtures).
function fixture(name) {
  return require('./song-held.js').held(global.App.core, JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/golden/fixtures', name + '.song.json'), 'utf8')));
}

// A PT3 test file (tests/golden/pt3) read into a song.
function pt3(file) {
  return global.App.formats.importPT3(fs.readFileSync(path.join(ROOT, 'tests/golden/pt3', file))).song;
}

function onTarget(song, machine) {
  const core = global.App.core;
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  // The song's stored lanes written again at the new clock, as the app's
  // machine switch does (a fixed pitch is in periods of the clock).
  if (core.soundForm) core.soundForm.songAtClock(s);
  // Every song keeps its tempo on every machine (EDT-020): a plain speed
  // becomes the tempo it played on the machine the song came from.
  const from = song.target.machine;
  if (from !== machine && core.frameRate(from) !== core.frameRate(machine)) {
    const fromRate = core.frameRate(from) * core.rateOf(s) / core.frameRate(machine);
    const rpb = s.rowsPerBeat > 0 ? s.rowsPerBeat : 4;
    const bpmOf = (f) => Math.min(3000, fromRate * 60 / (f * rpb));
    // A song of plain speeds keeps the speed it ends with at the loop.
    if (!core.usesTempo(s)) s.speedLoop = true;
    if (typeof s.bpm !== 'number') s.bpm = bpmOf(s.speed);
    for (const p of s.patterns) for (const list of global.App.core.positionCells(p)) for (const cell of list) {
      for (const fx of (cell && cell.effects) || []) if (fx.type === 'speed' && typeof fx.bpm !== 'number') fx.bpm = bpmOf(fx.frames);
    }
  }
  return s;
}

// The frames the app plays for the song, on `machine` when given; a looping
// song's loop is played three times.
function appFrames(song, machine) {
  const p = global.App.core.sequenceSong(machine ? onTarget(song, machine) : song);
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}

function same(actual, expected, what) {
  if (actual.length !== expected.length) throw new Error(what + ': ' + actual.length + ' frames, the app ' + expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
  }
}

module.exports = { fixture, pt3, onTarget, appFrames, same };
