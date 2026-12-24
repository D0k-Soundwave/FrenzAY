// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player (src/players/mixed.asm, 0BSD) and its exporter
// (src/formats/mixed.js), run in the test-only Z80 core: every frame and
// every Play call's T-states against the engine's frames and the exporter's
// own path-time model. docs/specs/mixed-player-spec.md draft 0.4, section 15
// (tests 1 to 8, 14, 15 and 18 for what is built: the data form of 0.4's
// item map, the player of section 6, the time model of section 14). REQ:
// EXP-017, EXP-008, EXP-011, NFR-005, NFR-008, LIC-005.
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
// Memory while playing of every song under the first build's item map (0.3),
// recorded per song and machine before the 0.4 change (test 7).
const FIRST_BUILD = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/mixed/first-build-memory.json'), 'utf8'));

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
  return { m, run: z80.playFrames(m, { start: player.start, play: player.play, frames: count, onPlay }) };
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
// (complete information), or the other tone byte of a note form or form 6.
const ORDER = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 13, 7];
function checkWrites(calls, loopFrames, startRegs, what) {
  const held = Uint8Array.from(startRegs);
  calls.forEach((w, i) => {
    let last = -1;
    const seen = new Set();
    for (const x of w) {
      const at = ORDER.indexOf(x.reg);
      if (at < 0) throw new Error(what + ': a register past R13');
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
  });
}

// The items a sub-stream plays from `at`, in play order, calls followed
// (without pitch: the forms are what is checked), up to `limit` items.
function playedItems(packed, at, channel, limit) {
  const d = packed.data;
  const out = [];
  const walk = (pos, count) => {
    for (let n = 0; (count === undefined || n < count) && out.length < limit; n++) {
      const c = d[pos];
      if (c === 0x7f || c === 0x7e) { out.push({ end: true }); return; }
      if (c >= 0x80) {
        let p = pos + 1;
        let k = c & 31;
        if (!k) k = d[p++];
        if (c & 0x20) p++;
        let run;
        if (c & 0x40) { run = pos - d[p]; p++; } else { run = d[p] | (d[p + 1] << 8); p += 2; }
        walk(run, k);
        pos = p;
        continue;
      }
      if (c < 0x30) out.push({ wait: c + 1, at: pos, size: 1 });
      else if (c < 0x40) out.push({ volItem: c & 15, at: pos, size: 1 });
      else if (channel) {
        const form = ((c >> 1) & 3) | ((c >> 3) & 4);
        out.push({ code: c, form, at: pos, size: 1 + [0, 1, 1, 2, 1, 2, 1, 0][form] + (c & 0x10 ? 1 : 0) });
      } else {
        let size = 1;
        for (let b = 0; b < 4; b++) if (c & (1 << b)) size++;
        out.push({ code: c, at: pos, size });
      }
      pos += out[out.length - 1].size;
    }
  };
  walk(at);
  return out;
}
// The kept codes of 4.6, never written: a channel's tone form 7 and a
// shared item's bit 5; the volume item only in a channel; no form 6
// before a sub-stream's first note form after its start or its loop
// offset, and the loop item never a volume item or form 6 (tests 5, 8).
function checkForms(packed, what) {
  for (let k = 0; k < 4; k++) {
    const s = packed.streams[k];
    const starts = [s.start];
    if (packed.loops) starts.push(s.loop);
    starts.forEach((from, j) => {
      const items = playedItems(packed, from, k < 3, 100000);
      if (j === 1 && k < 3 && (items[0].volItem !== undefined || items[0].form === 6)) throw new Error(`${what}: sub-stream ${k}'s loop item is a volume item or form 6`);
      let note = false;
      for (const it of items) {
        if (it.end) break;
        if (it.form === 7) throw new Error(`${what}: a kept code #${it.code.toString(16)} written`);
        if (k === 3 && it.code !== undefined && (it.code & 0x20)) throw new Error(`${what}: a kept shared code written`);
        if (k === 3 && it.volItem !== undefined) throw new Error(`${what}: a volume item in the shared sub-stream`);
        if (it.form === 4 || it.form === 5) note = true;
        if (it.form === 6 && !note) throw new Error(`${what}: sub-stream ${k} holds form 6 before its first note form after ${j ? 'the loop offset' : 'its start'}`);
      }
    });
  }
}

const report = [];

describe('the mixed player against the engine, every frame (tests 1, 2, 3, 6, 7, 8, 13; Small and Quick)', () => {
  for (const [id, song] of songs()) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: every build tried, Small and Quick, every frame and its T-states, the loop three times, no larger than the first build`, () => {
        const r = F.buildMixed(song, { target: machine });
        expect(r.ok).toBe(true);
        // The Quick choice (13): the same ways tried, each timed by Quick's table.
        const rq = F.buildMixed(song, { target: machine, quick: true });
        expect(rq.tries.length).toBe(r.tries.length);
        const want = r.loops ? threePasses(r.frames, r.loopFrame) : r.frames;
        const loopFrames = new Set();
        if (r.loops) for (let k = 0; k < 3; k++) loopFrames.add(k === 0 ? r.loopFrame : r.frames.length + (k - 1) * (r.frames.length - r.loopFrame));
        const notes = F.fullNoteTable(F.songOnMachine(song, machine));
        // Every way tried (5.2): raw tones, the note part with each table
        // form, with and without form 6, across channels and own channel.
        r.tries.forEach((t, ti) => {
          const packed = F.packMixed(r.frames, { loopFrame: r.loopFrame, loops: r.loops, notes: t.notePart ? notes : null, table12: t.table12, form6: t.form6, across: t.across });
          const player = F.mixedPlayer(packed, {});
          const what = `${id} ${machine} (note part ${t.notePart}, 12 values ${t.table12}, form 6 ${t.form6}, across ${t.across})`;
          const mine = F.playMixed(packed, want.length, {});
          sameFrames(mine.frames, want, what + ', the app\'s own player');
          const { run } = runZ80(packed, player, MACHINES[machine], want.length);
          sameFrames(run.frames, want, what + ', the Z80');
          for (let i = 0; i < want.length; i++) {
            if (run.calls[i].tstates !== mine.times[i]) throw new Error(`${what}: Play call ${i} took ${run.calls[i].tstates} T, the model says ${mine.times[i]}`);
            if (JSON.stringify(run.calls[i].writes) !== JSON.stringify(mine.writes[i])) throw new Error(`${what}: Play call ${i}'s writes differ from the app's own player`);
          }
          checkWrites(mine.writes, loopFrames, [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0], what);
          checkForms(packed, what);
          expect(t.slowest).toBe(run.longest);
          // Each sub-stream assembled for its own deepest nesting (4.4 point 4), and nothing more.
          expect(mine.depths).toEqual(packed.depths);
          expect(player.workSize).toBe((packed.notes ? 37 : 33) + (packed.notes ? 4 : 3) * packed.depths.reduce((a, b) => a + b, 0) + (packed.notes && packed.form6 ? 6 : 0));
          if (!packed.notes) expect(player.defines.NOTES).toBe(undefined);
          // Test 13 for Quick: Small's data, byte for byte, played by the Quick
          // build gives the same frames and the same chip writes, call by call;
          // its T-states equal Quick's own table (test 6), the same working memory.
          const q = rq.tries[ti];
          expect([q.notePart, q.table12, q.form6, q.across, q.memory - q.player]).toEqual([t.notePart, t.table12, t.form6, t.across, t.memory - t.player]);
          const quick = F.mixedPlayer(packed, { quick: true });
          expect(quick.workSize).toBe(player.workSize);
          const qm = F.playMixed(packed, want.length, { quick: true });
          const qz = runZ80(packed, quick, MACHINES[machine], want.length).run;
          sameFrames(qz.frames, want, what + ', the Quick build on the Z80');
          for (let i = 0; i < want.length; i++) {
            if (qz.calls[i].tstates !== qm.times[i]) throw new Error(`${what}: Quick's Play call ${i} took ${qz.calls[i].tstates} T, the model says ${qm.times[i]}`);
            if (JSON.stringify(qz.calls[i].writes) !== JSON.stringify(mine.writes[i])) throw new Error(`${what}: Quick's Play call ${i}'s writes differ from Small's`);
          }
          expect(q.slowest).toBe(qz.longest);
          expect(q.player).toBe(quick.size);
        });
        // The one kept is the smallest by EXP-008's order among those within the guide.
        const within = r.tries.filter((t) => t.slowest <= r.guide);
        const pool = within.length ? within : r.tries;
        for (const t of pool) expect(r.memory).toBeLessThan(t.memory + 1);
        // No guard song larger than the first build made it (test 7).
        const before = FIRST_BUILD[id] && FIRST_BUILD[id][machine];
        expect(before === undefined).toBe(false);
        if (r.memory > before) throw new Error(`${id} ${machine}: ${r.memory} bytes while playing, the first build ${before}`);
        // The Quick choice keeps a way by the same order (EXP-008), its own times and player.
        const qwithin = rq.tries.filter((t) => t.slowest <= rq.guide);
        for (const t of (qwithin.length ? qwithin : rq.tries)) expect(rq.memory).toBeLessThan(t.memory + 1);
        expect(rq.player.defines.QUICK).toBe(true);
        report.push({ id, machine, memory: r.memory, before, data: r.packed.data.length, player: r.player.size, work: r.player.workSize,
          slowest: r.slowest, typical: r.typical, qMemory: rq.memory, qPlayer: rq.player.size, qSlowest: rq.slowest, qTypical: rq.typical,
          sameWay: rq.notePart === r.notePart && rq.table12 === r.table12 && rq.form6 === r.form6 && rq.across === r.across, notePart: r.notePart, table12: r.table12, form6: r.form6, across: r.across,
          depths: r.packed.depths, volItems: r.packed.volItems, form6s: r.packed.form6s, shipped: id.startsWith('shipped ') });
      });
    }
  }
  it('reports memory and slowest frame per set of songs (against the first build\'s figures)', () => {
    for (const set of [['shipped', (x) => x.shipped], ['PT3 test songs', (x) => x.id.startsWith('pt3 ') && !x.id.includes('probe')], ['all', () => true]]) {
      for (const machine of Object.keys(MACHINES)) {
        const l = report.filter((x) => set[1](x) && x.machine === machine);
        if (!l.length) continue;
        const sum = (f) => l.reduce((n, x) => n + f(x), 0);
        console.log(`mixed, ${set[0]}, ${machine}: ${l.length} songs, memory ${sum((x) => x.memory)} bytes (first build ${sum((x) => x.before)}; data ${sum((x) => x.data)}, ` +
          `player ${sum((x) => x.player)}, working ${sum((x) => x.work)}), slowest ${Math.max(...l.map((x) => x.slowest))} T, ` +
          `note part in ${l.filter((x) => x.notePart).length}, 12 values in ${l.filter((x) => x.table12).length}, form 6 in ${l.filter((x) => x.form6).length}, ` +
          `own channel in ${l.filter((x) => !x.across).length}, smaller in ${l.filter((x) => x.memory < x.before).length}`);
        const mean = (f) => Math.round(sum(f) / l.length);
        console.log(`mixed Quick, ${set[0]}, ${machine}: memory ${sum((x) => x.qMemory)} bytes (player ${sum((x) => x.qPlayer)}), slowest ${Math.max(...l.map((x) => x.qSlowest))} T (Small ${Math.max(...l.map((x) => x.slowest))}), typical mean ${mean((x) => x.qTypical)} T (Small ${mean((x) => x.typical)}), slowest frame per song mean ${mean((x) => x.qSlowest)} T (Small ${mean((x) => x.slowest)}), same way as Small in ${l.filter((x) => x.sameWay).length}`);
      }
    }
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
  data.set(all, head + table.length);
  streams.forEach((s, i) => {
    const step = loops ? 4 : 2;
    data[i * step] = starts[i] & 0xff;
    data[i * step + 1] = starts[i] >> 8;
    if (loops) { const lp = starts[i] + (s.loop || 0); data[i * 4 + 2] = lp & 0xff; data[i * 4 + 3] = lp >> 8; }
  });
  const depths = o.depths || [8, 8, 8, 8];
  return { data, loops, notes: !!o.notes, table12: !!o.table12, form6: !!o.form6, volItem: !!o.volItem, head, depths, depth: Math.max(...depths), starts };
}
// Each is also played by the Quick build (13): the same frames and writes,
// its T-states by Quick's own table (tests 6 and 13).
function playBoth(packed, count, options) {
  const player = F.mixedPlayer(packed, options || {});
  const { m, run } = runZ80(packed, player, '128k', count);
  const mine = F.playMixed(packed, count, options || {});
  sameFrames(mine.frames, run.frames, 'the app\'s own player against the Z80');
  for (let i = 0; i < count; i++) {
    expect(mine.times[i]).toBe(run.calls[i].tstates);
    expect(JSON.stringify(mine.writes[i])).toBe(JSON.stringify(run.calls[i].writes));
  }
  const qo = Object.assign({}, options || {}, { quick: true });
  const quick = runZ80(packed, F.mixedPlayer(packed, qo), '128k', count).run;
  const qm = F.playMixed(packed, count, qo);
  for (let i = 0; i < count; i++) {
    expect(qm.times[i]).toBe(quick.calls[i].tstates);
    expect(JSON.stringify(quick.calls[i].writes)).toBe(JSON.stringify(run.calls[i].writes));
  }
  run.m = m;
  run.player = player;
  return run;
}
const W = (n) => n - 1;                 // a Wait of n frames, 1 to 48
const END = 0x7f;
const V = (v) => 0x30 + v;              // a volume item
// A channel frame item: tone form, a volume byte follows, the mixer bits
// (bit 0 tone off, bit 1 noise off), placed as in R7 for channel A (4.2).
const CH = (form, vol, mix) => 0x40 | ((mix || 0) & 1) | (((mix || 0) & 2) << 2) | ((form & 3) << 1) | ((form & 4) << 3) | (vol ? 0x10 : 0);
// A call (4.1): count 1 to 255 (the long form past 31), at a pitch, near
// (distance back) or far (offset from the song data's start).
function CALL(count, o) {
  const b = [0x80 | (count > 31 ? 0 : count) | (o.pitch !== undefined ? 0x20 : 0) | (o.back !== undefined ? 0x40 : 0)];
  if (count > 31) b.push(count);
  if (o.pitch !== undefined) b.push(o.pitch & 0xff);
  if (o.back !== undefined) b.push(o.back);
  else b.push(o.at & 0xff, o.at >> 8);
  return b;
}
const SILENT = { bytes: [W(48), W(48), W(48), END] };
const per = (run, f, k) => run.frames[f][2 * (k || 0)] | (run.frames[f][2 * (k || 0) + 1] << 8);

// A note table that follows the 12-value rule from note 8 (5.3), any below.
function testTable(twelve) {
  const V12 = [];
  for (let j = 0; j < 12; j++) V12.push(Math.round(4 * 3000 / Math.pow(2, (j + 8) / 12)));
  const periods = [];
  for (let n = 0; n < 40; n++) periods.push(n < 8 ? 4000 - n : F.mixedInternals.twelveEntry(V12, n - 8));
  const lowest = 8;
  const table = [lowest];
  if (twelve) {
    const used = [];
    for (let n = lowest; n < 30; n++) used.push({ note: n, period: periods[n] });
    const v = F.mixedInternals.twelveValues(used, lowest);
    v.forEach((x) => table.push(x & 0xff, x >> 8));
  } else for (let n = lowest; n < 30; n++) table.push(periods[n] & 0xff, periods[n] >> 8);
  return { periods, table };
}

describe('every item (test 4)', () => {
  it('each raw tone form, a volume, a mixer-only change and Waits of one frame (#00) and 48 (#2F)', () => {
    const a = { bytes: [CH(3), 0x34, 0x02, CH(1), 0x56, CH(2), 0x0f, CH(0, true), 0x0c, CH(0, false, 2), W(1), W(48), CH(0, false, 1), END] };
    expect(a.bytes.slice(9, 12)).toEqual([0x48, 0x00, 0x2f]);
    const p = handBuilt([a, SILENT, SILENT, SILENT], { loops: true });
    const run = playBoth(p, 60);
    expect([run.frames[0][0], run.frames[0][1]]).toEqual([0x34, 0x02]);
    expect([run.frames[1][0], run.frames[1][1]]).toEqual([0x56, 0x02]);
    expect([run.frames[2][0], run.frames[2][1]]).toEqual([0x56, 0x0f]);
    expect(run.frames[3][8]).toBe(0x0c);
    expect(run.frames[3][7]).toBe(0x36);          // A's tone and noise on
    expect(run.frames[4][7]).toBe(0x3e);          // A's noise off
    expect(run.calls[5].writes).toEqual([]);      // the Wait of one frame
    expect(run.frames[53][7]).toBe(0x3e);         // the Wait of 48: frames 6 to 53
    expect(run.frames[54][7]).toBe(0x37);         // A's tone off, noise on
  });

  it('each of the four mixer-bit values on each channel: the same items replayed by A, B and C give each channel\'s own R7 bits', () => {
    const aStart = 16;
    const a = { bytes: [CH(0, false, 0), CH(0, false, 1), CH(0, false, 2), CH(0, false, 3), W(48), END], loop: 4 };
    const b = { bytes: [...CALL(4, { at: aStart }), W(48), END], loop: 3 };
    const p = handBuilt([a, b, b, SILENT]);
    const run = playBoth(p, 6);
    // R7 = A + 2 x (B + 2 x C), each channel's bits placed as A's (4.2).
    expect(run.frames.slice(0, 4).map((f) => f[7])).toEqual([0x00, 0x07, 0x38, 0x3f]);
    expect(run.calls[0].writes).toEqual([{ reg: 7, value: 0 }]);
  });

  it('the volume item at 0 and at 15 on each channel writes that channel\'s volume and nothing else', () => {
    const a = { bytes: [CH(0, true), 9, V(0), V(15), W(48), END], loop: 4 };
    const b = { bytes: [CH(0, true), 3, W(1), V(15), V(0), W(48), END], loop: 5 };
    const c = { bytes: [W(2), V(7), W(48), END], loop: 2 };
    const p = handBuilt([a, b, c, SILENT], { volItem: true });
    const run = playBoth(p, 6);
    expect(run.frames.slice(0, 5).map((f) => [f[8], f[9], f[10]])).toEqual([[9, 3, 0], [0, 3, 0], [15, 15, 7], [15, 0, 7], [15, 0, 7]]);
    expect(run.calls[1].writes).toEqual([{ reg: 8, value: 0 }]);
    expect(run.calls[2].writes).toEqual([{ reg: 8, value: 15 }, { reg: 9, value: 15 }, { reg: 10, value: 7 }]);
  });

  it('each shared bit, R13 written again with the same value', () => {
    const sh = { bytes: [0x41, 5, 0x46, 0x34, 0x12, 0x48, 8, 0x48, 8, 0x4f, 1, 2, 3, 10, W(48), END] };
    const run = playBoth(handBuilt([SILENT, SILENT, SILENT, sh]), 60);
    expect(run.frames[0][6]).toBe(5);
    expect([run.frames[1][11], run.frames[1][12]]).toEqual([0x34, 0x12]);
    expect(run.frames[2][13]).toBe(8);
    expect(run.frames[3][13]).toBe(8);
    expect(run.frames[4][13]).toBe(10);
    expect(run.frames[5][13]).toBe(NO_WRITE);
  });

  it('each call kind, far and near, with counts 1, 31 and the long form at 255, the near long call 255 bytes back', () => {
    // A: 255 volume items, then calls of them; every frame's R8 worked out.
    const vols = [];
    for (let i = 0; i < 255; i++) vols.push((i * 7 + 3) & 15);
    const bytes = vols.map(V);
    const want = vols.slice();
    const aStart = 16;
    const push = (b, from, n) => { bytes.push(...b); for (let i = 0; i < n; i++) want.push(vols[from + i]); };
    push(CALL(255, { back: 255 }), 0, 255);                     // the near long form, 255 bytes back
    push(CALL(31, { back: bytes.length - 3 }), 3, 31);          // near, 31 items
    push(CALL(1, { back: bytes.length - 10 }), 10, 1);          // near, 1 item
    push(CALL(255, { at: aStart }), 0, 255);                    // the far long form
    push(CALL(31, { at: aStart + 100 }), 100, 31);              // far, 31 items
    push(CALL(1, { at: aStart + 254 }), 254, 1);                // far, 1 item
    expect(bytes.slice(255, 258)).toEqual([0xc0, 255, 255]);
    expect(bytes[258]).toBe(0xdf);
    expect([bytes[262], bytes[266]]).toEqual([0x80, 0x9f]);
    bytes.push(W(48), END);
    const p = handBuilt([{ bytes, loop: bytes.length - 2 }, SILENT, SILENT, SILENT], { volItem: true, depths: [1, 0, 0, 0] });
    const run = playBoth(p, want.length + 2);
    for (let i = 0; i < want.length; i++) expect(run.frames[i][8]).toBe(want[i]);
  });

  it('calls at a pitch, far and near, with counts 1, 31 and the long forms at 255, the pitch put back after each', () => {
    const { periods, table } = testTable(false);
    const aStart = 16 + table.length;
    // A: notes 10 to 15 then 25 volume items: 31 items; then the calls.
    const bytes = [];
    for (let n = 10; n < 16; n++) bytes.push(CH(4), n);
    for (let i = 0; i < 25; i++) bytes.push(V(i & 15));
    bytes.push(...CALL(31, { at: aStart, pitch: 3 }));              // frames 31-61: far at +3, 31 items
    bytes.push(...CALL(1, { at: aStart + 2, pitch: -2 }));          // frame 62: far at -2, 1 item (note 11)
    const near31 = bytes.length;
    bytes.push(...CALL(31, { back: near31, pitch: 1 }));            // frames 63-93: near at +1, 31 items
    expect(bytes[near31]).toBe(0xff);                                // a near call at a pitch of 31 items, not an End
    const near1 = bytes.length;
    bytes.push(...CALL(1, { back: near1 - 4, pitch: 2 }));          // frame 94: near at +2, 1 item (note 12)
    bytes.push(CH(4), 10);                                           // frame 95: back at the pitch of 0
    bytes.push(W(48), END);
    const p = handBuilt([{ bytes, loop: bytes.length - 2 }, SILENT, SILENT, SILENT], { table, notes: true, volItem: true, depths: [1, 0, 0, 0] });
    const run = playBoth(p, 100);
    const tune = (f, n) => expect(per(run, f)).toBe(periods[n]);
    for (let i = 0; i < 6; i++) tune(i, 10 + i);
    for (let i = 0; i < 6; i++) tune(31 + i, 13 + i);
    tune(62, 9);
    for (let i = 0; i < 6; i++) tune(63 + i, 11 + i);
    tune(94, 14);
    tune(95, 10);
    // The long forms at a pitch, 255 items, near (255 bytes back) and far.
    const b2 = [];
    for (let i = 0; i < 255; i++) b2.push(V(i & 15));
    b2.push(...CALL(255, { back: 255, pitch: 5 }));
    expect(b2.slice(255)).toEqual([0xe0, 255, 5, 255]);
    b2.push(...CALL(255, { at: aStart, pitch: -1 }));
    expect(b2.slice(259)).toEqual([0xa0, 255, 0xff, aStart & 0xff, aStart >> 8]);
    b2.push(CH(4), 10, W(48), END);
    const p2 = handBuilt([{ bytes: b2, loop: b2.length - 2 }, SILENT, SILENT, SILENT], { table, notes: true, volItem: true, depths: [1, 0, 0, 0] });
    const run2 = playBoth(p2, 255 * 3 + 3);
    for (let i = 0; i < 255; i++) {
      expect(run2.frames[255 + i][8]).toBe(i & 15);
      expect(run2.frames[510 + i][8]).toBe(i & 15);
    }
    expect(per(run2, 765)).toBe(periods[10]);
  });

  it('calls far and near, at depth 1 and at the cap of 8, a call whose last item is a Wait, calls ending together', () => {
    const bytes = [CH(0, true), 1, CH(0, true), 2];               // offsets 0, 2
    bytes.push(...CALL(2, { back: 4 }));                           // near call of 2 items, 4 back
    const base = 16;                                               // where A starts
    bytes.push(...CALL(2, { at: base }));                          // far call of the same
    // A run ending in a Wait; a call of it; then seven calls each of the
    // call before: depth 8, and all eight end together on the Wait.
    bytes.push(CH(0, true), 3, W(2));                              // 9: volume 3, then 2 frames
    let prev = bytes.length;
    bytes.push(...CALL(2, { back: prev - 9 }));                    // 12: the run of 2 items, depth 1
    for (let lev = 2; lev <= 8; lev++) {
      const here = bytes.length;
      bytes.push(...CALL(1, { back: here - prev }));               // a call of the call before
      prev = here;
    }
    bytes.push(CH(0, true), 9, W(48), END);
    const p = handBuilt([{ bytes, loop: bytes.length - 2 }, SILENT, SILENT, SILENT], { depths: [8, 0, 0, 0] });
    const run = playBoth(p, 100);
    expect(run.frames.slice(0, 6).map((f) => f[8])).toEqual([1, 2, 1, 2, 1, 2]);
    expect(run.frames[32][8]).toBe(3);
    expect(run.frames[33][8]).toBe(9);
  });

  it('own depths: each sub-stream at a different depth, one at 0 and one at the cap, raw and with the note part, with and without form 6', () => {
    const { table } = testTable(false);
    for (const notes of [false, true]) {
      for (const form6 of notes ? [false, true] : [false]) {
        const head = 16 + (notes ? table.length : 0);
        // A at depth 8 (a chain of calls), B at 0, C at 2, shared at 1.
        const a = [CH(0, true), 1, CH(0, true), 2];
        a.push(...CALL(2, { back: 4 }));
        let prev = 4;
        for (let lev = 2; lev <= 8; lev++) { const here = a.length; a.push(...CALL(1, { back: here - prev })); prev = here; }
        a.push(W(48), END);
        const b = [CH(0, true), 5, CH(0, true), 6, W(48), END];
        const c = [CH(0, true), 7, CH(0, true), 8, ...CALL(2, { back: 4 }), ...CALL(1, { back: 2 }), W(48), END];
        const s = [0x41, 1, 0x41, 2, ...CALL(2, { back: 4 }), W(48), END];
        const p = handBuilt([{ bytes: a, loop: a.length - 2 }, { bytes: b, loop: b.length - 2 }, { bytes: c, loop: c.length - 2 }, { bytes: s, loop: s.length - 2 }],
          { table: notes ? table : [], notes, form6, depths: [8, 0, 2, 1] });
        expect(p.starts[0]).toBe(head);
        const run = playBoth(p, 24);
        expect(run.frames.slice(0, 18).map((f) => f[8])).toEqual([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2]);
        expect(run.frames.slice(0, 2).map((f) => f[9])).toEqual([5, 6]);
        expect(run.frames.slice(0, 6).map((f) => f[10])).toEqual([7, 8, 7, 8, 7, 8]);
        expect(run.frames.slice(0, 4).map((f) => f[6])).toEqual([1, 2, 1, 2]);
        expect(run.player.workSize).toBe(notes ? 37 + 4 * 11 + (form6 ? 6 : 0) : 33 + 3 * 11);
      }
    }
  });

  it('calls at a pitch, up and down, a pitch inside a pitch, the note and offset form, the full table and the 12-value table', () => {
    for (const twelve of [false, true]) {
      const { periods, table } = testTable(twelve);
      const aStart = 16 + table.length;
      const a = [CH(4), 10, CH(5), 12, 0xfd];                       // 0: note 10; 2: note 12 less 3
      a.push(...CALL(2, { at: aStart, pitch: 5 }));                  // 5: far, at +5, the two
      a.push(...CALL(2, { back: 9, pitch: 7 }));                     // 9: near, at +7, the two (9 back)
      a.push(...CALL(1, { back: 3, pitch: -2 }));                    // 12: near, at -2, the call at 9
      a.push(W(48), END);
      const p = handBuilt([{ bytes: a, loop: a.length - 2 }, SILENT, SILENT, SILENT], { table, notes: true, table12: twelve });
      const run = playBoth(p, 60);
      expect([per(run, 0), per(run, 1)]).toEqual([periods[10], periods[12] - 3]);
      expect([per(run, 2), per(run, 3)]).toEqual([periods[15], periods[17] - 3]);
      expect([per(run, 4), per(run, 5)]).toEqual([periods[17], periods[19] - 3]);
      expect([per(run, 6), per(run, 7)]).toEqual([periods[15], periods[17] - 3]);
    }
  });

  it('form 6: after a form 4 and after a form 5 (the base without its offset), after a note at a pitch, after a call has ended (the base not put back)', () => {
    for (const twelve of [false, true]) {
      const { periods, table } = testTable(twelve);
      const aStart = 16 + table.length;
      const a = [CH(4), 10, CH(6), 4, CH(5), 12, 0xfd, CH(6), 0xfe];          // 0-8: note 10, base + 4, note 12 less 3, base - 2
      a.push(...CALL(1, { at: aStart, pitch: 3 }), CH(6), 1);                  // 9: note 10 at +3, then base + 1 after the call
      // a call at a pitch holding a call at another pitch whose run ends on a note: the base is the last note's period at both pitches
      a.push(...CALL(1, { back: 6, pitch: 2 }), CH(6, true), 0x80, 11);       // 15: the call at 9 at +2 more (note 15); then base - 128 and a volume
      a.push(W(48), END);
      const p = handBuilt([{ bytes: a, loop: a.length - 2 }, SILENT, SILENT, SILENT], { table, notes: true, table12: twelve, form6: true });
      const run = playBoth(p, 60);
      expect([per(run, 0), per(run, 1), per(run, 2), per(run, 3)]).toEqual([periods[10], periods[10] + 4, periods[12] - 3, periods[12] - 2]);
      expect([per(run, 4), per(run, 5)]).toEqual([periods[13], periods[13] + 1]);
      expect([per(run, 6), per(run, 7)]).toEqual([periods[15], periods[15] - 128]);
      expect(run.frames[7][8]).toBe(11);
      expect(run.calls[1].writes).toEqual([{ reg: 0, value: (periods[10] + 4) & 0xff }, { reg: 1, value: (periods[10] + 4) >> 8 }]);
    }
  });

  it('form 6: a vibrato run replayed under two different notes by a call with no pitch, and on channel B from A', () => {
    const { periods, table } = testTable(true);
    const aStart = 16 + table.length;
    const a = [CH(4), 14, CH(6), 3, CH(6), 6, CH(6), 3, CH(6), 0];           // note 14, then a vibrato
    a.push(CH(4), 20, ...CALL(4, { at: aStart + 2 }));                       // note 20, the vibrato again
    a.push(W(48), END);
    const b = [CH(4), 9, ...CALL(4, { at: aStart + 2 }), W(48), END];
    const p = handBuilt([{ bytes: a, loop: a.length - 2 }, { bytes: b, loop: b.length - 2 }, SILENT, SILENT], { table, notes: true, table12: true, form6: true });
    const run = playBoth(p, 12);
    const vib = [3, 6, 3, 0];
    for (let i = 0; i < 4; i++) {
      expect(per(run, 1 + i)).toBe(periods[14] + vib[i]);
      expect(per(run, 6 + i)).toBe(periods[20] + vib[i]);
      expect(per(run, 1 + i, 1)).toBe(periods[9] + vib[i]);
    }
  });

  it('End in a looping song goes to each sub-stream\'s loop offset in the same Play call', () => {
    const a = { bytes: [CH(0, true), 1, CH(0, true), 2, CH(0, true), 3, END], loop: 2 };
    const b = { bytes: [CH(0, true), 4, CH(0, true), 5, CH(0, true), 6, END], loop: 2 };
    const c = { bytes: [CH(0, true), 7, W(2), END], loop: 2 };
    const s = { bytes: [0x41, 1, 0x41, 2, 0x41, 3, END], loop: 2 };
    const run = playBoth(handBuilt([a, b, c, s]), 9);
    expect(run.frames.map((f) => f[8])).toEqual([1, 2, 3, 2, 3, 2, 3, 2, 3]);
    expect(run.frames.map((f) => f[6])).toEqual([1, 2, 3, 2, 3, 2, 3, 2, 3]);
  });
});

describe('a song that ends, Stop, the program build and the processor (tests 1, 2, 15, 18)', () => {
  const played = App.core.sequenceSong(fixture('tones'));
  const frames = played.frames;
  const packed = F.packMixed(frames, { loops: false });
  const player = F.mixedPlayer(packed, {});

  it('holds no loop offsets and one End (#7F), in sub-stream A only (4.5.5)', () => {
    expect(packed.head).toBe(8);
    expect(packed.streams.map((s) => s.loop)).toEqual([-1, -1, -1, -1]);
    expect(packed.data[packed.streams[1].start - 1]).toBe(0x7f);
  });

  for (const quick of [false, true]) {
  const player = F.mixedPlayer(packed, { quick });
  const build = quick ? ', Quick' : '';
  it('plays every frame, then writes R8, R9, R10 = 0 and R7 last, sets Finished and plays nothing more' + build, () => {
    const n = frames.length;
    const { m, run } = runZ80(packed, player, '128k', n + 3);
    sameFrames(run.frames.slice(0, n), frames, 'the song');
    const end = run.calls[n].writes;
    expect(end.slice(0, 3)).toEqual([{ reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }]);
    // R7 last, written only where it changed, as in every Play call (6.4).
    const held = frames[n - 1][7];
    expect(end.slice(3)).toEqual(held === 0x3f ? [] : [{ reg: 7, value: 0x3f }]);
    expect(held === 0x3f).toBe(false);
    expect(m.peek(player.labels.finished)).not.toBe(0);
    expect(run.calls[n + 1].writes).toEqual([]);
    const mine = F.playMixed(packed, n + 3, { quick });
    sameFrames(mine.frames, run.frames, 'the app\'s own player');
    for (let i = 0; i < n + 3; i++) expect(mine.times[i]).toBe(run.calls[i].tstates);
  });

  it('Stop writes R8 to R10 = 0, then R7 = #3F last whatever the chip held, sets Finished, and Start begins again' + build, () => {
    const { m } = runZ80(packed, player, '128k', 10);
    const w = m.call(player.stop).writes;
    expect(w).toEqual([{ reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }, { reg: 7, value: 0x3f }]);
    expect(m.peek(player.labels.finished)).not.toBe(0);
    expect(m.call(player.play).writes).toEqual([]);
    // Stop again, R7 already #3F: still written, last.
    expect(m.call(player.stop).writes).toEqual([{ reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }, { reg: 7, value: 0x3f }]);
    const again = z80.playFrames(m, { start: player.start, play: player.play, frames: 20 });
    sameFrames(again.frames, frames.slice(0, 20), 'after Start again');
  });
  }

  it('Start puts the chip in the starting state: R0 to R12 written, R7 = #3F, R13 not', () => {
    const m = z80.createMachine({ model: '128k' });
    m.load(player.origin, player.bytes);
    m.load(player.labels.song, packed.data);
    for (let r = 0; r < 14; r++) m.ay.regs[r] = 0x55;
    const w = m.call(player.start).writes;
    expect(w.map((x) => x.reg)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(Array.from(m.ay.regs.slice(0, 13))).toEqual([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0]);
  });

  it('the program build has no game block (no jumps, no Event, Event count, Volume target, Fade speed or Volume now): 14 bytes less, the same frames', () => {
    const song = SHIPPED.find(([id]) => id === 'starter blues')[1];
    const r = F.buildMixed(song, { target: 'ZX128' });
    const prog = F.mixedPlayer(r.packed, { prog: true });
    expect(r.player.size - prog.size).toBe(14);
    for (const name of ['game_start', 'game_play', 'game_stop', 'event', 'event_count', 'volume_target', 'fade_speed', 'volume_now']) {
      expect(prog.labels[name]).toBe(undefined);
      expect(r.player.labels[name] === undefined).toBe(false);
    }
    expect(prog.labels.finished).toBe(prog.labels.song - 1);
    expect([r.player.labels.game_start, r.player.labels.finished, r.player.labels.event, r.player.labels.volume_now]).toEqual([32768, 32777, 32778, 32782]);
    const want = threePasses(r.frames, r.loopFrame);
    const { run } = runZ80(r.packed, prog, '128k', want.length);
    sameFrames(run.frames, want, 'the program build');
    const mine = F.playMixed(r.packed, want.length, { prog: true });
    for (let i = 0; i < want.length; i++) expect(mine.times[i]).toBe(run.calls[i].tstates);
    // The Quick program build: no game block either, the same frames, its own exact T.
    const qprog = F.mixedPlayer(r.packed, { prog: true, quick: true });
    expect(F.mixedPlayer(r.packed, { quick: true }).size - qprog.size).toBe(14);
    for (const name of ['game_start', 'game_play', 'game_stop', 'event', 'event_count', 'volume_target', 'fade_speed', 'volume_now']) expect(qprog.labels[name]).toBe(undefined);
    expect(qprog.labels.finished).toBe(qprog.labels.song - 1);
    const q = runZ80(r.packed, qprog, '128k', want.length).run;
    sameFrames(q.frames, want, 'the Quick program build');
    const qm = F.playMixed(r.packed, want.length, { prog: true, quick: true });
    for (let i = 0; i < want.length; i++) expect(qm.times[i]).toBe(q.calls[i].tstates);
  });

  it('Play keeps the alternate registers, IX, IY and the interrupt state, never writes port #7FFD, and uses at most 8 bytes of stack (Small) and 4 (Quick)', () => {
    const ending = F.mixedPlayer(packed, { quick: true });
    const endingBytes = new Uint8Array(ending.size + packed.data.length);
    endingBytes.set(ending.bytes);
    endingBytes.set(packed.data, ending.size);
    const cases = [];
    for (const id of ['starter drumAndBass', 'demo']) {
      const song = SHIPPED.find(([x]) => x === id)[1];
      cases.push([F.buildMixed(song, { target: 'ZX128' }), 8], [F.buildMixed(song, { target: 'ZX128', quick: true }), 4]);
    }
    // A song that ends, played past its End (the end's own path) by Quick.
    cases.push([{ player: ending, bytes: endingBytes, frames: frames.concat(frames.slice(0, 2)) }, 4]);
    for (const [r, most] of cases) {
      const m = z80.createMachine({ model: '128k' });
      m.load(r.player.origin, r.bytes);
      m.call(r.player.start);
      const keep = ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'i', 'iff1', 'iff2', 'imode'];
      let deepest = 0;
      for (let i = 0; i < r.frames.length; i++) {
        for (let a = 0x5f00 - 40; a < 0x5f00; a++) m.poke(a, 0xa5);
        m.setRegisters({ a_prime: 1, b_prime: 2, c_prime: 3, d_prime: 4, e_prime: 5, h_prime: 6, l_prime: 7, ix: 0x1234, iy: 0x5c3a, iff1: i & 1, iff2: i & 1, imode: 1 });
        const before = m.state();
        m.call(r.player.play);
        const after = m.state();
        for (const k of keep) if (after[k] !== before[k]) throw new Error(`Play call ${i} changed ${k}`);
        let low = 0x5f00;
        for (let a = 0x5f00 - 40; a < 0x5f00 - 2; a++) if (m.peek(a) !== 0xa5) { low = a; break; }
        deepest = Math.max(deepest, 0x5f00 - Math.min(low, 0x5f00 - 2));
      }
      expect(m.pagings).toEqual([]);
      expect(deepest).toBeLessThan(most + 1);
    }
  });
});

describe('the packer (tests 4, 5, 7, 8)', () => {
  const frames = randomFrames(900, 5);
  const put = (f, o) => {
    const x = new Uint8Array(14);
    x[7] = o.r7 === undefined ? 0x3e : o.r7;
    if (o.p !== undefined) { x[0] = o.p & 0xff; x[1] = o.p >> 8; }
    x[8] = o.v || 0;
    x[13] = NO_WRITE;
    f.push(x);
  };
  const packBoth = (f, o) => {
    const packed = F.packMixed(f, o);
    const want = o.loops === false ? f : threePasses(f, o.loopFrame || 0);
    sameFrames(F.playMixed(packed, want.length).frames, want, 'the app\'s own player');
    sameFrames(playBoth(packed, want.length).frames, want, 'the Z80');
    checkForms(packed, 'hand frames');
    return packed;
  };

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
    const put2 = (a, b) => { const x = new Uint8Array(14); x[8] = a; x[9] = b; x[7] = 0x3f; x[13] = NO_WRITE; f.push(x); };
    for (let i = 1; i <= 12; i++) put2(i, 0);
    for (let i = 1; i <= 12; i++) put2(12, i);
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
    const f = [];
    for (let k = 0; k < 4; k++) { put(f, { p: 10, v: 1 }); put(f, { p: 10, v: 2 }); put(f, { p: 10, v: 3 }); put(f, { p: 20, v: 1 }); put(f, { p: 20, v: 2 }); put(f, { p: 20, v: 3 }); }
    const packed = packBoth(f, { loopFrame: 6 });
    // The loop item is stored at the loop offset, never replayed, and is a frame item.
    const loopAt = packed.streams[0].loop;
    expect(packed.data[loopAt] >= 0x40 && packed.data[loopAt] < 0x7e).toBe(true);
  });

  it('a run at a pitch that would move a note off the table is not written', () => {
    const periods = [];
    for (let n = 0; n < 24; n++) periods.push(Math.round(2000 / Math.pow(2, n / 12)));
    const f = [];
    const tone = (n) => put(f, { p: periods[n], v: 12 });
    [10, 14, 17, 22, 12, 16, 19].forEach(tone);
    put(f, { p: 500, v: 12 });
    [10, 14, 17, 22, 12, 16, 19, 21].forEach(tone);
    const packed = packBoth(f, { loopFrame: 0, notes: { periods } });
    expect(packed.notes).toBe(true);
    expect(packed.pitchCalls).toBeGreaterThan(0);
    expect(packed.highest).toBeLessThan(24);
  });

  it('form 6: a run holding form 6 before its first note form is refused after another note; it is replayed after the same note', () => {
    const periods = [];
    for (let n = 0; n < 48; n++) periods.push(Math.round(3000 / Math.pow(2, n / 12)));
    const vib = [2, 4, 6, 8, 6, 4, 2, 0, -2, -4];
    const run = (n, base) => { put(f, { p: periods[n], v: 10 }); vib.forEach((o) => put(f, { p: periods[base] + o, v: 10 })); };
    var f = [];
    run(20, 20);              // note 20, its vibrato
    run(26, 20);              // note 26, then note 20's periods: form 6 from 26 would give other periods
    run(20, 20);              // note 20 again: the vibrato run replays
    const packed = packBoth(f, { loopFrame: 0, notes: { periods } });
    expect(packed.form6).toBe(true);
    expect(packed.calls).toBeGreaterThan(0);
    // Without form 6 the same frames, and form 6 makes it smaller.
    const none = packBoth(f, { loopFrame: 0, notes: { periods }, form6: false });
    expect(none.form6).toBe(false);
    expect(packed.data.length).toBeLessThan(none.data.length);
  });

  it('form 6 is never the first tone after the loop item or before the first note form, nor where its offset would leave -128 to 127', () => {
    const periods = [];
    for (let n = 0; n < 48; n++) periods.push(Math.round(3000 / Math.pow(2, n / 12)));
    const f = [];
    put(f, { p: periods[30] + 1, v: 9 });        // before any note form: note 30 and an offset
    put(f, { p: periods[20], v: 9 });            // note 20
    put(f, { p: periods[20] + 3, v: 9 });        // form 6 (+3)
    put(f, { p: periods[20] + 200, v: 9 });      // +200 from the base: never form 6 (note 17 and an offset)
    put(f, { p: periods[17] + 30, v: 9 });       // form 6 (+30)
    put(f, { p: periods[17] + 31, v: 9 });       // the loop frame: form 6 could give it, the loop item never takes it
    put(f, { p: periods[17] + 33, v: 9 });       // after the loop item's note form: form 6
    put(f, { p: periods[21], v: 9 });            // note 21
    put(f, { p: periods[21] + 1, v: 9 });
    const packed = packBoth(f, { loopFrame: 5, notes: { periods } });
    const items = playedItems(packed, packed.streams[0].start, true, 100);
    expect(items.map((x) => x.form)).toEqual([5, 4, 6, 5, 6, 5, 6, 4, 6, undefined]);
  });

  it('the volume item: only where the volume alone changes, no buzz bit, never the loop item; a call replaying one where the mixer changes is refused', () => {
    const f = [];
    put(f, { p: 100, v: 1 });
    put(f, { p: 100, v: 2 });                    // volume item
    put(f, { p: 100, v: 3, r7: 0x36 });          // the mixer changes: a frame item
    put(f, { p: 100, v: 16 });                   // the buzz bit (and the mixer back): a frame item
    put(f, { p: 100, v: 5 });                    // the loop frame: a frame item
    put(f, { p: 100, v: 6 });                    // volume item
    put(f, { p: 101, v: 7 });                    // the tone changes: a frame item
    for (let k = 0; k < 3; k++) { put(f, { p: 101, v: 1 }); put(f, { p: 101, v: 2 }); put(f, { p: 101, v: 3 }); put(f, { p: 101, v: 4 }); }
    put(f, { p: 101, v: 1, r7: 0x36 }); put(f, { p: 101, v: 2, r7: 0x36 }); put(f, { p: 101, v: 3, r7: 0x36 }); put(f, { p: 101, v: 4, r7: 0x36 });
    const packed = packBoth(f, { loopFrame: 4 });
    expect(packed.volItem).toBe(true);
    const items = playedItems(packed, packed.streams[0].start, true, 7);
    expect(items.map((x) => (x.volItem !== undefined ? 'v' : 'f'))).toEqual(['f', 'v', 'f', 'f', 'f', 'v', 'f']);
  });

  it('the 12-value table gives every entry used exactly, and a table the rule cannot give is stored in full and never retuned (5.3)', () => {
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
    for (let n = packed.lowest; n <= packed.highest; n++) expect(packed.data[packed.head + 1 + 2 * (n - packed.lowest)] | (packed.data[packed.head + 2 + 2 * (n - packed.lowest)] << 8)).toBe(odd.periods[n]);
    sameFrames(playBoth(packed, f.length * 3).frames, threePasses(f, 0), 'the stored table');
  });

  it('the player placed at three addresses, its working memory at three, plays the same frames, Small and Quick (test 14)', () => {
    const song = SHIPPED.find(([id]) => id === 'starter blues')[1];
    const r = F.buildMixed(song, { target: 'PENTAGON' });
    const want = threePasses(r.frames, r.loopFrame);
    for (const quick of [false, true]) {
      const mine = F.playMixed(r.packed, want.length, { quick });
      for (const [origin, work] of [[24576, 0xc000], [33333, 0xe0e7], [40001, 0x6501]]) {
        const player = F.mixedPlayer(r.packed, { origin, work, quick });
        const { run } = runZ80(r.packed, player, 'pentagon', want.length);
        sameFrames(run.frames, want, `at ${origin}, working memory at ${work}${quick ? ', Quick' : ''}`);
        for (let i = 0; i < want.length; i++) expect(run.calls[i].tstates).toBe(mine.times[i]);
      }
    }
  });

  it('the player holds no text, and its source is 0BSD and is built by the app\'s own assembler as sjasmplus builds it', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/players/mixed.asm'), 'utf8');
    expect(src).toMatch(/^; SPDX-License-Identifier: 0BSD/);
    const r = F.buildMixed(SHIPPED[0][1], { target: 'ZX128' });
    const text = Buffer.from(r.bytes).toString('latin1');
    for (const word of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', '(c)', 'Spectrum', 'player']) expect(text).not.toContain(word);
    if (!z80.haveAssembler('the mixed player against sjasmplus')) return;
    for (const d of [{ DEPTHA: 3, DEPTHB: 0, DEPTHC: 1, DEPTHS: 2 }, { DEPTHA: 5, DEPTHB: 5, DEPTHC: 5, DEPTHS: 5, LOOPS: true, NOTES: true, VOLITEM: true },
      { DEPTHA: 8, DEPTHB: 7, DEPTHC: 0, DEPTHS: 8, LOOPS: true, NOTES: true, TABLE12: true, FORM6: true, ORIGIN: 30001, WORK: 0xe123 }, { PROG: true, NOTES: true, FORM6: true },
      { QUICK: true, DEPTHA: 3, DEPTHB: 0, DEPTHC: 1, DEPTHS: 2 }, { QUICK: true, DEPTHA: 8, DEPTHB: 7, DEPTHC: 0, DEPTHS: 8, LOOPS: true, NOTES: true, TABLE12: true, FORM6: true, VOLITEM: true, ORIGIN: 30001, WORK: 0xe123 },
      { QUICK: true, PROG: true, LOOPS: true, NOTES: true, VOLITEM: true }]) {
      const head = Object.keys(d).map((k) => '        define  ' + k + (d[k] === true ? '' : ' ' + d[k]) + '\n').join('');
      const want = z80.assemble(head + src, { includeDir: path.join(ROOT, 'src/players') }).bytes;
      const got = F.z80asm.assemble(App.players.sources.mixed, { defines: d }).bytes;
      expect(Buffer.compare(Buffer.from(want), Buffer.from(got))).toBe(0);
    }
  });
});
