// SPDX-License-Identifier: GPL-3.0-or-later
// Measures smaller builds of the compact player, each leaving out effects
// that songs seldom use (docs/specs/compact-player-spec.md 13, point 2):
//   node scripts/measure-compact-builds.js
// For each build: its size, which test songs it can play (those using none
// of the effects it leaves out), every frame of those songs on the 128K and
// the Pentagon checked against the app, and the longest Play call. Writes
// capture-out/compact-builds.txt, which is not committed.
// Development tool only: it uses the test harness (tests/helpers) and
// sjasmplus. The exporter uses only the full build.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');
const { fixture, pt3 } = require('helpers/golden-songs.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'capture-out');
const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
const core = App.core;

const EFFECT = { 0xe0: 'NO_SLIDE', 0xe1: 'NO_GLIDE', 0xe2: 'NO_LINE', 0xe3: 'NO_STEP', 0xe4: 'NO_ONOFF', 0xe5: 'NO_ENVSLIDE' };
const BUILDS = [
  ['full', []],
  ['without sound-line, ornament-step and on-off', ['NO_LINE', 'NO_STEP', 'NO_ONOFF']],
  ['also without glide and envelope slide', ['NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_GLIDE', 'NO_ENVSLIDE']],
  ['without any effect but speed and noise', ['NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_GLIDE', 'NO_ENVSLIDE', 'NO_SLIDE']],
];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

const SONGS = [...['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'].map((n) => [n, fixture(n)]),
  ...['enchanted_woods', 'moonlight', 'proper_summer', 'summer', 'timeup', 'under_the_sun'].map((n) => [n, pt3(n)])];

function appFrames(song, target) {
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = target;
  s.target.clock = core.CLOCKS[target];
  const p = core.sequenceSong(s);
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}

function main() {
  const source = fs.readFileSync(path.join(ROOT, 'src/players/compact.asm'), 'utf8');
  // What each song needs: the build names its effects rule out.
  const songs = SONGS.map(([name, song]) => {
    const per = {};
    for (const target of ['ZX128', 'PENTAGON']) {
      const built = App.formats.buildCompact(song, { target });
      if (!built.ok) throw new Error(name + ': ' + built.reason);
      const needs = new Set();
      App.formats.playCompact(built.data, built.frames.length, (k, v) => { if (k === 'effect' && EFFECT[v]) needs.add(EFFECT[v]); });
      per[target] = { data: built.data, needs, want: appFrames(song, target) };
    }
    return { name, per };
  });

  const lines = [
    'Compact player builds, ' + new Date().toISOString().slice(0, 10) + ' (M: assembled with ' + z80.assemblerVersion().split(/\r?\n/)[0] + ',',
    'run in the test-only Z80 core; uncontended T-states; a frame is 70,908 T-states on a 128K, 71,680 on a Pentagon).',
    'A build plays a song only if the song uses none of the effects it leaves out; every frame of those songs,',
    'the song and its loop twice more, was checked against the app on both machines.',
    '',
  ];
  let full = null;
  for (const [label, names] of BUILDS) {
    const asm = z80.assemble(names.map((n) => `        define  ${n}\n`).join('') + source);
    const size = asm.labels.song - asm.labels.program;
    if (!full) full = { size, longest: {} };
    lines.push(`${label}: ${size} bytes of code` + (names.length ? ` (${full.size - size} fewer than the full build) [${names.join(', ')}]` : ''));
    for (const s of songs) {
      const row = [];
      for (const target of ['ZX128', 'PENTAGON']) {
        const p = s.per[target];
        if ([...p.needs].some((n) => names.includes(n))) { row.push(null); continue; }
        const m = z80.createMachine({ model: MODEL[target] });
        m.load(asm.labels.program, asm.bytes.slice(0, size));
        m.load(asm.labels.song, p.data);
        const run = z80.playFrames(m, { start: asm.labels.start, play: asm.labels.play, frames: p.want.length });
        for (let i = 0; i < p.want.length; i++) {
          for (let r = 0; r < 14; r++) {
            if (run.frames[i][r] !== p.want[i][r]) throw new Error(`${label}, ${s.name}, ${target}: frame ${i} reg ${r} differs`);
          }
        }
        row.push(run.longest);
      }
      if (row[0] === null) { lines.push(`  ${s.name.padEnd(16)} cannot: uses ${[...s.per.ZX128.needs].filter((n) => names.includes(n)).join(', ')}`); continue; }
      const key = s.name;
      if (!names.length) full.longest[key] = row;
      const was = full.longest[key];
      lines.push(`  ${s.name.padEnd(16)} longest Play ${String(row[0]).padStart(6)} T (128K, ${(100 * row[0] / z80.FRAME_T['128k']).toFixed(2)}%), ` +
        `${String(row[1]).padStart(6)} T (Pentagon)` + (names.length ? `; ${was[0] - row[0]} T less than the full build on the 128K` : ''));
    }
    lines.push('');
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'compact-builds.txt'), lines.join('\n'));
  console.log(lines.join('\n'));
}

main();
