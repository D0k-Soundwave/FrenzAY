// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-012, FMT-003, VCH-010, ENG-010, ENG-011. Songs with
// parts in the compact form (ADR-0023): the whole-song planner's frames
// written as a song of cells the compact player holds, so every Simple test
// song and listening piece can be exported in the compact form and as
// .xay, and the export keeps the smaller of compact and stream. Whatever
// is kept plays every register of every frame as the app does, in the
// test-only Z80 core, on the 128K and the Pentagon. The fitter's song of
// cells is never trusted: it is played by our sequencer and compared on
// every register, and each step broken on purpose is caught. A song of
// cells is stored byte for byte as before.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const crypto = require('node:crypto');
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const simple = require('../helpers/simple-songs.js');
const { appFrames } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const MACHINES = ['ZX128', 'PENTAGON'];

const hash = (b) => crypto.createHash('sha256').update(Buffer.from(b)).digest('hex').slice(0, 16);

// The app's frames: the song once and its loop twice more.
function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}
const songOf = (name, machine) => simple.simpleSong(App, Object.assign({}, simple.SONGS[name], { machine }));

// The listening pieces made for a machine (they are made for the 128K).
function piecesOn(machine) {
  const file = path.resolve('scripts/make-four-parts-pieces.js');
  const source = fs.readFileSync(file, 'utf8');
  const from = "const MACHINE = 'ZX128';";
  expect(source.split(from).length - 1).toBe(1);
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(source.replace(from, `const MACHINE = '${machine}';`), file);
  return m.exports;
}
const PIECES = {};
for (const machine of MACHINES) PIECES[machine] = piecesOn(machine);

