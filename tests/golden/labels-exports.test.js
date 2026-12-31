// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-030, EXP-008. Labels never reach a machine export and never play
// (docs/design/foundation.md 1.5 and 2.3): the recorded golden songs, with
// a label on every cell that holds something, make on the 128K and the
// Pentagon the same register frames and every export byte for byte as the
// same songs unlabelled (PT3 or its reason, .psg, .ym, .vgm, .musicxml,
// the .xay's song data, and in each song form the .tap, .tzx, .asm and
// bare binaries and the builds behind them). Only the project file and the
// song a .xay holds (FMT-042) hold them, and each opens again with them.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect } = require('../helpers/harness.js');
const G = require('../helpers/foundation-guard.js');

const ROOT = path.resolve(__dirname, '..', '..');
const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'golden-projects.json'), 'utf8'));
// The app, as the guard loads it (playing one file loads it).
G.playProject(JSON.stringify(golden[0].file));
const App = global.App;
const core = App.core;

// The song with a label on every cell that holds something: one record a
// cell, its part taken in turn.
function labelAll(song) {
  const parts = ['tune', 'chords', 'bass', 'drums'];
  let n = 0;
  song.patterns.forEach((p, pi) => {
    core.songChips.cellAddresses(p).forEach((a) => {
      core.songChips.cellsAt(p, a).forEach((cell, row) => {
        if (!cell) return;
        n += 1;
        core.labels.writeCell(song, pi, { address: a, column: 0, row }, cell, { id: 'n' + n, role: 'head' }, { part: parts[n % 4] });
      });
    });
  });
  song.labels = { parts: { tune: { name: 'Tune', home: '1A' } } };
  return n;
}

// What a measure holds apart from the project file and the .xay, which
// holds the whole song as the project file does (FMT-042); the .xay's song
// data, what a machine plays, is compared on its own below.
function withoutProject(m) {
  const out = JSON.parse(JSON.stringify(m));
  ['quick', 'exports'].forEach((k) => {
    if (!out[k]) return;
    Object.keys(out[k].files).forEach((f) => { if (f.startsWith('project') || / project /.test(f) || /^xay /.test(f)) delete out[k].files[f]; });
  });
  return out;
}
// A .xay 2.0 reopened: its song data, and the song it holds.
function xayOf(song, machine) {
  const made = App.formats.writeXay(song, { target: machine });
  expect(made.ok).toBe(true);
  const r = App.formats.readXayFile(made.bytes);
  expect(r.ok).toBe(true);
  return r;
}

describe('labels never reach a machine export', () => {
  golden.forEach((x) => {
    it(x.name + ': every export byte for byte and every frame, on 128K and Pentagon', () => {
      const plain = core.readProject(JSON.stringify(x.file)).song;
      const song = JSON.parse(JSON.stringify(plain));
      const count = labelAll(song);
      expect(count).toBeGreaterThan(0);
      expect(core.validateSong(song).errors).toEqual([]);
      const back = core.readProject(core.writeProject(song).text);
      expect(back.ok).toBe(true);
      expect(back.song.patterns.map((p) => p.labels)).toEqual(song.patterns.map((p) => p.labels));
      G.MACHINES.forEach((machine) => {
        const a = withoutProject(G.measure(plain, machine, ['quick', 'exports']));
        const b = withoutProject(G.measure(song, machine, ['quick', 'exports']));
        expect([machine, b]).toEqual([machine, a]);
        // The .xay: its song data byte for byte as the unlabelled song's; the
        // labels only in the song it holds, as in the project file.
        const xa = xayOf(plain, machine);
        const xb = xayOf(song, machine);
        expect(Buffer.from(xb.data).toString('hex'), machine + ' .xay song data').toBe(Buffer.from(xa.data).toString('hex'));
        expect(xb.song.patterns.map((p) => p.labels)).toEqual(song.patterns.map((p) => p.labels));
        expect(xb.song.labels).toEqual(song.labels);
      });
    });
  });
});
