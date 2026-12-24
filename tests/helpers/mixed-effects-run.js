// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's effect builds in the test-only Z80 core (docs/specs/
// mixed-player-spec.md 12 and section 15, tests 2, 6 and 11): one build of a
// song with an effect bank, the reference frames written from the rule (the
// song's frames with the effect put over its channel; an effect of
// changeable pitch at its shift by the tool's own preview rule), the run in
// the core with the game's calls before each Play call, and the checks of
// the frames, the T-states and the write order. Shared by the effect tests.
'use strict';
const { expect } = require('./harness.js');
const z80 = require('./z80-harness.js');

const App = global.App;
const F = App.formats;
const core = App.core;

const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const NO_WRITE = 0xff;
const ORIGIN = 32768;
const WORK = 0xf000;

const onMachine = (song, machine) => F.songOnMachine(JSON.parse(JSON.stringify(song)), machine);

// One effect build: the song packed one way (raw tones or the note part),
// the bank, the list or one channel. -> everything a run needs.
function build(song, machine, o) {
  const s = onMachine(song, machine);
  s.effects = JSON.parse(JSON.stringify(o.effects));
  const played = core.sequenceSong(s);
  // o.ends: the song's frames written as a song that ends (4.5.5)
  const loops = !o.ends && !played.playsOnce;
  const table = F.fullNoteTable(s);
  // o.bankNotes: the bank with note forms (12.1), o.form6 form 6 in the
  // song and in effects of fixed pitch, o.pitch the ranges of effects of
  // changeable pitch (by place), o.table12 false for the stored table.
  const bank = F.packEffects(s.effects, { depth: o.depth === undefined ? 2 : o.depth, notes: o.bankNotes ? table : null, form6: !!o.form6, pitch: o.pitch });
  const packed = F.packMixed(played.frames, { loopFrame: played.loopFrame, loops, notes: o.notes ? table : null, across: true, form6: o.form6 !== false,
    table12: o.table12, reach: bank.notes ? bank.reach : null });
  const where = F.effectListsFor(s, played, { effectChannel: o.channel, effectForm: o.form });
  const fx = { bank, lists: F.mixedEffectList(where.lists), channel: where.channel };
  const pl = F.mixedPlayer(packed, { origin: ORIGIN, work: WORK, effects: fx, fade: !!o.fade });
  const bin = new Uint8Array(pl.size + pl.effectBytes.length + packed.data.length);
  bin.set(pl.bytes, 0);
  bin.set(pl.effectBytes, pl.size);
  bin.set(packed.data, pl.size + pl.effectBytes.length);
  return { s, played, loops, packed, fx, where, pl, bin, model: MACHINES[machine], effects: s.effects, table, ranges: s.effects.map((e, k) => (o.pitch && o.pitch[k]) || null) };
}

// The Play call k's song frame: the song, then its loop again and again.
function songFrame(b, k) {
  const n = b.played.frames.length;
  if (k < n) return k;
  return b.loops ? b.played.loopFrame + ((k - n) % (n - b.played.loopFrame)) : n;
}

// An effect's frames as the chip holds them (compact-player-spec.md 16.5,
// written here from the rule, not from the exporter): the last tone period
// given (0 before the first), the volume, the tone-off and noise-off bits,
// R6 on a frame that hisses.
const effectFrames = (e) => {
  let tone = 0;
  return e.frames.map((f) => {
    if (f.tone !== undefined) tone = f.tone;
    return { tone, volume: f.volume, toneOff: f.tone === undefined, noiseOff: f.noise === undefined, noise: f.noise };
  });
};

