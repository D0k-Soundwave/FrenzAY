// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's banked songs and "Needs a 128K" (EXP-017;
// docs/specs/mixed-player-spec.md sections 9 and 10, section 15 tests 9
// and 17): segments of up to one bank read at #C000, Next segment in
// sub-stream A, the loop in its own segment, the bank table, the program
// build paging segment 0 in and putting back the bank it found, and the
// .tap's check for 128K paging before any bank block loads, run in the
// test-only Spectrum (its 48K model, and IF, THEN and PRINT). Test 9: a
// song in three segments and more, every frame against the engine's (and
// the app's own player, test 3), the right bank at each cut and the record
// at #5B5C, every sub-stream's position after a switch, no call crossing a
// cut, no form 6 in a segment before its sub-stream's first note form, the
// loop in a segment before the last; test 6 on every frame; test 2's write
// order. Test 17: a banked .tap on a 48K and on a 128K with its paging
// locked prints the line and loads no bank block; on the 128K and the
// Pentagon it plays and returns BC = 0, printing nothing; a song that fits
// holds no check. The zero-cost rule (design 3.1): a build without banks is
// what it was. REQ: EXP-017, EXP-008, EXP-004, ENG-010.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { randomFrames, rng } = require('../helpers/frames.js');
const { threePasses, loopRule, checkWrites, fromFirstPlay, sameFrames, checkForms } = require('../helpers/mixed-songs.js');
const { longSong } = require('../helpers/long-song.js');

G.shippedSongs();
const App = global.App;
load('src/formats/mixed.js');
const F = App.formats;

const START_REGS = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0];
const BANK_AT = 0xc000;


// Frames that change every register, with a run of them played again
// every so often (so calls are written).
function repeating(n, seed) {
  const r = randomFrames(n, seed);
  const out = [];
  for (let i = 0; out.length < n; i += 200) out.push(...r.slice(i, i + 200), ...r.slice(i, i + 20));
  return out.slice(0, n);
}

// The same frames with each channel's tone on notes of the song's table:
// a new note every fourth frame (a note form), the three frames between
// it within 10 of it (form 6 from the running base, 5.1 point 6).
function noteFrames(frames, notes) {
  const next = rng(10);
  const base = [0, 0, 0];
  return frames.map((f0, i) => {
    const f = Uint8Array.from(f0);
    for (let c = 0; c < 3; c++) {
      let p;
      if (i % 4 === c) { base[c] = notes.periods[20 + Math.floor(next() * 60)]; p = base[c]; } else p = Math.max(1, base[c] + Math.floor(next() * 21) - 10);
      f[2 * c] = p & 0xff;
      f[2 * c + 1] = p >> 8;
    }
    return f;
  });
}

// The banked player and its song in a machine: the description and the
// main part after the player, each segment in its bank; Start, then
// segment 0 paged in as the program does (the one player reads the bank
// table's place in Start, EXP-044), then `count` Play calls with
// interrupts on (9.7: the program calls Play after EI and HALT). The
// record at #5B5C starts at `record` (128 BASIC: the 48K ROM paged in).
function runBanked(packed, player, model, count, record) {
  const m = z80.createMachine({ model });
  m.load(player.origin, player.bytes);
  m.load(player.songAt, player.song);
  packed.segments.forEach((s, i) => m.loadBank(packed.banks[i], 0, s));
  m.poke(0x5b5c, record);
  m.setPaging(record);
  const ints = { iff1: 1, iff2: 1 };
  m.call(player.start, { registers: ints });
  m.call(player.labels.page, { registers: Object.assign({ a: 0 }, ints) });
  const frames = [];
  const calls = [];
  const pagings = [];
  const records = [];
  const positions = [];
  const L = player.labels;
  for (let i = 0; i < count; i++) {
    m.pagings = [];
    const c = m.call(player.play, { registers: ints });
    calls.push(c);
    pagings.push(m.pagings.slice());
    records.push(m.peek(0x5b5c));
    positions.push([L.PS0, L.PS1, L.PS2, L.PS3].map((ps) => m.peekWord(m.peekWord(ps) + 1)));
    const f = new Uint8Array(14);
    for (let q = 0; q < 13; q++) f[q] = m.ay.regs[q];
    f[13] = 0xff;
    for (const w of c.writes) if (w.reg === 13) f[13] = w.value;
    frames.push(f);
  }
  return { m, frames, calls, pagings, records, positions };
}

