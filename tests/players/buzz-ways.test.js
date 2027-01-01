// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-032, SND-033, EXP-008, EXP-011, ENG-010. The ways a song sound
// holds (docs/specs/one-shot-buzz-spec.md sections 2 to 6 and 8.4), in
// every export: a Simple song whose sounds use the buzz that plays once
// (every one-shot code, the "struck again" switch on and off, restarts on
// and inside a row, with a new shape), level only, the buzz at a free
// ratio and the tone off under the buzz, played by the one complete player
// (EXP-044: the .xay, the .tap and the game binary) in the test-only Z80
// core on the 128K and the Pentagon, gives every register of every frame as
// the app; PSG, YM and VGM read back the same frames; WAV is written from
// the same frames; PT3 is the fit's answer (EXP-012). The player's code
// bytes and slowest frame are measured against the same song without the
// way (spec 2.8 and 3.5: 0 code bytes).
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const simple = require('../helpers/simple-songs.js');
const { appFrames } = require('../helpers/golden-songs.js');

load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
const App = load('src/formats/game.js');
load('src/formats/xay.js');
load('src/formats/wav.js');
load('src/formats/psg.js');
load('src/formats/ym.js');
load('src/formats/vgm.js');
load('src/formats/pt3-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const MACHINES = ['ZX128', 'PENTAGON'];
const LITE = { volume: 'DCBA9|8' };

// The frame check and the .tap run are the shared ones (tests/helpers/player-runs.js,
// NFR-011): its .tap run also passes over Start's writes begun before the first
// frame with writes, as a packed tape that unpacks a little longer gives.
const { same, playsTap: tapRun, playsGame, playsXay } = require('../helpers/player-runs.js');
const mine = (sound) => ({ id: 'mine', name: 'Mine', sound });
const songOf = (machine, sounds) => simple.simpleSong(App, { machine, sounds });

// The one complete player: the game binary as a game calls it and the .xay.
function onePlays(song, machine) {
  playsGame(song, machine);
  playsXay(song, machine);
}
// The game binary, called as a game calls it: its player's code bytes and
// its slowest frame in T-states, measured.
function gameRun(song, machine, opts) {
  const want = appFrames(song);
  const g = F.buildGame(song, Object.assign({ target: machine, address: 32768 }, opts));
  expect(g.ok).toBe(true);
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(32768, g.bin);
  const run = z80.playFrames(m, { start: g.entries ? g.entries.start : 32768, play: g.entries ? g.entries.play : 32771, frames: want.length });
  same(run.frames, want, `game binary on the ${machine}`);
  return { form: g.form, code: g.playerBuild.size, longest: run.longest, model: g.slowestT, data: g.data.length };
}
// PSG, YM and VGM give back the frames; WAV is the frames' render.
function registerFiles(song, what) {
  const want = appFrames(song);
  const seq = core.sequenceSong(song);
  const strip = (fr) => fr.map((r) => Array.from(r).slice(0, 14));
  // The register files hold one pass (the app's frames before the loop is played again).
  same(want, seq.frames, what + ' one pass');
  const psg = F.importPSG(F.exportPSG(seq).bytes);
  expect(psg.ok, what + ' PSG').toBe(true);
  same(strip(psg.frames), seq.frames, what + ' PSG');
  const ym = F.importYM(F.exportYM(seq, { title: 't' }).bytes);
  expect(ym.ok, what + ' YM').toBe(true);
  same(strip(ym.frames), seq.frames, what + ' YM');
  const vgm = F.importVGM(F.exportVGM(seq, { title: 't' }).bytes);
  expect(vgm.ok, what + ' VGM').toBe(true);
  same(strip(vgm.frames), seq.frames, what + ' VGM');
  const opts = core.soundOf(song);
  const w1 = F.exportWAV(seq.frames, opts);
  const w2 = F.exportWAV(seq.frames.map((r) => Array.from(r)), opts);
  expect(w1.ok && w2.ok).toBe(true);
  expect(Buffer.from(w1.bytes).equals(Buffer.from(w2.bytes))).toBe(true);
  // PT3 is the fit's answer (EXP-012, 17 December 2026): offered where a file
  // plays every frame (tuning only from PT3's note tables allowed), else
  // not offered with the fit's reasons; never an approximated file.
  const pt3 = F.exportPT3(song);
  expect(pt3.offered, what + ' PT3 offered').toBe(pt3.ok);
  if (pt3.ok) {
    const back = F.importPT3(pt3.bytes);
    expect(back.ok, what + ' PT3 read back').toBe(true);
    const cents = pt3.tuning ? (pt3.tuning.playedCents !== undefined ? pt3.tuning.playedCents : pt3.tuning.largestCents) : 0;
    const wantPT3 = core.sequenceSong(core.withInstrumentEnvelopes(song)).chips[0];
    expect(F.comparePT3Frames(wantPT3, core.sequenceSong(back.song).frames, cents).exact, what + ' PT3 frames').toBe(wantPT3.length);
  } else {
    expect(pt3.reasons.length > 0, what + ' PT3 reasons').toBe(true);
    expect(pt3.bytes).toBe(undefined);
  }
}

const ONE_SHOT = [0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15];
// The ways, each as the parts' sounds of the Simple test song.
const WAYS = {
  // Six frames a row: a restart at frame 6 is on a row's first frame, at 3 inside a row.
  'the struck-again switch off, a restart with a new shape on a row\'s first frame': {
    tune: mine({ volume: 'F', buzz: { shape: 9, seconds: 0.12, restarts: [{ at: 6, shape: 13 }] }, lite: LITE }), bass: 'sawBuzzBass' },
  'a restart inside a row': {
    tune: mine({ volume: 'F', buzz: { shape: 9, seconds: 0.12, restarts: [{ at: 3 }] }, lite: LITE }), bass: 'sawBuzzBass' },
  'the struck-again switch on': {
    tune: mine({ volume: 'F', buzz: { shape: 11, seconds: 0.08, strikeAgain: true }, lite: LITE }), bass: 'sawBuzzBass' },
  'level only': {
    tune: mine({ volume: 'F8|0', levelOnly: { all: true } }), chords: mine({ volume: 'FFDB|9', levelOnly: { frames: [0, 1] } }) },
  'the buzz at a free ratio': {
    bass: mine({ volume: 'F', buzz: { shape: 8, tone: true, ratio: 2.2, free: true }, lite: { volume: 'D' } }) },
  'the tone off under the buzz': {
    bass: mine({ volume: 'F', buzz: { shape: 8, tone: true, toneOff: { frames: [0, 1] } }, lite: { volume: 'D' } }) }
};

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the buzz that plays once: every one-shot code on the Bass, the game binary, .xay and .tap on the one player', () => {
  MACHINES.forEach((machine) => {
    it(`on the ${machine}`, () => {
      ONE_SHOT.forEach((c) => {
        const song = songOf(machine, { bass: mine({ volume: 'F', buzz: { shape: c, seconds: 0.1 }, lite: LITE }) });
        const want = appFrames(song);
        // The buzz plays: its shape written on every Bass note's first frame.
        const written = want.filter((r) => r[13] !== 0xff).map((r) => r[13]);
        expect(written.length > 0 && written.every((v) => v === core.buzzWrittenShape(c)), 'code ' + c).toBe(true);
        onePlays(song, machine);
        tapRun(song, machine);
      });
    });
  });
});

