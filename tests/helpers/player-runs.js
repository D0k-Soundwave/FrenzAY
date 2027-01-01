// SPDX-License-Identifier: GPL-3.0-or-later
// A song's exports run in the test-only Z80 core against the app's frames
// (the song once and its loop twice more; golden-songs.js appFrames): the
// .tap from its first block, the game binary as a game calls it and the
// .xay file, all by the one complete player (EXP-044). They use the App object the test has loaded
// (src/formats/game.js and what it needs).
'use strict';
const { expect } = require('./harness.js');
const z80 = require('./z80-harness.js');
const { appFrames } = require('./golden-songs.js');

const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const F = () => global.App.formats;

function same(actual, expected, what) {
  if (actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames, the app ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: got ${actual[i][r]}, the app ${expected[i][r]}`);
  }
}

// The frames of a tape's run from the first Play call: frame 0 (before the
// first interrupt) is never kept; a packed tape unpacks first, so Start's
// writes may stand in a frame of their own, and a frame with no writes may
// follow before the first Play.
// Start's writes in the one complete player (EXP-044): all 14 pairs in the
// order of 6.5, R0 to R12 at 0 (R12 twice, the R13 slot), R7 #3F last.
const START_WRITES = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 12, 7].map((r) => r + ':' + (r === 7 ? 0x3f : 0)).join(' ');
function fromFirstPlay(run) {
  const f = firstPlayIndex(run);
  return { frames: run.frames.slice(f), writes: run.frameWrites.slice(f) };
}
// The index of that first frame Play writes.
function firstPlayIndex(run) {
  let f = 0;
  while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  // Start's 14 writes, which may fall across a frame's end in the core
  const want = START_WRITES.split(' ');
  let k = 0;
  let g = f;
  while (g < run.frameWrites.length && k < want.length) {
    const w = run.frameWrites[g].map((x) => x.reg + ':' + x.value);
    if (!w.length) { g++; continue; }
    if (w.join(' ') !== want.slice(k, k + w.length).join(' ')) break;
    k += w.length;
    g++;
  }
  if (k === want.length) {
    f = g;
    while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  }
  return f;
}

// A .tap run from its first block, frame by frame against the app, from
// the one complete player's first Play call (EXP-044; the unpacking frames
// and Start's writes left out, fromFirstPlay).
// opts.want: the app's frames when the caller has them (a song made for the
// machine, appFrames(song, machine)); opts.name: the tape's name.
function playsTap(song, machine, opts) {
  const o = opts || {};
  const r = F().exportTap(song, { target: machine, name: o.name || 'test' });
  expect(r.ok, r.ok ? '' : r.id + ' ' + JSON.stringify(r.values)).toBe(true);
  expect(r.form).toBe('mixed');
  const want = o.want || appFrames(song);
  const run = z80.runTap(r.bytes, { model: MODEL[machine], frames: want.length + 20 });
  same(fromFirstPlay(run).frames, want, `.tap on the ${machine}`);
  return r;
}
// The game binary at 32,768, called as a game calls it.
function playsGame(song, machine) {
  const r = F().buildGame(song, { target: machine, address: 32768 });
  expect(r.ok).toBe(true);
  const want = appFrames(song);
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(32768, r.bin);
  const got = z80.playFrames(m, { start: r.entries.start, play: r.entries.play, frames: want.length }).frames;
  same(got, want, `game binary on the ${machine}`);
  return r;
}
// The .xay file (FMT-042): XAY and version 2.0, then song data the one
// complete player plays as the app (xayFrames, below).
function playsXay(song, machine) {
  const x = F().writeXay(song, { target: machine });
  expect(x.ok).toBe(true);
  expect(Array.from(x.bytes.subarray(0, 4))).toEqual([0x58, 0x41, 0x59, 0x20]);
  const want = appFrames(song);
  same(xayFrames(x.bytes, machine, want.length).frames, want, `.xay on the ${machine}`);
  return x;
}
// A .xay 2.0 file (FMT-042) played as a program plays it: reopened by the
// app's reader, its song data loaded at 50,000 beside the one complete
// player's Player only build of the reopened song (EXP-044), Start once,
// then n frames of Play. -> { frames, song, machine }; the file must open.
const XAY_AT = 50000;
function xayFrames(bytes, machine, n) {
  const r = F().readXayFile(bytes);
  expect(r.ok).toBe(true);
  const player = F().buildGame(global.App.core.loopCut(r.song), { target: machine, what: 'player', songAddress: XAY_AT });
  expect(player.ok).toBe(true);
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(player.address, player.bin);
  m.load(XAY_AT, r.data);
  const frames = z80.playFrames(m, { start: player.entries.start, play: player.entries.play, frames: n }).frames;
  return { frames, song: r.song, machine: r.machine };
}
module.exports = { MODEL, same, fromFirstPlay, firstPlayIndex, playsTap, playsGame, playsXay, xayFrames };
