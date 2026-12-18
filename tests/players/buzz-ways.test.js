// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-032, SND-033, EXP-008, EXP-011, ENG-010. The ways a song sound
// holds (docs/specs/one-shot-buzz-spec.md sections 2 to 6 and 8.4), in
// every export: a Simple song whose sounds use the buzz that plays once
// (every one-shot code, the "struck again" switch on and off, restarts on
// and inside a row, with a new shape), level only, the buzz at a free
// ratio and the tone off under the buzz, written in the compact form
// (.xay, the .tap of the form kept and of the compact form, the game
// binary) and the stream form, each played in the test-only Z80 core on the
// 128K and the Pentagon, gives every register of every frame as the app;
// PSG, YM and VGM read back the same frames; WAV is written from the same
// frames; PT3 is the fit's answer (EXP-012). The players' code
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
load('src/formats/compact-fit.js');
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

function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}
const mine = (sound) => ({ id: 'mine', name: 'Mine', sound });
const songOf = (machine, sounds) => simple.simpleSong(App, { machine, sounds });

// The first frame Play writes in a .tap run (as tests/players/scene-features-3.test.js finds it).
function tapRun(song, machine, form) {
  const r = F.exportTap(song, { target: machine, name: 'test', form });
  expect(r.ok).toBe(true);
  const want = appFrames(song);
  const run = z80.runTap(r.bytes, { model: MODEL[machine], frames: want.length + 20 });
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  if (r.packed) {
    const end = r.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
    let acc = [];
    for (let k = first; k < first + 3 && k < run.frameWrites.length; k++) {
      acc = acc.concat(run.frameWrites[k]);
      const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
      if (!(all + ' ').includes(end + ' ')) continue;
      first = all.endsWith(end) ? k + 1 : k;
      break;
    }
    while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  }
  same(run.frames.slice(first), want, `${form || 'kept'} .tap on the ${machine}`);
  return r;
}
// The compact form, its player model and .xay.
function compactPlays(song, machine, what) {
  const want = appFrames(song);
  const built = F.buildCompact(song, { target: machine });
  expect(built.ok, what).toBe(true);
  same(built.frames, want, what + ' compact form');
  const x = F.exportXay(song, { target: machine });
  expect(x.ok, what).toBe(true);
  const back = F.readXay(x.bytes);
  expect(back.ok).toBe(true);
  same(F.playCompact(back.data, want.length, null, null, back.layout), want, `${what} .xay on the ${machine}`);
  return built;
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
  same(run.frames, want, `${g.form} game binary on the ${machine}`);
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

describe('the buzz that plays once: every one-shot code on the Bass, compact form, .xay and the Z80 compact player', () => {
  MACHINES.forEach((machine) => {
    it(`on the ${machine}`, () => {
      ONE_SHOT.forEach((c) => {
        const song = songOf(machine, { bass: mine({ volume: 'F', buzz: { shape: c, seconds: 0.1 }, lite: LITE }) });
        const want = appFrames(song);
        // The buzz plays: its shape written on every Bass note's first frame.
        const written = want.filter((r) => r[13] !== 0xff).map((r) => r[13]);
        expect(written.length > 0 && written.every((v) => v === core.buzzWrittenShape(c)), 'code ' + c).toBe(true);
        const built = compactPlays(song, machine, 'code ' + c);
        expect(built.form || 'compact').toBe('compact');
        expect(tapRun(song, machine, 'compact').form, 'code ' + c).toBe('compact');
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
        compactPlays(song, machine, name);
        tapRun(song, machine);
        expect(tapRun(song, machine, 'compact').form).toBe('compact');
        expect(tapRun(song, machine, 'stream').form).toBe('stream');
        expect(gameRun(song, machine, { form: 'compact' }).form).toBe('compact');
        expect(gameRun(song, machine, { form: 'stream' }).form).toBe('stream');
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

// Measured: each Spectrum player's code bytes and slowest frame for a song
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
    it(`the compact and stream players on the ${machine}: no more code bytes for any way but a restart inside a row`, () => {
      const rows = [];
      Object.keys(ways).forEach((name) => {
        const base = songOf(machine, BASE[name]);
        const song = songOf(machine, ways[name]);
        const b0 = gameRun(base, machine, { form: 'compact' });
        const s0 = gameRun(base, machine, { form: 'stream' });
        const b = gameRun(song, machine, { form: 'compact' });
        const s = gameRun(song, machine, { form: 'stream' });
        rows.push({ way: name, compactCode: b.code - b0.code, compactSlowest: b.longest - b0.longest, compactData: b.data - b0.data,
          streamCode: s.code - s0.code, streamSlowest: s.longest - s0.longest, streamData: s.data - s0.data, base: [b0.code, b0.longest, s0.code, s0.longest] });
        // Measured 13 December 2026: a restart inside a row makes the fitter
        // start a row there with a change of speed, and the trimmed compact
        // player keeps its speed-change code for it (EXP-011); every other
        // way adds no code.
        if (name === 'a restart inside a row') expect(b.code > b0.code, name + ': compact code bytes').toBe(true);
        else expect(b.code, name + ': compact code bytes').toBe(b0.code);
        expect(s.code, name + ': stream code bytes').toBe(s0.code);
      });
      if (process.env.BUZZ_WAYS_COSTS) console.log(machine, JSON.stringify(rows));
    });
  });
});
