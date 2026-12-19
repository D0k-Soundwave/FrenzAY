// SPDX-License-Identifier: GPL-3.0-or-later
// Bar sharing in the compact form (EXP-008, 2 December 2026): song data
// cut at bar lines, a bar played again stored once, run in the test-only
// Z80 core with the player made for it, on the 128K and the Pentagon,
// plays every frame as the app over the song and its loop twice more, with
// a true tempo, an event marker and the loop on a later block; and two
// shipped songs whose .xay files take it do the same. REQ: EXP-008,
// EDT-020, ENG-011, EXP-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');

const App = load('src/formats/game.js');
load('src/ui/start-model.js');
load('src/presets/songs.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const copy = (x) => JSON.parse(JSON.stringify(x));

function onMachine(song, machine) {
  const s = copy(song);
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  // The song's stored lanes written again at the new clock, as the app's machine switch does.
  core.soundForm.songAtClock(s);
  return s;
}
function barX(p) {
  [60, 64, 67, 72, 71, 67, 64, 62].forEach((n, i) => { p.channels['1A'][i * 2] = { note: n, sample: 0 }; });
  [36, 43, 36, 43].forEach((n, i) => { p.channels['1B'][i * 4] = { note: n, sample: 0 }; });
}
// Three blocks of two bars; the first bar of blocks 0 and 1 the same; an
// event in block 1; the loop on block 1; 120 a minute.
function theSong(machine) {
  const s = core.createSong({ rows: 32, speed: 3 });
  s.patterns.push(copy(s.patterns[0]), copy(s.patterns[0]));
  barX(s.patterns[0]);
  barX(s.patterns[1]);
  s.patterns[0].channels['1A'][16] = { note: 65, sample: 0 };
  s.patterns[0].channels['1C'][20] = { note: 84, sample: 0 };
  s.patterns[1].channels['1A'][16] = { note: 69, sample: 0 };
  s.patterns[1].channels['1B'][24] = { note: 41, sample: 0 };
  s.patterns[2].channels['1A'][0] = { note: 57, sample: 0 };
  s.patterns[2].channels['1A'][18] = { note: 59, sample: 0 };
  s.patterns[1].events = [{ row: 20, value: 7 }];
  s.positions = [0, 1, 2];
  s.loopPosition = 1;
  const m = onMachine(s, machine);
  m.bpm = 120;
  m.speed = core.tempoSpeeds(m, 120)[0];
  return m;
}
function appFrames(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  return p.loop.settles ? p.frames.concat(again, again) : p.frames;
}
function same(actual, expected, what) {
  expect(actual.length, what).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} reg ${r}: got ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}
// The data built, the player made from what it uses, run in the core.
function run(built, song, machine, game) {
  const uses = F.compactUses(built.data, built.report.form);
  const switches = F.compactSwitches(uses, { game: !!game, events: !!game && uses.events }).concat(F.compactItems(uses));
  const p = F.buildPlayer('compact', { switches, game: !!game, events: !!game && uses.events, origin: game ? 30000 : undefined, work: game ? 0xc000 : undefined });
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(p.origin, p.bytes);
  m.load(game ? p.origin + p.labels.song : p.labels.song, built.data);
  const want = appFrames(song);
  const r = z80.playFrames(m, { start: game ? p.origin : p.labels.start, play: game ? p.origin + 3 : p.labels.play, frames: want.length });
  return { frames: r.frames, want };
}

describe('bar sharing, played by the Z80 player', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    for (const way of ['repeats', 'all']) {
      it(`cut ${way === 'all' ? 'at every bar line' : 'beside the repeated bars'}, true tempo, an event and a later loop, on the ${machine}`, () => {
        const song = theSong(machine);
        for (const form of ['items', 'plain']) {
          const built = F.buildCompact(song, { target: machine, tempoForm: form, bars: way });
          expect(built.ok).toBe(true);
          expect(built.report.bars).toBe(way);
          expect(built.report.events).toBeGreaterThan(0);
          const r = run(built, song, machine, false);
          same(built.frames, r.want, form + ', reference player');
          same(r.frames, r.want, form + ', Z80 program build');
          same(run(built, song, machine, true).frames, r.want, form + ', Z80 game build');
        }
      });
    }
  }

  const songs = App.presets.songs;
  for (const [id, machine] of [['wiegenlied', 'ZX128'], ['boss-fight', 'PENTAGON']]) {
    it(`the shipped song ${id} on the ${machine}: its .xay takes bar sharing and the Z80 player plays it as the app`, () => {
      const def = [songs.demo].concat(songs.examples).find((d) => d.id === id);
      const song = onMachine(App.ui.startModel.buildSong(def), machine);
      const x = F.exportXay(song, { target: machine });
      expect(x.ok).toBe(true);
      expect(x.items).toContain('bars');
      expect(x.bytes.length).toBeLessThan(F.exportXay(song, { target: machine, bars: false }).bytes.length);
      const r = run(x.built, song, machine, false);
      same(r.frames, r.want, 'Z80 program build');
    });
  }
});
