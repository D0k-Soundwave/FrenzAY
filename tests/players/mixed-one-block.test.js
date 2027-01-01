// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's .tap in one BASIC block (EXP-017;
// docs/specs/mixed-player-spec.md 10.2, section 15 tests 16 and 17): line 1
// REM and the code (the unpacker or a plain copy, then the packed or plain
// player and song), line 2 the starting line, which finds the code through
// PROG (23,635) and USR VAL "PEEK 23635+256*PEEK 23636+5"; the code finds
// itself from BC, so the same tape plays wherever the program lands. In the
// test core extended for it (the program put at a chosen PROG with 23,635
// set, the CLEAR check counted from there, BC = the address on entry, the
// USR value read from BC, IF ... THEN PRINT, the 48K model): every song of
// test 1 on the 128K and the Pentagon, with the program at the usual start,
// 112 bytes higher (TR-DOS) and at the margin, plays the engine's frames
// and returns to BASIC with nothing after line 2; the code holds no address
// of itself; line 1 and the places it writes to never overlap; an export
// whose address fails the margin rule is the two-block .tap; a banked song
// prints "Needs a 128K" on a 48K and plays on the 128K and the Pentagon, as
// in the two-block .tap. This proves our code given the core's reading of
// BASIC, not the ROM's: the ROM's line search, the REM line and the CLEAR
// check are the hand checks on real machines (10.2 point 7). The one-block form is asked
// for by option only (oneBlock: true): no export offers it until the hand
// checks pass. REQ: EXP-017, EXP-015, EXP-008, EXP-004, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { songs, threePasses, fromFirstPlay, sameFrames } = require('../helpers/mixed-songs.js');
const { longSong } = require('../helpers/long-song.js');

G.shippedSongs();
const App = global.App;
load('src/identity.js');
load('src/formats/mixed.js');
load('src/formats/tape.js');
const F = App.formats;

const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const USUAL = 23755;
const ONE = F.TAP_ONE_BLOCK;
// Where the program lands: the usual start, TR-DOS's (112 bytes higher [C
// from P, spec 10.2 point 4]) and the far end of the margin.
const PLACES = [['the usual start', USUAL], ['TR-DOS (+112)', USUAL + 112], ['the margin (+' + ONE.margin + ')', USUAL + ONE.margin]];
// An address chosen in Pro high enough for line 1 below it.
const HIGH = 0x8000;

// A tape's loading time in seconds at the ROM's standard speed: each block's
// lead tone (8,063 pulses before a header, 3,223 before data) of 2,168 T,
// the two sync pulses (667 and 735 T), two pulses a bit (855 T each for a
// 0, 1,710 for a 1), then the .tzx writer's pause after every block, at
// the 128K's clock of 3,546,900 T a second [P: Spectrum ROM tape constants,
// as the spec cites them; C: the sum].
function tapeSeconds(bytes) {
  let t = 0;
  for (const b of z80.readTap(bytes)) {
    const all = [b.flag, ...b.data, b.data.reduce((x, y) => x ^ y, b.flag)];
    let ones = 0;
    for (const x of all) for (let k = 0; k < 8; k++) ones += (x >> k) & 1;
    t += (b.flag < 128 ? 8063 : 3223) * 2168 + 667 + 735 + (all.length * 8 - ones) * 1710 + ones * 3420;
  }
  return t / 3546900 + z80.readTap(bytes).length * F.TAPE.PAUSE_MS / 1000;
}
const cutOf = (song, machine) => App.core.loopCut(App.ui.exportModel.songFor(song, machine));


// The tape's blocks as the ROM would meet them: [{ flag, data }].
const blocksOf = (bytes) => z80.readTap(bytes);
// Line 1's code and line 2's statements, from the tape's program block.
function linesOf(prog) {
  const len1 = prog[2] | (prog[3] << 8);
  return { number1: (prog[0] << 8) | prog[1], rem: prog[4], code: prog.subarray(5, 4 + len1 - 1), enter: prog[3 + len1], line2: prog.subarray(4 + len1) };
}

