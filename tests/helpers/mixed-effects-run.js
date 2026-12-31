// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's effect builds in the test-only Z80 core (docs/specs/
// mixed-player-spec.md 12 and section 15, tests 2, 6 and 11): one build of a
// song with an effect bank, the reference frames written from the rule (the
// song's frames with the effect put over its channel; an effect of
// changeable pitch at its shift by the tool's own preview rule), the run in
// the core with the game's calls before each Play call, and the checks of
// the frames, the T-states and the writes (the one complete player's 14
// pairs every call, EXP-044). Shared by the effect tests.
'use strict';
const { expect } = require('./harness.js');
const z80 = require('./z80-harness.js');
const { sameFrames, checkWrites } = require('./mixed-songs.js');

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
  const pl = F.mixedPlayer(packed, { origin: ORIGIN, work: WORK, effects: fx });
  // the player, then the song: its description, the bank and the list, the data
  const bin = new Uint8Array(pl.size + pl.song.length);
  bin.set(pl.bytes, 0);
  bin.set(pl.song, pl.songAt - ORIGIN);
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
  // The game's Effect is taken at the next Play call (the one player's
  // request, EXP-044): of several in one frame only the last counts.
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
      }
    }
    const asked = (calls[k] || []).filter((x) => x !== 'stop');
    if (asked.length && eff && eff.j === 0) channels.push(eff.ch);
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
// (Effect with A = the number and B = shift, or Stop), then Play. The
// effect's channel is read after the Play call that takes the Effect.
function runCore(b, count, calls, opts) {
  const o = opts || {};
  const m = z80.createMachine({ model: b.model });
  m.load(ORIGIN, b.bin);
  m.call(b.pl.start);
  // atCall: Effect now and Effect channel read straight after each Effect call (12.3 point 2)
  const res = { frames: [], calls: [], channels: [], effectNow: [], stacks: [], atCall: [] };
  for (let k = 0; k < count; k++) {
    let last = null;
    for (const call of calls[k] || []) {
      const c = call !== null && typeof call === 'object' ? call.n : call;
      if (c === 'stop') { m.call(b.pl.stop); continue; }
      const before = m.state();
      const shift = typeof call === 'object' ? call.b || 0 : o.shift === undefined ? 0 : o.shift;
      const x = m.call(b.pl.effect, { registers: { a: c, b: shift & 0xff } });
      const after = m.state();
      last = c;
      res.atCall.push({ frame: k, n: c, now: m.peek(b.pl.effectNow), channel: m.peek(b.pl.effectChannel) });
      if (o.state) o.state(before, after, x);
    }
    const x = m.call(b.pl.play);
    if (last !== null && last >= 1 && last <= b.effects.length) {
      res.channels.push(m.peek(b.pl.effectChannel));
      res.atCall[res.atCall.length - 1].played = m.peek(b.pl.effectChannel);
    }
    res.calls.push(x);
    res.frames.push(z80.snapshot(m.ay.regs, x.writes));
    res.effectNow.push(m.peek(b.pl.effectNow));
  }
  res.m = m;
  return res;
}

// Test 2 for an effect build, for the one complete player (EXP-044): every
// Play call writes all 14 pairs once, in 6.5's order, R7 last, from one
// buffer the music and the effect fill; the earlier check of the music's
// writes apart from the effect's (split at step 5) gives way to it, as the
// player no longer writes the chip while it reads. What the effect holds is
// checked by the frames: the chip after each call equals the reference.
const MUSIC_ORDER = [0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 13];
function checkEffectWrites(r, held, what) {
  checkWrites(r.calls.map((x) => x.writes), null, null, what);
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
  const model = F.playMixed(b.packed, count, { songAt: b.pl.songAt, effects: Object.assign({ calls: (k) => calls[k] }, b.fx) });
  for (let k = 0; k < count; k++) {
    if (model.times[k] !== r.calls[k].tstates) throw new Error(`${what}: Play call ${k}: the model gives ${model.times[k]} T, the core ${r.calls[k].tstates}`);
  }
  // test 2
  checkEffectWrites(r, ref.held, what);
  return { ref, r, model };
}

module.exports = { MACHINES, NO_WRITE, ORIGIN, WORK, onMachine, build, songFrame, effectFrames, reference, runCore, sameFrames, MUSIC_ORDER, checkEffectWrites, schedule, check };
