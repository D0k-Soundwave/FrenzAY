// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's game effects, part 2 (EXP-017, SND-006; docs/specs/
// mixed-player-spec.md 5.1, 5.2, 12.1 to 12.4, 14 point 3 and section 15):
// a song instrument as an effect (recorded by the engine at its note for
// its length, with its release; one with the buzz refused), effects of
// changeable pitch (note forms 4 and 5 only, the declared range checked at
// every shift, B read only for them), note forms and form 6 in effects of
// fixed pitch, and the one function for an effect's frames at a shift that
// the exporter and the tool's preview share (NFR-011). Test 11 (the rows
// part 1 left), test 7 for effect builds, test 6 and test 2 on every run,
// in the test-only Z80 core on the 128K and the Pentagon. The mixed form
// stays test-only: no export picks it unasked.
// REQ: EXP-017, SND-006, EXP-008, EXP-011, NFR-005, NFR-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { fixture } = require('../helpers/golden-songs.js');

const SHIPPED = G.shippedSongs();
const App = global.App;
load('src/formats/mixed.js');
load('src/players/index.js');
load('src/core/effect-design.js');
load('src/core/effect-notes.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;
const FX = require('../helpers/mixed-effects-run.js');
const { MACHINES, check, runCore, sameFrames, onMachine } = FX;

const MI = F.mixedInternals;

// The test bank of part 2: song instruments recorded at a note for a length
// (with and without a release; a slide by the instrument's own pitch
// steps; a vibrato), designed effects with tones between the table's notes
// (offsets either side), one with hiss, one silent at its start.
function instrumentSong(machine) {
  const s = onMachine(fixture('tones'), machine);
  s.samples = [
    { name: 'plain', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] },
    { name: 'slide', loop: 3, frames: [0, 1, 2, 3].map((k) => ({ tone: true, noise: false, env: false, volume: 15 - k, pitch: -6 * k, noiseOffset: 0, volumeSlide: 0 })) },
    { name: 'vibrato', loop: 0, frames: [0, 3, 5, 3, 0, -3, -5, -3].map((p) => ({ tone: true, noise: false, env: false, volume: 13, pitch: p, noiseOffset: 0, volumeSlide: 0 })) },
    { name: 'buzz', loop: 0, frames: [{ tone: true, noise: false, env: true, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }
  ];
  return core.storeInstruments(s);
}
const INSTRUMENTS = [
  { id: 'i-plain', name: 'plain', sample: 0, note: 60, length: 6, release: 2 },
  { id: 'i-slide', name: 'slide', sample: 1, note: 55, length: 9 },
  { id: 'i-vib', name: 'vibrato', sample: 2, note: 67, length: 12, release: 1 }
];
function bankOf(machine) {
  const s = instrumentSong(machine);
  const recorded = INSTRUMENTS.map((x) => {
    const r = core.effects.fromInstrument(s, x);
    if (!r.ok) throw new Error(x.id + ': ' + r.id);
    return { id: x.id, name: x.name, frames: r.frames };
  });
  const between = { id: 'between', name: 'between', frames: [420, 437, 455, 470, 500, 380].map((t, k) => ({ volume: 15 - k, tone: t })) };
  const hissy = { id: 'hissy', name: 'hissy', frames: [{ volume: 15, tone: 300, noise: 4 }, { volume: 12, tone: 320, noise: 6 }, { volume: 9, noise: 6 }, { volume: 6, tone: 340 }] };
  const late = { id: 'late', name: 'late', frames: [{ volume: 0 }, { volume: 10, tone: 900 }, { volume: 8, tone: 910 }] };
  return { s, effects: recorded.concat([between, hissy, late]) };
}
const RANGE = { low: -5, high: 7 };
const SHIFTS = [RANGE.low, 1, RANGE.high];

// The game's calls of one run: each effect in turn from `from`, every `gap`
// frames, at the shifts given in turn.
function shiftSchedule(n, from, gap, count, shifts) {
  const calls = {};
  let e = 1;
  let i = 0;
  for (let k = from; k < count - 4; k += gap) { calls[k] = [{ n: e, b: shifts[i++ % shifts.length] }]; e = e % n + 1; }
  return calls;
}

describe('mixed effects, part 2: the one note rule and the effect at a shift (12.1, NFR-011)', () => {
  it('the exporter\'s note for a period and the preview\'s are the same, ties and equal periods to the lower note', () => {
    const periods = [400, 300, 300, 200, 100];
    const t = MI.tableOf({ first: 0, periods });
    for (let p = 0; p <= 4095; p++) {
      const a = t.nearest(p);
      const b = core.effects.notesOf({ frames: [{ volume: 1, tone: p }] }, periods)[0];
      expect(b).toEqual(a);
    }
    expect(t.nearest(350)).toEqual({ n: 0, r: -50 });   // a tie: the lower note
    expect(t.nearest(300)).toEqual({ n: 1, r: 0 });     // the same period twice: the lower note
    for (const machine of Object.keys(MACHINES)) {
      const table = F.fullNoteTable(onMachine(SHIPPED[0][1], machine));
      const tt = MI.tableOf(table);
      for (let p = 1; p <= 4095; p += 7) expect(core.effects.notesOf({ frames: [{ volume: 1, tone: p }] }, table.periods)[0]).toEqual(tt.nearest(p));
    }
  });
  it('an effect at a shift: every tone its note moved plus its own offset, volume and hiss as recorded; a shift off the table or a period past 4,095 refused', () => {
    const table = F.fullNoteTable(onMachine(SHIPPED[0][1], 'ZX128'));
    const e = { frames: [{ volume: 15, tone: 437, noise: 3 }, { volume: 9 }, { volume: 7, tone: 4000 }] };
    const nr = core.effects.notesOf(e, table.periods);
    const r = core.effects.atShift(e, table.periods, 4);
    expect(r.ok).toBe(true);
    expect(r.frames[0]).toEqual({ volume: 15, tone: table.periods[nr[0].n + 4] + nr[0].r, noise: 3 });
    expect(r.frames[1]).toEqual({ volume: 9 });
    expect(core.effects.atShift(e, table.periods, 0).frames.map((f) => f.tone)).toEqual([437, undefined, 4000]);
    expect(core.effects.atShift(e, table.periods, -40).id).toBe('export.effects.pitch-table');
    expect(core.effects.rangeCheck(e, table.periods, { low: 0, high: 3 }).ok).toBe(true);
    expect(core.effects.rangeCheck(e, table.periods, { low: -1, high: 3 }).id).toBe('export.effects.pitch-table');
    expect(core.effects.rangeCheck(e, table.periods, { low: 1, high: 3 }).id).toBe('export.effects.pitch-range');
  });
});

describe('mixed effects, part 2: a song instrument as an effect (SND-006, 12.1 point 1)', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: recorded by the engine at its note for its length, with its release; the buzz refused with a reason`, () => {
      const s = instrumentSong(machine);
      const table = F.fullNoteTable(s);
      const plain = core.effects.fromInstrument(s, { sample: 0, note: 60, length: 6 });
      expect(plain.ok).toBe(true);
      // No release: the note cuts at its length (FMT-036).
      expect(plain.frames.length).toBe(6);
      expect(plain.frames.every((f) => f.tone === table.periods[60 - table.first] && f.volume === 15 && f.noise === undefined)).toBe(true);
      // With a release the sound goes on past its length, falling to silence.
      const rel = core.effects.fromInstrument(s, { sample: 0, note: 60, length: 6, release: 2 });
      expect(rel.frames.length).toBeGreaterThan(6);
      for (let i = 6; i + 1 < rel.frames.length; i++) expect(rel.frames[i + 1].volume).toBeLessThan(rel.frames[i].volume + 1);
      expect(rel.frames[rel.frames.length - 1].volume).toBeGreaterThan(0);
      // The vibrato instrument as the engine plays it: its note's period
      // plus each line's pitch, its volume, for its length; then its release,
      // one level a frame (release 1), the lines carrying on.
      const vib = core.effects.fromInstrument(s, { sample: 2, note: 67, length: 12, release: 1 });
      const lines = [0, 3, 5, 3, 0, -3, -5, -3];
      expect(vib.frames.length).toBe(24);
      vib.frames.forEach((f, i) => {
        expect(f.tone).toBe(table.periods[67 - table.first] + lines[i % 8]);
        expect(f.volume).toBe(i < 12 ? 13 : 24 - i);
      });
      const buzz = core.effects.fromInstrument(s, { sample: 3, note: 60, length: 4 });
      expect(buzz.ok).toBe(false);
      expect(buzz.id).toBe('export.effects.instrument-buzz');
      // and the exporter refuses it, naming the effect
      const fx = Object.assign({}, s, { effects: [] });
      const r = F.buildMixed(fx, { target: machine, effects: true, instruments: [{ id: 'b', sample: 3, note: 60, length: 4 }] });
      expect([r.ok, r.id, r.values.effect]).toEqual([false, 'export.effects.instrument-buzz', 'b']);
    });
  }
});

describe('mixed effects, part 2: test 11, changeable pitch, every effect on each channel and by the list, at the lowest, a middle and the highest shift', () => {
  const cases = [['fixture tones', fixture('tones')], ['shipped ' + SHIPPED[5][0], SHIPPED[5][1]]];
  for (const machine of Object.keys(MACHINES)) {
    const { effects } = bankOf(machine);
    const pitch = effects.map(() => RANGE);
    for (const [id, song] of cases) {
      for (const [channel, table12] of [[0, true], [2, false], [undefined, true]]) {
        it(`${id}, ${machine}, ${channel === undefined ? 'the list' : 'channel ' + channel}, ${table12 ? '12 values' : 'stored table'}: started on frame 0 and every 6 frames at each shift, the Z80 frames equal the song with the effect at that shift`, () => {
          const b = FX.build(song, machine, { effects, channel, notes: true, bankNotes: true, pitch, table12 });
          expect(b.pl.defines.EFFPITCH).toBe(true);
          expect(b.fx.bank.form6s).toBe(0);
          const count = Math.min(240, b.played.frames.length + 40);
          check(b, count, shiftSchedule(effects.length, 0, 6, count, SHIFTS), `${id} ${machine} ${channel}`);
        });
      }
    }
    it(`${machine}: on the loop frame, on the last frame of a song that ends and after it, after Stop, replaced while playing, Effect 0, past the count`, () => {
      const looping = FX.build(fixture('tones'), machine, { effects, notes: true, bankNotes: true, pitch, form: 'runs' });
      const n = looping.played.frames.length;
      const lf = looping.played.loopFrame;
      check(looping, n + 50, { [lf]: [{ n: 3, b: 7 }], [n - 1]: [{ n: 1, b: -5 }], [n]: [{ n: 2, b: 2 }], [n + 2]: [{ n: 4, b: -1 }, { n: 5, b: 3 }], [n + 20]: [0], [n + 30]: [{ n: 99, b: 1 }] }, `loop ${machine}`);
      const ends = FX.build(fixture('tones'), machine, { effects, notes: true, bankNotes: true, pitch, ends: true });
      const m = ends.played.frames.length;
      check(ends, m + 40, { [m - 1]: [{ n: 3, b: 6 }], [m + 15]: [{ n: 2, b: -4 }] }, `ends ${machine}`);
      check(looping, 80, { 5: [{ n: 1, b: 4 }], 9: ['stop'], 12: [{ n: 6, b: -5 }] }, `stop ${machine}`);
    });
    it(`${machine}: R6, the mixer bits and the music's other channels are the same at every shift; an effect of fixed pitch ignores B`, () => {
      // effect 5 (hissy) of changeable pitch, the others of fixed pitch, in one bank
      const mixed = effects.map((e, k) => (k === 4 ? RANGE : null));
      const b = FX.build(fixture('tones'), machine, { effects, channel: 1, notes: true, bankNotes: true, pitch: mixed });
      const at = (shift, e) => runCore(b, 30, { 2: [{ n: e, b: shift }] }).frames;
      const f0 = at(0, 5);
      for (const sh of [RANGE.low, RANGE.high]) {
        const fs = at(sh, 5);
        for (let k = 0; k < 30; k++) {
          for (let r = 0; r < 14; r++) if (r !== 2 && r !== 3 && fs[k][r] !== f0[k][r]) throw new Error(`shift ${sh}: frame ${k} R${r} moved`);
        }
        expect(JSON.stringify(fs.slice(2, 6).map((f) => [f[2], f[3]]))).not.toBe(JSON.stringify(f0.slice(2, 6).map((f) => [f[2], f[3]])));
        for (const e of [1, 4]) sameFrames(at(sh, e), at(0, e), `fixed pitch effect ${e} with B = ${sh}`);
      }
      check(b, 40, { 1: [{ n: 5, b: 7 }], 12: [{ n: 4, b: 9 }], 20: [{ n: 1, b: -128 }] }, `mixed bank ${machine}`);
    });
    it(`${machine}: a hissing effect of changeable pitch starts its shared state with pitch now 0, its channel state with the shift B (12.3 point 2)`, () => {
      const { effects } = bankOf(machine);
      const b = FX.build(fixture('tones'), machine, { effects, channel: 1, notes: true, bankNotes: true, pitch: effects.map(() => RANGE) });
      expect(b.pl.defines.EFFPITCH).toBe(true);
      expect(b.pl.defines.HISS).toBe(true);
      const L = b.pl.labels;
      // Each sub-stream's state: wait, position, stack top, then pitch now (5 bytes in).
      for (const shift of [RANGE.low, 3, RANGE.high]) {
        const m = z80.createMachine({ model: b.model });
        m.load(FX.ORIGIN, b.bin);
        m.call(b.pl.start);
        m.poke(L.ES1 + 5, 0xa5);
        m.call(b.pl.effect, { registers: { a: 5, b: shift & 0xff } });
        expect(m.peek(L.ES0 + 5), `shift ${shift}`).toBe(shift & 0xff);
        expect(m.peek(L.ES1 + 5), `shift ${shift}`).toBe(0);
        for (let k = 0; k < 4; k++) {
          m.call(b.pl.play);
          expect(m.peek(L.ES1 + 5), `shift ${shift}, Play call ${k}`).toBe(0);
        }
      }
    });
  }
});

