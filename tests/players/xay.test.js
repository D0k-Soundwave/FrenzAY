// SPDX-License-Identifier: GPL-3.0-or-later
// XAY 1.5, the data items (docs/specs/compact-player-spec.md 15.1 to 15.4,
// 15.9.1 and 15.9.2): sounds 32 to 255 (#E9), ornaments 16 to 255 (#EA),
// shared endings (#EB), shifted copies (#EC), volume rows worked out at
// Start, tracks numbered and the header without offsets; the .xay file.
// Each is played by the Z80 player built with its part, frame for frame
// against the app on both machines; each part left out of the player, or
// the layout misread, is caught; each is used only where it makes the song
// smaller, and a song that uses none is byte for byte as in version 1.4.
// REQ: EXP-008, EXP-011, EXP-012, FMT-003, NFR-005, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');
const { onTarget, appFrames, same, fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const TEST_SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));

// ---- songs made to need each item

// 40 sounds, each different, played one after another (#E9 for 32 up).
function manySounds() {
  const samples = [];
  for (let k = 0; k < 40; k++) samples.push(sound([{ volume: 15 - (k % 8), pitch: k + 1 }]));
  const cells = {};
  for (let k = 0; k < 40; k++) cells[k] = { note: 48 + (k % 12), sample: k + 1 };
  return songWith(core, { A: cells, B: { 0: { note: 60, sample: 3 }, 20: { note: 62, sample: 39 } } }, { rows: 48, samples });
}
// 20 ornaments, each different (#EA for 16 up).
function manyOrnaments() {
  const ornaments = [];
  for (let k = 0; k < 20; k++) ornaments.push({ name: '', loop: 0, steps: [0, k + 1, (k % 5) + 1] });
  const cells = {};
  for (let k = 0; k < 20; k++) cells[k] = { note: 48, sample: 0, ornament: k + 1 };
  return songWith(core, { A: cells }, { rows: 24, ornaments });
}
// The same tune twice, the second time five semitones higher (#EC).
function transposed() {
  const tune = (d) => ({ 0: { note: 48 + d, sample: 0 }, 2: { note: 50 + d }, 4: { note: 52 + d }, 6: { note: 53 + d },
    8: { note: 55 + d }, 10: { note: 57 + d }, 12: { note: 59 + d }, 14: { note: 60 + d } });
  return songWith(core, [{ A: tune(0), B: { 0: { note: 36, sample: 0 } } }, { A: tune(5), B: { 0: { note: 36, sample: 0 } } }],
    { rows: 16, patterns: 2, positions: [0, 1] });
}
// Two patterns whose channel B differs at first and ends the same (#EB).
function sharedEnding() {
  const end = {};
  for (let r = 8; r < 32; r += 2) end[r] = { note: 40 + (r % 7), sample: 0 };
  return songWith(core, [{ A: { 0: { note: 60, sample: 0 } }, B: Object.assign({ 0: { note: 45, sample: 0 }, 3: { note: 47 } }, end) },
    { A: { 0: { note: 64, sample: 0 } }, B: Object.assign({ 1: { note: 49, sample: 0 }, 5: { note: 51 } }, end) }],
  { rows: 32, patterns: 2, positions: [0, 1, 0] });
}
// Several channel volumes, the app's own rule (rows by rule).
function volumes() {
  const cells = {};
  for (let r = 0; r < 15; r++) cells[r] = { note: 48 + r, sample: 0, volume: 15 - r };
  return songWith(core, { A: cells, B: { 0: { note: 60, sample: 0, volume: 7 } } }, { rows: 16 });
}
const CRAFTED = [['40 sounds', manySounds()], ['20 ornaments', manyOrnaments()], ['a transposed repeat', transposed()],
  ['a shared ending', sharedEnding()], ['channel volumes', volumes()]];

const OPTIONS = { rule: { rule: true }, endings: { endings: true }, shifted: { shifted: true }, numbered: { form: { numbered: true } },
  counts: { form: { counts: true } }, all: { rule: true, endings: true, shifted: true, form: { numbered: true, counts: true } } };

