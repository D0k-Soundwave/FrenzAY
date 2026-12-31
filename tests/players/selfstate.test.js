// SPDX-License-Identifier: GPL-3.0-or-later
// Player state held in its own code (docs/specs/compact-player-spec.md 15.6
// and 15.8): with SELFSTATE, some of the values Play keeps are the operands
// of the instructions that read them. The build must play every test song
// exactly as the app does, on both machines, in the .tap and in the game
// build, also when Start is called again after playing; it is never larger
// than the same build without it; the exporter uses it only where the
// export comes out smaller; and a held value that Start does not set is
// caught. REQ: EXP-008, EXP-011, FMT-003, NFR-005, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { onTarget, appFrames, fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const SONGS = FIXTURES.map((x) => [x, fixture(x)]).concat(PT3.map((f) => [f, pt3(f)]));

function same(actual, expected, what) {
  if (actual.length !== expected.length) throw new Error(what + ': ' + actual.length + ' frames, the app ' + expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}

// Every test song the compact form holds, per machine, with the switches
// its trimmed player has (XAY 1.5 parts included).
const BUILT = [];
for (const [name, song] of SONGS) {
  for (const machine of ['ZX128', 'PENTAGON']) {
    const s = onTarget(song, machine);
    for (const opts of [{}, { rule: true, endings: true, form: { numbered: true, counts: true } }]) {
      const b = F.buildCompact(s, Object.assign({ target: machine }, opts));
      if (!b.ok) continue;
      const uses = F.compactUses(b.data, b.report.form);
      BUILT.push({ key: name + ' ' + machine + (opts.rule ? ' with items' : ''), machine, data: b.data, frames: appFrames(s), uses });
    }
  }
}
const switchesOf = (b, game) => F.compactSwitches(b.uses, { game, events: b.uses.events }).concat(F.compactItems(b.uses));

function runProgram(build, data, count, model, again) {
  const m = z80.createMachine({ model });
  m.load(build.origin, build.bytes);
  m.load(build.labels.song, data);
  if (again) z80.playFrames(m, { start: build.labels.start, play: build.labels.play, frames: again });
  return z80.playFrames(m, { start: build.labels.start, play: build.labels.play, frames: count }).frames;
}
function runGame(build, data, count, model, again) {
  const m = z80.createMachine({ model });
  m.load(build.origin, build.bytes);
  m.load(build.origin + build.labels.song, data);
  for (let a = build.work; a < build.work + build.workSize; a++) m.poke(a, 0x5a);
  if (again) z80.playFrames(m, { start: build.origin, play: build.origin + 3, frames: again });
  return z80.playFrames(m, { start: build.origin, play: build.origin + 3, frames: count }).frames;
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('player state in its own code plays every test song as the app (15.8 test 1)', () => {
  it('the songs are read', () => {
    expect(BUILT.length).toBeGreaterThan(30);
  });
  for (const b of BUILT) {
    it(`${b.key}: the program build and the game build, and each started again after playing`, () => {
      const prog = F.buildPlayer('compact', { switches: switchesOf(b, false).concat(['SELFSTATE']) });
      same(runProgram(prog, b.data, b.frames.length, MODEL[b.machine]), b.frames, b.key + ' program');
      same(runProgram(prog, b.data, b.frames.length, MODEL[b.machine], 97), b.frames, b.key + ' program, started again');
      const origin = 30000 + (b.key.length * 37) % 2000;
      const work = Math.ceil((origin + 4096 + b.data.length) / 256) * 256;
      const g = F.buildPlayer('compact', { game: true, events: b.uses.events, switches: switchesOf(b, true).concat(['SELFSTATE']), origin, work });
      same(runGame(g, b.data, b.frames.length, MODEL[b.machine]), b.frames, b.key + ' game');
      same(runGame(g, b.data, b.frames.length, MODEL[b.machine], 131), b.frames, b.key + ' game, started again');
    });
  }

  it('with the song apart and with every layout (the holders of the song\'s base and the numbered tracks)', () => {
    const b = BUILT.find((x) => x.key === 'moonlight.pt3 ZX128 with items');
    for (const extra of [['SONG_ADDR'], ['LAYOUTS']]) {
      const sw = switchesOf(b, true).concat(extra, ['SELFSTATE']);
      const g = F.buildPlayer('compact', { game: true, events: b.uses.events, switches: sw, origin: 30000, work: 0xc000 });
      const m = z80.createMachine({ model: '128k' });
      m.load(g.origin, g.bytes);
      const at = 40000;
      m.load(at, b.data);
      m.poke(g.origin + 15, at & 0xff);
      m.poke(g.origin + 16, at >> 8);
      same(z80.playFrames(m, { start: g.origin, play: g.origin + 3, frames: b.frames.length }).frames, b.frames, extra.join());
    }
  });
});

describe('never larger (15.6)', () => {
  it('each build is no larger than the same build without it, and the whole players are smaller', () => {
    for (const b of BUILT) {
      for (const game of [false, true]) {
        const sw = switchesOf(b, game);
        const without = F.buildPlayer('compact', { game, events: game && b.uses.events, switches: sw });
        const withIt = F.buildPlayer('compact', { game, events: game && b.uses.events, switches: sw.concat(['SELFSTATE']) });
        expect(withIt.size, b.key).toBeLessThan(without.size + 1);
        // The program build's working memory is the fixed layout, unchanged;
        // a game build's own layout leaves out the values held in the code
        // (15.10.3, 27 November 2026), so it is never larger.
        if (game) expect(withIt.workSize, b.key).toBeLessThan(without.workSize + 1);
        else expect(withIt.workSize, b.key).toBe(without.workSize);
      }
    }
    for (const game of [false, true]) {
      for (const sw of [[], F.PLAYER_LITE]) {
        const a = F.buildPlayer('compact', { game, switches: sw });
        const c = F.buildPlayer('compact', { game, switches: sw.concat(['SELFSTATE']) });
        // 16 bytes smaller for the whole full player, 14 for the lite one [M, 3
        // December 2026]. It was 18 and 15 [M, 27 November 2026] while Play
        // still kept a row-due value, which SELFSTATE held in the code.
        expect(c.size).toBeLessThan(a.size - 13);
      }
    }
  });
});

describe('broken on purpose (15.8 test 2)', () => {
  it('a held value Start does not set is caught: the speed\'s write at Start left out', () => {
    // On the machine its speeds were set on (the Pentagon for a PT3 file), so
    // the song plays its own speed from Start, held, with no speed pattern
    // setting it on the first row.
    const b = BUILT.find((x) => x.key === 'moonlight.pt3 PENTAGON');
    const g = F.buildPlayer('compact', { game: true, events: b.uses.events, switches: switchesOf(b, true).concat(['SELFSTATE']), origin: 30000, work: 0xc000 });
    // Where the speed is held: the same source assembled with the build's names.
    const names = Object.assign({ GAME: true, ORIGIN: g.origin, WORK: g.work }, Object.fromEntries(g.switches.map((x) => [x, true])), g.layout || {});
    if (b.uses.events) names.EVENTS = true;
    const same_ = F.z80asm.assemble(App.players.sources.compact, { defines: names });
    expect(Array.from(same_.bytes)).toEqual(Array.from(g.bytes));
    const held = same_.labels['play.own_speed'] + 1;
    const bytes = Uint8Array.from(g.bytes);
    // LD (held),A at Start: #32 and the address.
    let found = -1;
    for (let i = 0; i + 2 < bytes.length; i++) {
      if (bytes[i] === 0x32 && (bytes[i + 1] | (bytes[i + 2] << 8)) === held && found === -1) found = i;
    }
    expect(found).toBeGreaterThan(-1);
    bytes[found] = bytes[found + 1] = bytes[found + 2] = 0;
    const broken = Object.assign({}, g, { bytes });
    expect(() => same(runGame(broken, b.data, b.frames.length, 'pentagon'), b.frames, 'broken')).toThrow();
    // and the build as made plays it
    same(runGame(g, b.data, b.frames.length, 'pentagon'), b.frames, 'as made');
  });
});

describe('the exporter uses it only where it pays (15.6, 15.7)', () => {
  it('each export of a test song is no larger than the best without it, and says when it is used', () => {
    let used = 0;
    for (const [name, song] of SONGS) {
      for (const game of [false, true]) {
        const best = F.bestCompact(song, { target: 'ZX128', game });
        if (!best.ok) continue;
        const without = F.bestCompact(song, { target: 'ZX128', game, selfState: false });
        const smaller = best.memory < without.memory || (best.memory === without.memory && best.size < without.size);
        const has = best.player.switches.includes('SELFSTATE');
        expect(has, name).toBe(smaller);
        expect(best.items.includes('selfState'), name).toBe(has);
        expect(without.player.switches.includes('SELFSTATE'), name).toBe(false);
        expect(best.memory, name).toBeLessThan(without.memory + 1);
        if (has) used++;
        if (best.items.includes('loopRegs')) expect(best.slowestT, name).toBeLessThan(0.15 * 70908 + 1);
      }
    }
    expect(used).toBeGreaterThan(10);
  });

  // SELFSTATE is the compact reference's item (EXP-044): named here.
  it('the .tap and the .asm export with it play as the app', () => {
    const song = pt3('under_the_sun.pt3');
    const tap = F.exportTap(song, { target: 'ZX128', name: 'x', form: 'compact' });
    expect(tap.spectrum.items).toContain('selfState');
    const g = F.exportGame(song, { target: 'ZX128', t: (id) => id, form: 'compact' });
    expect(g.game.items).toContain('selfState');
  });
});

// A player kept in read-only memory (help text export.rom-safe): the .asm
// export's tick leaves the player state in the working memory, so Start
// and Play never write into the block. Run in the test-only Z80 core, the
// block's bytes after playing are the bytes exported; without the tick the
// same song's block is written to (the state is in the code).
describe('a player for read-only memory never writes into its own code', () => {
  function blockAfter(e, frames) {
    const g = e.game;
    const m = z80.createMachine({ model: '128k' });
    m.load(g.address, g.bin);
    for (let a = g.work; a < g.workEnd; a++) m.poke(a, 0x5a);
    const played = z80.playFrames(m, { start: g.entries.start, play: g.entries.play, frames: frames.length }).frames;
    same(played, frames, 'read-only');
    const out = new Uint8Array(g.bin.length);
    for (let i = 0; i < out.length; i++) out[i] = m.peek(g.address + i);
    return out;
  }
  const changed = (a, b) => a.some((x, i) => x !== b[i]);

  it('with romSafe the build has no self-changing code, plays as the app and leaves its block unchanged', () => {
    for (const file of ['under_the_sun.pt3', 'moonlight.pt3']) {
      const song = pt3(file);
      const g = F.exportGame(song, { target: 'ZX128', t: (id) => id, romSafe: true });
      expect(g.ok, file).toBe(true);
      expect(g.game.items.includes('selfState'), file).toBe(false);
      const frames = core.sequenceSong(core.onMachine(song, 'ZX128')).frames;
      expect(changed(blockAfter(g, frames), g.game.bin), file).toBe(false);
      // The complete player's game build has no self-changing code with or
      // without the tick (mixed-player-spec 6.6 point 3, EXP-044).
      const whole = F.exportGame(song, { target: 'ZX128', t: (id) => id });
      expect(whole.game.items.includes('selfState'), file).toBe(false);
      expect(changed(blockAfter(whole, frames), whole.game.bin), file).toBe(false);
      // The compact reference keeps its state in its code unless ticked.
      const usual = F.exportGame(song, { target: 'ZX128', t: (id) => id, form: 'compact' });
      expect(usual.game.items, file).toContain('selfState');
      expect(changed(blockAfter(usual, frames), usual.game.bin), file).toBe(true);
      const ticked = F.exportGame(song, { target: 'ZX128', t: (id) => id, romSafe: true, form: 'compact' });
      expect(ticked.game.items.includes('selfState'), file).toBe(false);
      expect(changed(blockAfter(ticked, frames), ticked.game.bin), file).toBe(false);
      expect(ticked.game.bytes, file).toBeGreaterThan(usual.game.bytes);
    }
  });

  it('the bank build takes the tick through', () => {
    const song = pt3('moonlight.pt3');
    const g = F.exportGame(song, { target: 'ZX128', t: (id) => id, romSafe: true, bank: 4, stubAddress: 32768 });
    expect(g.ok).toBe(true);
    expect(g.game.items.includes('selfState')).toBe(false);
  });
});

// The time model takes the saving (a ruling of 27 November 2026), counted
// only from the instructions' own T-states, never from a sampled run: a
// value read from its holder is LD A,n (7 T) for LD A,(nn) (13 T), and
// LD DE,nn (10 T) for LD DE,(nn) (20 T). Per frame played: the row due,
// the base noise, the shape and the envelope offsets; per sounding
// channel: the sound's header, the lowest note, the line's two bytes and
// the mixer; per pattern started: the position. The model stays an upper
// bound: the game-time test runs every test song's build, which holds its
// state in its code, and checks every frame is at or under it.
describe('the time model takes the saving counted from the instructions', () => {
  it('the model of a build with it is lower than the same build without it by the counted T-states, frame by frame', () => {
    const song = pt3('under_the_sun.pt3');
    const best = F.bestCompact(song, { target: 'ZX128', game: true });
    expect(best.player.switches).toContain('SELFSTATE');
    const data = best.built.data;
    const frames = best.built.frames.length;
    const withIt = F.gameFrameTimes(best.player, data, frames);
    const sw = best.player.switches.filter((s) => s !== 'SELFSTATE');
    const without = F.gameFrameTimes(F.buildPlayer('compact', { game: true, switches: sw }), data, frames);
    const has = (s) => sw.includes(s);
    const perFrame = 6 + (has('NO_NOISE') ? 0 : 6) + (has('NO_ENV') ? 0 : 6) + (has('NO_ENV') || has('NO_OFFSETS') ? 0 : 10);
    const perSounding = 6 + 10 + 6 + 6 + (has('NO_LINE2') ? 0 : 6) - (has('NO_VOLSLIDE') && has('NO_OFFSETS') ? 6 : 0);
    let lower = 0;
    for (let i = 0; i < frames; i++) {
      const d = without[i] - withIt[i];
      // At least the per-frame saving; at most every channel sounding and a pattern started.
      expect(d, 'frame ' + i).toBeGreaterThan(perFrame - 1);
      expect(d, 'frame ' + i).toBeLessThan(perFrame + 3 * perSounding + 6 + 10 + 1);
      if (d > perFrame) lower++;
    }
    expect(lower).toBeGreaterThan(frames / 2);
    expect(best.slowestT).toBeLessThan(Math.max(...without) + F.GAME.MARGIN - perFrame + 1);
  });
});
