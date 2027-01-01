// SPDX-License-Identifier: GPL-3.0-or-later
// A bar played again on the one complete player (EXP-008, EXP-044): the
// player packs the song's frames, so a bar played again is replayed by a
// call wherever its frames repeat, with no cut at bar lines (the compact
// form's bar cutting retired with that form). Run in the test-only Z80
// core on the 128K and the Pentagon, the game binary, the .xay and the
// .tap play every frame as the app over the song and its loop twice more,
// with a true tempo, an event marker and the loop on a later block; and two
// shipped songs do the same. REQ: EXP-008, EDT-020, ENG-011, EXP-044.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { playsGame, playsXay, playsTap } = require('../helpers/player-runs.js');

const App = load('src/formats/game.js');
load('src/ui/start-model.js');
load('src/presets/songs.js');
const core = App.core;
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
// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');
load('src/formats/xay.js');
load('src/formats/tap.js');

describe('a bar played again, played by the one player', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    it(`true tempo, an event and a later loop, on the ${machine}: the repeated bar replayed by calls, every export as the app, the song as edited unchanged`, () => {
      const song = theSong(machine);
      const before = JSON.stringify(song);
      expect(core.sequenceSong(song).events.length).toBeGreaterThan(0);
      const r = playsGame(song, machine);
      expect(r.events).toBe(true);
      expect(r.mixed.packed.calls).toBeGreaterThan(0);
      playsXay(song, machine);
      playsTap(song, machine);
      expect(JSON.stringify(song)).toBe(before);
    });
  }

  const songs = App.presets.songs;
  for (const [id, machine] of [['wiegenlied', 'ZX128'], ['boss-fight', 'PENTAGON']]) {
    it(`the shipped song ${id} on the ${machine}: its bars replayed by calls, the game binary and .xay as the app`, () => {
      const def = [songs.demo].concat(songs.examples).find((d) => d.id === id);
      const song = onMachine(App.ui.startModel.buildSong(def), machine);
      expect(playsGame(song, machine).mixed.packed.calls).toBeGreaterThan(0);
      playsXay(song, machine);
    });
  }
});
