// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player (src/players/mixed.asm, 0BSD) and its exporter
// (src/formats/mixed.js), run in the test-only Z80 core: every frame and
// every Play call's T-states against the engine's frames and the exporter's
// own path-time model. docs/specs/mixed-player-spec.md draft 0.3, section 15
// (tests 1 to 8, 14 and 15 for what is built: the data form, the player of
// section 6, the time model of section 14). REQ: EXP-017, EXP-008, EXP-011,
// NFR-005, NFR-008, LIC-005.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { randomFrames } = require('../helpers/frames.js');

const SHIPPED = G.shippedSongs();
const App = global.App;
load('src/formats/mixed.js');
const F = App.formats;
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const ROOT = path.resolve(__dirname, '..', '..');
const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const NO_WRITE = 0xff;
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];

// Every song of test 1: the shipped songs (the demo, the examples, the
// starter tunes), the guard set's project files, the golden songs and the
// PT3 test songs.
function songs() {
  const out = SHIPPED.map(([id, song]) => ['shipped ' + id, song]);
  for (const [id, text] of G.projectFiles([])) {
    const r = App.core.readProject(text);
    if (r.ok) out.push(['project ' + id, r.song]);
  }
  FIXTURES.forEach((n) => out.push(['fixture ' + n, fixture(n)]));
  for (const name of fs.readdirSync(path.join(ROOT, 'tests/golden/pt3')).filter((n) => n.endsWith('.pt3')).sort()) out.push(['pt3 ' + name, pt3(name)]);
  for (const name of ['two-effects-probe.pt3', 'two-effects-probe-2.pt3']) {
    out.push(['pt3 ' + name, F.importPT3(fs.readFileSync(path.join(ROOT, 'tests/fixtures/pt3', name))).song]);
  }
  return out;
}

const threePasses = (frames, loopFrame) => frames.concat(frames.slice(loopFrame), frames.slice(loopFrame));

// The player and the song data in a machine, Start called, then Play `count` times.
function runZ80(packed, player, model, count, onPlay) {
  const m = z80.createMachine({ model });
  m.load(player.origin, player.bytes);
  m.load(player.labels.song, packed.data);
  return { m, run: z80.playFrames(m, { start: player.labels.game_start, play: player.labels.game_play, frames: count, onPlay }) };
}

function sameFrames(actual, expected, what) {
  if (actual.length !== expected.length) throw new Error(`${what}: ${actual.length} frames against ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} reg ${r}: ${actual[i][r]} against ${expected[i][r]}`);
  }
}

// Test 2: within each Play call the registers in the order of 6.5, each
// at most once, R7 last; a register written only where its value differs
// from what the chip held, or R13 as the engine says, or on a loop frame
// (complete information), or the other tone byte of a note form.
const GROUP = { 0: 0, 1: 0, 8: 0, 2: 1, 3: 1, 9: 1, 4: 2, 5: 2, 10: 2, 6: 3, 11: 3, 12: 3, 13: 3, 7: 4 };
const ORDER = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 13, 7];
function checkWrites(calls, loopFrames, startRegs, what) {
  const held = Uint8Array.from(startRegs);
  calls.forEach((w, i) => {
    let last = -1;
    const seen = new Set();
    for (const x of w) {
      const at = ORDER.indexOf(x.reg);
      if (at <= last) throw new Error(`${what}: Play call ${i} writes R${x.reg} out of order`);
      last = at;
      seen.add(x.reg);
    }
    for (const x of w) {
      if (x.reg === 13 || loopFrames.has(i) || held[x.reg] !== x.value) continue;
      const other = x.reg < 6 ? x.reg ^ 1 : -1;
      if (other >= 0 && seen.has(other) && w.some((y) => y.reg === other && y.value !== held[other])) continue;
      throw new Error(`${what}: Play call ${i} writes R${x.reg} = ${x.value}, which the chip already held`);
    }
    for (const x of w) held[x.reg] = x.value;
    if (w.some((x) => GROUP[x.reg] === undefined)) throw new Error(what + ': a register past R13');
  });
}

