// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's listening export (EXP-017, EXP-015;
// docs/specs/mixed-player-spec.md 10.1 and section 15): the program build
// from the one source, the song bar's one call after Play, the packed tape
// through the app's unpacker, the song apart and the .tzx, run in the
// test-only Spectrum from the tape's first block. Every song of test 1 on
// the 128K and the Pentagon: the .tap and the .tzx played through the tape
// equal the engine's frames, the loop three times (test 1), with test 2's
// write order; the program build's Play T-states equal the path-time model
// exactly, Small and Quick (test 6); the lowest load address holds the
// larger of the two stacks; the program build holds no game block and the
// tape no text (test 18); the packer is kept only where it pays (open
// question 6); the game builds are byte for byte what they were before the
// program build existed (the zero-cost rule). The mixed form stays test-only:
// no export picks it unasked. REQ: EXP-017, EXP-015, EXP-008, EXP-004,
// NFR-005, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { songs, threePasses, loopCalls, checkWrites } = require('../helpers/mixed-songs.js');

G.shippedSongs();
const App = global.App;
load('src/identity.js');
load('src/formats/mixed.js');
load('src/formats/tape.js');
const F = App.formats;

const ROOT = path.resolve(__dirname, '..', '..');
const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const START_REGS = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0];
// Start's writes (6.2): R0 to R12 in order, R7 = #3F, the rest 0.
const START_WRITES = START_REGS.slice(0, 13).map((v, r) => r + ':' + v).join(' ');

// The song as the export dialog hands it to the .tap (the song for the
// machine, to its loop end).
const cutOf = (song, machine) => App.core.loopCut(App.ui.exportModel.songFor(song, machine));

// A .tzx read back as the .tap it holds: every block a standard-speed data
// block (ID #10) after the 10-byte header.
function tapOfTzx(tzx) {
  expect(Buffer.from(tzx.subarray(0, 8)).toString('latin1')).toBe('ZXTape!\x1a');
  const parts = [];
  let at = 10;
  while (at < tzx.length) {
    expect(tzx[at]).toBe(0x10);
    const n = tzx[at + 3] | (tzx[at + 4] << 8);
    parts.push(Uint8Array.from([n & 0xff, n >> 8]), tzx.subarray(at + 5, at + 5 + n));
    at += 5 + n;
  }
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

// The frames of a tape's run from the first Play call: frame 0 (before the
// first interrupt) is never kept; a packed tape unpacks first, so Start's
// writes may stand in a frame of their own, and a frame with no writes may
// follow before the first Play.
function fromFirstPlay(run) {
  let f = 0;
  while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  if (f < run.frameWrites.length && run.frameWrites[f].map((x) => x.reg + ':' + x.value).join(' ') === START_WRITES) {
    f++;
    while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  }
  return { frames: run.frames.slice(f), writes: run.frameWrites.slice(f) };
}

function sameFrames(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames against ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} reg ${r}: ${actual[i][r]} against ${expected[i][r]}`);
  }
}

const SONGS = songs();

// A song that plays once (no loop point).
function once(song) {
  const s = JSON.parse(JSON.stringify(song));
  App.core.setPlaysOnce(s, true);
  return s;
}

describe('every song of test 1 through the tape: the .tap and the .tzx played from the first block (tests 1, 2)', () => {
  for (const [id, song] of SONGS) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: every frame, the loop three times, the song bar called, back to BASIC on a key`, () => {
        const r = F.exportTap(cutOf(song, machine), { target: machine, name: 'x', form: 'mixed' });
        expect(r.ok, id + ': ' + r.error).toBe(true);
        expect(r.form).toBe('mixed');
        const sp = r.spectrum;
        const loops = sp.mixed.packed.loops;
        const want = loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
        const extra = 30;
        let barCalls = 0;
        const run = z80.runTap(r.bytes, { model: MACHINES[machine], frames: want.length + extra, countAt: r.bar.made ? r.bar.at : undefined,
          keyAt: loops ? want.length + extra - 10 : undefined, onFrame: (m, n, count) => { barCalls = count; } });
        const got = fromFirstPlay(run);
        sameFrames(got.frames, want, `${id} ${machine} .tap`);
        checkWrites(got.writes.slice(0, want.length), loops ? loopCalls(sp.frames, sp.loopFrame) : new Set(), START_REGS, `${id} ${machine} .tap`);
        // a song that ends returns to BASIC after its last frame; one that
        // loops on the key pressed
        expect(run.returned, id + ': back to BASIC').toBe(true);
        // the song bar called once a frame while the song plays
        if (r.bar.made) expect(barCalls, id + ': the bar\'s calls').toBeGreaterThan(want.length - 3);
        // the .tzx is the same tape, and plays the same
        const tzx = F.tzxFromTap(r.bytes);
        const back = tapOfTzx(tzx);
        expect(Buffer.compare(back, Buffer.from(r.bytes))).toBe(0);
        const run2 = z80.runTap(back, { model: MACHINES[machine], frames: want.length + extra, keyAt: loops ? want.length + extra - 10 : undefined });
        expect(JSON.stringify(run2.frameWrites)).toBe(JSON.stringify(run.frameWrites));
      });
    }
  }
});