describe('mixed effects, part 2: note forms and form 6 in effects of fixed pitch, fade, and builds without changeable pitch', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: effects of fixed pitch in note forms, form 6 after their first note form, play the engine's frames; an effect of changeable pitch holds no form 6`, () => {
      const { effects } = bankOf(machine);
      const b = FX.build(fixture('tones'), machine, { effects, channel: 0, notes: true, bankNotes: true, form6: true });
      expect(b.fx.bank.notes).toBe(true);
      expect(b.fx.bank.form6s).toBeGreaterThan(0);
      expect(b.pl.defines.FORM6).toBe(true);
      expect(b.pl.defines.EFFPITCH).toBe(undefined);
      check(b, 120, FX.schedule(b, 0, 5, 120), `form 6 ${machine}`);
      const p = FX.build(fixture('tones'), machine, { effects, channel: 0, notes: true, bankNotes: true, form6: true, pitch: effects.map(() => RANGE) });
      expect(p.fx.bank.form6s).toBe(0);
    });
    it(`${machine}: with the music volume and fade, the effect's channel is not faded and the hand-back writes the lowered volume`, () => {
      const { effects } = bankOf(machine);
      const b = FX.build(fixture('tones'), machine, { effects, channel: 2, notes: true, bankNotes: true, pitch: effects.map(() => RANGE), fade: true });
      const V = 9;
      const lowered = (v) => (v & 16 ? (V > 0 ? v : 0) : Math.max(0, v + V - 15));
      const calls = { 3: [{ n: 1, b: 2 }], 30: [{ n: 3, b: -3 }] };
      const ref = FX.reference(b, 70, calls, lowered);
      const m = z80.createMachine({ model: b.model });
      m.load(FX.ORIGIN, b.bin);
      m.call(b.pl.start);
      m.poke(b.pl.labels.volume_target, V);
      m.poke(b.pl.labels.fade_speed, 0);
      const got = [];
      for (let k = 0; k < 70; k++) {
        for (const c of calls[k] || []) m.call(b.pl.effect, { registers: { a: c.n, b: c.b & 0xff } });
        got.push(z80.snapshot(m.ay.regs, m.call(b.pl.play).writes));
      }
      sameFrames(got, ref.frames, `fade ${machine}`);
      // the effect's own volumes are not lowered: some frame holds one above the lowered music's highest
      expect(got.some((f) => (f[10] & 15) > V)).toBe(true);
    });
    it(`${machine}: a build with no effect of changeable pitch holds no note part or table for its effects, and B is never read`, () => {
      const { effects } = bankOf(machine);
      const raw = FX.build(fixture('tones'), machine, { effects, channel: 1, notes: false });
      expect([raw.pl.defines.NOTES, raw.pl.defines.EFFNOTES, raw.pl.defines.EFFPITCH, raw.packed.tableBytes]).toEqual([undefined, undefined, undefined, 0]);
      expect(raw.pl.labels['effect.fixed']).toBe(undefined);
      const notes = FX.build(fixture('tones'), machine, { effects, channel: 1, notes: true, bankNotes: true });
      expect(notes.pl.defines.EFFPITCH).toBe(undefined);
      check(notes, 60, { 2: [{ n: 2, b: 9 }], 25: [{ n: 6, b: -3 }] }, `fixed only ${machine}`);
    });
  }
});