// Every call of every segment points inside its own segment, at the
// first byte of an item, and its run (count items, calls inside it
// counted as one) holds no End and no Next segment (9.4, 4.4 point 6).
function callsInside(packed) {
  const sizeAt = (seg, at) => {
    const c = seg[at];
    if (c < 0x40) return 1;
    if (c === 0x7e || c === 0x7f) return 1;
    if (c >= 0x80) return 1 + ((c & 31) ? 0 : 1) + ((c & 0x20) ? 1 : 0) + ((c & 0x40) ? 1 : 2);
    return null;
  };
  let calls = 0;
  packed.segments.forEach((seg, s) => {
    const streams = packed.segmentStreams[s];
    const starts = new Set();
    // Walk each sub-stream's items in memory order; frame items by their bits.
    const items = [];
    streams.forEach((st, k) => {
      let at = st.start;
      const end = st.start + st.bytes;
      while (at < end) {
        starts.add(at);
        let n = sizeAt(seg, at);
        const c = seg[at];
        if (n === null) {
          if (k < 3) {
            const form = ((c >> 1) & 3) | ((c >> 3) & 4);
            n = 1 + [0, 1, 1, 2, 1, 2, 1, 0][form] + ((c & 0x10) ? 1 : 0);
          } else n = 1 + [6, 11, 12, 13].filter((_, b) => c & (1 << b)).length + ((c & 16) ? 1 : 0);
        }
        items.push({ at, n, c, k });
        at += n;
      }
      if (at !== end) throw new Error(`segment ${s} sub-stream ${k}: items run past its end`);
    });
    for (const it of items) {
      if (it.c < 0x80) continue;
      calls++;
      let p = it.at + 1;
      let count = it.c & 31;
      if (!count) count = seg[p++];
      if (it.c & 0x20) p++;
      const run = it.c & 0x40 ? it.at - seg[p] : seg[p] | (seg[p + 1] << 8);
      if (run < 0 || run >= seg.length || !starts.has(run)) throw new Error(`segment ${s}: a call at ${it.at} points outside its segment (${run})`);
      let q = run;
      for (let j = 0; j < count; j++) {
        const b = items.find((x) => x.at === q);
        if (!b || b.c === 0x7e || b.c === 0x7f) throw new Error(`segment ${s}: a call at ${it.at} replays past its segment's items`);
        q += b.n;
      }
    }
  });
  return calls;
}

