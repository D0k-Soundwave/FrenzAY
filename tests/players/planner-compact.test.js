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
const simple = require('../helpers/simple-songs.js');
const { appFrames } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];

const hash = (b) => crypto.createHash('sha256').update(Buffer.from(b)).digest('hex').slice(0, 16);

// The player runs against the app's frames, shared with the over notes' exports (tests/helpers/player-runs.js).
const { same, playsTap, playsGame, playsXay } = require('../helpers/player-runs.js');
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

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('Simple test songs: the compact form holds them, and the export plays them', () => {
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
        // The smaller form is no longer kept (EXP-044): the .tap plays the one
        // complete player; in the Z80 core it, and the compact form as asked.
        expect(playsTap(song, machine).form).toBe('mixed');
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
describe('the listening pieces, on the 128K and the Pentagon: the compact form where the fitter writes them, the export plays them', () => {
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
        // The smaller form is no longer kept (EXP-044): the .tap plays the complete player.
        expect(playsTap(r.song, machine).form).toBe('mixed');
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
      // The smaller form is no longer kept (EXP-044): the .tap plays the complete player.
      expect(playsTap(song, machine).form).toBe('mixed');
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
// The tape halves taken again for the end keys (EXP-015) and the machine
// mark (FMT-043), 30 December 2026, compared block by block with the tree
// before them: the song data and the bytes after the player unchanged, the
// code block +12 bytes (packed +11 to +14, the packer's output), the CODE
// header's second parameter 32769 on the Pentagon, the BASIC's address.
const PINNED = {
  tones: ['32c565198e1ac1e7 eb3d7f6698f16865', 'f42945c54c72b687 21e01a8113cbfc03'],
  'noise-drums': ['abd60686b568e282 1388dbe789e011ea', '51f23a21a58c3235 798f8d2a85ab6c50'],
  'envelope-bass': ['859e51af02897cc2 04379c7e0b1c422e', 'e6016253008b7c27 a964dbfc935c3530'],
  ornaments: ['68e6fcaf8dc15baa a8c5b212705a7af9', 'f426d21294f14cc6 a9ce8fa23cda9a18'],
  effects: ['89b7c4fa4a4e65ef ad3fddcdac4fb9d8', 'ca7a79d519c6aa6d 8959708ba3dfb2e1'],
  'enchanted_woods.pt3': ['4b68a988b70cd543 aeffb58e27899051', 'f15b8d3cf7204510 a9eccb9f9f3b8c4f'],
  'moonlight.pt3': ['53f983aa8f713a9f f229e1ac56637f4a', '9ebaf0bbe6904222 176121b9b33c87ea'],
  'proper_summer.pt3': ['d0d9b22dcf586d1d 0212bd1ac29d0d7a', 'd0d9b22dcf586d1d 9f573a7bf01dd992'],
  'summer.pt3': ['569c9014ba147ce0 332a990efa3b6108', 'f873eca2958c7802 c9008df1682fd619'],
  'timeup.pt3': ['c679770dc1a6f33b f068a017156ba4ae', '136ed59435eec372 0063ec0fa51655b9'],
  'under_the_sun.pt3': ['92d6c6bfcd36eed8 934d39d3b38b7426', '40fa0997d7b9f9fa e4a02e03f76e0490'],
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
        // The .tap in the form each was pinned in, the form then kept (the
        // fixtures' stream, the PT3 songs' compact), named now that every
        // export plays the complete player (EXP-044).
        // The .tap with each block whole (bars: false): bar sharing (EXP-008,
        // 2 December 2026) may make it smaller, which bar-sharing.test.js checks.
        // Without the screen and the song bar (bar: false, EXP-015, 23 December
        // 2026): the pins stay those of the tape before them; song-bar.test.js
        // checks the tape with them.
        expect(hash(b.data) + ' ' + hash(F.exportTap(song, { form: name.endsWith('.pt3') ? 'compact' : 'stream', target: machine, name: 'x', bars: false, bar: false }).bytes)).toBe(want[m]);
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