// The data with the options, its player built from what the data uses, and
// the Z80 run of the program build (or the game build at an address).
function playXay(song, machine, opts, how) {
  const h = how || {};
  const built = F.buildCompact(song, Object.assign({ target: machine }, opts));
  if (!built.ok) throw new Error('refused: ' + built.reason);
  const uses = F.compactUses(built.data, built.report.form);
  let items = F.compactItems(uses);
  if (h.without) items = items.filter((n) => n !== h.without);
  const switches = F.compactSwitches(uses, { game: !!h.game, events: uses.events }).concat(items);
  const p = F.buildPlayer('compact', { switches, game: !!h.game, events: uses.events, origin: h.game ? 30000 : undefined, work: h.game ? 0xc000 : undefined });
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(p.origin, p.bytes);
  const songAt = h.game ? p.origin + p.labels.song : p.labels.song;
  m.load(songAt, built.data);
  const start = h.game ? p.origin : p.labels.start;
  const play = h.game ? p.origin + 3 : p.labels.play;
  const want = appFrames(onTarget(song, machine));
  const run = z80.playFrames(m, { start, play, frames: want.length });
  return { built, uses, player: p, frames: run.frames, want, run };
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('each item plays as the app (15.8 test 1)', () => {
  for (const [name, song] of CRAFTED) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      it(`${name} on the ${machine}, with every item asked for, program and game build`, () => {
        const r = playXay(song, machine, OPTIONS.all);
        same(r.frames, r.want, name + ' program');
        const g = playXay(song, machine, OPTIONS.all, { game: true });
        same(g.frames, g.want, name + ' game');
      });
    }
  }

  it('the made songs use the items they were made for', () => {
    const u = (song, opts) => F.compactUses(F.buildCompact(song, Object.assign({ target: 'ZX128' }, opts)).data, opts.form);
    expect(u(manySounds(), {}).soundsN).toBe(true);
    expect(u(manyOrnaments(), {}).ornamentsN).toBe(true);
    expect(u(transposed(), OPTIONS.shifted).shifted).toBe(true);
    expect(u(sharedEnding(), OPTIONS.endings).continues).toBe(true);
    expect(u(volumes(), OPTIONS.rule).rule).toBe(true);
  });

  for (const [name, song] of TEST_SONGS) {
    it(`${name}: each item and layout alone and all together, on the 128K`, () => {
      for (const [opt, o] of Object.entries(OPTIONS)) {
        const r = playXay(song, 'ZX128', o);
        same(r.frames, r.want, name + ' ' + opt);
      }
    });
  }
});

describe('each part, left out, is caught (15.8 test 2)', () => {
  const cases = [['ITEM_SOUNDN', manySounds(), {}], ['ITEM_ORNN', manyOrnaments(), {}], ['ITEM_SHIFT', transposed(), OPTIONS.shifted],
    ['ITEM_CONT', sharedEnding(), OPTIONS.endings], ['VOLRULE', volumes(), OPTIONS.rule], ['NUMBERED', sharedEnding(), OPTIONS.numbered],
    ['COUNTS', volumes(), OPTIONS.counts]];
  for (const [part, song, opts] of cases) {
    it(`a player without ${part} does not play the data that needs it`, () => {
      expect(F.compactItems(F.compactUses(F.buildCompact(song, Object.assign({ target: 'ZX128' }, opts)).data, opts.form))).toContain(part);
      let caught = false;
      try {
        const r = playXay(song, 'ZX128', opts, { without: part });
        same(r.frames, r.want, part);
      } catch { caught = true; }
      expect(caught).toBe(true);
    });
  }

  // The data says its own layout now (15.11 point 3), so the reference
  // player is told the wrong one on purpose.
  it('the layout read the wrong way is caught: numbered data read as plain, counts read as offsets', () => {
    const song = sharedEnding();
    for (const form of [{ numbered: true }, { counts: true }]) {
      const b = F.buildCompact(song, { target: 'ZX128', form });
      let caught = false;
      try {
        same(F.playCompact(b.data, b.frames.length, null, null, { numbered: false, counts: false }), b.frames, 'misread');
      } catch { caught = true; }
      expect(caught).toBe(true);
    }
  });
});