describe('banked songs (section 9, test 9)', () => {
  const frames = repeating(3600, 9);
  const loopFrame = 700;
  // Three segments and more, the loop in the first: random frames that
  // change every register, with repeats.
  const packed = F.packMixed(frames, { loopFrame, loops: true, banked: true });
  const player = F.mixedPlayer(packed, { prog: true, origin: 0x6000, work: 0xbd00 });
  const want = threePasses(frames, loopFrame);

  it('cuts the song into segments of at most one bank, each in the next bank of 0, 1, 3, 4, 6, the loop in a segment before the last', () => {
    expect(packed.banked).toBe(true);
    expect(packed.segments.length).toBeGreaterThan(2);
    expect(packed.banks).toEqual([0, 1, 3, 4, 6].slice(0, packed.segments.length));
    packed.segments.forEach((s) => expect(s.length).toBeLessThan(16385));
    expect(packed.loopSegment).toBe(0);
    expect(packed.loopSegment).toBeLessThan(packed.segments.length - 1);
    // The bank table after the header: the loop segment, then each segment's bank.
    expect(Array.from(packed.data.subarray(16, 17 + packed.segments.length))).toEqual([packed.loopSegment].concat(packed.banks));
    // A ends each segment with Next segment, the last with End; B, C and shared store none (9.5, 9.6).
    packed.segments.forEach((s, i) => {
      const a = packed.segmentStreams[i][0];
      expect(s[a.start + a.bytes - 1]).toBe(i < packed.segments.length - 1 ? F.MIXED.NEXT : F.MIXED.END);
    });
    // From segment 1 on, its own four starts in its first 8 bytes (9.2).
    packed.segments.forEach((s, i) => {
      if (!i) return;
      packed.segmentStreams[i].forEach((g, k) => expect(s[2 * k] | (s[2 * k + 1] << 8)).toBe(g.start));
    });
    expect(callsInside(packed)).toBeGreaterThan(0);
  });

  it('plays every frame, the loop three times, the app\'s own player and the Z80 alike, every T-state as the model says', () => {
    const mine = F.playMixed(packed, want.length, { songAt: player.songAt });
    sameFrames(mine.frames, want, 'the app\'s own player');
    expect(mine.early).toBe(0);
    const z = runBanked(packed, player, '128k', want.length, 0x10);
    sameFrames(z.frames, want, 'the Z80');
    for (let i = 0; i < want.length; i++) {
      if (z.calls[i].tstates !== mine.times[i]) throw new Error(`Play call ${i} took ${z.calls[i].tstates} T, the model says ${mine.times[i]}`);
      if (JSON.stringify(z.calls[i].writes) !== JSON.stringify(mine.writes[i])) throw new Error(`Play call ${i}'s writes differ from the app's own player`);
    }
    checkWrites(mine.writes, loopRule(frames, loopFrame, START_REGS, true), START_REGS, 'banked');
  });

  it('pages the right bank at each cut and at the loop, the record at #5B5C with it and its other bits kept; every position right after each switch', () => {
    const mine = F.playMixed(packed, want.length, { songAt: player.songAt, trace: true });
    for (const record of [0x10, 0x18]) {
      const z = runBanked(packed, player, '128k', want.length, record);
      // The Play calls that read a Next segment or the loop's End, and what they page.
      const cutCalls = new Set(packed.cuts);
      const arrivals = [frames.length, frames.length + frames.length - loopFrame];
      let switches = 0;
      for (let i = 0; i < want.length; i++) {
        const pg = z.pagings[i];
        const from = arrivals.filter((a) => a <= i).pop();
        const isCut = cutCalls.has(from === undefined ? i : i - from + loopFrame);
        const isLoop = arrivals.includes(i);
        if (!isCut && !isLoop) { if (pg.length) throw new Error(`Play call ${i} paged without a cut`); continue; }
        expect(pg.length, `call ${i}`).toBe(1);
        expect(pg[0], `call ${i}`).toBe((record & 0xf8) | packed.banks[mine.segs[i]]);
        expect(z.records[i]).toBe(pg[0]);
        switches++;
        // every sub-stream's position after the call, as the app's own player has it
        for (let k = 0; k < 4; k++) expect(z.positions[i][k], `call ${i} sub-stream ${k}`).toBe(BANK_AT + mine.at[i][k]);
      }
      expect(switches).toBe(3 * packed.cuts.length - 2 * packed.cuts.filter((c) => c <= loopFrame).length + 2);
    }
  });

  it('with the note part and form 6: some form 6 in the segments, none in a sub-stream before its first note form after a cut or the loop (walked segment by segment, not counted by the packer), every frame, every T-state, the write order', () => {
    const notes = F.fullNoteTable(F.songOnMachine(App.core.createSong({}), 'ZX128'));
    const nf = noteFrames(frames, notes);
    const pn = F.packMixed(nf, { loopFrame, loops: true, notes, table12: true, form6: true, banked: true });
    expect(pn.notes).toBe(true);
    expect(pn.segments.length).toBeGreaterThan(2);
    expect(pn.form6s).toBeGreaterThan(0);
    // Each segment walked on its own from its four starts (a cut, 9.4), and
    // the loop segment from its loop offsets too; the kept codes with it (T4).
    let walked = 0;
    const per = pn.segments.map((seg, i) => checkForms(seg, pn.segmentStreams[i], i === pn.loopSegment, `segment ${i}`));
    per.forEach((n) => { walked += n; });
    expect(walked).toBeGreaterThan(0);
    expect(per.filter((n) => n > 0).length).toBeGreaterThan(1);
    const pl = F.mixedPlayer(pn, { prog: true, origin: 0x6000, work: 0xbd00 });
    const wantN = threePasses(nf, loopFrame);
    const mine = F.playMixed(pn, wantN.length, { songAt: pl.songAt });
    expect(mine.early).toBe(0);
    sameFrames(mine.frames, wantN, 'note part, the app\'s own player');
    const z = runBanked(pn, pl, '128k', wantN.length, 0x10);
    sameFrames(z.frames, wantN, 'note part, the Z80');
    for (let i = 0; i < wantN.length; i++) {
      if (z.calls[i].tstates !== mine.times[i]) throw new Error(`note part: Play call ${i} took ${z.calls[i].tstates} T, the model says ${mine.times[i]}`);
      if (JSON.stringify(z.calls[i].writes) !== JSON.stringify(mine.writes[i])) throw new Error(`note part: Play call ${i}'s writes differ from the app's own player`);
    }
    checkWrites(mine.writes, loopRule(nf, loopFrame, START_REGS, true), START_REGS, 'banked, note part');
  });

  it('a song that ends: plays every frame, then R8, R9, R10 = 0 and R7 last, the chip silent after; Play keeps IX, IY and the alternate registers, interrupts on after each bank change, within the stated stack', () => {
    const p2 = F.packMixed(frames, { loops: false, banked: true });
    expect(p2.segments.length).toBeGreaterThan(2);
    const pl2 = F.mixedPlayer(p2, { prog: true, origin: 0x6000, work: 0xbd00 });
    const n = frames.length + 5;
    const mine = F.playMixed(p2, n, { songAt: pl2.songAt });
    const z = runBanked(p2, pl2, 'pentagon', n, 0x10);
    sameFrames(z.frames.slice(0, frames.length), frames, 'a song that ends, the Z80');
    sameFrames(mine.frames.slice(0, frames.length), frames, 'a song that ends, the app\'s own player');
    for (let i = 0; i < n; i++) if (z.calls[i].tstates !== mine.times[i]) throw new Error(`Play call ${i} took ${z.calls[i].tstates} T, the model says ${mine.times[i]}`);
    // every call writes all 14 pairs (EXP-044): from the End on, R8 to R10 at 0 and R7 #3F last
    for (let i = frames.length; i < n; i++) {
      const w = z.calls[i].writes;
      expect(w.map((x) => x.reg)).toEqual([0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 12, 7]);
      expect([w[2].value, w[5].value, w[8].value, w[13].value]).toEqual([0, 0, 0, 0x3f]);
    }
    // Test 15 for this build: the processor state kept across every Play call, bank changes included.
    const m = z80.createMachine({ model: '128k' });
    m.load(pl2.origin, pl2.bytes);
    m.load(pl2.songAt, pl2.song);
    p2.segments.forEach((sg, i) => m.loadBank(p2.banks[i], 0, sg));
    m.poke(0x5b5c, 0x10);
    m.call(pl2.start, { registers: { iff1: 1, iff2: 1 } });
    m.call(pl2.labels.page, { registers: { a: 0, iff1: 1, iff2: 1 } });
    const keep = ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'i', 'iff1', 'iff2', 'imode'];
    let deepest = 0;
    let switched = 0;
    for (let i = 0; i < frames.length + 2; i++) {
      for (let a = 0x5f00 - 40; a < 0x5f00; a++) m.poke(a, 0xa5);
      m.setRegisters({ a_prime: 1, b_prime: 2, c_prime: 3, d_prime: 4, e_prime: 5, h_prime: 6, l_prime: 7, ix: 0x1234, iy: 0x5c3a, iff1: 1, iff2: 1, imode: 1 });
      const before = m.state();
      m.pagings = [];
      m.call(pl2.play);
      switched += m.pagings.length;
      const after = m.state();
      for (const k of keep) if (after[k] !== before[k]) throw new Error(`Play call ${i} changed ${k}`);
      let low = 0x5f00;
      for (let a = 0x5f00 - 40; a < 0x5f00 - 2; a++) if (m.peek(a) !== 0xa5) { low = a; break; }
      deepest = Math.max(deepest, 0x5f00 - Math.min(low, 0x5f00 - 2));
    }
    expect(switched).toBe(p2.cuts.length);
    expect(deepest).toBeLessThan(F.MIXED.STACK + 1);
  });
});

