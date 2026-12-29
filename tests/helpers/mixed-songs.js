// SPDX-License-Identifier: GPL-3.0-or-later
// What the mixed player's tests share (docs/specs/mixed-player-spec.md
// section 15): every song of test 1, the song and its loop three times,
// test 2's check of the chip writes within each Play call (the loop calls
// by the loop item's rule), the frame comparison, the walk of a
// sub-stream's items with the kept-code and form 6 checks (song data or a
// banked song's segment), and the zero-cost rule's game-part builds. Used
// by the tests/players/mixed-*.test.js files and
// tests/helpers/mixed-effects-run.js, with the App object the test has
// loaded (src/formats/mixed.js included).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const G = require('./foundation-guard.js');
const { fixture, pt3 } = require('./golden-songs.js');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];

// Every song of test 1: the shipped songs (the demo, the examples, the
// starter tunes), the guard set's project files, the golden songs and the
// PT3 test songs. [[name, song]].
function songs() {
  const App = global.App;
  const out = G.shippedSongs().map(([id, song]) => ['shipped ' + id, song]);
  for (const [id, text] of G.projectFiles([])) {
    const r = App.core.readProject(text);
    if (r.ok) out.push(['project ' + id, r.song]);
  }
  FIXTURES.forEach((n) => out.push(['fixture ' + n, fixture(n)]));
  for (const name of fs.readdirSync(path.join(ROOT, 'tests/golden/pt3')).filter((n) => n.endsWith('.pt3')).sort()) out.push(['pt3 ' + name, pt3(name)]);
  for (const name of ['two-effects-probe.pt3', 'two-effects-probe-2.pt3']) {
    out.push(['pt3 ' + name, App.formats.importPT3(fs.readFileSync(path.join(ROOT, 'tests/fixtures/pt3', name))).song]);
  }
  return out;
}

// The song once, then its loop twice more.
const threePasses = (frames, loopFrame) => frames.concat(frames.slice(loopFrame), frames.slice(loopFrame));

// The Play calls that read a loop item (complete information): the loop
// frame on each of the three times through.
function loopCalls(frames, loopFrame) {
  const out = new Set();
  for (let k = 0; k < 3; k++) out.add(k === 0 ? loopFrame : frames.length + (k - 1) * (frames.length - loopFrame));
  return out;
}

// The registers each loop call may write again where the chip already
// holds the value (4.5 point 2, the loop item's complete information): a
// register whose loop-frame value differs from the chip's on another
// arrival at the loop frame (from the frame before it, or Start's state
// for a loop at frame 0, and from the song's last frame), a tone's two
// bytes together (a note form and form 6 write both). Map: call -> Set.
// A song that ends: no loop call.
function loopRule(frames, loopFrame, startRegs, loops) {
  const out = new Map();
  if (loops === false) return out;
  const MASK = global.App.formats.STREAM.MASK;
  const at = frames[loopFrame];
  const before = loopFrame ? frames[loopFrame - 1] : startRegs;
  const end = frames[frames.length - 1];
  const regs = new Set();
  for (let r = 0; r < 13; r++) {
    const v = at[r] & MASK[r];
    if (v !== (before[r] & MASK[r]) || v !== (end[r] & MASK[r])) regs.add(r);
  }
  for (let c = 0; c < 3; c++) if (regs.has(2 * c) || regs.has(2 * c + 1)) { regs.add(2 * c); regs.add(2 * c + 1); }
  for (const call of loopCalls(frames, loopFrame)) out.set(call, regs);
  return out;
}

// Test 2: within each Play call the registers in the order of 6.5, each
// at most once, R7 last; a register written only where its value differs
// from what the chip held, or R13 as the engine says, or on a loop call
// where the loop item's complete information needs it (loopRule), or the
// other tone byte of a note form or form 6.
const ORDER = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 13, 7];
function checkWrites(calls, loopRegs, startRegs, what) {
  if (!(loopRegs instanceof Map)) throw new Error(what + ': checkWrites takes the loop calls\' registers (loopRule)');
  const held = Uint8Array.from(startRegs);
  calls.forEach((w, i) => {
    const again = loopRegs.get(i);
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
      if (x.reg === 13 || (again && again.has(x.reg)) || held[x.reg] !== x.value) continue;
      const other = x.reg < 6 ? x.reg ^ 1 : -1;
      if (other >= 0 && seen.has(other) && w.some((y) => y.reg === other && y.value !== held[other])) continue;
      throw new Error(`${what}: Play call ${i} writes R${x.reg} = ${x.value}, which the chip already held`);
    }
    for (const x of w) held[x.reg] = x.value;
  });
}

