// SPDX-License-Identifier: GPL-3.0-or-later
// Songs whose event markers all fall on a row's first frame (EXP-009;
// compact-player-spec.md 14.1.9 point 2): each export the app makes of them
// on the 128K and the Pentagon, recorded before events could fire on a
// later frame, so tests/players/late-events.test.js can check that every
// one of them is still byte for byte the same (the song data, .xay, .tap,
// .tzx, .asm and binaries in each song form, the builds behind them, the
// register frames and the project file), measured by the foundation
// guard's own measure (tests/helpers/foundation-guard.js).
//
// To record (only before a deliberate change, in a commit of its own):
//
//   node tests/helpers/row-start-events.js record
//
// It is never run by the test runner (tests/helpers is skipped).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const G = require('./foundation-guard.js');

const ROOT = path.resolve(__dirname, '..', '..');
const RECORD = path.join(ROOT, 'tests', 'fixtures', 'row-start-events.json');
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = ['moonlight.pt3', 'timeup.pt3'];

// Each pattern given event markers on rows 0, 3 and every fifth row
// (tests/players/game-extras.test.js's songs), values 1 to 255 in turn.
function withEvents(song) {
  const s = JSON.parse(JSON.stringify(song));
  let v = 0;
  s.patterns.forEach((p) => {
    p.events = [];
    for (let r = 0; r < p.rows; r++) if (r === 0 || r === 3 || r % 5 === 0) p.events.push({ row: r, value: (v++ % 255) + 1 });
  });
  return s;
}

// [[name, song]]: the five golden fixtures and two PT3 test files with
// markers, and the demo song (a song of parts, played from its plan) with
// markers on its steps.
function songs() {
  G.shippedSongs();               // loads the app the guard measures with
  const { fixture, pt3 } = require('./golden-songs.js');
  const out = FIXTURES.map((n) => [n, withEvents(fixture(n))]).concat(PT3.map((f) => [f, withEvents(pt3(f))]));
  const demo = G.shippedSongs()[0][1];
  out.push(['demo', withEvents(demo)]);
  return out;
}

function measureAll() {
  const out = {};
  for (const [name, song] of songs()) {
    out[name] = {};
    for (const machine of G.MACHINES) out[name][machine] = G.measure(song, machine, ['quick', 'exports']);
  }
  return out;
}

function readRecord() {
  return fs.existsSync(RECORD) ? JSON.parse(fs.readFileSync(RECORD, 'utf8')) : null;
}

module.exports = { songs, withEvents, measureAll, readRecord, RECORD };

if (require.main === module) {
  if (process.argv[2] !== 'record') {
    console.log('usage: node tests/helpers/row-start-events.js record');
    process.exit(2);
  }
  const began = Date.now();
  const out = { about: 'Exports of songs whose event markers all fall on a row\'s first frame, recorded before events on any frame (tests/helpers/row-start-events.js).', songs: measureAll() };
  fs.writeFileSync(RECORD, JSON.stringify(out, null, 1) + '\n');
  console.log(`Recorded ${Object.keys(out.songs).length} songs in ${((Date.now() - began) / 1000).toFixed(1)} s: ${path.relative(ROOT, RECORD)}`);
}