// A .tap run from its first block, frame by frame against the app (the
// unpacking frames left out, as tests/players/player.test.js does). The
// frame in which a packed block finished unpacking holds Start's writes
// alone, ending with Stop's: R7 = #3F, then R8, R9 and R10 = 0 (the stream
// player writes R11 and R12 = 0 after them too). A frame in which Play has
// run ends with Play's writes instead.
function playsTap(song, machine, form) {
  const r = F.exportTap(song, { target: machine, name: 'test', form });
  expect(r.ok).toBe(true);
  const want = appFrames(song);
  const run = z80.runTap(r.bytes, { model: MODEL[machine], frames: want.length + 20 });
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  // Start's writes may fall on both sides of a frame interrupt.
  if (r.packed) {
    // Start's writes run on from the first frame they reach to the end of
    // Stop's: a frame before the one where Stop's writes end is Start's
    // alone, and so is that one if nothing follows them in it.
    // The end of Start's writes: the compact player's last registers
    // (R11 and R12 = 0) then Stop's; the stream player's own R7 to R12.
    const end = r.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
    // Start's writes may also begin before the run's first frame with
    // writes: a first frame that holds only the last of Stop's writes (the
    // rest before it) is Start's alone.
    const head = run.frameWrites[first] ? run.frameWrites[first].map((x) => x.reg + ':' + x.value).join(' ') : '';
    const tailOnly = head && head !== end && (' ' + end).endsWith(' ' + head);
    if (tailOnly) first++;
    let acc = [];
    for (let k = first; !tailOnly && k < first + 3 && k < run.frameWrites.length; k++) {
      acc = acc.concat(run.frameWrites[k]);
      const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
      if (!(all + ' ').includes(end + ' ')) continue;
      first = all.endsWith(end) ? k + 1 : k;
      break;
    }
    // Start may end just after a frame interrupt it ran through, and the
    // first Play then comes one frame later: a frame with no writes at all
    // between Start's and Play's is neither's, and is passed over. Every
    // frame Play writes is still compared, in order.
    while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  }
  same(run.frames.slice(first), want, `${form || 'kept'} .tap on the ${machine}`);
  return r;
}
// The game binary at 32,768, called as a game calls it.
function playsGame(song, machine) {
  const r = F.buildGame(song, { target: machine, address: 32768, player: 'smallest' });
  expect(r.ok).toBe(true);
  const want = appFrames(song);
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(32768, r.bin);
  const got = z80.playFrames(m, { start: r.entries.start, play: r.entries.play, frames: want.length }).frames;
  same(got, want, `game binary on the ${machine}`);
  return r;
}
// The .xay file: its five bytes, then song data the compact player's rules
// play as the app.
function playsXay(song, machine) {
  const x = F.exportXay(song, { target: machine });
  expect(x.ok).toBe(true);
  expect(Array.from(x.bytes.subarray(0, 4))).toEqual([0x58, 0x41, 0x59, 0x15]);
  const back = F.readXay(x.bytes);
  expect(back.ok).toBe(true);
  const want = appFrames(song);
  same(F.playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
  return x;
}
// What the Spectrum export keeps: the smaller of the two forms, both made.
function keepsSmaller(song, machine) {
  const sp = F.buildSpectrum(song, { target: machine });
  expect(sp.ok).toBe(true);
  expect(sp.sizes.compact).not.toBe(null);
  expect(sp.compactReasonId).toBe(null);
  // The smaller in EXP-008's order: the memory taken while playing (the
  // player, the data and the working memory), then the file.
  const less = sp.memory.compact < sp.memory.stream || (sp.memory.compact === sp.memory.stream && sp.sizes.compact <= sp.sizes.stream);
  expect(sp.form).toBe(less ? 'compact' : 'stream');
  expect(sp.bytes).toBe(sp.sizes[sp.form]);
  expect(sp.memory[sp.form]).toBe(sp.bytes + sp.playerBuild.workSize);
  return sp;
}

describe('Simple test songs: the compact form holds them, and the export keeps the smaller form', () => {
  for (const machine of MACHINES) {
    for (const name of Object.keys(simple.SONGS)) {
      it(`${name}, on the ${machine}`, () => {
        const song = songOf(name, machine);
        expect(F.compactNeedsFit(song)).toBe(true);
        // The song of cells plays every register of every frame as the song.
        const fit = F.fitCompactSong(song);
        expect(fit.ok).toBe(true);
        expect(F.compactNeedsFit(fit.song)).toBe(false);
        const a = core.sequenceSong(song);
        const b = core.sequenceSong(fit.song);
        expect(b.frames.length).toBe(a.frames.length);
        same(b.frames, a.frames, 'song of cells');
        expect(b.loopFrame).toBe(a.loopFrame);
        expect(fit.song.samples.length <= 256 && fit.song.ornaments.length <= 256).toBe(true);
        for (const s of fit.song.samples) expect(core.instrumentForm.linesOf(s).frames.length).toBeLessThanOrEqual(64);
        // The compact form, by the player's rules.
        const built = F.buildCompact(song, { target: machine });
        expect(built.ok).toBe(true);
        expect(built.report.fitted.fitted).toBe(true);
        same(built.frames, appFrames(song), 'compact form');
        const sp = keepsSmaller(song, machine);
        // In the Z80 core: the form kept, and the compact form whichever is kept.
        expect(playsTap(song, machine).form).toBe(sp.form);
        expect(playsTap(song, machine, 'compact').form).toBe('compact');
        playsXay(song, machine);
        playsGame(song, machine);
      });
    }
  }

  it('the export does not change the song', () => {
    const song = songOf('four parts', 'ZX128');
    const before = JSON.parse(JSON.stringify(song));
    F.buildSpectrum(song, { target: 'ZX128' });
    F.exportXay(song, { target: 'ZX128' });
    expect(song).toEqual(before);
  });

  it('event markers in a block with parts fire on their frames in the compact form', () => {
    const song = songOf('Tune and Bass', 'ZX128');
    song.patterns[0].events = [{ row: 0, value: 7 }, { row: 32, value: 9 }];
    const built = F.buildCompact(song, { target: 'ZX128' });
    expect(built.ok).toBe(true);
    expect(built.report.events).toBe(core.sequenceSong(song).events.length * 3);
    const fired = [];
    F.playCompact(built.data, appFrames(song).length, (n, v) => { if (n === 'event') fired.push(v.value); }, null, built.report.form);
    expect(fired.slice(0, 2)).toEqual([7, 9]);
    const g = playsGame(song, 'ZX128');
    expect(g.ok).toBe(true);
  });
});

// The listening pieces F.fitCompactFrames cannot write as cells, measured
// on 26 November 2026 [M]: 08b, whose envelope starts again on every frame,
// between the lines. The fitter may fit more, never fewer.
const PIECES_REFUSED = ['08b'];
describe('the listening pieces, on the 128K and the Pentagon: the compact form where the fitter writes them, the smaller form kept', () => {
  for (const machine of MACHINES) {
    const made = PIECES[machine];
    for (const p of made.buildPieces()) {
      it(`piece ${p.id}, on the ${machine}`, () => {
        const frames = p.chips[0];
        const r = F.fitCompactFrames(frames, { rowFrames: made.STEP, rowsPerPattern: 64, machine, title: 'Piece ' + p.id });
        if (!PIECES_REFUSED.includes(p.id)) expect(r.ok).toBe(true);
        if (!r.ok) {
          expect(r.reasonId).toBe('differs');
          expect(r.song).toBe(undefined);
          return;
        }
        const played = core.sequenceSong(r.song);
        expect(played.frames.length).toBe(frames.length);
        same(played.frames, frames, 'song of cells');
        keepsSmaller(r.song, machine);
        playsTap(r.song, machine);
        playsTap(r.song, machine, 'compact');
      });
    }
  }
});

// ---- what the compact form cannot hold ------------------------------------------
// 257 notes on E2, each on one line and then a silent line, each with its
// own period and volume on its last heard frame (the period within 1.5% of
// the note, so no other note is nearer and no ornament can tell them
// apart): 257 sounds.
function tooManySounds() {
  const e2 = core.periodForFrequency(core.noteToFrequency(40), core.CLOCKS.ZX128);
  const frames = [];
  for (let k = 0; k < 257; k++) {
    for (let i = 0; i < 12; i++) {
      const p = i >= 5 ? e2 + 1 + (k % 20) : e2;
      const v = i === 5 ? 1 + Math.floor(k / 20) : i < 5 ? 12 : 0;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, i < 6 ? 0x3e : 0x3f, v, 0, 0, 0, 0, 0xff]);
    }
  }
  return frames;
}
// A buzz whose period moves 100 in one frame in the middle of a line, with
// no start: more than a sound line's offsets on all three channels together
// can move it (at most 15 each way up), so the buzz slide carries it.
function sweepingBuzz() {
  return Array.from({ length: 24 }, (_, f) => {
    const e = f < 8 ? 100 : 200;
    return [0, 0, 0, 0, 0, 0, 0, 0x3e, 0x10, 0, 0, e & 255, e >> 8, f === 0 ? 8 : 0xff];
  });
}
// A buzz period of 200 on the song's very first frame, with no buzz started
// and nothing using it, and hiss on two channels: Start sets the period to
// 0, no slide can have moved it yet and the one line free of hiss moves it
// by 15 at most. What the form truly cannot hold.
function buzzAtTheStart() {
  return Array.from({ length: 24 }, () => [0x40, 0x01, 0, 0, 0, 0, 0, 0x0e, 12, 12, 12, 200, 0, 0xff]);
}
// The song of cells' rows that carry the buzz slide (#E5), as
// { position, row, step, delay }.
function slidesOf(song) {
  const out = [];
  song.positions.forEach((pi, position) => {
    App.core.positionCells(song.patterns[pi]).forEach((list) => list.forEach((cell, row) => {
      (cell && cell.effects || []).forEach((e) => { if (e.type === 'envelopeSlide') out.push({ position, row, step: e.step, delay: e.delay }); });
    }));
  });
  return out;
}
// A block whose bass buzz starts 3 frames into each note: between lines.
const lateBuzz = (machine) => simple.simpleSong(App, {
  blocks: [{ leave: ['tune', 'chords', 'drums'], parts: { bass: [{ row: 0, length: 4, note: 40 }, { row: 8, length: 4, note: 43 }] } }],
  sounds: { bass: { id: 'late', name: 'Late buzz', sound: { volume: 'F', buzz: { shape: 8, from: 3 }, lite: { volume: 'F' } } } },
  machine: machine || 'ZX128',
});