// The reference (test 11; the tool's rule of 12.1 point 6 and 12.4.3): what
// the chip holds after each Play call, with the game's calls before each.
// While the song plays: the song's own frame, the effect's channel replaced
// by the effect (tone, volume, its two mixer bits) and R6 the effect's on a
// frame where it hisses. Once the song is over (Stop, or a song's end): the
// chip as it was, the music's volumes 0 and its mixer bits off, an effect
// still put over its channel (on a frame where it stops hissing R6 goes back
// to the music's last value); where an effect ends then, its channel's volume
// 0 and its bits off, and nothing more.
function reference(b, count, calls, lower) {
  const frames = b.played.frames;
  const n = frames.length;
  // An effect of changeable pitch at the shift B: the tool's own preview
  // rule (App.core.effects.atShift, 12.1 point 6); fixed pitch ignores B.
  const framesOf = (c, shift) => {
    const e = b.effects[c - 1];
    if (!b.ranges[c - 1]) return effectFrames(e);
    const at = App.core.effects.atShift(e, b.table.periods, shift);
    if (!at.ok) throw new Error('the preview refuses the shift ' + shift);
    return effectFrames({ frames: at.frames });
  };
  let chip = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0];
  let fin = false;
  let last = chip.slice();
  let eff = null;
  let wasHiss = false;
  const out = [];
  const channels = [];
  const held = [];
  const putBits = (r7, ch, toneOff, noiseOff) => (r7 & ~(9 << ch)) | ((toneOff ? 1 : 0) << ch) | ((noiseOff ? 8 : 0) << ch);
  for (let k = 0; k < count; k++) {
    for (const call of calls[k] || []) {
      const c = call !== null && typeof call === 'object' ? call.n : call;
      if (c === 'stop') {
        fin = true;
        for (let ch = 0; ch < 3; ch++) {
          if (eff && eff.ch === ch) continue;
          chip[8 + ch] = 0;
          chip[7] = putBits(chip[7], ch, true, true);
        }
        continue;
      }
      if (eff) eff = null;
      if (c >= 1 && c <= b.effects.length) {
        const ch = b.fx.lists ? F.effectListChannel(b.where.lists, songFrame(b, k)) : b.fx.channel;
        eff = { frames: framesOf(c, typeof call === 'object' ? call.b || 0 : 0), j: 0, ch };
        channels.push(ch);
      }
    }
    let r13 = NO_WRITE;
    const ending = !fin && !b.loops && k === n;
    if (!fin && !ending) {
      const m = frames[songFrame(b, k)];
      last = Array.from(m.subarray(0, 13));
      chip = last.slice();
      // with the music volume and fade (8): the music's volumes as the chip holds them
      if (lower) for (let ch = 0; ch < 3; ch++) chip[8 + ch] = lower(chip[8 + ch]);
      r13 = m[13];
      wasHiss = false;
    } else if (ending) {
      fin = true;
      for (let ch = 0; ch < 3; ch++) {
        if (eff && eff.ch === ch) continue;
        chip[8 + ch] = 0;
        chip[7] = putBits(chip[7], ch, true, true);
      }
    }
    // what the effect holds while the music is read in this call: its
    // channel (to the call that reads its End), R6 after a frame it hissed
    const h = new Set();
    if (eff) [2 * eff.ch, 2 * eff.ch + 1, 8 + eff.ch].forEach((x) => h.add(x));
    if (eff && wasHiss) h.add(6);
    held.push(h);
    if (eff && eff.j < eff.frames.length) {
      const x = eff.frames[eff.j++];
      chip[2 * eff.ch] = x.tone & 0xff;
      chip[2 * eff.ch + 1] = x.tone >> 8;
      chip[8 + eff.ch] = x.volume;
      chip[7] = putBits(chip[7], eff.ch, x.toneOff, x.noiseOff);
      if (!x.noiseOff) chip[6] = x.noise;
      else if (fin && wasHiss) chip[6] = last[6];
      wasHiss = !x.noiseOff;
    } else if (eff) {
      if (fin) {
        chip[8 + eff.ch] = 0;
        chip[7] = putBits(chip[7], eff.ch, true, true);
      }
      eff = null;
      wasHiss = false;
    }
    const f = new Uint8Array(14);
    f.set(chip);
    f[13] = r13;
    out.push(f);
  }
  return { frames: out, channels, held };
}