const report = [];

describe('the mixed player against the engine, every frame (tests 1, 2, 3, 6, 7)', () => {
  for (const [id, song] of songs()) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: every build tried, every frame and its T-states, the loop three times`, () => {
        const r = F.buildMixed(song, { target: machine });
        expect(r.ok).toBe(true);
        const want = r.loops ? threePasses(r.frames, r.loopFrame) : r.frames;
        const loopFrames = new Set();
        if (r.loops) for (let k = 0; k < 3; k++) loopFrames.add(k === 0 ? r.loopFrame : r.frames.length + (k - 1) * (r.frames.length - r.loopFrame));
        // Every way tried (with and without the note part, each table form).
        for (const t of r.tries) {
          const packed = F.packMixed(r.frames, { loopFrame: r.loopFrame, loops: r.loops, notes: t.notePart ? F.fullNoteTable(F.songOnMachine(song, machine)) : null, table12: t.table12 });
          const player = F.mixedPlayer(packed, {});
          const what = `${id} ${machine} (note part ${t.notePart}, 12 values ${t.table12})`;
          const mine = F.playMixed(packed, want.length, {});
          sameFrames(mine.frames, want, what + ', the app\'s own player');
          const { run } = runZ80(packed, player, MACHINES[machine], want.length);
          sameFrames(run.frames, want, what + ', the Z80');
          for (let i = 0; i < want.length; i++) {
            if (run.calls[i].tstates !== mine.times[i]) throw new Error(`${what}: Play call ${i} took ${run.calls[i].tstates} T, the model says ${mine.times[i]}`);
            if (JSON.stringify(run.calls[i].writes) !== JSON.stringify(mine.writes[i])) throw new Error(`${what}: Play call ${i}'s writes differ from the app's own player`);
          }
          checkWrites(mine.writes, loopFrames, [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0], what);
          expect(t.slowest).toBe(run.longest);
          // The note table holds every entry the song's note forms reach (5.1 point 2).
          if (packed.notes) expect(packed.lowest).toBeLessThan(packed.highest + 1);
        }
        // The one kept is the smallest by EXP-008's order among those within the guide.
        const within = r.tries.filter((t) => t.slowest <= r.guide);
        const pool = within.length ? within : r.tries;
        for (const t of pool) expect(r.memory).toBeLessThan(t.memory + 1);
        report.push({ id, machine, memory: r.memory, data: r.packed.data.length, player: r.player.size, work: r.player.workSize,
          slowest: r.slowest, typical: r.typical, notePart: r.notePart, table12: r.table12, depth: r.packed.depth, shipped: id.startsWith('shipped ') });
      });
    }
  }
  it('reports memory and slowest frame per song (against the study\'s figures)', () => {
    for (const set of [['shipped', (x) => x.shipped], ['PT3 test songs', (x) => x.id.startsWith('pt3 ') && !x.id.includes('probe')]]) {
      for (const machine of Object.keys(MACHINES)) {
        const l = report.filter((x) => set[1](x) && x.machine === machine);
        if (!l.length) continue;
        const sum = (f) => l.reduce((n, x) => n + f(x), 0);
        console.log(`mixed, ${set[0]}, ${machine}: ${l.length} songs, memory ${sum((x) => x.memory)} bytes (data ${sum((x) => x.data)}, ` +
          `player ${sum((x) => x.player)}, working ${sum((x) => x.work)}), slowest ${Math.max(...l.map((x) => x.slowest))} T, ` +
          `note part in ${l.filter((x) => x.notePart).length}`);
      }
    }
  });
});

describe('a song that ends, Stop, and the processor (tests 1, 15)', () => {
  const played = App.core.sequenceSong(fixture('tones'));
  const frames = played.frames;
  const packed = F.packMixed(frames, { loops: false });
  const player = F.mixedPlayer(packed, {});

  it('holds no loop offsets and one End, in sub-stream A only (4.5.5)', () => {
    expect(packed.head).toBe(8);
    expect(packed.streams.map((s) => s.loop)).toEqual([-1, -1, -1, -1]);
    expect(packed.data[packed.streams[1].start - 1]).toBe(0xff);
  });

  it('plays every frame, then silences the chip as Stop does, sets Finished and plays nothing more', () => {
    const n = frames.length;
    const { m, run } = runZ80(packed, player, '128k', n + 3);
    sameFrames(run.frames.slice(0, n), frames, 'the song');
    expect(run.calls[n].writes).toEqual([{ reg: 7, value: 0x3f }, { reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }]);
    expect(m.peek(player.labels.finished)).not.toBe(0);
    expect(run.calls[n + 1].writes).toEqual([]);
    const mine = F.playMixed(packed, n + 3, {});
    sameFrames(mine.frames, run.frames, 'the app\'s own player');
    for (let i = 0; i < n + 3; i++) expect(mine.times[i]).toBe(run.calls[i].tstates);
  });

  it('Stop writes R7 = #3F and R8 to R10 = 0, sets Finished, and Start begins again', () => {
    const { m } = runZ80(packed, player, '128k', 10);
    const w = m.call(player.labels.game_stop).writes;
    expect(w).toEqual([{ reg: 7, value: 0x3f }, { reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }]);
    expect(m.peek(player.labels.finished)).not.toBe(0);
    expect(m.call(player.labels.game_play).writes).toEqual([]);
    const again = z80.playFrames(m, { start: player.labels.game_start, play: player.labels.game_play, frames: 20 });
    sameFrames(again.frames, frames.slice(0, 20), 'after Start again');
  });

  it('Start puts the chip in the starting state: R0 to R12 written, R7 = #3F, R13 not', () => {
    const m = z80.createMachine({ model: '128k' });
    m.load(player.origin, player.bytes);
    m.load(player.labels.song, packed.data);
    for (let r = 0; r < 14; r++) m.ay.regs[r] = 0x55;
    const w = m.call(player.labels.game_start).writes;
    expect(w.map((x) => x.reg)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(Array.from(m.ay.regs.slice(0, 13))).toEqual([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0]);
  });

  it('Play keeps the alternate registers, IX, IY and the interrupt state, never writes port #7FFD, and uses at most 10 bytes of stack', () => {
    const song = SHIPPED.find(([id]) => id === 'starter drumAndBass')[1];
    const r = F.buildMixed(song, { target: 'ZX128' });
    expect(r.notePart).toBe(true);
    const m = z80.createMachine({ model: '128k' });
    m.load(r.player.origin, r.bytes);
    m.call(r.player.labels.game_start);
    const keep = ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'i', 'iff1', 'iff2', 'imode'];
    let deepest = 0;
    for (let i = 0; i < r.frames.length; i++) {
      for (let a = 0x5f00 - 40; a < 0x5f00; a++) m.poke(a, 0xa5);
      m.setRegisters({ a_prime: 1, b_prime: 2, c_prime: 3, d_prime: 4, e_prime: 5, h_prime: 6, l_prime: 7, ix: 0x1234, iy: 0x5c3a, iff1: i & 1, iff2: i & 1, imode: 1 });
      const before = m.state();
      m.call(r.player.labels.game_play);
      const after = m.state();
      for (const k of keep) if (after[k] !== before[k]) throw new Error(`Play call ${i} changed ${k}`);
      let low = 0x5f00;
      for (let a = 0x5f00 - 40; a < 0x5f00 - 2; a++) if (m.peek(a) !== 0xa5) { low = a; break; }
      deepest = Math.max(deepest, 0x5f00 - Math.min(low, 0x5f00 - 2));
    }
    expect(m.pagings).toEqual([]);
    expect(deepest).toBeLessThan(11);
  });
});

// Hand-built data (test 4): each item and form, written byte by byte, played
// by the Z80 and by the app's own player, which must agree on every frame,
// write and T-state; and the frames each gives, worked out by hand.
function handBuilt(streams, options) {
  const o = options || {};
  const loops = o.loops !== false;
  const head = loops ? 16 : 8;
  const table = o.table || [];
  let at = head + table.length;
  const starts = [];
  const all = [];
  streams.forEach((s) => { starts.push(at); all.push(...s.bytes); at += s.bytes.length; });
  const data = new Uint8Array(at);
  data.set(table, head);
  let k = head + table.length;
  data.set(all, k);
  streams.forEach((s, i) => {
    const step = loops ? 4 : 2;
    data[i * step] = starts[i] & 0xff;
    data[i * step + 1] = starts[i] >> 8;
    if (loops) { const lp = starts[i] + (s.loop || 0); data[i * 4 + 2] = lp & 0xff; data[i * 4 + 3] = lp >> 8; }
  });
  return { data, loops, notes: !!o.notes, table12: !!o.table12, head, depth: o.depth || 8, starts };
}
function playBoth(packed, count) {
  const player = F.mixedPlayer(packed, {});
  const { run } = runZ80(packed, player, '128k', count);
  const mine = F.playMixed(packed, count, {});
  sameFrames(mine.frames, run.frames, 'the app\'s own player against the Z80');
  for (let i = 0; i < count; i++) {
    expect(mine.times[i]).toBe(run.calls[i].tstates);
    expect(JSON.stringify(mine.writes[i])).toBe(JSON.stringify(run.calls[i].writes));
  }
  return run;
}
const W = (n) => n - 1;                 // a Wait of n frames
const END = 0xff;
const SILENT = { bytes: [W(64), W(64), W(64), END] };

describe('every item (test 4)', () => {
  it('each tone form, a volume, a mixer-only change and a Wait of 64 frames', () => {
    const a = { bytes: [0x43, 0x34, 0x02, 0x41, 0x56, 0x42, 0x0f, 0x48, 0x0c, 0x60, W(64), 0x50, END] };
    const p = handBuilt([a, SILENT, SILENT, SILENT], { loops: true });
    const run = playBoth(p, 70);
    expect([run.frames[0][0], run.frames[0][1]]).toEqual([0x34, 0x02]);
    expect([run.frames[1][0], run.frames[1][1]]).toEqual([0x56, 0x02]);
    expect([run.frames[2][0], run.frames[2][1]]).toEqual([0x56, 0x0f]);
    expect(run.frames[3][8]).toBe(0x0c);
    expect(run.frames[3][7]).toBe(0x36);          // A's tone and noise on
    expect(run.frames[4][7]).toBe(0x3e);          // A's noise off
    expect(run.frames[68][7]).toBe(0x3e);         // the Wait
    expect(run.frames[69][7]).toBe(0x37);         // A's tone off, noise on
  });

  it('each shared bit, R13 written again with the same value', () => {
    const sh = { bytes: [0x41, 5, 0x46, 0x34, 0x12, 0x48, 8, 0x48, 8, 0x4f, 1, 2, 3, 10, W(60), END] };
    const run = playBoth(handBuilt([SILENT, SILENT, SILENT, sh]), 70);
    expect(run.frames[0][6]).toBe(5);
    expect([run.frames[1][11], run.frames[1][12]]).toEqual([0x34, 0x12]);
    expect(run.frames[2][13]).toBe(8);
    expect(run.frames[3][13]).toBe(8);
    expect(run.frames[4][13]).toBe(10);
    expect(run.frames[5][13]).toBe(NO_WRITE);
  });

  it('calls far and near, at depth 1 and at the cap of 8, a call whose last item is a Wait, calls ending together', () => {
    // A: items 0-1 a run; then a near call of it, a far call of it; a run
    // of depth 8 built call on call; then a Wait to the loop.
    const bytes = [0x48, 1, 0x48, 2];             // offsets 0, 2
    bytes.push(0x9e + 2, 4);                       // near call of 2 items, 4 back
    const base = 16;                               // where A starts
    bytes.push(0x7f + 2, base & 0xff, base >> 8);  // far call of the same
    // A run ending in a Wait; a call of it; then seven calls each of the
    // call before: depth 8, and all eight end together on the Wait.
    bytes.push(0x48, 3, W(2));                     // 9: volume 3, then 2 frames
    let prev = bytes.length;
    bytes.push(0x9e + 2, prev - 9);                // 12: the run of 2 items, depth 1
    for (let lev = 2; lev <= 8; lev++) {
      const here = bytes.length;
      bytes.push(0x9e + 1, here - prev);           // a call of the call before
      prev = here;
    }
    bytes.push(0x48, 9, W(64), END);
    const p = handBuilt([{ bytes, loop: bytes.length - 2 }, SILENT, SILENT, SILENT], { depth: 8 });
    const run = playBoth(p, 120);
    expect(run.frames.slice(0, 6).map((f) => f[8])).toEqual([1, 2, 1, 2, 1, 2]);
    // 6: the run; 9, 12, ... 30: each level replays it; 33: the next item.
    expect(run.frames[32][8]).toBe(3);
    expect(run.frames[33][8]).toBe(9);
  });

  it('a long call of 255 items, a near call at distance 255, and a call in B replaying a run stored in A', () => {
    const a = [];
    for (let i = 0; i < 255; i++) a.push(0x48, i & 15);
    const loopA = a.length;
    a.push(W(64), END);
    const b = [0xfc, 255, 16 & 0xff, 0, W(64), END];  // replays A's 255 items from A's start (offset 16)
    const c = [];
    for (let i = 0; i < 127; i++) c.push(0x48, (i * 3) & 15);
    c.push(0x40);                                     // 255 bytes from the run's start to here
    c.push(0x9e + 3, 255, W(64), END);
    const p = handBuilt([{ bytes: a, loop: loopA }, { bytes: b, loop: 4 }, { bytes: c, loop: c.length - 2 }, SILENT]);
    expect(p.starts[0]).toBe(16);
    const run = playBoth(p, 400);
    for (let i = 0; i < 255; i++) expect(run.frames[i][9]).toBe(i & 15);
    expect(run.frames[128][10]).toBe(0);
    expect(run.frames[129][10]).toBe(3);
  });

  it('calls at a pitch, up and down, a pitch inside a pitch, the note and offset form, the full table and the 12-value table', () => {
    // Periods that follow the 12-value rule from note 8 (5.3), any below.
    const V = [];
    for (let j = 0; j < 12; j++) V.push(Math.round(4 * 3000 / Math.pow(2, (j + 8) / 12)));
    const periods = [];
    for (let n = 0; n < 40; n++) periods.push(n < 8 ? 4000 - n : F.mixedInternals.twelveEntry(V, n - 8));
    for (const twelve of [false, true]) {
      const lowest = 8;
      const table = [lowest];
      if (twelve) {
        const used = [];
        for (let n = lowest; n < 30; n++) used.push({ note: n, period: periods[n] });
        const v = F.mixedInternals.twelveValues(used, lowest);
        expect(v).not.toBe(null);
        v.forEach((x) => table.push(x & 0xff, x >> 8));
      } else for (let n = lowest; n < 30; n++) table.push(periods[n] & 0xff, periods[n] >> 8);
      const aStart = 16 + table.length;
      const a = [0x44, 10, 0x45, 12, 0xfd];             // 0: note 10; 2: note 12 less 3
      a.push(0xbd + 2, 5, aStart & 0xff, aStart >> 8);  // 5: far, at +5, the two
      a.push(0xdc + 2, 7, 9);                           // 9: near, at +7, the two (9 back)
      a.push(0xdc + 1, 0xfe, 3);                        // 12: near, at -2, the call at 9
      a.push(W(64), END);
      const p = handBuilt([{ bytes: a, loop: a.length - 2 }, SILENT, SILENT, SILENT], { table, notes: true, table12: twelve });
      const run = playBoth(p, 80);
      const per = (f) => run.frames[f][0] | (run.frames[f][1] << 8);
      expect([per(0), per(1)]).toEqual([periods[10], periods[12] - 3]);
      expect([per(2), per(3)]).toEqual([periods[15], periods[17] - 3]);
      expect([per(4), per(5)]).toEqual([periods[17], periods[19] - 3]);
      expect([per(6), per(7)]).toEqual([periods[15], periods[17] - 3]);
    }
  });

  it('End in a looping song goes to each sub-stream\'s loop offset in the same Play call', () => {
    const a = { bytes: [0x48, 1, 0x48, 2, 0x48, 3, END], loop: 2 };
    const b = { bytes: [0x48, 4, 0x48, 5, 0x48, 6, END], loop: 2 };
    const c = { bytes: [0x48, 7, W(2), END], loop: 2 };
    const s = { bytes: [0x41, 1, 0x41, 2, 0x41, 3, END], loop: 2 };
    const run = playBoth(handBuilt([a, b, c, s]), 9);
    expect(run.frames.map((f) => f[8])).toEqual([1, 2, 3, 2, 3, 2, 3, 2, 3]);
    expect(run.frames.map((f) => f[6])).toEqual([1, 2, 3, 2, 3, 2, 3, 2, 3]);
  });
});

describe('the packer (tests 4, 5, 7, 8)', () => {
  const frames = randomFrames(900, 5);
  it('random frames (every register changing) with repeats played back: every frame, every T', () => {
    const rep = frames.slice(0, 300).concat(frames.slice(100, 400), frames.slice(0, 300));
    for (const loops of [true, false]) {
      const packed = F.packMixed(rep, { loopFrame: 250, loops });
      const want = loops ? threePasses(rep, 250) : rep;
      expect(packed.calls).toBeGreaterThan(0);
      sameFrames(playBoth(packed, want.length).frames, want, 'random frames');
    }
  });

  it('a call in B replays a run stored in A, and is not written when each channel searches only its own (4.4 point 6)', () => {
    const f = [];
    const put = (a, b) => { const x = new Uint8Array(14); x[8] = a; x[9] = b; x[7] = 0x3f; x[13] = NO_WRITE; f.push(x); };
    for (let i = 1; i <= 12; i++) put(i, 0);
    for (let i = 1; i <= 12; i++) put(12, i);
    const want = threePasses(f, 0);
    const across = F.packMixed(f, { loopFrame: 0 });
    const own = F.packMixed(f, { loopFrame: 0, across: false });
    expect(across.crossCalls).toBeGreaterThan(0);
    expect(own.crossCalls).toBe(0);
    expect(across.data.length).toBeLessThan(own.data.length);
    sameFrames(playBoth(across, want.length).frames, want, 'across');
    sameFrames(playBoth(own, want.length).frames, want, 'own');
  });

  it('a run that follows different earlier values, or would cover the loop item, is not replayed wrongly', () => {
    // The same volumes after a different tone: the items differ, so a call of
    // the earlier run would give the wrong tone.
    const f = [];
    const put = (lo, vol) => { const x = new Uint8Array(14); x[0] = lo; x[8] = vol; x[7] = 0x3e; x[13] = NO_WRITE; f.push(x); };
    for (let k = 0; k < 4; k++) { put(10, 1); put(10, 2); put(10, 3); put(20, 1); put(20, 2); put(20, 3); }
    const packed = F.packMixed(f, { loopFrame: 6 });
    const want = threePasses(f, 6);
    sameFrames(F.playMixed(packed, want.length).frames, want, 'the app\'s own player');
    sameFrames(playBoth(packed, want.length).frames, want, 'the Z80');
    // The loop item is stored at the loop offset, never replayed.
    const loopAt = packed.streams[0].loop;
    expect(packed.data[loopAt] >= 0x40 && packed.data[loopAt] < 0x80).toBe(true);
  });

  it('a run at a pitch that would move a note off the table is not written', () => {
    const periods = [];
    for (let n = 0; n < 24; n++) periods.push(Math.round(2000 / Math.pow(2, n / 12)));
    const f = [];
    const tone = (n) => { const x = new Uint8Array(14); x[0] = periods[n] & 0xff; x[1] = periods[n] >> 8; x[8] = 12; x[7] = 0x3e; x[13] = NO_WRITE; f.push(x); };
    // The second run is the first two notes up, except its last, a period
    // past the table's top: no call at +2 may stand for it.
    [10, 14, 17, 22, 12, 16, 19].forEach(tone);
    const x = new Uint8Array(14); x[0] = 500 & 0xff; x[1] = 500 >> 8; x[8] = 12; x[7] = 0x3e; x[13] = NO_WRITE; f.push(x);
    [10, 14, 17, 22, 12, 16, 19, 21].forEach(tone);
    const packed = F.packMixed(f, { loopFrame: 0, notes: { periods } });
    expect(packed.notes).toBe(true);
    expect(packed.pitchCalls).toBeGreaterThan(0);
    const want = threePasses(f, 0);
    sameFrames(playBoth(packed, want.length).frames, want, 'notes at a pitch');
    expect(packed.highest).toBeLessThan(24);
  });

  it('the 12-value table gives every entry used exactly, and a table the rule cannot give is stored in full (5.3)', () => {
    const notes = F.fullNoteTable(F.songOnMachine(SHIPPED[0][1], 'ZX128'));
    const used = notes.periods.map((p, n) => ({ note: n, period: p })).slice(10, 80);
    const v = F.mixedInternals.twelveValues(used, 10);
    expect(v).not.toBe(null);
    for (const u of used) expect(F.mixedInternals.twelveEntry(v, u.note - 10)).toBe(u.period);
    // An imported table whose periods follow no octave rule.
    const odd = { periods: notes.periods.map((p, n) => p + ((n * 7) % 5) - 2 + (n % 12 === 3 ? 9 : 0)) };
    const f = [];
    for (let n = 20; n < 60; n += 1) { const x = new Uint8Array(14); x[2] = odd.periods[n] & 0xff; x[3] = odd.periods[n] >> 8; x[9] = 10; x[7] = 0x3d; x[13] = NO_WRITE; f.push(x); }
    const packed = F.packMixed(f, { loopFrame: 0, notes: odd });
    expect(packed.notes).toBe(true);
    expect(packed.table12).toBe(false);
    expect(packed.tableBytes).toBe(1 + 2 * (packed.highest - packed.lowest + 1));
    sameFrames(playBoth(packed, f.length * 3).frames, threePasses(f, 0), 'the stored table');
  });

  it('the player placed at three addresses, its working memory at three, plays the same frames (test 14)', () => {
    const song = SHIPPED.find(([id]) => id === 'starter blues')[1];
    const r = F.buildMixed(song, { target: 'PENTAGON' });
    const want = threePasses(r.frames, r.loopFrame);
    for (const [origin, work] of [[24576, 0xc000], [33333, 0xe0e7], [40001, 0x6501]]) {
      const player = F.mixedPlayer(r.packed, { origin, work });
      const { run } = runZ80(r.packed, player, 'pentagon', want.length);
      sameFrames(run.frames, want, `at ${origin}, working memory at ${work}`);
    }
  });

  it('the player holds no text, and its source is 0BSD and is built by the app\'s own assembler as sjasmplus builds it', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/players/mixed.asm'), 'utf8');
    expect(src).toMatch(/^; SPDX-License-Identifier: 0BSD/);
    const r = F.buildMixed(SHIPPED[0][1], { target: 'ZX128' });
    const text = Buffer.from(r.bytes).toString('latin1');
    for (const word of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', '(c)', 'Spectrum', 'player']) expect(text).not.toContain(word);
    if (!z80.haveAssembler('the mixed player against sjasmplus')) return;
    for (const d of [{ DEPTH: 3 }, { DEPTH: 5, LOOPS: true, NOTES: true }, { DEPTH: 8, LOOPS: true, NOTES: true, TABLE12: true, ORIGIN: 30001, WORK: 0xe123 }]) {
      const head = Object.keys(d).map((k) => '        define  ' + k + (d[k] === true ? '' : ' ' + d[k]) + '\n').join('');
      const want = z80.assemble(head + src, { includeDir: path.join(ROOT, 'src/players') }).bytes;
      const got = F.z80asm.assemble(App.players.sources.mixed, { defines: d }).bytes;
      expect(Buffer.compare(Buffer.from(want), Buffer.from(got))).toBe(0);
    }
  });
});
