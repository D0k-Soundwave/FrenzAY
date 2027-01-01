// SPDX-License-Identifier: GPL-3.0-or-later
// True tempo on the one complete player (EDT-020, EXP-044): a tempo that is
// not whole on the machine, a tempo change, a plain speed ending it and the
// loop putting the tempo back, played by the game binary, the .xay and the
// .tap in the test-only Z80 core on the 128K and the Pentagon, every frame
// as the app over the song and its loop twice more. The one player plays
// the frames, so the tempo costs no item of its own: the compact form's
// speed pattern item #ED, its two ways of writing a tempo, its "Any song"
// build and its ready-check line of the bytes the tempo costs retired with
// that form. REQ: EDT-020, ENG-011, EXP-008, EXP-044.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');
const { playsGame, playsXay, playsTap } = require('../helpers/player-runs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const copy = (x) => JSON.parse(JSON.stringify(x));

const onMachine = (song, machine) => {
  const s = copy(song);
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  // The song's stored lanes written again at the new clock, as the app's machine switch does.
  core.soundForm.songAtClock(s);
  return s;
};
// Three patterns of 16 rows, the loop on the first: a tune in A, a bass in
// B, a pluck in C. o: { bpm, change (a tempo change on pattern 1, row 8,
// in channel B), speed (a plain speed on pattern 2, row 4, in channel C) }.
function theSong(o, machine) {
  const lead = sound([{ volume: 15 }, { volume: 13 }, { volume: 11 }], 2);
  const s = songWith(core, [
    { A: { 0: { note: 60, sample: 0, volume: 15 }, 4: { note: 64 }, 8: { note: 67 }, 13: { note: 'off' } }, B: { 0: { note: 36, sample: 1 } }, C: { 2: { note: 72, sample: 1 } } },
    { A: { 0: { note: 62 }, 6: { note: 65 } }, B: { 0: { note: 38 }, 8: { note: 41 } }, C: { 5: { note: 74 } } },
    { A: { 0: { note: 59 }, 10: { note: 55 } }, B: { 0: { note: 31 } }, C: { 1: { note: 79 } } }
  ], { patterns: 3, positions: [0, 1, 2], loop: 0, speed: 6, samples: [lead] });
  if (o.bpm) { s.bpm = o.bpm; s.speed = core.tempoSpeeds(onMachine(s, machine), o.bpm)[0]; }
  if (o.change) s.patterns[1].channels['1B'][8].effects = [{ type: 'speed', frames: 5, bpm: o.change }];
  if (o.speed) s.patterns[2].channels['1C'][4] = { effects: [{ type: 'speed', frames: o.speed }] };
  if (o.loop !== undefined) s.loopPosition = o.loop;
  return onMachine(s, machine);
}
// A tempo near 120 whose run of speeds on the machine lines up with the
// song's 48 rows, so the song's own tempo as one #ED on its first row
// plays the loop as the app does; on the 128K, 120 itself (6, 6, 6, 7).
function aligned(machine) {
  const s = theSong({}, machine);
  for (let bpm = 120; bpm < 200; bpm++) {
    const n = core.tempoSpeeds(s, bpm).length;
    if (n > 1 && 48 % n === 0) return bpm;
  }
  throw new Error('no tempo lines up');
}
// The game binary, the .xay and the .tap on the one player, every frame as the app.
function plays(song, machine) {
  playsGame(song, machine);
  playsXay(song, machine);
  playsTap(song, machine);
}
// The song data the game export writes (Song data only).
const dataOf = (song) => {
  const r = F.buildGame(song, { target: 'ZX128', what: 'data' });
  expect(r.ok).toBe(true);
  return Buffer.from(r.data);
};

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');
load('src/formats/xay.js');
load('src/formats/tap.js');

describe('true tempo on the one player', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    it(`a tempo that is not whole on the ${machine}: the game binary, .xay and .tap as the app`, () => {
      const song = theSong({ bpm: aligned(machine) }, machine);
      if (machine === 'ZX128') expect(aligned(machine)).toBe(120);
      expect(core.tempoSpeeds(song, song.bpm).length > 1).toBe(true);
      plays(song, machine);
    });

    it(`a tempo change, then a plain speed ending it, on the ${machine}`, () => {
      // The loop on the second pattern: the song's own tempo is its start's only.
      plays(theSong({ bpm: aligned(machine), change: 100, speed: 4, loop: 1 }, machine), machine);
    });

    it(`the loop puts back the tempo at the loop position, on the ${machine}`, () => {
      // 120 (or the aligned tempo) to the end of pattern 1, row 8; 100 from
      // there: the loop to pattern 0 plays the first tempo again.
      const bpm = aligned(machine);
      const song = theSong({ bpm, change: 100 }, machine);
      const p = core.sequenceSong(song);
      const first = core.tempoSpeeds(song, bpm);
      const at = p.rows.findIndex((x) => x.frame === p.loopFrame);
      const next = p.rows[at + 1] ? p.rows[at + 1].frame : p.frames.length;
      expect(next - p.loopFrame).toBe(first[0]);
      plays(song, machine);
      // Mid-run: the loop on pattern 1, which the tempo first reached on
      // another of its speeds, the song ending on a plain speed.
      plays(theSong({ bpm: 130, speed: 4, loop: 1 }, machine), machine);
    });
  }

  it('a block of 204 rows whose tempo runs over the whole block plays as the app (wiegenlied)', () => {
    load('src/ui/start-model.js');
    load('src/presets/songs.js');
    const def = App.presets.songs.examples.find((d) => d.id === 'wiegenlied');
    const s = onMachine(App.ui.startModel.buildSong(def), 'ZX128');
    expect(core.blockLength(s)).toBe(204);
    const run = core.tempoSpeeds(s, s.bpm);
    expect(204 % run.length).toBe(0);
    expect(run.length > 1).toBe(true);
    s.speed = run[0];
    playsGame(s, 'ZX128');
  });

  it('a whole-number tempo writes the same bytes as the plain speed', () => {
    expect(dataOf(theSong({ bpm: 125 }, 'ZX128')).equals(dataOf(theSong({}, 'ZX128')))).toBe(true);
  });

  it('the shipped songs whose tempo is a whole speed on the 128K write the same bytes as that plain speed', () => {
    load('src/ui/start-model.js');
    load('src/presets/songs.js');
    load('src/formats/pt3.js');
    load('src/formats/pt3-fit.js');
    let whole = 0;
    for (const def of [App.presets.songs.demo].concat(App.presets.songs.examples)) {
      const s = onMachine(App.ui.startModel.buildSong(def), 'ZX128');
      if (typeof s.bpm !== 'number' || core.tempoSpeeds(s, s.bpm).length !== 1) continue;
      whole++;
      const plain = copy(s);
      plain.speed = core.tempoSpeeds(s, s.bpm)[0];
      delete plain.bpm;
      expect(dataOf(s).equals(dataOf(plain)), def.id + ' song data').toBe(true);
      const p = F.exportPT3(s), q = F.exportPT3(plain);
      expect(p.ok, def.id + ' PT3').toBe(q.ok);
      if (p.ok) expect(Buffer.from(p.bytes).equals(Buffer.from(q.bytes)), def.id + ' PT3').toBe(true);
    }
    // envelope-dance (125 bpm, 6) and level-1 (150 bpm, 5).
    expect(whole).toBe(2);
  });
});

describe('the ready check', () => {
  it('a true tempo exports as .xay, .tap and .asm: the one player plays the frames, the tempo takes no item', () => {
    load('src/ui/strings-export-en.js');
    const t = App.ui.t;
    for (const bpm of [120, 125]) {
      const song = theSong({ bpm }, 'ZX128');
      const x = F.writeXay(song, { target: 'ZX128' });
      const tap = F.exportTap(song, { target: 'ZX128' });
      const game = F.exportGame(song, { target: 'ZX128', t });
      for (const [name, r] of [['xay', x], ['tap', tap], ['asm', game]]) {
        expect(r.ok, name + ' at ' + bpm).toBe(true);
      }
    }
  });
});