// One export, its tape read and its line 1 found, and runs of it at each place.
function checkOneBlock(r, what) {
  expect(r.ok, what + ': ' + r.error).toBe(true);
  expect(r.tape.blocks, what).toBe(1);
  const blocks = blocksOf(r.bytes);
  const head = z80.readHeader(blocks[0]);
  // one program header (autostart at the run line) and the program; no CODE
  // header. The run line's number is the machine mark (FMT-043): 2 on the
  // 128K, 3 on the Pentagon.
  const line = r.spectrum.target === 'PENTAGON' ? 3 : 2;
  expect(F.machineMark(r.spectrum.target).line, what).toBe(line);
  expect([head.type, head.param1, head.length, head.param2], what).toEqual([0, line, blocks[1].data.length, blocks[1].data.length]);
  expect(blocks.slice(2).filter((b) => b.flag === 0 && b.data.length === 17).map((b) => z80.readHeader(b)).every((h) => h.type === 3 && h.param1 === 16384 && h.length === 6912), what).toBe(true);
  const L = linesOf(blocks[1].data);
  expect([L.number1, L.rem, L.enter], what).toEqual([1, 0xea, 0x0d]);
  expect(L.code.length, what).toBe(r.tape.code);
  // the run line ends the program
  expect((L.line2[0] << 8) | L.line2[1], what).toBe(line);
  expect(4 + (L.line2[2] | (L.line2[3] << 8)), what).toBe(L.line2.length);
  return { blocks, L };
}

const SONGS = songs();

describe('the unpacker in line 1 holds no address of itself (10.2 point 5)', () => {
  it('assembled at two places, each way (packed, copied, with and without the song apart), its bytes are the same', () => {
    const asm = (origin, d) => F.z80asm.assemble(App.players.sources.unpack, { defines: Object.assign({ ORIGIN: origin, FROM_BC: true, DEST: 0x8000, GO: 0x8000 }, d) }).bytes;
    for (const d of [{}, { PACKED2: 1234, DEST2: 50000 }, { COPY: 4321 }, { COPY: 4321, DEST2: 50000, COPY2: 999 }]) {
      const a = asm(USUAL + 5, d);
      expect(Array.from(asm(USUAL + 5 + 112, d)), JSON.stringify(d)).toEqual(Array.from(a));
      expect(Array.from(asm(0x7123, d)), JSON.stringify(d)).toEqual(Array.from(a));
    }
  });
  it('the copy holds no unpacking code; the packed form costs one byte against the fixed-address unpacker (add hl,bc)', () => {
    const fixed = F.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: 40000, PACKED: 39000, DEST: 24576, GO: 24576 } }).bytes.length;
    const fromBc = F.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: 40000, FROM_BC: true, DEST: 24576, GO: 24576 } }).bytes.length;
    const copy = F.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: 40000, FROM_BC: true, DEST: 24576, GO: 24576, COPY: 100 } }).bytes.length;
    expect(fromBc).toBe(fixed + 1);
    expect(copy).toBeLessThan(20);
    console.log(`NOTE: line 1's code: unpacker ${fromBc} bytes (fixed-address ${fixed}), copy ${copy}`);
  });
});