// The frames of a tape's run from the first Play call: frame 0 (before the
// first interrupt) is never kept; a packed tape unpacks first, so Start's
// writes may stand in a frame of their own, and a frame with no writes may
// follow before the first Play.
// Start's writes (6.2): R0 to R12 in order, R7 = #3F, the rest 0.
const START_WRITES = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0].map((v, r) => r + ':' + v).join(' ');
function fromFirstPlay(run) {
  let f = 0;
  while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  if (f < run.frameWrites.length && run.frameWrites[f].map((x) => x.reg + ':' + x.value).join(' ') === START_WRITES) {
    f++;
    while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  }
  return { frames: run.frames.slice(f), writes: run.frameWrites.slice(f) };
}

// The frames played against the frames wanted, every register R0 to R13:
// `exact` where the counts must be equal, else at least those wanted.
function sameFrames(actual, expected, what, exact) {
  if (exact ? actual.length !== expected.length : actual.length < expected.length) throw new Error(`${what}: ${actual.length} frames against ${expected.length}`);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} R${r}: ${actual[i][r]} against ${expected[i][r]}`);
  }
}

// The items a sub-stream plays from `at` in `data` (the song data, or a
// banked song's segment), in play order, calls followed (without pitch:
// the forms are what is checked), up to `limit` items, and at the top
// level no further than `stop` (the sub-stream's end; B, C and shared
// store no End in a song that ends or in a segment).
function playedItems(data, at, channel, limit, stop) {
  const d = data;
  const out = [];
  const walk = (pos, count) => {
    for (let n = 0; (count === undefined || n < count) && out.length < limit; n++) {
      if (count === undefined && stop !== undefined && pos >= stop) return;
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
// `data` and `streams` ({ start, loop, bytes } each) of the song data, or
// of one segment of a banked song (its start counted as a cut, 9.4),
// `loops` where the loop items are in them. -> the form 6 items walked.
function checkForms(data, streams, loops, what) {
  let form6s = 0;
  for (let k = 0; k < 4; k++) {
    const s = streams[k];
    const starts = [s.start];
    if (loops) starts.push(s.loop);
    starts.forEach((from, j) => {
      const items = playedItems(data, from, k < 3, 100000, s.start + s.bytes);
      if (j === 1 && k < 3 && (items[0].volItem !== undefined || items[0].form === 6)) throw new Error(`${what}: sub-stream ${k}'s loop item is a volume item or form 6`);
      let note = false;
      for (const it of items) {
        if (it.end) break;
        if (it.form === 7) throw new Error(`${what}: a kept code #${it.code.toString(16)} written`);
        if (k === 3 && it.code !== undefined && (it.code & 0x20)) throw new Error(`${what}: a kept shared code written`);
        if (k === 3 && it.volItem !== undefined) throw new Error(`${what}: a volume item in the shared sub-stream`);
        if (it.form === 4 || it.form === 5) note = true;
        if (it.form === 6 && !note) throw new Error(`${what}: sub-stream ${k} holds form 6 before its first note form after ${j ? 'the loop offset' : 'its start'}`);
        if (it.form === 6 && !j) form6s++;
      }
    });
  }
  return form6s;
}

// The zero-cost rule's game builds (design note 3.1): the player alone
// for every set of the game parts (events, the music volume and fade, the
// song address) with every set of the six base switches, Small and Quick,
// at two placements, each as { size, sha } by its key. 1,024 assemblies.
const GAME_PARTS = ['EVENTS', 'VOLUME', 'SONG_ADDR'];
const BASE_SWITCHES = ['LOOPS', 'NOTES', 'TABLE12', 'FORM6', 'VOLITEM', 'QUICK'];
const PLACES = [{ DEPTHA: 1, DEPTHB: 0, DEPTHC: 3, DEPTHS: 1 }, { ORIGIN: 33333, WORK: 0xd0e7, DEPTHA: 8, DEPTHB: 8, DEPTHC: 8, DEPTHS: 8 }];
function gamePartBuilds() {
  const App = global.App;
  const crypto = require('node:crypto');
  const out = {};
  for (let parts = 0; parts < 8; parts++) {
    const gp = GAME_PARTS.filter((_, i) => parts & (1 << i));
    for (let mask = 0; mask < 64; mask++) {
      const sw = BASE_SWITCHES.filter((_, i) => mask & (1 << i));
      PLACES.forEach((p, k) => {
        const d = Object.assign({}, p);
        gp.concat(sw).forEach((s) => { d[s] = true; });
        const made = App.formats.z80asm.assemble(App.players.sources.mixed, { defines: d });
        const size = made.labels.player_end - (d.ORIGIN || 0x8000);
        out[(gp.join('+') || 'none') + ' / ' + (sw.join('+') || 'none') + ' @' + k] = { size, sha: crypto.createHash('sha256').update(Buffer.from(made.bytes.subarray(0, size))).digest('hex') };
      });
    }
  }
  return out;
}

module.exports = { songs, threePasses, loopCalls, loopRule, checkWrites, fromFirstPlay, ORDER, sameFrames, playedItems, checkForms, gamePartBuilds };