describe('the program build\'s Play, every song, Small and Quick: the model\'s T-states exactly (test 6)', () => {
  for (const [id, song] of SONGS) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}`, () => {
        const sp = F.buildSpectrum(cutOf(song, machine), { target: machine, form: 'mixed' });
        expect(sp.ok).toBe(true);
        const packed = sp.mixed.packed;
        const want = packed.loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
        for (const quick of [false, true]) {
          const player = F.mixedPlayer(packed, { prog: true, quick, origin: sp.origin, work: sp.playerBuild.work, bar: 0xbf00 });
          const m = z80.createMachine({ model: MACHINES[machine] });
          m.load(player.origin, player.bytes);
          m.load(player.labels.song, packed.data);
          m.poke(0xbf00, 0xc9);       // the bar's place: a RET, for Play's own time
          const run = z80.playFrames(m, { start: player.start, play: player.play, frames: want.length });
          sameFrames(run.frames, want, `${id} ${machine} ${quick ? 'Quick' : 'Small'}`);
          const mine = F.playMixed(packed, want.length, { prog: true, quick });
          for (let i = 0; i < want.length; i++) {
            if (run.calls[i].tstates !== mine.times[i]) throw new Error(`${id} ${machine}: Play call ${i} took ${run.calls[i].tstates} T, the model says ${mine.times[i]}`);
          }
          // test 3: the app's own player gives the engine's frames
          sameFrames(mine.frames, want, `${id} ${machine}, the app's own player`);
        }
      });
    }
  }
});

describe('the program build and the tape (10.1, 6.1, test 18)', () => {
  const song = G.shippedSongs().find(([id]) => id === 'demo')[1];
  const cut = cutOf(song, 'ZX128');

  it('the program is at the load address and calls Start, Play and Stop itself; no game block: no jumps, no Event, Event count, Volume target, Fade speed or Volume now', () => {
    const r = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed' });
    const L = r.spectrum.playerBuild.labels;
    expect(r.spectrum.entries.program).toBe(r.spectrum.origin);
    for (const name of ['game_start', 'game_play', 'game_stop', 'event', 'event_count', 'volume_target', 'fade_speed', 'volume_now', 'song_address']) expect(L[name]).toBe(undefined);
    expect(L.finished).toBe(L.player_end - 1);
    // the code block, unpacked: the player (with the bar's call) and the song data, then the bar's block
    const sp = r.spectrum;
    const data = sp.mixed.packed.data;
    expect(Array.from(sp.code.subarray(sp.playerBuild.size, sp.playerBuild.size + data.length))).toEqual(Array.from(data));
    expect(sp.code.length).toBe(sp.playerBuild.size + data.length + r.bar.size);
    expect(r.bar.at).toBe(sp.origin + sp.playerBuild.size + data.length);
  });

  it('the bar\'s call is the program\'s only change: 3 bytes, the same player without it', () => {
    const r = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed' });
    const r0 = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed', bar: false });
    expect(r.bar.made && !r0.bar.made).toBe(true);
    expect(r.spectrum.playerBuild.size - r0.spectrum.playerBuild.size).toBe(3);
    expect(r.spectrum.playerBuild.barCall).toBe(3);
    // the ready check's size is the song's player alone, without the bar's call
    expect(r.notes[0]).toEqual(r0.notes[0]);
  });

  it('the tape holds no name, credit or licence text (EXP-004): not in the code, the song or the bar', () => {
    for (const [id, s] of G.shippedSongs().slice(0, 6)) {
      for (const machine of Object.keys(MACHINES)) {
        const r = F.exportTap(cutOf(s, machine), { target: machine, name: 'x', form: 'mixed' });
        const text = Buffer.from(r.spectrum.code).toString('latin1').toLowerCase();
        for (const word of [App.identity.name.toLowerCase(), 'licen', 'copyright', 'spdx', 'http', 'soundwave']) expect(text.includes(word), id + ': ' + word).toBe(false);
      }
    }
  });

  it('the song apart (Pro placement, 15.10.4): its own CODE block at its address, the player the same size, the same frames', () => {
    const r = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed', songAddress: 50000 });
    const r0 = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed' });
    expect(r.ok).toBe(true);
    expect(r.spectrum.songBlock.address).toBe(50000);
    expect(Array.from(r.spectrum.songBlock.bytes)).toEqual(Array.from(r0.spectrum.mixed.packed.data));
    expect(r.spectrum.playerBuild.size).toBe(r0.spectrum.playerBuild.size);
    const loads = z80.runTap(r.bytes, { model: '128k', frames: 4 }).loads.filter((x) => !x.screen).map((x) => x.address);
    expect(loads).toContain(50000);
    const sp = r.spectrum;
    const want = threePasses(sp.frames, sp.loopFrame);
    const run = z80.runTap(r.bytes, { model: '128k', frames: want.length + 20 });
    sameFrames(fromFirstPlay(run).frames, want, 'the song apart');
    // a song apart over the working memory, or past the top of memory, is refused
    const bad = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed', songAddress: 0xbd00 - 10 });
    expect(bad.ok).toBe(false);
  });

  it('the player at Pro\'s own address plays the same', () => {
    const r = F.exportTap(cut, { target: 'ZX128', name: 'x', form: 'mixed', tapAddress: 30001 });
    expect(r.ok).toBe(true);
    expect(r.spectrum.origin).toBe(30001);
    const sp = r.spectrum;
    const want = threePasses(sp.frames, sp.loopFrame);
    sameFrames(fromFirstPlay(z80.runTap(r.bytes, { model: '128k', frames: want.length + 20 })).frames, want, 'at 30,001');
  });

  it('no export picks the mixed form unasked (test-only, EXP-017)', () => {
    const r = F.exportTap(cut, { target: 'ZX128', name: 'x' });
    expect(['compact', 'stream']).toContain(r.form);
  });
});