describe('each way in every export, on the 128K and the Pentagon', () => {
  Object.keys(WAYS).forEach((name) => {
    MACHINES.forEach((machine) => {
      it(`${name} on the ${machine}`, () => {
        const song = songOf(machine, WAYS[name]);
        const want = appFrames(song);
        // The way is heard: the frames are not those of the song without it.
        expect(JSON.stringify(want) === JSON.stringify(appFrames(songOf(machine)))).toBe(false);
        onePlays(song, machine);
        tapRun(song, machine);
        const asm = F.exportGame(song, { target: machine, binary: false, t: App.ui.t });
        expect(asm.ok).toBe(true);
        registerFiles(song, name);
        // A song holding a way is saved in layout 11 and opens to the same frames.
        const back = core.readProject(core.writeProject(song).text);
        expect(back.ok).toBe(true);
        expect(back.version).toBe(core.PROJECT_VERSION);
        same(appFrames(back.song), want, name + ' saved and opened');
      });
    });
  });
});

// Measured: the one player's code bytes and slowest frame for a song
// using each way, against the same song with the plain sound in its place
// (spec 2.8, 3.5, 4.4, 5.6, 6.4: 0 code bytes). Printed for the report.
describe('what each way costs the Spectrum players', () => {
  // Each way against the same song with the plain sound the spec compares it with.
  const PLAIN = { tune: mine({ volume: 'F', buzz: { shape: 13, seconds: 0.12 }, lite: LITE }), bass: 'sawBuzzBass' };
  const BASE = {
    'one-shot code 9 (Falls once)': PLAIN,
    'the struck-again switch off, a restart with a new shape on a row\'s first frame': PLAIN,
    'a restart inside a row': PLAIN,
    'the struck-again switch on': PLAIN,
    'level only': { tune: mine({ volume: 'F8|0' }), chords: mine({ volume: 'FFDB|9' }) },
    'the buzz at a free ratio': { bass: mine({ volume: 'F', buzz: { shape: 8, tone: true, ratio: 2.2 }, lite: { volume: 'D' } }) },
    'the tone off under the buzz': { bass: mine({ volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'D' } }) }
  };
  const ways = Object.assign({ 'one-shot code 9 (Falls once)': { tune: mine({ volume: 'F', buzz: { shape: 9, seconds: 0.12 }, lite: LITE }), bass: 'sawBuzzBass' } }, WAYS);
  MACHINES.forEach((machine) => {
    it(`the one player on the ${machine}: no more code bytes for any way`, () => {
      const rows = [];
      Object.keys(ways).forEach((name) => {
        const b0 = gameRun(songOf(machine, BASE[name]), machine);
        const b = gameRun(songOf(machine, ways[name]), machine);
        rows.push({ way: name, code: b.code - b0.code, slowest: b.longest - b0.longest, data: b.data - b0.data, base: [b0.code, b0.longest] });
        // The one complete player has every part always there (EXP-044):
        // no way adds a code byte.
        expect(b.code, name + ': code bytes').toBe(b0.code);
      });
      if (process.env.BUZZ_WAYS_COSTS) console.log(machine, JSON.stringify(rows));
    });
  });
});
