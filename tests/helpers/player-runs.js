// SPDX-License-Identifier: GPL-3.0-or-later
// A song's exports run in the test-only Z80 core against the app's frames
// (the song once and its loop twice more; golden-songs.js appFrames): the
// .tap from its first block, the game binary as a game calls it, the .xay
// file by the compact player's rules, and the Spectrum export's choice of
// the smaller form (EXP-008). They use the App object the test has loaded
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

// A .tap run from its first block, frame by frame against the app (the
// unpacking frames left out, as tests/players/player.test.js does). The
// frame in which a packed block finished unpacking holds Start's writes
// alone, ending with Stop's: R7 = #3F, then R8, R9 and R10 = 0 (the stream
// player writes R11 and R12 = 0 after them too). A frame in which Play has
// run ends with Play's writes instead.
// opts.want: the app's frames when the caller has them (a song made for the
// machine, appFrames(song, machine)); opts.name: the tape's name.
function playsTap(song, machine, form, opts) {
  const o = opts || {};
  const r = F().exportTap(song, { target: machine, name: o.name || 'test', form });
  expect(r.ok, form + ': ' + (r.ok ? '' : r.id + ' ' + JSON.stringify(r.values))).toBe(true);
  if (form) expect(r.form).toBe(form);
  const want = o.want || appFrames(song);
  const run = z80.runTap(r.bytes, { model: MODEL[machine], frames: want.length + 20 });
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  // Start's writes may fall on both sides of a frame interrupt.
  if (r.packed) {
    // Start's writes run on from the first frame they reach to the end of
    // Stop's: a frame before the one where Stop's writes end is Start's
    // alone, and so is that one if nothing follows them in it.
    // The end of Start's writes: the compact player's last registers
    // (R11 and R12 = 0) then Stop's; the stream player's own R7 to R12.
    const end = r.form === 'compact' ? '11:0 12:0 7:63 8:0 9:0 10:0' : '7:63 8:0 9:0 10:0 11:0 12:0';
    // Start's writes may also begin before the run's first frame with
    // writes: a first frame that holds only the last of Stop's writes (the
    // rest before it) is Start's alone.
    const head = run.frameWrites[first] ? run.frameWrites[first].map((x) => x.reg + ':' + x.value).join(' ') : '';
    const tailOnly = head && head !== end && (' ' + end).endsWith(' ' + head);
    if (tailOnly) first++;
    let acc = [];
    for (let k = first; !tailOnly && k < first + 3 && k < run.frameWrites.length; k++) {
      acc = acc.concat(run.frameWrites[k]);
      const all = acc.map((x) => x.reg + ':' + x.value).join(' ');
      if (!(all + ' ').includes(end + ' ')) continue;
      first = all.endsWith(end) ? k + 1 : k;
      break;
    }
    // Start may end just after a frame interrupt it ran through, and the
    // first Play then comes one frame later: a frame with no writes at all
    // between Start's and Play's is neither's, and is passed over. Every
    // frame Play writes is still compared, in order.
    while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  }
  same(run.frames.slice(first), want, `${form || 'kept'} .tap on the ${machine}`);
  return r;
}
// The game binary at 32,768, called as a game calls it.
function playsGame(song, machine) {
  const r = F().buildGame(song, { target: machine, address: 32768, player: 'smallest' });
  expect(r.ok).toBe(true);
  const want = appFrames(song);
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(32768, r.bin);
  const got = z80.playFrames(m, { start: r.entries.start, play: r.entries.play, frames: want.length }).frames;
  same(got, want, `game binary on the ${machine}`);
  return r;
}
// The .xay file: its five bytes, then song data the compact player's rules
// play as the app.
function playsXay(song, machine) {
  const x = F().exportXay(song, { target: machine });
  expect(x.ok).toBe(true);
  expect(Array.from(x.bytes.subarray(0, 4))).toEqual([0x58, 0x41, 0x59, 0x15]);
  const back = F().readXay(x.bytes);
  expect(back.ok).toBe(true);
  const want = appFrames(song);
  same(F().playCompact(back.data, want.length, null, null, back.layout), want, `.xay on the ${machine}`);
  return x;
}
// What the Spectrum export keeps: the smaller of the two forms, both made.
function keepsSmaller(song, machine) {
  const sp = F().buildSpectrum(song, { target: machine });
  expect(sp.ok).toBe(true);
  expect(sp.sizes.compact).not.toBe(null);
  expect(sp.compactReasonId).toBe(null);
  // The smaller in EXP-008's order: the memory taken while playing (the
  // player, the data and the working memory), then the file.
  const less = sp.memory.compact < sp.memory.stream || (sp.memory.compact === sp.memory.stream && sp.sizes.compact <= sp.sizes.stream);
  expect(sp.form).toBe(less ? 'compact' : 'stream');
  expect(sp.bytes).toBe(sp.sizes[sp.form]);
  expect(sp.memory[sp.form]).toBe(sp.bytes + sp.playerBuild.workSize);
  return sp;
}

module.exports = { MODEL, same, playsTap, playsGame, playsXay, keepsSmaller };