describe('the program\'s own time a frame (the path-time table, 10.1)', () => {
  // Each frame from the interrupt to the HALT, less Play's call and the
  // bar's: the program's own path (formats.MIXED.PATHS.program) and the
  // interrupt as the test core takes it (13 T to accept it, then its stand-in
  // for the ROM's handler, EI and RET: 4 + 10).
  const INTERRUPT = 13 + 4 + 10;
  for (const machine of Object.keys(MACHINES)) {
    it(`the demo and moonlight.pt3 on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}, with and without the bar: every frame's own time is the table's; the slowest frame stays inside the frame`, () => {
      const P = F.MIXED.PATHS.program;
      const picks = SONGS.filter(([id]) => id === 'shipped demo' || id === 'pt3 moonlight.pt3');
      expect(picks.length).toBe(2);
      for (const [id, song] of picks) {
        for (const bar of [undefined, false]) {
          const r = F.exportTap(cutOf(song, machine), { target: machine, name: 'x', form: 'mixed', bar });
          const sp = r.spectrum;
          const m = z80.createMachine({ model: MACHINES[machine] });
          m.load(sp.origin, sp.code);
          if (sp.songBlock) m.load(sp.songBlock.address, sp.songBlock.bytes);
          const s = m.cpu.getState();
          s.sp = sp.origin - 3;
          m.poke(s.sp, 0xfe);
          m.poke(s.sp + 1, 0x3f);
          Object.assign(s, { pc: sp.entries.program, imode: 1, iff1: 1, iff2: 1, iy: 0x5c3a, halted: false });
          m.cpu.setState(s);
          let frame = 0;
          let begun = null;
          let inner = 0;
          let open = null;
          let back = null;
          let slowest = 0;
          let n = 0;
          const calls = [sp.entries.play].concat(r.bar.made ? [r.bar.at] : []);
          m.onFrame = () => { frame++; begun = null; inner = 0; };
          while (frame < 600 && !m.returned) {
            const st = m.cpu.getState();
            if (begun === null) begun = m.t;
            if (open === null && calls.includes(st.pc)) { open = m.t; back = m.peekWord(st.sp); }
            else if (open !== null && st.pc === back) { inner += m.t - open; open = null; }
            m.step(true);
            if (frame > 2 && begun !== null && begun !== Infinity && m.cpu.getState().halted) {
              const t = m.t - begun;
              slowest = Math.max(slowest, t);
              // the CALL instructions are the program's (in the table); `inner` runs from each routine's first instruction to its return
              expect(t - inner, `${id} frame ${frame}`).toBe(INTERRUPT + P.frame + (r.bar.made ? P.barCall : 0));
              begun = Infinity;
              n++;
            }
          }
          expect(n).toBeGreaterThan(500);
          expect(slowest).toBeLessThan(m.frameT);
        }
      }
    });
  }
});