// The build in the core: Start, then before each Play call the game's calls
// (Effect with A = the number and B = shift, or Stop), then Play. Each Play
// call's writes are split where the player reaches its step 5 (the label
// efx): the writes before are the music's.
function runCore(b, count, calls, opts) {
  const o = opts || {};
  const m = z80.createMachine({ model: b.model });
  m.load(ORIGIN, b.bin);
  m.call(b.pl.start);
  const efx = b.pl.labels.efx;
  let split = -1;
  const step = m.step;
  m.step = (i) => { if (split < 0 && m.cpu.getState().pc === efx) split = m.writes.length; return step(i); };
  const res = { frames: [], calls: [], splits: [], channels: [], effectNow: [], stacks: [] };
  for (let k = 0; k < count; k++) {
    for (const call of calls[k] || []) {
      const c = call !== null && typeof call === 'object' ? call.n : call;
      if (c === 'stop') { m.call(b.pl.stop); continue; }
      const before = m.state();
      const shift = typeof call === 'object' ? call.b || 0 : o.shift === undefined ? 0 : o.shift;
      const x = m.call(b.pl.effect, { registers: { a: c, b: shift & 0xff } });
      const after = m.state();
      if (c >= 1 && c <= b.effects.length) res.channels.push(m.peek(b.pl.effectChannel));
      if (o.state) o.state(before, after, x);
    }
    split = -1;
    const x = m.call(b.pl.play);
    res.calls.push(x);
    res.splits.push(split < 0 ? x.writes.length : split);
    res.frames.push(z80.snapshot(m.ay.regs, x.writes));
    res.effectNow.push(m.peek(b.pl.effectNow));
  }
  res.m = m;
  return res;
}

function sameFrames(actual, expected, what) {
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} R${r}: ${actual[i][r]} against ${expected[i][r]}`);
  }
}

// Test 2 for an effect build: the music's writes (before step 5) in 6.5's
// order and never to a register the effect holds (its channel while it
// plays; R6 on a frame after one where it hissed); the effect's writes only
// to its channel, a channel handed back, and R6; R7 last, at most once.
const MUSIC_ORDER = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 13];
function checkEffectWrites(r, held, what) {
  r.calls.forEach((x, i) => {
    const music = x.writes.slice(0, r.splits[i]);
    const rest = x.writes.slice(r.splits[i]);
    let at = -1;
    for (const w of music) {
      const o = MUSIC_ORDER.indexOf(w.reg);
      if (o <= at) throw new Error(`${what}: Play call ${i}: the music writes R${w.reg} out of order`);
      at = o;
      if (held[i] && held[i].has(w.reg)) throw new Error(`${what}: Play call ${i}: the music writes R${w.reg}, which the effect holds`);
    }
    rest.forEach((w, j) => {
      if (w.reg === 7 && j !== rest.length - 1) throw new Error(`${what}: Play call ${i}: R7 is not last`);
      if (w.reg > 10) throw new Error(`${what}: Play call ${i}: the effect part writes R${w.reg}`);
    });
    if (x.writes.filter((w) => w.reg === 7).length > 1) throw new Error(`${what}: Play call ${i}: R7 written twice`);
  });
}

// The game's calls of one run: each effect in turn from `from`, a gap of
// `gap` frames between starts, then Effect 0, a replacement while one plays,
// a number past the count.
function schedule(b, from, gap, count) {
  const calls = {};
  let e = 1;
  for (let k = from; k < count - 4; k += gap) { calls[k] = [e]; e = e % b.effects.length + 1; }
  return calls;
}

function check(b, count, calls, what, opts) {
  const ref = reference(b, count, calls);
  const r = runCore(b, count, calls, opts);
  sameFrames(r.frames, ref.frames, what);
  expect(r.channels, what + ': the channels chosen').toEqual(ref.channels);
  // test 6: the model exact on every frame
  const model = F.playMixed(b.packed, count, { fade: !!(opts && opts.fade), effects: Object.assign({ calls: (k) => calls[k] }, b.fx) });
  for (let k = 0; k < count; k++) {
    if (model.times[k] !== r.calls[k].tstates) throw new Error(`${what}: Play call ${k}: the model gives ${model.times[k]} T, the core ${r.calls[k].tstates}`);
  }
  // test 2
  checkEffectWrites(r, ref.held, what);
  return { ref, r, model };
}

module.exports = { MACHINES, NO_WRITE, ORIGIN, WORK, onMachine, build, songFrame, effectFrames, reference, runCore, sameFrames, MUSIC_ORDER, checkEffectWrites, schedule, check };