describe('what the compact form cannot hold is refused with the reason, and the stream form plays it', () => {
  it('more than 256 sounds', () => {
    const r = F.fitCompactFrames(tooManySounds(), { rowFrames: 6 });
    expect(r.ok).toBe(false);
    expect(r.reasonId).toBe('sounds');
    expect(r.report.sounds > 256).toBe(true);
  });

  it('an envelope period moved further than the lines can move it: held by the buzz slide on one-frame rows, played exactly', () => {
    const frames = sweepingBuzz();
    const r = F.fitCompactFrames(frames, { rowFrames: 12 });
    expect(r.ok).toBe(true);
    // The slide is read on the frame before the move and stopped on the
    // frame of it: two rows of the song of cells start there.
    const slides = slidesOf(r.song);
    expect(slides.length > 0).toBe(true);
    expect(slides.some((x) => x.step === 100 && x.delay === 1)).toBe(true);
    same(core.sequenceSong(r.song).frames, frames, 'song of cells');
    const built = F.buildCompact(r.song, { target: 'ZX128' });
    expect(built.ok).toBe(true);
    same(built.frames, frames, 'compact form');
    playsTap(r.song, 'ZX128', 'compact');
  });

  it('a buzz period on the first frame further than the lines can move it, with no buzz started: refused, the check names the buzz', () => {
    const r = F.fitCompactFrames(buzzAtTheStart(), { rowFrames: 6 });
    expect(r.ok).toBe(false);
    expect(r.reasonId).toBe('differs-at');
    expect(r.reasonValues.what).toBe('buzz');
    expect(r.reasonValues.frame).toBe(0);
  });

  // The envelope starts between lines are held (rows start there); the
  // loop goes back to a buzz period of 0 from the last note's, while no
  // channel uses the buzz: further than the lines of the three channels
  // can move it together, so the buzz slide on the song's last frame moves
  // it back. .xay, the compact .tap and the game binary play every frame as
  // the app, on both machines.
  for (const machine of MACHINES) {
    it(`a buzz period set back at the loop further than the lines can move it, on the ${machine}: held by the buzz slide, .xay plays every frame as the app`, () => {
      const song = lateBuzz(machine);
      const fit = F.fitCompactSong(song);
      expect(fit.ok).toBe(true);
      expect(slidesOf(fit.song).length > 0).toBe(true);
      const b = F.buildCompact(song, { target: machine });
      expect(b.ok).toBe(true);
      same(b.frames, appFrames(song), 'compact form');
      playsXay(song, machine);
      playsTap(song, machine, 'compact');
      playsGame(song, machine);
      keepsSmaller(song, machine);
    });
  }

  it('more than one chip', () => {
    const song = songOf('Tune and Bass', 'ZX128');
    song.target.chips = 2;
    const r = F.fitCompactSong(song);
    expect(r.ok).toBe(false);
    expect(r.reasonId).toBe('chips');
  });
});