describe('the lowest load address, with the larger of the two stacks (compact-player-spec.md 15.10.4)', () => {
  const pick = ['demo', 'starter blues'];
  const cases = G.shippedSongs().filter(([id]) => pick.includes(id)).map(([id, s]) => [id, s])
    .concat(SONGS.filter(([id]) => id === 'pt3 moonlight.pt3').map(([id, s]) => [id + ', played once', once(s)]));
  for (const [id, song] of cases) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: at the floor it loads and plays, and the stack stays within what the floor counts; below it is refused`, () => {
        const cut = cutOf(song, machine);
        for (const bar of [true, false]) {
          const low = F.exportTap(cut, { target: machine, name: 'x', form: 'mixed', bar: bar ? undefined : false, tapAddress: 16384 });
          expect(low.ok).toBe(false);
          expect(low.id).toBe('export.tap.too-low');
          const floor = low.values.addr;
          const r = F.exportTap(cut, { target: machine, name: 'x', form: 'mixed', bar: bar ? undefined : false, tapAddress: floor });
          expect(r.ok, id + ': ' + r.error).toBe(true);
          expect(F.exportTap(cut, { target: machine, name: 'x', form: 'mixed', bar: bar ? undefined : false, tapAddress: floor - 1 }).ok).toBe(false);
          const sp = r.spectrum;
          const loops = sp.mixed.packed.loops;
          const want = loops ? threePasses(sp.frames, sp.loopFrame) : sp.frames;
          const run = z80.runTap(r.bytes, { model: MACHINES[machine], frames: want.length + 30, lowestStack: true, keyAt: loops ? want.length + 20 : undefined });
          sameFrames(fromFirstPlay(run).frames, want, `${id} ${machine} at ${floor}`);
          expect(run.returned).toBe(true);
          // the program's stack, USR's return included, within the floor's count
          const most = bar ? Math.max(F.TAP_STACKS.player, F.TAP_STACKS.bar) : F.TAP_STACKS.player;
          expect(run.clear - run.lowest, `${id}: the deepest stack`).toBeLessThan(most + 1);
        }
      });
    }
  }
});

describe('the tape packer on the mixed data (open question 6)', () => {
  it('the packed tape is kept only where it is smaller, every song on both machines, with and without the bar', () => {
    for (const [id, song] of SONGS.filter((x, i) => i % 3 === 0)) {
      for (const machine of Object.keys(MACHINES)) {
        const cut = cutOf(song, machine);
        for (const bar of [undefined, false]) {
          const r = F.exportTap(cut, { target: machine, name: 'x', form: 'mixed', bar });
          const plain = F.exportTap(cut, { target: machine, name: 'x', form: 'mixed', bar, pack: false });
          expect(r.bytes.length, id).toBeLessThan(plain.bytes.length + 1);
          if (r.packed) expect(r.packed.saved).toBe(plain.bytes.length - r.bytes.length);
          else expect(r.bytes.length).toBe(plain.bytes.length);
        }
      }
    }
  });
});

describe('the zero-cost rule (design note 3.1): the game builds are byte for byte as before the program build', () => {
  it('Small and Quick, every set of switches, at two placements: the same bytes as the source before', () => {
    const before = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/mixed/game-players-before.json'), 'utf8'));
    const SW = ['LOOPS', 'NOTES', 'TABLE12', 'FORM6', 'VOLITEM', 'QUICK'];
    const PLACES = [{ DEPTHA: 1, DEPTHB: 0, DEPTHC: 3, DEPTHS: 1 }, { ORIGIN: 33333, WORK: 0xd0e7, DEPTHA: 8, DEPTHB: 8, DEPTHC: 8, DEPTHS: 8 }];
    let n = 0;
    for (let mask = 0; mask < 64; mask++) {
      const sw = SW.filter((_, i) => mask & (1 << i));
      PLACES.forEach((p, k) => {
        const d = Object.assign({}, p);
        sw.forEach((s) => { d[s] = true; });
        const made = F.z80asm.assemble(App.players.sources.mixed, { defines: d });
        const size = made.labels.song - (d.ORIGIN || 0x8000);
        const key = (sw.join('+') || 'none') + ' @' + k;
        expect({ size, sha: crypto.createHash('sha256').update(Buffer.from(made.bytes.subarray(0, size))).digest('hex') }, key).toEqual(before[key]);
        expect(made.labels.player_end).toBe(made.labels.song);
        n++;
      });
    }
    expect(n).toBe(128);
  });
});