describe('banked songs: the builds that hold none are refused with a reason (9.1, 13)', () => {
  it('a banked song with the song apart is refused, not thrown (the Quick build is gone, EXP-044)', () => {
    const song = longSong(App.core, 21, 2);
    for (const [o, reason] of [[{ songAt: 50000 }, 'banked-apart']]) {
      const r = F.buildMixed(song, Object.assign({ target: 'ZX128', prog: true, banked: true }, o));
      expect(r.ok, reason).toBe(false);
      expect(r.id).toBe('export.form-cannot');
      expect(r.values).toEqual({ form: 'mixed', nearest: 'mixed', reason, detail: {} });
    }
    // The same song banked with the song after the player.
    expect(F.buildMixed(song, { target: 'ZX128', prog: true, banked: true }).ok).toBe(true);
  });
});

describe('banked songs through the .tap, and "Needs a 128K" (9.9, tests 9 and 17)', () => {
  load('src/identity.js');
  load('src/formats/tape.js');
  const core = App.core;
  // A song too long for main memory in the mixed form: random notes on every row.
  const song = longSong(core, 21, 60);
  const cut = (s, machine) => core.loopCut(App.ui.exportModel.songFor(s, machine));
  const looped = (() => { const s = JSON.parse(JSON.stringify(song)); s.loopPosition = 3; return s; })();
  const made = {};
  const tapOf = (s, machine, key) => {
    if (!made[key]) made[key] = F.exportTap(cut(s, machine), { target: machine, name: 'x', form: 'mixed' });
    return made[key];
  };

  it('a song too long for main memory is banked: the bank loader with the check below the player, the starting line IF USR ... THEN PRINT "Needs a 128K"', () => {
    const r = tapOf(song, 'ZX128', 'once128');
    expect(r.ok, r.error).toBe(true);
    const sp = r.spectrum;
    expect(sp.needs128).toBe(true);
    expect(sp.banks.length).toBeGreaterThan(1);
    expect(sp.mixed.packed.banked).toBe(true);
    const run = z80.runTap(r.bytes, { model: '128k', frames: 3 });
    const usr = run.statements.find((x) => x.op === 'USR');
    expect(usr.print).toBe('Needs a 128K');
    // Test 18: the line the one text; no licence text, product name or
    // watermark in the file, the bank blocks or the loader.
    const text = Buffer.from(r.bytes).toString('latin1');
    expect(text.split('Needs a 128K').length).toBe(2);
    for (const w of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', App.identity.name]) expect(text, w).not.toContain(w);
    console.log(`NOTE: banked mixed .tap: ${sp.banks.length} segments (${sp.banks.map((b) => b.bytes.length).join(', ')} bytes), main data ${sp.mixed.packed.data.length}, player ${sp.playerBuild.size}, memory ${sp.memory.mixed}, .tap ${r.bytes.length}`);
  });

  for (const [machine, model] of [['ZX128', '128k'], ['PENTAGON', 'pentagon']]) {
    for (const [what, s, key] of [['a song that ends', song, 'once'], ['a looping song', looped, 'loop']]) {
      it(`${what} on the ${model === '128k' ? '128K' : 'Pentagon'}: every frame through the tape and across the banks, back to BASIC with BC = 0 and nothing printed, the bank put back`, () => {
        const r = tapOf(s, machine, key + machine);
        expect(r.ok, r.error).toBe(true);
        const sp = r.spectrum;
        const loops = sp.mixed.packed.loops;
        const want = loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
        const extra = 60;
        const run = z80.runTap(r.bytes, { model, frames: want.length + extra, keyAt: want.length + extra - 10, startBank: 0x10, lowestStack: true });
        const got = fromFirstPlay(run);
        sameFrames(got.frames, want, `${what} ${machine}`);
        expect(run.returned).toBe(true);
        expect(run.value).toBe(0);
        expect(run.printed).toEqual([]);
        // the stack within what the .tap's CLEAR check leaves (the song bar's, the larger)
        expect(run.clear - run.lowest).toBeLessThan(Math.max(F.TAP_STACKS.player, F.TAP_STACKS.bar) + 1);
        // every bank block loaded with its bank paged in, in order
        expect(run.loads.filter((l) => l.bank !== null).map((l) => l.bank)).toEqual(sp.banks.map((b) => b.bank));
        // the starting bank put back, the record with it (9.7)
        expect(run.machine.port7ffd).toBe(0x10);
        expect(run.machine.peek(0x5b5c)).toBe(0x10);
        // 128 BASIC's RAM disk: bank 1 holds the song's segment 1, its first byte as loaded (the mark put back)
        expect(run.machine.bank(1)[0]).toBe(sp.banks[1].bytes[0]);
      });
    }
  }

  it('a key pressed in the middle: back to BASIC with BC = 0, nothing printed, the starting bank put back', () => {
    const r = tapOf(song, 'ZX128', 'once128');
    const run = z80.runTap(r.bytes, { model: '128k', frames: 900, keyAt: 600, startBank: 0x10 });
    expect(run.returned).toBe(true);
    expect(run.value).toBe(0);
    expect(run.printed).toEqual([]);
    expect(run.machine.port7ffd).toBe(0x10);
  });

  for (const [what, opts] of [['a 48K (port #7FFD reaches nothing)', { model: '48k' }], ['a 128K with its paging locked', { model: '128k', locked: true, startBank: 0x30 }]]) {
    it(`on ${what}: prints "Needs a 128K", loads no bank block, never calls Start, returns to BASIC with BC not 0`, () => {
      const r = tapOf(song, 'ZX128', 'once128');
      const start = r.spectrum.entries.start;
      const run = z80.runTap(r.bytes, Object.assign({ frames: 50, countAt: start }, opts));
      expect(run.returned).toBe(true);
      expect(run.value).not.toBe(0);
      expect(run.printed).toEqual(['Needs a 128K']);
      expect(run.loads.filter((l) => l.bank !== null).length).toBe(0);
      expect(run.count).toBe(0);
      expect(run.frameWrites.flat().length + run.machine.writes.length).toBe(0);
    });
  }

  it('a bank block that does not load: back to BASIC with BC = 0, nothing printed', () => {
    const r = tapOf(song, 'ZX128', 'once128');
    // the last block's flag made wrong (its checksum kept right)
    const b = Uint8Array.from(r.bytes);
    let at = 0;
    let last = 0;
    while (at < b.length) { last = at; at += 2 + (b[at] | (b[at + 1] << 8)); }
    b[last + 2] ^= 0x01;
    b[at - 1] ^= 0x01;
    const run = z80.runTap(b, { model: '128k', frames: 50 });
    expect(run.returned).toBe(true);
    expect(run.value).toBe(0);
    expect(run.printed).toEqual([]);
    expect(run.machine.port7ffd).toBe(0x10);
  });

  it('a song that fits in main memory holds no check: RANDOMIZE USR, no "Needs a 128K" in the tape', () => {
    const small = longSong(core, 21, 2);
    const r = F.exportTap(cut(small, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed' });
    expect(r.ok).toBe(true);
    expect(r.spectrum.banks.length).toBe(0);
    expect(r.spectrum.needs128).toBe(false);
    expect(Buffer.from(r.bytes).toString('latin1').includes('Needs a 128K')).toBe(false);
    const run = z80.runTap(r.bytes, { model: '128k', frames: 3 });
    expect(run.statements.find((x) => x.op === 'USR').print).toBe(undefined);
  });
});

describe('the zero-cost rule (design 3.1): no build without banks changes', () => {
  it('every song of test 1 on both machines: the mixed .tap and the game build hash as recorded, the memory the same, no banks', () => {
    load('src/identity.js');
    load('src/formats/tape.js');
    const fs = require('node:fs');
    const path = require('node:path');
    const crypto = require('node:crypto');
    const { songs } = require('../helpers/mixed-songs.js');
    // Made by the same steps as below; taken again on 30 December 2026 when
    // the one complete player (EXP-044) replaced the per-song players and the
    // tape's stack room with the song bar went from 18 to 20 bytes (every
    // file and memory figure moved with the player's bytes); taken again the
    // same day when Start gained a set's song number and the description the
    // offset to a shared effect bank (spec 6.1, 11): the player 23 bytes
    // longer, every memory figure 23 more; taken again the same day when
    // the bank change kept the interrupt state as found (spec 9.7): the
    // player 11 bytes longer, every memory figure 11 more; taken again on
    // 31 December 2026 when Effect set Effect now and Effect channel at the
    // call (spec 12.3 point 2): the player 32 bytes longer, every memory
    // figure 32 more; taken again on 1 January 2027 when the tape carried its
    // loading screen packed (EXP-015): every tape hash moved, no game build or
    // memory figure.
    const before = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'mixed', 'bank-exports-before.json'), 'utf8'));
    const sha = (b) => crypto.createHash('sha256').update(Buffer.from(b)).digest('hex').slice(0, 16);
    let n = 0;
    for (const [id, song] of songs()) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const cut = App.core.loopCut(App.ui.exportModel.songFor(song, machine));
        const tap = F.exportTap(cut, { target: machine, name: 'x', form: 'mixed' });
        const game = F.buildMixed(song, { target: machine });
        const key = id + ' ' + machine;
        expect(before[key] === undefined, key).toBe(false);
        expect({ tap: tap.ok ? sha(tap.bytes) : 'refused', game: sha(game.bytes), memory: game.memory }, key).toEqual(before[key]);
        expect(tap.spectrum.banks.length, key).toBe(0);
        n++;
      }
    }
    expect(n).toBe(Object.keys(before).length);
  });
});