// ---- a song of cells is stored as before ----------------------------------------
// The compact data and the .tap of each test song, as the exporter made
// them before songs with parts got the compact form [M: 26 November 2026,
// the committed compact.js of that day, on both machines]. The .tap halves
// were taken again the same day after the .tap program's key wait and the
// packed form's near copy changed every file; the data halves are as they
// were. The .tap halves of the six PT3 songs were taken again on 27
// November 2026, when the compact player found its sound table by adding
// its low byte (ADR-0026), and again the same day when the rows worked out
// at Start were written in runs placed by the exporter (ADR-0027), and
// again the same day when the player came to hold some of its state in its
// own code where that is smaller (ADR-0030); their data halves are as they
// were. The .tap half of envelope-bass was taken again on 29 November 2026,
// when the stream form came to leave out its repeated runs where the player
// and the data together then take less memory (EXP-008: memory first): 388
// bytes became 384 [M: buildSpectrum on that day, both machines]. The .tap
// halves of the six PT3 songs were taken again on 3 December 2026, when the
// compact player came to take less time and fewer bytes with no change of
// format; their data halves are as they were [M: both machines].
// Where a song is set on one machine, the other plays it at the same tempo
// by the true-tempo rule (EDT-020, 4 December 2026): the songs of cells are
// set on the 128K and a PT3 file on the Pentagon, so each now has a pin for
// the machine it is not set on [M: buildCompact and exportTap on that day].
// The pins on the machine each is set on are as they were.
const PINNED = {
  tones: ['32c565198e1ac1e7 b1bc916e94c70fd3', 'f42945c54c72b687 787607cb28a03b25'],
  'noise-drums': ['abd60686b568e282 b6bf81dd837f78c2', '51f23a21a58c3235 570a80b30cf9f5f7'],
  'envelope-bass': ['859e51af02897cc2 672e1c04aa5735e8', 'e6016253008b7c27 0a74cba7bc8608b1'],
  ornaments: ['68e6fcaf8dc15baa fd9fcbdb8d817c9c', 'f426d21294f14cc6 d2a106b13c26590b'],
  effects: ['89b7c4fa4a4e65ef cfbb55044d99dddd', 'ca7a79d519c6aa6d 847c9fc583a52c01'],
  'enchanted_woods.pt3': ['4b68a988b70cd543 46cfa22d91655c6d', 'f15b8d3cf7204510 97d5f1fc62620785'],
  'moonlight.pt3': ['53f983aa8f713a9f a6c335fcfbe61d46', '9ebaf0bbe6904222 78cdf238cb685a06'],
  'proper_summer.pt3': ['d0d9b22dcf586d1d fbbde8fe750f2124', 'd0d9b22dcf586d1d fbbde8fe750f2124'],
  'summer.pt3': ['569c9014ba147ce0 29393d58a8dc3935', 'f873eca2958c7802 073dc997d29cfc23'],
  'timeup.pt3': ['c679770dc1a6f33b eb612fca802bb281', '136ed59435eec372 24825563d3028595'],
  'under_the_sun.pt3': ['92d6c6bfcd36eed8 474aa0dec63dde32', '40fa0997d7b9f9fa 459de6c538ce0077'],
};
describe('a song of cells is stored byte for byte as before', () => {
  for (const [name, want] of Object.entries(PINNED)) {
    it(name, () => {
      const song = name.endsWith('.pt3') ? F.importPT3(fs.readFileSync('tests/golden/pt3/' + name)).song
        : require('../helpers/song-held.js').held(global.App.core, JSON.parse(fs.readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
      expect(F.compactNeedsFit(song)).toBe(false);
      MACHINES.forEach((machine, m) => {
        const b = F.buildCompact(song, { target: machine });
        expect(b.report.fitted).toBe(null);
        // The .tap with each block whole (bars: false): bar sharing (EXP-008,
        // 2 December 2026) may make it smaller, which bar-sharing.test.js checks.
        // Without the screen and the song bar (bar: false, EXP-015, 23 December
        // 2026): the pins stay those of the tape before them; song-bar.test.js
        // checks the tape with them.
        expect(hash(b.data) + ' ' + hash(F.exportTap(song, { target: machine, name: 'x', bars: false, bar: false }).bytes)).toBe(want[m]);
      });
    });
  }
});

// ---- each step broken on purpose is caught -----------------------------------------
// Each break changes one line of the fitter (in memory only); the quick
// checks below, which pass unbroken, must then fail. The cut of a note
// at 64 lines and the 256-sound limit are not broken here: each is held
// twice, for the compact form's own check refuses a longer sound or more
// sounds (export.reason.sound-long, .sounds), so breaking the fitter's
// copy changes only which of its eight ways is kept, never a frame.
const SOURCE = fs.readFileSync('src/formats/compact-fit.js', 'utf8');
const BREAKS = [
  ['a silent channel keeps its tone period', 'pitch: toneOf(r, c) - p,', 'pitch: audibleOf(r, c) ? toneOf(r, c) - p : 0,'],
  ['a silent channel keeps its switches', 'tone: toneOnOf(r, c), noise: noise, env: envFlagOf(r, c),', 'tone: toneOnOf(r, c) || !audibleOf(r, c), noise: noise, env: envFlagOf(r, c),'],
  ['volume', 'volume: levelOf(r, c),', 'volume: Math.max(0, levelOf(r, c) - 1),'],
  ['noise', 'noiseOffset: noise ? signed5((r[6] - store.noise.base[f]) & 0x1f) : 0,', 'noiseOffset: 0,'],
  ['the envelope period carried', 'if (!noise && store.envShare[3 * f + c]) line.envOffset', 'if (false) line.envOffset'],
  ['no note off', "marks[c][i] = (i === 0 || slotStart || start) ? 'note' : null;", "marks[c][i] = (i === 0 || slotStart || start) ? 'note' : 'rest';"],
  ['the note table', 'for (var n = 0; n < steps().NOTES; n++) periods.push(lookup(steps().FIRST_NOTE + n));', 'for (var n = 0; n < steps().NOTES; n++) periods.push(lookup(steps().FIRST_NOTE + n + 1));'],
  ['event markers', 'if (marks.length) p.events = marks;', 'if (false) p.events = marks;'],
  ['the buzz slide stopped', 'at[f] = 0;', ''],
  ['the buzz slide taken from the lines', 'if (slides && slides.amount[f]) move = signed16(move - slides.amount[f]);', ''],
  ['the check', 'if (!sameFrames(played.frames, want.frames) || played.loopFrame !== want.loopFrame || !sameEvents(played.events, want.events)) {', 'if (false) {'],
];
function quickChecks() {
  const failures = [];
  const attempt = (name, fn) => { try { fn(); } catch { failures.push(name); } };
  const fits = (song, machine) => {
    const b = F.buildCompact(song, { target: machine });
    expect(b.ok).toBe(true);
    same(b.frames, appFrames(song), 'compact form');
  };
  for (const name of ['four parts', 'a buzz lead and a buzz bass', 'Tune and Drums']) attempt(name, () => fits(songOf(name, 'ZX128'), 'ZX128'));
  attempt('Pentagon', () => fits(songOf('sounds chosen, with vibrato, slide in and fade out', 'PENTAGON'), 'PENTAGON'));
  attempt('events', () => {
    const song = songOf('Tune and Bass', 'ZX128');
    song.patterns[0].events = [{ row: 4, value: 3 }];
    fits(song, 'ZX128');
  });
  attempt('long notes', () => {
    const frames = Array.from({ length: 300 }, (_, f) => [(3000 + (f % 7)) & 255, (3000 + (f % 7)) >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    const r = F.fitCompactFrames(frames, { rowFrames: 6, rowsPerPattern: 50 });
    expect(r.ok).toBe(true);
    same(F.buildCompact(r.song, { target: 'ZX128' }).frames, frames, 'long notes');
  });
  for (const id of ['08c', '24b', '07']) {
    attempt(id, () => {
      const p = PIECES.ZX128.buildPieces().find((x) => x.id === id);
      const r = F.fitCompactFrames(p.chips[0], { rowFrames: PIECES.ZX128.STEP });
      expect(r.ok).toBe(true);
      same(core.sequenceSong(r.song).frames, p.chips[0], id);
    });
  }
  attempt('sweep', () => {
    const r = F.fitCompactFrames(sweepingBuzz(), { rowFrames: 12 });
    expect(r.ok).toBe(true);
    same(core.sequenceSong(r.song).frames, sweepingBuzz(), 'sweep');
  });
  attempt('buzz at the start', () => expect(F.fitCompactFrames(buzzAtTheStart(), { rowFrames: 6 }).ok).toBe(false));
  return failures;
}
describe('each step of the fitter, broken on purpose, is caught', () => {
  it('unbroken, every quick check passes', () => {
    expect(quickChecks()).toEqual([]);
  });
  for (const [name, from, to] of BREAKS) {
    it(`broken: ${name}`, () => {
      expect(SOURCE.split(from).length - 1, 'the line to break is there once').toBe(1);
      (0, eval)(SOURCE.replace(from, to));
      let failures;
      try { failures = quickChecks(); } finally { (0, eval)(SOURCE); }
      expect(failures.length > 0, name + ' was not caught').toBe(true);
    });
  }
});

// ---- the figures register -----------------------------------------------------------
describe('sizes in both forms, for the figures register', () => {
  it('every Simple test song and listening piece, on both machines', () => {
    for (const machine of MACHINES) {
      const rows = [];
      for (const name of Object.keys(simple.SONGS)) {
        const sp = F.buildSpectrum(songOf(name, machine), { target: machine });
        rows.push(`${name}: compact ${sp.sizes.compact}, stream ${sp.sizes.stream}, kept ${sp.form}`);
      }
      console.log(`NOTE: Simple test songs, player and data in bytes, ${machine}: ${rows.join('; ')}`);
      const made = PIECES[machine];
      let compact = 0;
      let fitted = 0;
      const all = made.buildPieces();
      for (const p of all) {
        const r = F.fitCompactFrames(p.chips[0], { rowFrames: made.STEP, machine });
        if (!r.ok) continue;
        fitted++;
        if (F.buildSpectrum(r.song, { target: machine }).form === 'compact') compact++;
      }
      console.log(`NOTE: listening pieces in the compact form on the ${machine}: ${fitted} of ${all.length} fitted, ${compact} kept compact as the smaller`);
      expect(fitted).toBeGreaterThanOrEqual(all.length - PIECES_REFUSED.length);
    }
  });
});
