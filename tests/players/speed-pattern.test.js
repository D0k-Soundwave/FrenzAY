// SPDX-License-Identifier: GPL-3.0-or-later
// True tempo in the compact form (compact-player-spec.md section 17): the
// speed pattern item #ED, read by the player trimmed to the song, the game
// build and the "Any song" build, run in the test-only Z80 core on the 128K
// and the Pentagon, plays every frame as the app over the song and its loop
// twice more. REQ: EDT-020, ENG-011, EXP-008, EXP-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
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
// The data in the way asked, its player built from what the data uses
// (extra: switches added), run in the core.
function run(song, machine, how) {
  const h = how || {};
  const built = F.buildCompact(song, { target: machine, tempoForm: h.form });
  if (!built.ok) throw new Error('refused: ' + built.reason);
  const uses = F.compactUses(built.data);
  const switches = F.compactSwitches(uses, { game: !!h.game, events: false }).concat(F.compactItems(uses), h.extra || []);
  const game = !!h.game;
  const p = F.buildPlayer('compact', { switches, game, events: false, origin: game ? 30000 : undefined, work: game ? 0xc000 : undefined });
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(p.origin, p.bytes);
  const songAt = game ? p.origin + p.labels.song : p.labels.song;
  m.load(songAt, built.data);
  const want = appFrames(song);
  const r = z80.playFrames(m, { start: game ? p.origin : p.labels.start, play: game ? p.origin + 3 : p.labels.play, frames: want.length });
  return { built, uses, player: p, frames: r.frames, longest: r.longest, want };
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the speed pattern item (17.1)', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    it(`a tempo that is not whole on the ${machine}: #ED in the data, the reference player and the Z80 player as the app (17.4.2, 17.4.3)`, () => {
      const song = theSong({ bpm: aligned(machine) }, machine);
      if (machine === 'ZX128') expect(aligned(machine)).toBe(120);
      const r = run(song, machine, { form: 'items' });
      expect(r.uses.speedPattern).toBe(true);
      expect(F.compactItems(r.uses)).toContain('ITEM_SPEEDPAT');
      same(r.built.frames, r.want, 'reference player');
      same(r.frames, r.want, 'Z80 program build');
      same(run(song, machine, { form: 'items', game: true }).frames, r.want, 'Z80 game build');
    });

    it(`a tempo change, then a plain speed ending it, on the ${machine} (17.4.4, 17.4.5)`, () => {
      // The loop on the second pattern: the song's own tempo is its start's only.
      const song = theSong({ bpm: aligned(machine), change: 100, speed: 4, loop: 1 }, machine);
      const r = run(song, machine, { form: 'items' });
      expect(r.uses.speedPattern).toBe(true);
      same(r.frames, r.want, 'Z80 program build');
    });
  }

  for (const machine of ['ZX128', 'PENTAGON']) {
    it(`the loop puts back the tempo at the loop position, both ways, on the ${machine} (17.1 rule 3)`, () => {
      // 120 (or the aligned tempo) to the end of pattern 1, row 8; 100 from
      // there: the loop to pattern 0 plays the first tempo again.
      const bpm = aligned(machine);
      const song = theSong({ bpm, change: 100 }, machine);
      const p = core.sequenceSong(song);
      const first = core.tempoSpeeds(song, bpm);
      const at = p.rows.findIndex((x) => x.frame === p.loopFrame);
      const next = p.rows[at + 1] ? p.rows[at + 1].frame : p.frames.length;
      expect(next - p.loopFrame).toBe(first[0]);
      for (const form of ['items', 'plain']) {
        const r = run(song, machine, { form });
        same(r.built.frames, r.want, form + ', reference player');
        same(r.frames, r.want, form + ', Z80 program build');
      }
      // Mid-run: the loop on pattern 1, which the tempo first reached on
      // another of its speeds, the song ending on a plain speed.
      const mid = theSong({ bpm: 130, speed: 4, loop: 1 }, machine);
      const m = run(mid, machine, { form: 'items' });
      same(m.frames, m.want, 'mid-run, Z80 program build');
      same(run(mid, machine, { form: 'items', game: true }).frames, m.want, 'mid-run, Z80 game build');
    });
  }

  it('the two ways a tempo is written play the same (17.4.6)', () => {
    const song = theSong({ bpm: 120 }, 'ZX128');
    const items = run(song, 'ZX128', { form: 'items' });
    const plain = run(song, 'ZX128', { form: 'plain' });
    expect(plain.uses.speedPattern).toBe(false);
    expect(plain.uses.effects).toContain(0xe6);
    same(plain.frames, plain.want, 'Z80, #E6 on each changing row');
    same(items.frames, plain.frames, 'the two ways');
  });

  it('the shorter way is kept, the player code #ED needs counted', () => {
    const song = theSong({ bpm: 120 }, 'ZX128');
    const items = F.buildCompact(song, { target: 'ZX128', tempoForm: 'items' });
    const plain = F.buildCompact(song, { target: 'ZX128', tempoForm: 'plain' });
    const chosen = F.buildCompact(song, { target: 'ZX128' });
    const best = items.data.length + 75 < plain.data.length ? items : plain;
    expect(Buffer.from(chosen.data).equals(Buffer.from(best.data))).toBe(true);
    // A short song with few speed changes: #E6 is shorter.
    const short = theSong({ bpm: 120 }, 'ZX128');
    short.patterns.forEach((p) => { p.rows = 4; App.core.positionCells(p).forEach((l) => l.splice(4)); });
    const k = F.buildCompact(short, { target: 'ZX128' });
    expect(k.ok).toBe(true);
    expect(F.compactUses(k.data).speedPattern).toBe(false);
  });

  it('a song of cells fitted in other blocks keeps the run fitted to the song as edited (17.2.1)', () => {
    // One block of 204 rows with notes in its parts: the fitted song of
    // cells is split into shorter blocks, and the speed pattern must still
    // be the run that fits 204 rows, so it plays as the app plays it.
    load('src/ui/start-model.js');
    load('src/presets/songs.js');
    load('src/formats/compact-fit.js');
    const def = App.presets.songs.examples.find((d) => d.id === 'wiegenlied');
    const s = onMachine(App.ui.startModel.buildSong(def), 'ZX128');
    expect(core.blockLength(s)).toBe(204);
    const run = core.tempoSpeeds(s, s.bpm);
    expect(204 % run.length).toBe(0);
    expect(run.length > 1).toBe(true);
    s.speed = run[0];
    const k = F.buildCompact(s, { target: 'ZX128', tempoForm: 'items' });
    expect(k.ok, k.reason || k.error).toBe(true);
    expect(F.compactUses(k.data).speedPattern).toBe(true);
  });

  it('a whole-number tempo writes the same bytes as the plain speed (17.4.1)', () => {
    const a = F.buildCompact(theSong({ bpm: 125 }, 'ZX128'), { target: 'ZX128' });
    const b = F.buildCompact(theSong({}, 'ZX128'), { target: 'ZX128' });
    expect(a.ok && b.ok).toBe(true);
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
  });

  it('the shipped songs whose tempo is a whole speed on the 128K write the same bytes as that plain speed (17.4.1)', () => {
    load('src/ui/start-model.js');
    load('src/presets/songs.js');
    load('src/formats/compact-fit.js');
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
      const a = F.buildCompact(s, { target: 'ZX128' });
      const b = F.buildCompact(plain, { target: 'ZX128' });
      expect(a.ok && b.ok, def.id).toBe(true);
      expect(Buffer.from(a.data).equals(Buffer.from(b.data)), def.id + ' compact').toBe(true);
      const p = F.exportPT3(s), q = F.exportPT3(plain);
      expect(p.ok, def.id + ' PT3').toBe(q.ok);
      if (p.ok) expect(Buffer.from(p.bytes).equals(Buffer.from(q.bytes)), def.id + ' PT3').toBe(true);
    }
    // envelope-dance (125 bpm, 6) and level-1 (150 bpm, 5).
    expect(whole).toBe(2);
  });

  it('the "Any song" build holds it, and a build with it plays data without it as before (17.3, 15.11)', () => {
    const song = theSong({ bpm: 120, change: 100, loop: 1 }, 'ZX128');
    const r = run(song, 'ZX128', { form: 'items', game: true });
    same(r.frames, r.want, 'game build with the item');
    expect(F.COMPACT_ANY_PARTS).toContain('ITEM_SPEEDPAT');
    for (const game of [false, true]) {
      const p = run(theSong({}, 'ZX128'), 'ZX128', { game, extra: ['ITEM_SPEEDPAT'] });
      expect(p.uses.speedPattern).toBe(false);
      same(p.frames, p.want, 'a build with ITEM_SPEEDPAT, data without #ED');
    }
  });
});