describe('mixed effects, part 2: the exporter (test 7 with effects; 5.2, 12.1 points 3 and 4, 14 point 3)', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: with an effect of changeable pitch every way tried has the note part; the one kept is the smallest within the guide, its table holds every note the effects reach at every shift exactly, and its bound is never below a measured frame`, () => {
      const { s, effects } = bankOf(machine);
      const song = Object.assign({}, s, { effects: effects.slice(3) });
      const pitch = { between: RANGE, hissy: { low: -2, high: 2 }, 'i-vib': { low: -12, high: 3 } };
      const r = F.buildMixed(song, { target: machine, effects: true, instruments: INSTRUMENTS, pitch });
      expect(r.ok).toBe(true);
      expect(r.effectList.map((e) => e.id)).toEqual(['between', 'hissy', 'late', 'i-plain', 'i-slide', 'i-vib']);
      expect(r.ranges.map((x) => (x ? x.low + ':' + x.high : null))).toEqual(['-5:7', '-2:2', null, null, null, '-12:3']);
      expect(r.tries.every((t) => t.notePart && t.bankNotes)).toBe(true);
      const within = r.tries.filter((t) => t.slowest <= r.guide);
      for (const t of (within.length ? within : r.tries)) expect(r.memory).toBeLessThan(t.memory + 1);
      // the table: every note reached (the music's and the effects' at every shift) exactly the song's own period
      const table = F.fullNoteTable(F.songOnMachine(song, machine));
      const bank = r.effects.bank;
      const lowest = r.packed.lowest;
      for (const n of bank.reach) {
        const want = table.periods[n];
        const got = r.packed.table12 ? MI.twelveEntry(r.packed.values, n - lowest) : r.packed.data[r.packed.head + 1 + 2 * (n - lowest)] | (r.packed.data[r.packed.head + 2 + 2 * (n - lowest)] << 8);
        expect(got).toBe(want);
      }
      expect(Math.min(...bank.reach)).toBeGreaterThan(lowest - 1);
      expect(Math.max(...bank.reach)).toBeLessThan(r.packed.highest + 1);
      // the kept build in the core: the effects at their shifts over the song, the bound above every frame
      const b = { s: Object.assign({}, F.songOnMachine(song, machine), { effects: r.effectList }), played: { frames: r.frames, loopFrame: r.loopFrame, playsOnce: !r.loops },
        loops: r.loops, packed: r.packed, fx: r.effects, where: F.effectListsFor(Object.assign({}, F.songOnMachine(song, machine), { effects: r.effectList }), { frames: r.frames, loopFrame: r.loopFrame }, {}),
        pl: r.player, bin: r.bytes, model: MACHINES[machine], effects: r.effectList, table, ranges: r.ranges };
      const count = Math.min(220, r.frames.length + 30);
      const calls = {};
      [[0, 1, -5], [9, 6, -12], [20, 2, 2], [33, 6, 3], [47, 1, 7], [60, 4, 0], [75, 2, -2]].forEach(([k, n, sh]) => { calls[k] = [{ n, b: sh }]; });
      const { r: run } = check(b, count, calls, `exporter ${machine}`);
      expect(Math.max(...run.calls.map((x) => x.tstates))).toBeLessThan(r.slowest + 1);
    });
    it(`${machine}: refusals with a reason: a range that leaves the table, a range not holding 0; a song where the 12-value rule fails keeps its stored table, never retuned`, () => {
      const { s, effects } = bankOf(machine);
      const song = Object.assign({}, s, { effects: effects.slice(3) });
      const off = F.buildMixed(song, { target: machine, effects: true, pitch: { between: { low: -120, high: 0 } } });
      expect([off.ok, off.id, off.values.effect]).toEqual([false, 'export.effects.pitch-table', 'between']);
      const bad = F.buildMixed(song, { target: machine, effects: true, pitch: { late: { low: 2, high: 4 } } });
      expect([bad.ok, bad.id]).toEqual([false, 'export.effects.pitch-range']);
      // an own table the 12-value rule cannot give: kept in full, and the effect plays its periods
      const own = JSON.parse(JSON.stringify(song));
      const t = F.fullNoteTable(F.songOnMachine(own, machine));
      const periods = t.periods.map((p, i) => (i % 5 === 2 ? p - 1 : p));
      own.tuning = { kind: 'table', name: 'own', firstNote: t.first, periods };
      const r = F.buildMixed(own, { target: machine, effects: true, pitch: { between: RANGE } });
      expect(r.ok).toBe(true);
      expect(r.table12).toBe(false);
      for (const n of r.effects.bank.reach) {
        const at = r.packed.head + 1 + 2 * (n - r.packed.lowest);
        expect(r.packed.data[at] | (r.packed.data[at + 1] << 8)).toBe(periods[n]);
      }
    });
  }
});

describe('mixed effects, part 2: the zero-cost rule (design 3.1; EXP-011)', () => {
  it('every build without the two new switches, effect builds of part 1 included, is byte for byte and in working memory what it was before this part', () => {
    const fs = require('fs');
    const path = require('path');
    const crypto = require('crypto');
    const before = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'mixed', 'effect-players-before.json'), 'utf8'));
    const keys = Object.keys(before);
    expect(keys.length).toBe(54);
    for (const k of keys) {
      const d = JSON.parse(k);
      const made = F.z80asm.assemble(App.players.sources.mixed, { defines: d });
      const bytes = Buffer.from(made.bytes.subarray(0, made.labels.player_end - (d.ORIGIN || 0x8000)));
      const got = { size: bytes.length, work: made.labels.work_end - (d.WORK || 0xf000), sha: crypto.createHash('sha256').update(bytes).digest('hex') };
      expect(got, k).toEqual(before[k]);
    }
  });
});