describe('test 16: every song of test 1 in one BASIC block, the program at three places (10.2)', () => {
  const sizes = [];
  for (const [id, song] of SONGS) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: the same tape plays every frame at each place and ends after line 2`, () => {
        const r = F.exportTap(cutOf(song, machine), { target: machine, name: 'x', form: 'mixed', tapAddress: HIGH, oneBlock: true });
        const { blocks, L } = checkOneBlock(r, id);
        const two = F.exportTap(cutOf(song, machine), { target: machine, name: 'x', form: 'mixed', tapAddress: HIGH });
        expect(two.tape.blocks).toBe(2);
        sizes.push({ id, machine, one: r.bytes.length, two: two.bytes.length, secs: tapeSeconds(two.bytes) - tapeSeconds(r.bytes), packed: r.tape.packed, two_packed: !!(two.packed && two.packed.main), program: r.tape.program,
          screen: !!(r.packed && r.packed.screen), two_screen: !!(two.packed && two.packed.screen) });
        // The loading screen (EXP-015): packed in line 1 where the margin rule
        // holds with it (no screen block then); else line 1 as before and the
        // screen as SCREEN$, so the tape stays one block.
        const screenBlocks = blocks.slice(2).filter((b) => b.flag === 0).length;
        expect(screenBlocks, id + ': a screen block only where line 1 does not carry the screen').toBe(r.packed && r.packed.screen ? 0 : 1);
        if (!(r.packed && r.packed.screen)) {
          const withScreen = L.code.length + F.packBytes(blocks[3].data).length;
          expect(USUAL + ONE.margin + 5 + withScreen + 60, id + ': line 1 with the screen passes the margin').toBeGreaterThan(HIGH);
        }
        const sp = r.spectrum;
        const loops = sp.mixed.packed.loops;
        const want = loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
        const extra = 30;
        for (const [where, prog] of PLACES) {
          const run = z80.runTap(r.bytes, { model: MACHINES[machine], frames: want.length + extra, prog, lowestStack: true, keyAt: want.length + extra - 10 });
          // the code entered at line 1's code, found through PROG; BC held that address
          expect(run.usr, where).toBe(prog + ONE.codeAt);
          sameFrames(fromFirstPlay(run).frames, want, `${id} ${machine} ${where}`);
          expect(run.returned, where).toBe(true);
          expect(run.endsAfterUsr, where).toBe(true);
          expect(run.printed, where).toEqual([]);
          // nothing loaded but the screen (and no CODE block)
          expect(run.loads.every((l) => l.screen), where).toBe(true);
          // line 1 lies below the CLEAR address and the stack, which lie below every place the code writes to
          expect(prog + blocks[1].data.length, where).toBeLessThan(run.clear - 50);
          expect(run.clear - run.lowest, where).toBeLessThan(Math.max(F.TAP_STACKS.player, F.TAP_STACKS.bar) + 1);
        }
        // the places written to: the player and its song, from its address up
        expect(r.spectrum.origin).toBe(HIGH);
        expect(USUAL + ONE.margin + 5 + L.code.length).toBeLessThan(HIGH);
      });
    }
  }
  it('figures: the one-block .tap against the two-block .tap at the same address', () => {
    expect(sizes.length).toBe(SONGS.length * 2);
    const saved = sizes.map((s) => s.two - s.one);
    const packed = sizes.filter((s) => s.packed).length;
    console.log(`NOTE: one block against two over ${sizes.length} exports: saved ${Math.min(...saved)} to ${Math.max(...saved)} bytes (median ${saved.slice().sort((a, b) => a - b)[saved.length >> 1]}), line 1 packed in ${packed}, copied in ${sizes.length - packed}; loading ${Math.min(...sizes.map((x) => x.secs)).toFixed(2)} to ${Math.max(...sizes.map((x) => x.secs)).toFixed(2)} s less with the .tzx pause, ${Math.min(...sizes.map((x) => x.secs - 2 * F.TAPE.PAUSE_MS / 1000)).toFixed(2)} to ${Math.max(...sizes.map((x) => x.secs - 2 * F.TAPE.PAUSE_MS / 1000)).toFixed(2)} s without the two pauses`);
    // Where both carry the screen packed (EXP-015) the one block is the
    // smaller and the quicker; where line 1 cannot carry it (the margin),
    // the one-block .tap is as before, its screen as SCREEN$, so larger than
    // the two-block .tap that carries it packed.
    const both = sizes.filter((s) => s.screen && s.two_screen);
    console.log(`NOTE: the screen packed in line 1 in ${sizes.filter((s) => s.screen).length} of ${sizes.length}; in the two-block .tap in ${sizes.filter((s) => s.two_screen).length}`);
    expect(both.length).toBeGreaterThan(sizes.length * 0.9);
    for (const s of both) expect(s.secs, s.id).toBeGreaterThan(4.9);
    for (const s of both) expect(s.one, s.id).toBeLessThan(s.two);
  });
});

describe('the margin rule (10.2 point 6): the one block only where the code lies above the program moved by the margin', () => {
  const song = SONGS[0][1];
  it('at the usual address (24,576) line 1 does not fit below it: the two-block .tap, as without the option, and the floor said', () => {
    const r = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', oneBlock: true });
    const plain = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed' });
    expect(r.tape).toEqual({ blocks: 2, why: 'margin', floor: r.tape.floor });
    expect(r.tape.floor).toBeGreaterThan(r.spectrum.origin);
    expect(Array.from(r.bytes)).toEqual(Array.from(plain.bytes));
    expect(plain.tape).toEqual({ blocks: 2, why: null, floor: null });
  });
  it('around the floor: the one block from the floor up, the two-block .tap one page below it; each plays', () => {
    // the floor at an address above it, then an address at the floor's page and one page below
    const first = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: HIGH, oneBlock: true });
    const floor = first.tape.floor;
    // (the screen packed in line 1, EXP-015: no LOAD for it, so no header work space)
    expect(floor).toBe(ONE.floor(first.tape.program, !(first.packed && first.packed.screen), first.bar.made));
    const at = Math.ceil(floor / 256) * 256;
    const above = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: at, oneBlock: true });
    expect(above.tape.blocks).toBe(1);
    expect(above.spectrum.origin).toBeGreaterThan(above.tape.floor - 1);
    expect(above.packed.screen, 'the screen packed in line 1').toBeGreaterThan(0);
    // one page below: line 1 without the screen (EXP-015: the tape stays one
    // block, the screen as SCREEN$), from its own lower floor up
    const middle = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: at - 256, oneBlock: true });
    expect(middle.tape.blocks).toBe(1);
    expect(middle.packed.screen).toBe(0);
    expect(middle.tape.floor).toBe(ONE.floor(middle.tape.program, true, middle.bar.made));
    expect(middle.tape.floor).toBeLessThan(at - 255);
    // and one page below that floor's page: the two-block .tap
    const below = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: Math.ceil(middle.tape.floor / 256) * 256 - 256, oneBlock: true });
    expect(below.tape.blocks).toBe(2);
    expect(below.tape.why).toBe('margin');
    const sp = above.spectrum;
    const want = sp.frames.slice(0, 200);
    for (const r of [above, middle, below]) {
      for (const [where, prog] of PLACES) {
        if (r === below && prog !== USUAL) continue;
        const run = z80.runTap(r.bytes, { model: '128k', frames: 220, prog });
        sameFrames(fromFirstPlay(run).frames, want, `${r.tape.blocks} block(s) at ${where}`);
      }
    }
  });
  it('the CLEAR check counted from PROG: the core refuses a CLEAR at or below the moved program (proving it reads the place)', () => {
    const r = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: Math.ceil(F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: HIGH, oneBlock: true }).tape.floor / 256) * 256, oneBlock: true });
    expect(r.tape.blocks).toBe(1);
    expect(() => z80.runTap(r.bytes, { model: '128k', frames: 5, prog: r.spectrum.origin - r.tape.program })).toThrow(/RAMTOP no good|over the BASIC program/);
  });
});

describe('line 1 copied where packing does not pay, and the song apart (10.2 point 9)', () => {
  const song = SONGS[0][1];
  for (const [what, opts] of [['packed', {}], ['copied (pack: false)', { pack: false }], ['packed, the song apart', { songAddress: 0xa000 }], ['copied, the song apart', { songAddress: 0xa000, pack: false }]]) {
    it(`${what}: plays every frame at each place`, () => {
      const r = F.exportTap(cutOf(song, 'ZX128'), Object.assign({ target: 'ZX128', name: 'x', form: 'mixed', tapAddress: HIGH, oneBlock: true }, opts));
      checkOneBlock(r, what);
      expect(r.tape.packed).toBe(opts.pack !== false);
      const sp = r.spectrum;
      const want = sp.mixed.packed.loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
      for (const [where, prog] of PLACES) {
        const run = z80.runTap(r.bytes, { model: '128k', frames: want.length + 30, prog, keyAt: want.length + 20 });
        sameFrames(fromFirstPlay(run).frames, want, `${what} ${where}`);
        expect(run.returned).toBe(true);
        if (opts.songAddress) expect(Array.from({ length: sp.songBlock.bytes.length }, (_, k) => run.machine.peek(opts.songAddress + k))).toEqual(Array.from(sp.songBlock.bytes));
      }
    });
  }
});

describe('test 17 in the one-block .tap: "Needs a 128K"', () => {
  const core = App.core;
  const song = longSong(core, 21, 60);
  const AT = 0x7000;
  let made = null;
  const tap = () => made || (made = F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: AT, oneBlock: true }));
  it('a banked song in one block: the bank loader with the check just below the player, line 2 IF USR ... THEN PRINT "Needs a 128K", the bank blocks after the screen', () => {
    const r = tap();
    checkOneBlock(r, 'banked');
    expect(r.spectrum.needs128).toBe(true);
    expect(r.spectrum.banks.length).toBeGreaterThan(1);
    expect(r.spectrum.origin).toBe(AT);
    const run = z80.runTap(r.bytes, { model: '128k', frames: 3 });
    expect(run.statements.find((x) => x.op === 'USR').print).toBe('Needs a 128K');
    const text = Buffer.from(r.bytes).toString('latin1');
    expect(text.split('Needs a 128K').length).toBe(2);
    for (const w of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', App.identity.name]) expect(text, w).not.toContain(w);
    console.log(`NOTE: banked one-block .tap: ${r.bytes.length} bytes, program ${r.tape.program}, line 1 ${r.tape.packed ? 'packed' : 'copied'}; the two-block at the same address ${F.exportTap(cutOf(song, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: AT }).bytes.length}`);
  });
  for (const [what, opts] of [['a 48K (port #7FFD reaches nothing)', { model: '48k' }], ['a 128K with its paging locked', { model: '128k', locked: true, startBank: 0x30 }]]) {
    for (const [where, prog] of PLACES) {
      it(`on ${what}, the program at ${where}: prints the line, loads no bank block, never calls Start, BC not 0`, () => {
        const r = tap();
        const run = z80.runTap(r.bytes, Object.assign({ frames: 50, countAt: r.spectrum.entries.start, prog }, opts));
        expect(run.returned).toBe(true);
        expect(run.value).not.toBe(0);
        expect(run.printed).toEqual(['Needs a 128K']);
        expect(run.endsAfterUsr).toBe(true);
        expect(run.loads.filter((l) => l.bank !== null).length).toBe(0);
        expect(run.count).toBe(0);
        expect(run.frameWrites.flat().length + run.machine.writes.length).toBe(0);
      });
    }
  }
  const ends = (() => { const s = JSON.parse(JSON.stringify(song)); core.setPlaysOnce(s, true); return s; })();
  for (const [machine, model] of [['ZX128', '128k'], ['PENTAGON', 'pentagon']]) {
    for (const [kind, s] of [['a looping song', song], ['a song that ends', ends]]) {
    it(`${kind} on the ${model === '128k' ? '128K' : 'Pentagon'}, the program at the usual start and at TR-DOS's: plays every frame across the banks (a loop three times), back by a key or at its end with BC = 0 and nothing printed`, () => {
      const r = F.exportTap(cutOf(s, machine), { target: machine, name: 'x', form: 'mixed', tapAddress: AT, oneBlock: true });
      expect(r.tape.blocks).toBe(1);
      const sp = r.spectrum;
      const loops = sp.mixed.packed.loops;
      const want = loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
      for (const prog of [USUAL, USUAL + 112]) {
        const run = z80.runTap(r.bytes, { model, frames: want.length + 60, prog, startBank: 0x10, keyAt: want.length + 50 });
        sameFrames(fromFirstPlay(run).frames, want, `${machine} at ${prog}`);
        expect(run.returned).toBe(true);
        expect(run.value).toBe(0);
        expect(run.printed).toEqual([]);
        expect(run.loads.filter((l) => l.bank !== null).map((l) => l.bank)).toEqual(sp.banks.map((b) => b.bank));
        expect(run.machine.port7ffd).toBe(0x10);
      }
      const key = z80.runTap(r.bytes, { model, frames: 900, keyAt: 600, prog: USUAL + ONE.margin, startBank: 0x10 });
      expect(key.returned).toBe(true);
      expect(key.value).toBe(0);
      expect(key.printed).toEqual([]);
    });
    }
  }
  it('a song that fits in main memory holds no check in one block either: RANDOMIZE USR', () => {
    const small = longSong(core, 21, 2);
    const r = F.exportTap(cutOf(small, 'ZX128'), { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: HIGH, oneBlock: true });
    expect(r.tape.blocks).toBe(1);
    expect(r.spectrum.needs128).toBe(false);
    expect(Buffer.from(r.bytes).toString('latin1').includes('Needs a 128K')).toBe(false);
    const run = z80.runTap(r.bytes, { model: '128k', frames: 3 });
    expect(run.statements.find((x) => x.op === 'USR').print).toBe(undefined);
  });
});