describe('the ready check (17.2.5)', () => {
  it('one line with the bytes the tempo costs, only when it costs any', () => {
    const x = F.exportXay(theSong({ bpm: 120 }, 'ZX128'), { target: 'ZX128', lineStarts: false });
    expect(x.ok).toBe(true);
    const line = x.notes.find((n) => n.id === 'tempo-cost');
    expect(line && line.values.n > 0).toBe(true);
    const whole = F.exportXay(theSong({ bpm: 125 }, 'ZX128'), { target: 'ZX128', lineStarts: false });
    expect(whole.notes.some((n) => n.id === 'tempo-cost')).toBe(false);
    console.log('NOTE: the tempo at 120 costs ' + line.values.n + ' bytes in .xay');
  });

  it('the same line in the .tap and .asm ready checks, where the compact form is chosen', () => {
    const song = theSong({ bpm: 120 }, 'ZX128');
    load('src/formats/tap.js');
    load('src/ui/strings-export-en.js');
    const t = App.ui.t;
    const tap = F.exportTap(song, { target: 'ZX128', form: 'compact' });
    expect(tap.ok).toBe(true);
    const game = F.exportGame(song, { target: 'ZX128', form: 'compact', t });
    expect(game.ok).toBe(true);
    for (const [name, r] of [['tap', tap], ['asm', game]]) {
      const compact = name === 'tap' ? tap.form === 'compact' : game.game.form === 'compact';
      expect(compact, name + ' in the compact form, as asked').toBe(true);
      const line = r.notes.find((n) => n.id === 'tempo-cost');
      console.log('NOTE: ' + name + ' form ' + (compact ? 'compact' : 'stream') + (line ? ', tempo ' + line.values.n + ' bytes' : ''));
      if (compact) expect(line && line.values.n > 0, name).toBe(true);
      else expect(line, name).toBe(undefined);
    }
    const whole = theSong({ bpm: 125 }, 'ZX128');
    expect(F.exportTap(whole, { target: 'ZX128' }).notes.some((n) => n.id === 'tempo-cost')).toBe(false);
    expect(F.exportGame(whole, { target: 'ZX128', t }).notes.some((n) => n.id === 'tempo-cost')).toBe(false);
  });
});

describe('what #ED costs (17.2.4)', () => {
  it('the player code and the slowest frame, measured', () => {
    const song = theSong({ bpm: 120, change: 100, loop: 1 }, 'ZX128');
    const built = F.buildCompact(song, { target: 'ZX128', tempoForm: 'items' });
    const uses = F.compactUses(built.data);
    const sw = F.compactSwitches(uses, { game: true, events: false }).concat(F.compactItems(uses));
    const withIt = F.buildPlayer('compact', { switches: sw, game: true, events: false, origin: 30000, work: 0xc000 });
    const without = F.buildPlayer('compact', { switches: sw.filter((n) => n !== 'ITEM_SPEEDPAT'), game: true, events: false, origin: 30000, work: 0xc000 });
    const code = withIt.size - without.size;
    expect(code).toBe(74);
    const even = theSong({ bpm: 120 }, 'ZX128');
    const r = run(even, 'ZX128', { form: 'items', game: true });
    const plain = run(even, 'ZX128', { form: 'plain', game: true });
    console.log('NOTE: #ED player code ' + code + ' bytes; slowest frame ' + r.longest + ' T with #ED, ' + plain.longest + ' T with #E6 [M, Z80 core, 128K]');
  });
});