describe('used only where it pays; 1.4 songs unchanged (15.8 tests 3 and 4)', () => {
  it('a song built with no item asked for is byte for byte the version 1.4 data', () => {
    for (const [name, song] of TEST_SONGS) {
      const plain = F.buildCompact(song, { target: 'ZX128' });
      const asked = F.buildCompact(song, { target: 'ZX128', rule: false, endings: false, shifted: false, form: {} });
      expect(Array.from(asked.data), name).toEqual(Array.from(plain.data));
      expect(plain.report.layoutByte).toBe(0);
    }
  });

  // By EXP-008's order: the memory used while playing (player, data and
  // working memory) first, then the file (player and data).
  it('the chosen form is never larger, player, data and working memory together, than the plain one or any item on its own; at the same memory, never a larger file', () => {
    for (const [name, song] of TEST_SONGS.concat(CRAFTED)) {
      for (const game of [false, true]) {
        const best = F.bestCompact(song, { target: 'ZX128', game });
        expect(best.ok, name).toBe(true);
        for (const o of [{}].concat(Object.values(OPTIONS))) {
          const b = F.buildCompact(song, Object.assign({ target: 'ZX128' }, o));
          const u = F.compactUses(b.data, b.report.form);
          const p = F.buildPlayer('compact', { game, events: u.events, switches: F.compactSwitches(u, { game, events: u.events }).concat(F.compactItems(u)) });
          const memory = p.size + b.data.length + p.workSize;
          expect(best.memory, name + ' ' + JSON.stringify(o)).toBeLessThan(memory + 1);
          if (best.memory === memory) expect(best.size, name + ' ' + JSON.stringify(o)).toBeLessThan(p.size + b.data.length + 1);
        }
      }
    }
  });

  it('rows by rule and shared endings pay on the real songs, and are used there', () => {
    let rule = 0;
    let endings = 0;
    for (const f of PT3) {
      const best = F.bestCompact(pt3(f), { target: 'ZX128' });
      if (best.items.includes('rule')) rule++;
      if (best.items.includes('endings')) endings++;
    }
    expect(rule).toBeGreaterThan(3);
    expect(endings).toBeGreaterThan(2);
  });

  // The chosen XAY 1.5 form is the compact reference's (EXP-044): named here.
  it('the .tap and the game export carry the chosen form, and still play as the app', () => {
    const song = pt3('moonlight.pt3');
    const sp = F.buildSpectrum(song, { target: 'ZX128', form: 'compact' });
    const best = F.bestCompact(song, { target: 'ZX128' });
    expect(sp.bytes).toBe(best.size);
    const m = z80.createMachine({ model: '128k' });
    m.load(sp.origin, sp.code);
    const want = appFrames(onTarget(song, 'ZX128'));
    same(z80.playFrames(m, { start: sp.entries.start, play: sp.entries.play, frames: want.length }).frames, want, 'tap');
    const g = F.buildGame(song, { target: 'ZX128', address: 33000, form: 'compact' });
    const gm = z80.createMachine({ model: '128k' });
    gm.load(g.address, g.bin);
    same(z80.playFrames(gm, { start: g.address, play: g.address + 3, frames: want.length }).frames, want, 'game');
  });
});

describe('the time model with the XAY 1.5 parts', () => {
  for (const [name, song] of CRAFTED.concat(TEST_SONGS.slice(5, 8))) {
    it(`${name}: every frame of the game build at or under the model`, () => {
      const r = playXay(song, 'ZX128', OPTIONS.all, { game: true });
      const build = Object.assign({}, r.player, { form: r.built.report.form });
      const model = F.gameFrameTimes(build, r.built.data, r.frames.length);
      let short = 0;
      r.run.calls.forEach((c, i) => { short = Math.max(short, c.tstates - model[i]); });
      expect(short, 'the most the model falls short of a frame').toBeLessThan(F.GAME.MARGIN + 1);
    });
  }
});

describe('the .xay file (15.1)', () => {
  it('XAY, the version, the layout byte, then the song data exactly as the player reads it; read back the same', () => {
    for (const [name, song] of TEST_SONGS.concat(CRAFTED)) {
      const x = F.exportXay(song, { target: 'ZX128' });
      expect(x.ok, name).toBe(true);
      expect(Array.from(x.bytes.subarray(0, 4)), name).toEqual([0x58, 0x41, 0x59, 0x15]);
      expect(x.bytes[4], name).toBe(x.built.report.layoutByte);
      expect(Array.from(x.bytes.subarray(5)), name).toEqual(Array.from(x.built.data));
      const back = F.readXay(x.bytes);
      expect(back.ok).toBe(true);
      expect(back.layout).toEqual({ numbered: x.built.report.form.numbered, counts: x.built.report.form.counts, set: false });
      same(F.playCompact(back.data, x.built.frames.length, null, null, back.layout), x.built.frames, name + ' read back');
    }
  });

  it('the five bytes never reach the Spectrum: the .tap carries the data only', () => {
    const song = pt3('summer.pt3');
    const x = F.exportXay(song, { target: 'ZX128' });
    // Not in the complete player's .tap (every export's, EXP-044), nor in the
    // compact reference's, whose data is the .xay's after its five bytes.
    expect(Buffer.from(F.buildSpectrum(song, { target: 'ZX128' }).code).includes(Buffer.from([0x58, 0x41, 0x59, 0x15]))).toBe(false);
    const sp = F.buildSpectrum(song, { target: 'ZX128', form: 'compact' });
    const code = Buffer.from(sp.code);
    expect(code.includes(Buffer.from([0x58, 0x41, 0x59, 0x15]))).toBe(false);
    expect(Array.from(sp.code.subarray(sp.playerBuild.size))).toEqual(Array.from(x.bytes.subarray(5)));
  });

  it('a file that is not .xay, or of another version or layout, is refused', () => {
    expect(F.readXay(Uint8Array.from([1, 2, 3, 4, 5])).ok).toBe(false);
    expect(F.readXay(Uint8Array.from([0x58, 0x41, 0x59, 0x16, 0])).ok).toBe(false);
    expect(F.readXay(Uint8Array.from([0x58, 0x41, 0x59, 0x15, 8])).ok).toBe(false);
  });
});

// Sounds started at a line, for the .xay file (a ruling of 26 November
// 2026: every saving counts, EXP-008): a sound that is a later part of
// another is played as the other started at that line (#E2) where that
// makes the file smaller, and the data plays every frame as the app.
describe('sounds started at a line in the .xay file', () => {
  const simple = require('../helpers/simple-songs.js');
  load('src/formats/compact-fit.js');
  load('src/presets/sound-library.js');
  const song = simple.simpleSong(App, simple.SONGS['Tune, Bass and Chords']);

  it('Tune, Bass and Chords: smaller with them, said in the notes, and played by the player as the app', () => {
    const plain = F.exportXay(song, { target: 'ZX128', lineStarts: false });
    const x = F.exportXay(song, { target: 'ZX128' });
    expect(x.ok).toBe(true);
    expect(x.lineStarts).toBeGreaterThan(0);
    expect(x.bytes.length).toBeLessThan(plain.bytes.length);
    expect(x.notes).toEqual([{ id: 'line-starts', values: { n: x.lineStarts } }]);
    console.log('NOTE: .xay with sounds started at a line, Tune, Bass and Chords: ' + plain.bytes.length + ' -> ' + x.bytes.length + ' bytes, ' + x.lineStarts + ' notes');
    const back = F.readXay(x.bytes);
    const uses = F.compactUses(back.data, x.built.report.form);
    expect(uses.effects.includes(0xe2)).toBe(true);
    const p = F.buildPlayer('compact', { switches: F.compactSwitches(uses, { game: false, events: false }).concat(F.compactItems(uses)) });
    const m = z80.createMachine({ model: '128k' });
    m.load(p.origin, p.bytes);
    m.load(p.labels.song, back.data);
    const want = appFrames(onTarget(song, 'ZX128'));
    same(z80.playFrames(m, { start: p.labels.start, play: p.labels.play, frames: want.length }).frames, want, 'Tune, Bass and Chords with sounds started at a line');
  });

  it('a song where they do not pay, or that has none, is left as it was; a note whose sound came from an earlier pattern is caught by the frame check', () => {
    for (const [name, s] of TEST_SONGS) {
      const x = F.exportXay(s, { target: 'ZX128' });
      const plain = F.exportXay(s, { target: 'ZX128', lineStarts: false });
      expect(x.bytes.length, name).toBeLessThan(plain.bytes.length + 1);
      if (!x.lineStarts) expect(Array.from(x.bytes), name).toEqual(Array.from(plain.bytes));
    }
    // A sound that is the second half of another, the note on it in the
    // next pattern with no sound named: the rewrite cannot see it, the
    // frames differ, and nothing is changed.
    const lines = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6].map((v, i) => ({ volume: v, pitch: 4 * i }));
    const long = sound(lines, 5);
    const tail = sound(lines.slice(5), 0);
    const s = songWith(core, [{ A: { 0: { note: 40, sample: 1, volume: 15 }, 8: { note: 44, sample: 2 } } }, { A: { 0: { note: 47 } } }],
      { samples: [long, tail], patterns: 2, positions: [0, 1] });
    const ls = F.compactLineStarts(s);
    expect(ls).not.toBe(null);
    const a = core.sequenceSong(s).frames.map((f) => Array.from(f).join());
    const b = core.sequenceSong(ls.song).frames.map((f) => Array.from(f).join());
    expect(b).not.toEqual(a);
    const built = F.buildCompact(s, { target: 'ZX128', lineStarts: true });
    expect(built.ok).toBe(true);
    expect(built.report.lineStarts).toBe(0);
  });
});
