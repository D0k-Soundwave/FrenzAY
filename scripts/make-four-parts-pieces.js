// SPDX-License-Identifier: GPL-3.0-or-later
// Makes the four-parts listening pieces of docs/design/four-parts-listening.md:
// one short tune, played each time with a different way of fitting four
// parts onto one chip, rendered by the app's own engine with the AY and with
// the YM. A development tool: the app never loads it. Run with
//   node scripts/make-four-parts-pieces.js [--only 05,08c,...]
//
// Written to capture-out/listening/ (not kept in the repository):
//   batch-NN-YYYY-MM-DD/                   one folder per render (section 4)
//   lp-NN-name-ay.wav, lp-NN-name-ym.wav   44,100 a second, 16 bits, ACB
//   listing.txt                            each piece: its frames, how its
//                                          channels are used, what was left out
//
// Every piece is written by hand here as register frames, one frame at a
// time; no allocator is used. The sounds follow
// docs/design/presets/real-instruments.md (Flute, Bass guitar (picked),
// Electric piano, Rock kit), worked out frame by frame below.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, ROOT } = require('./app-loader.js');

const App = loadApp(['formats']);
const core = App.core;

// ---- Timing (four-parts-listening.md section 1) ----------------------------
const STEP = 6;                 // frames a step [C: 50 x 60 / (125 x 4) = 6]
const BAR = 16 * STEP;          // 96 frames
const PASS = 4 * BAR;           // 384 frames, one time through the 4 bars
const FRAMES = 2 * PASS;        // played twice: 768 frames
const MACHINE = 'ZX128';
const CLOCK = core.CLOCKS[MACHINE];
const RATE = core.frameRate(MACHINE);

// ---- The tune (section 2) ---------------------------------------------------
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(name) {
  if (typeof name === 'number') return name;
  const m = /^([A-G])(#?)(-?\d)$/.exec(name);
  if (!m) throw new Error('not a note: ' + name);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] ? 1 : 0);
}

// [note, start step, length in steps]
const TUNE = [
  [['A4', 0, 4], ['C5', 4, 2], ['E5', 6, 2], ['D5', 8, 4], ['C5', 12, 4]],
  [['A4', 0, 6], ['F4', 6, 2], ['A4', 8, 2], ['C5', 10, 2], ['D5', 12, 4]],
  [['E5', 0, 4], ['D5', 4, 2], ['C5', 6, 2], ['G4', 8, 4], ['E4', 12, 4]],
  [['D5', 0, 6], ['B4', 6, 2], ['G4', 8, 4]],
];
const BASS_ROOTS = ['A2', 'F2', 'C3', 'G2'];
const BASS_STEPS = [[0, 3], [6, 2], [8, 3], [12, 2]];
const CHORDS = [['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['C3', 'E3', 'G3'], ['G3', 'B3', 'D4']];
// Loudness of each part (section 2, [A] a starting balance).
const LOUD = { tune: 13, chords: 10, bass: 14, drums: 15, echo: 9 };

// A note: { midi, on, off } in frames; sounding from on, held until off.
function notesOf(bars) {
  const out = [];
  for (let pass = 0; pass < 2; pass++) {
    bars.forEach((list, bar) => {
      for (const [name, start, length] of list) {
        const on = pass * PASS + bar * BAR + start * STEP;
        out.push({ midi: midi(name), on, off: on + length * STEP });
      }
    });
  }
  return out;
}
const tuneNotes = () => notesOf(TUNE);
const bassNotes = (roots) => notesOf((roots || BASS_ROOTS).map((root) => BASS_STEPS.map(([s, l]) => [root, s, l])));
// The chord of each bar, held the whole bar: { notes: [midi x3], on, off }.
function chordNotes(steps, chordList) {
  const out = [];
  for (let pass = 0; pass < 2; pass++) {
    (chordList || CHORDS).forEach((names, bar) => {
      const list = steps || [[0, 16]];
      for (const [s, l] of list) {
        const on = pass * PASS + bar * BAR + s * STEP;
        out.push({ chord: names.map(midi), on, off: on + l * STEP });
      }
    });
  }
  return out;
}
// The Echo part: the tune 3 steps later (section 3, piece 05).
const echoNotes = () => tuneNotes().map((n) => ({ midi: n.midi, on: n.on + 3 * STEP, off: n.off + 3 * STEP }))
  .filter((n) => n.on < FRAMES).map((n) => ({ ...n, off: Math.min(n.off, FRAMES) }));

// Drum hits: Kick on steps 0 and 8, Snare on 4 and 12, Closed hi-hat on
// every even step.
function hits(drum) {
  const steps = { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }[drum];
  const out = [];
  for (let bar = 0; bar < 8; bar++) for (const s of steps) out.push({ drum, on: bar * BAR + s * STEP });
  return out;
}

// Batch 07 (section 11): hits written as a beat's lines, one character a step
// (X strong, x normal, o soft, as in docs/design/presets/beats.md), each
// strength with its own loudness. Rock 2 as the app has it.
const ROCK2 = { kick: 'X..x..x.X..x....', snare: '....X.......X...', hat: 'xoxoxoxoxoxoxoxo' };
function beatHits(lines, strengths) {
  const out = [];
  for (let bar = 0; bar < 8; bar++) {
    for (const drum of Object.keys(lines)) {
      lines[drum].split('').forEach((ch, step) => {
        if (strengths[ch] !== undefined) out.push({ drum, on: bar * BAR + step * STEP, loud: strengths[ch] });
      });
    }
  }
  return out;
}

// What Fill for me writes (src/ui/chord-model.js notesOf and bassRoot): the
// chord's root from G3 to F#4, the Bass's from F2 to E3. For the tune's
// chords Am, F, C, G the roots are the pitch classes 9, 5, 0, 7.
const mod12 = (n) => ((n % 12) + 12) % 12;
const FILL_ROOTS = [9, 5, 0, 7];
const fillChordNames = (shift) => FILL_ROOTS.map((r) => {
  const root = 55 + mod12(r - 7) + (shift || 0);
  const minor = r === 9;
  return [root, root + (minor ? 3 : 4), root + 7];
});
const fillBassRoots = (shift) => FILL_ROOTS.map((r) => 41 + mod12(r - 5) + (shift || 0));

// ---- The sounds (real-instruments.md) --------------------------------------
const hex = (text) => text.replace('|', '').split('').map((c) => parseInt(c, 16));
const loopOf = (text) => text.indexOf('|');
function sound(def) { return { ...def, levels: hex(def.volume), loop: loopOf(def.volume) }; }
const FLUTE = sound({ volume: '69BC|C', fade: 2, vibrato: { cents: 12, hz: 5, from: 14 }, noise: { period: 1, frames: [0, 1] } });
const BASS = sound({ volume: 'FEDCBA998|7', fade: 2, noise: { period: 6, frames: [0] } });
// Batch 04 (four-parts-listening.md section 8): the two sounds as now written
// in real-instruments.md. Every earlier piece keeps the sounds above, so the
// earlier marks still compare.
const BASS_NEW = sound({ volume: 'FEEDDCCB|B', fade: 2, noise: { period: 6, frames: [0] } });
const FLUTE_NEW = sound({ ...FLUTE, noise: { period: 1, frames: [0] } });
const EPIANO = sound({ volume: 'FDCBA9988776|6', fade: 3, vibrato: { cents: 6, hz: 4, from: 6 } });
// Piece 11c: a plucked sound that fades to silence (four-parts-listening.md
// section 5: FDB97531, then 0), so its tails really are free.
const PLUCK = sound({ volume: 'FDB975310', fade: 0 });

// The level of a sound at a frame of its note: age from note-on, held for
// `held` frames. A loop repeats; with none, the last level holds. After the
// note ends, the level falls one step every `fade` frames, starting at once.
function levelAt(s, age, held) {
  const at = (a) => {
    if (a < s.levels.length) return s.levels[a];
    if (s.loop < 0) return s.levels[s.levels.length - 1];
    const span = s.levels.length - s.loop;
    return s.levels[s.loop + (a - s.loop) % span];
  };
  if (age < held) return at(age);
  if (!s.fade) return 0;
  return Math.max(0, at(held - 1) - (Math.floor((age - held) / s.fade) + 1));
}
const scaled = (loud, level) => Math.round(loud * level / 15);   // as the sequencer does

function periodOf(midiNote, cents) {
  return core.periodForFrequency(core.noteToFrequency(midiNote + (cents || 0) / 100), CLOCK);
}
// A slide in (piece 21): the note starts `cents` below its pitch and rises
// to it in a straight line over `frames` frames, as the planner does it.
function slideCents(s, age) {
  return s.slideIn && age < s.slideIn.frames ? s.slideIn.cents * (s.slideIn.frames - age) / s.slideIn.frames : 0;
}
function vibratoCents(s, age) {
  if (!s.vibrato || age < s.vibrato.from) return 0;
  return s.vibrato.cents * Math.sin(2 * Math.PI * s.vibrato.hz * (age - s.vibrato.from) / RATE);
}

// What one channel is asked to do in one frame. null means silence.
//   tone   period, or null for tone off
//   noise  period, or null for noise off
//   level  0 to 15
//   env    null, or { period, shape, restart } (level is then ignored: buzz)
//   pri    who wins the one noise generator when two want different periods
//   part   the part heard, for the listing and the tests
// The Snare outranks a hi-hat: it is the louder drum, and on its own channel
// (10b) it must not lose its hiss to a hat on another channel.
const PRI = { hiss: 4, snare: 5, kick: 3, bass: 2, tune: 1, echo: 1, chords: 0 };

// A melodic part: notes on one channel, a sound, a loudness. Frame -> ask.
// A note sounds until the next note starts (its fade included).
function melodic(notes, s, loud, part) {
  const sorted = notes.slice().sort((a, b) => a.on - b.on);
  return function (f) {
    let n = null;
    for (const x of sorted) { if (x.on <= f) n = x; else break; }
    if (!n) return null;
    const age = f - n.on;
    const level = scaled(loud, levelAt(s, age, n.off - n.on));
    if (level <= 0) return null;
    const noise = s.noise && s.noise.frames.includes(age) ? s.noise.period : null;
    return { tone: periodOf(n.midi, vibratoCents(s, age) - slideCents(s, age)), noise, level, env: null, pri: PRI[part], part, held: f < n.off, note: n.midi };
  };
}

// The chord part as a chord pattern (root, third, fifth), `speed` frames a
// note. leaveOut(f, notes) may drop notes (piece 13). snd: the sound, the
// Electric piano unless given (piece 11c).
function chordPart(notes, speed, leaveOut, snd) {
  const s = snd || EPIANO;
  const sorted = notes.slice().sort((a, b) => a.on - b.on);
  return function (f, ageOverride) {
    let n = null;
    for (const x of sorted) { if (x.on <= f) n = x; else break; }
    if (!n) return null;
    const age = ageOverride === undefined ? f - n.on : ageOverride;
    const level = scaled(LOUD.chords, levelAt(s, f - n.on, n.off - n.on));
    if (level <= 0) return null;
    const list = leaveOut ? leaveOut(f, n.chord) : n.chord;
    if (list.length === 0) return null;
    const pick = list[Math.floor(age / speed) % list.length];
    return { tone: periodOf(pick, vibratoCents(s, f - n.on)), noise: null, level, env: null, pri: PRI.chords, part: 'chords', held: f < n.off, note: pick };
  };
}

// The Rock kit. Each drum's sound frame by frame, from its hit.
function drumAsk(drum, age, opts) {
  const o = opts || {};
  if (o.attack !== undefined && age >= o.attack) return null;
  const r = drumFrame(drum, age, o);
  if (!r || o.loud === undefined) return r;
  r.level = scaled(o.loud, r.level);       // the hit's own loudness, as the planner does
  return r.level > 0 ? r : null;
}
function drumFrame(drum, age, o) {
  if (drum === 'kick') {
    const levels = hex('FFDB852');
    if (age >= levels.length) return null;
    // About 180 Hz falling to about 50 Hz over 5 frames, then held.
    const hz = 180 * Math.pow(50 / 180, Math.min(age, 4) / 4);
    return { tone: core.periodForFrequency(hz, CLOCK), noise: age === 0 ? 12 : null, level: levels[age], env: null, pri: PRI.kick, part: 'kick' };
  }
  if (drum === 'snare') {
    const levels = hex('FEDB97531');
    if (age >= levels.length) return null;
    // Tone on frames 0 and 1 only, about 200 Hz falling to 150 Hz.
    const tone = o.hissOnly || age > 1 ? null : core.periodForFrequency(age === 0 ? 200 : 150, CLOCK);
    return { tone, noise: 7, level: levels[age], env: null, pri: o.hissOnly ? PRI.hiss : PRI.snare, part: o.hissOnly ? 'hiss' : 'snare' };
  }
  const levels = hex('C61');
  if (age >= levels.length) return null;
  return { tone: null, noise: 1, level: levels[age], env: null, pri: PRI.hiss, part: 'hat' };
}

// Drums on one channel: the newest hit sounds; on a step with two hits the
// Kick or Snare is played, not the hi-hat. kinds: which drums take part.
function drumPart(kinds, opts) {
  const all = [];
  if (opts && opts.hitList) all.push(...opts.hitList);
  else for (const k of kinds) all.push(...hits(k));
  const rank = { hat: 0, snare: 1, kick: 1 };
  all.sort((a, b) => a.on - b.on || rank[a.drum] - rank[b.drum]);
  return function (f) {
    let h = null;
    for (const x of all) { if (x.on <= f) h = x; else break; }
    return h ? drumAsk(h.drum, f - h.on, h.loud === undefined ? opts : { ...opts, loud: h.loud }) : null;
  };
}

// ---- From asks to register frames ------------------------------------------
// asks: [A, B, C] for one frame (each an ask or null). last: the frame
// before, for tone periods that are not changing.
function registers(asks, last) {
  const r = new Array(14).fill(0);
  if (last) for (let i = 0; i < 6; i++) r[i] = last[i];
  // The one noise generator: the ask with the highest claim decides its
  // period; any other ask for a different period loses its noise this frame.
  let noise = null;
  let best = -1;
  asks.forEach((a) => { if (a && a.noise !== null && a.pri > best) { best = a.pri; noise = a.noise; } });
  let mixer = 0;
  let env = null;
  // Hiss on top that loses the noise generator is not heard this frame: the
  // channel plays its own part as it is (piece 10: a hi-hat on the Bass under
  // a Snare), not the part at the hiss's loudness without the hiss.
  asks = asks.map((a) => (a && a.under && a.noise !== noise ? a.under : a));
  asks.forEach((a, c) => {
    const tone = a ? a.tone : null;
    const hasNoise = a && a.noise !== null && a.noise === noise;
    // A channel with neither tone nor noise would hold its volume as a flat
    // level, a click: a drum with no tone that loses the noise is silent.
    if (a && tone === null && !hasNoise && !a.env) a = null;
    if (tone !== null) { r[2 * c] = tone & 0xFF; r[2 * c + 1] = tone >> 8; } else mixer |= 1 << c;
    if (!hasNoise) mixer |= 8 << c;
    if (a && a.env) { r[8 + c] = 0x10; env = a.env; } else r[8 + c] = a ? a.level : 0;
  });
  r[6] = noise === null ? (last ? last[6] : 0) : noise;
  r[7] = mixer;
  if (env) { r[11] = env.period & 0xFF; r[12] = env.period >> 8; r[13] = env.restart ? env.shape : 0xFF; } else {
    r[11] = last ? last[11] : 0; r[12] = last ? last[12] : 0; r[13] = 0xFF;
  }
  return r;
}

// channels: three functions, frame -> ask (or null).
function chip(channels) {
  const frames = [];
  const parts = [];
  for (let f = 0; f < FRAMES; f++) {
    const asks = channels.map((ch) => (ch ? ch(f) : null));
    frames.push(registers(asks, frames[f - 1]));
    parts.push(asks.map((a) => (a ? a.part : null)));
  }
  return { frames, parts };
}
const silentChip = () => Array.from({ length: FRAMES }, () => [0, 0, 0, 0, 0, 0, 0, 0x3F, 0, 0, 0, 0, 0, 0xFF]);

// ---- Ways of sharing --------------------------------------------------------
// Taking turns: the drums take the channel while they sound; the part they
// interrupt plays its note again (from its start) after each hit.
function takingTurns(owner, drums) {
  let back = -1;          // the last frame the drums let go of the channel
  let wasDrum = false;
  return function (f) {
    const d = drums(f);
    if (d) { wasDrum = true; return d; }
    if (wasDrum) { wasDrum = false; back = f; }
    const on = owner.startOf(f);
    if (on === null) return null;
    return owner(f, f - Math.max(on, back));
  };
}

// The chord part again, able to restart its note from any frame: the
// second argument is the age to play the note at (levels, pattern, vibrato).
function restartableChords(notes, speed) {
  const sorted = notes.slice().sort((a, b) => a.on - b.on);
  const current = (f) => { let n = null; for (const x of sorted) { if (x.on <= f) n = x; else break; } return n; };
  const fn = function (f, age) {
    const n = current(f);
    if (!n) return null;
    const a = age === null || age === undefined ? f - n.on : age;
    const level = scaled(LOUD.chords, levelAt(EPIANO, a, n.off - n.on - (f - n.on - a)));
    if (level <= 0) return null;
    const pick = n.chord[Math.floor(a / speed) % n.chord.length];
    return { tone: periodOf(pick, vibratoCents(EPIANO, a)), noise: null, level, env: null, pri: PRI.chords, part: 'chords', held: f < n.off, note: pick };
  };
  fn.startOf = (f) => { const n = current(f); return n ? n.on : null; };
  return fn;
}

// A melodic part able to restart its note from any frame, for taking turns
// (10b: the Bass). A restart after the note has ended plays nothing: the
// note is over, so the channel stays silent until the next note.
function restartableMelodic(notes, s, loud, part) {
  const sorted = notes.slice().sort((a, b) => a.on - b.on);
  const current = (f) => { let n = null; for (const x of sorted) { if (x.on <= f) n = x; else break; } return n; };
  const fn = function (f, age) {
    const n = current(f);
    if (!n) return null;
    const a = age === null || age === undefined ? f - n.on : age;
    const start = f - a;
    if (start >= n.off) return null;
    const level = scaled(loud, levelAt(s, a, n.off - start));
    if (level <= 0) return null;
    const noise = s.noise && s.noise.frames.includes(a) ? s.noise.period : null;
    return { tone: periodOf(n.midi, vibratoCents(s, a)), noise, level, env: null, pri: PRI[part], part, held: f < n.off, note: n.midi };
  };
  fn.startOf = (f) => { const n = current(f); return n ? n.on : null; };
  return fn;
}

// Hiss on top: noise-only drums mixed into a channel whose tone plays on.
// The one volume is the louder of the two. `under` is the owner's part
// alone, played instead in a frame where the hiss cannot have the noise.
function hissOnTop(owner, hiss) {
  return function (f) {
    const a = owner(f);
    const h = hiss(f);
    if (!h) return a;
    if (!a) return h;
    return { ...a, noise: h.noise, pri: h.pri, level: Math.max(a.level, h.level), part: a.part + '+' + h.part, under: a };
  };
}

// A buzz part: a note's tone period turned into the envelope (shape 8,
// a saw) in tune with it, cut when the note ends (a buzz has no fade).
// opts: restartEveryFrame, sweep (12% up and back, piece 08c), toneSharp
// (tone on at the note, one period sharp), toneAndRatio (piece 14: the tone
// on at the note and the envelope period that many times the in-tune one:
// 1 the same pitch, 2 an octave down, 4 two octaves down), lockTone (piece
// 14d: the tone's period set from the envelope period instead, so the two
// lock exactly and the pitch is a fraction off).
const SWEEP = 0.12;      // 08c (four-parts-listening.md section 5: 12%, not 3%)
function buzzBass(notes, opts) {
  const o = opts || {};
  const sorted = notes.slice().sort((a, b) => a.on - b.on);
  return function (f) {
    let n = null;
    for (const x of sorted) { if (x.on <= f) n = x; else break; }
    if (!n || f >= n.off) return null;
    // A vibrato moves the tone period, and the buzz stays in tune with it.
    const tp = periodOf(n.midi, o.vibrato ? vibratoCents({ vibrato: o.vibrato }, f - n.on) : 0);
    let period = o.toneAndRatio ? Math.max(1, Math.round(tp * o.toneAndRatio / 16)) : core.envelopePeriodForNote(tp);
    if (o.sweep) {
      const len = n.off - n.on;
      const half = len / 2;
      const t = f - n.on;
      const up = t < half ? t / half : (len - t) / half;
      period = Math.round(period * (1 + SWEEP * up));
    }
    const restart = f === n.on || !!o.restartEveryFrame;
    let tone = o.toneSharp ? tp - 1 : o.toneAndRatio ? tp : null;
    if (o.lockTone) tone = period * 16 / o.toneAndRatio;
    return { tone, noise: null, level: 15, env: { period, shape: 8, restart }, pri: PRI.bass, part: 'buzz-bass', held: true, note: n.midi };
  };
}

// The buzz voice: a buzz part played inside another part's channel, whose
// tone carries on over it. When the buzz is silent the owner plays as usual.
function buzzVoice(owner, buzz) {
  return function (f) {
    const b = buzz(f);
    const a = owner(f);
    if (!b) return a;
    return { tone: a ? a.tone : null, noise: null, level: 15, env: b.env, pri: PRI.bass, part: (a ? a.part + '+' : '') + 'buzz-bass' };
  };
}

// Placing the Echo part where it has room. The channels in `channels` are
// tried in order (piece 15: the Tune's own channel before any other). In
// each, an Echo note takes the first free frame from its start to LATE
// frames later; its sound starts there and still ends with the note.
// It plays until the next Echo note starts or the channel is needed again
// (cut short). A note that finds no free channel in time is left out.
//   channels: [{ name, owner, free(f) }]
const LATE = STEP;       // one step (four-parts-listening.md section 5)
function placeEcho(channels, flute) {
  const fl = flute || FLUTE;
  const notes = echoNotes();
  const taken = new Map();   // 'frame:channel' -> { n, start }
  const report = [];
  const used = channels.map(() => 0);
  let moved = 0;
  notes.forEach((n, i) => {
    const end = i + 1 < notes.length ? notes[i + 1].on : FRAMES;
    for (let c = 0; c < channels.length; c++) {
      for (let start = n.on; start <= n.on + LATE && start < n.off; start++) {
        if (!channels[c].free(start)) continue;
        let f = start;
        while (f < end && channels[c].free(f)) { taken.set(f + ':' + c, { n, start }); f++; }
        used[c]++;
        const late = start - n.on;
        if (late) moved++;
        const short = Math.max(0, n.off - f);
        const said = [];
        if (late) said.push('moved ' + late + ' frames later');
        if (short) said.push('cut ' + short + ' frames short');
        if (said.length) report.push(where(n) + ' in ' + channels[c].name + ', ' + said.join(', '));
        return;
      }
    }
    report.push(where(n) + ': left out, no room');
  });
  const summary = channels.map((ch, c) => used[c] + ' in ' + ch.name).join(', ');
  const wrapped = channels.map((ch, c) => function (f) {
    const t = taken.get(f + ':' + c);
    if (!t) return ch.owner(f);
    const age = f - t.start;
    const level = scaled(LOUD.echo, levelAt(fl, age, t.n.off - t.start));
    if (level <= 0) return ch.owner(f);
    const noise = fl.noise.frames.includes(age) ? fl.noise.period : null;
    return { tone: periodOf(t.n.midi, vibratoCents(fl, age)), noise, level, env: null, pri: PRI.echo, part: 'echo' };
  });
  const placed = used.reduce((x, y) => x + y, 0);
  return { channels: wrapped, report, placed, total: notes.length, summary: summary + '; ' + moved + ' moved later' };
}
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
function where(n) {
  const name = NAMES[n.midi % 12] + (Math.floor(n.midi / 12) - 1);
  const pass = Math.floor(n.on / PASS) + 1;
  const bar = Math.floor((n.on % PASS) / BAR) + 1;
  const step = (n.on % BAR) / STEP;
  return 'Echo ' + name + ' (pass ' + pass + ', bar ' + bar + ', step ' + step + ')';
}

// What the sweep of 08c comes to: the envelope period is a whole number.
function sweepNote() {
  const parts = BASS_ROOTS.map((name) => {
    const ep = core.envelopePeriodForNote(periodOf(midi(name)));
    return name + ' ' + ep + ' to ' + Math.round(ep * (1 + SWEEP));
  });
  return 'The envelope period is a whole number, so the ' + Math.round(SWEEP * 100) + '% sweep moves in whole steps: ' + parts.join(', ') +
    ' [C: tone period / 16, then x ' + (1 + SWEEP) + ', rounded].';
}

// The envelope periods piece 14 uses, for the listing. locked (14d): the
// tone set from the envelope period, with how far that is from the note.
function ratioNote(ratio, locked) {
  if (locked) {
    return 'Locked tone periods: ' + BASS_ROOTS.map((name) => {
      const tp = periodOf(midi(name));
      const ep = Math.round(tp * ratio / 16);
      const lock = ep * 16 / ratio;
      const cents = 1200 * Math.log2(tp / lock);
      return name + ' envelope ' + ep + ', tone ' + lock + ' for ' + tp + ' (' + (cents >= 0 ? '+' : '') + cents.toFixed(1) + ' cents)';
    }).join('; ') + ' [C: envelope period = tone period x ' + ratio + ' / 16, rounded; tone = envelope x 16 / ' + ratio +
      '; cents = 1200 x log2(in-tune period / locked period)].';
  }
  return 'Envelope periods: ' + BASS_ROOTS.map((name) => {
    const tp = periodOf(midi(name));
    return name + ' tone ' + tp + ', envelope ' + Math.round(tp * ratio / 16);
  }).join('; ') + ' [C: tone period x ' + ratio + ' / 16, rounded].';
}

// ---- The pieces (section 3) -------------------------------------------------
function buildPieces() {
  const tune = melodic(tuneNotes(), FLUTE, LOUD.tune, 'tune');
  const bass = melodic(bassNotes(), BASS, LOUD.bass, 'bass');
  const chords = (speed) => chordPart(chordNotes(), speed || 1);
  const allDrums = () => drumPart(['kick', 'snare', 'hat']);
  const pieces = [];
  const add = (id, name, layout, chips, notes) => pieces.push({ id, name, layout, chips, notes: notes || [] });

  add('00', 'ideal', 'Chip 1: A Tune, B Chords, C Bass. Chip 2: C Drums (the centre, as a fourth channel), A and B silent.',
    [chip([tune, chords(), bass]).frames, chip([null, null, allDrums()]).frames]);
  add('01', 'three-parts', 'A Tune, B Chords, C Bass. No drums.', [chip([tune, chords(), bass]).frames]);
  add('02', 'taking-turns', 'A Tune, B Chords with all the drums taking turns (the chord starts again after each hit), C Bass.',
    [chip([tune, takingTurns(restartableChords(chordNotes(), 1), allDrums()), bass]).frames]);
  add('03', 'hiss-on-top', 'A Tune, B Chords with the Kick taking turns, C Bass with the hi-hats and a hiss-only Snare on top.',
    [chip([tune, takingTurns(restartableChords(chordNotes(), 1), drumPart(['kick'])),
      hissOnTop(bass, drumPart(['snare', 'hat'], { hissOnly: true }))]).frames]);
  add('04a', 'buzz-voice-related', 'A Tune, B Chords with the bass as a buzz (shape 8, in tune with the bass note) under the chord pattern, C Drums.',
    [chip([tune, buzzVoice(chords(), buzzBass(bassNotes())), allDrums()]).frames]);
  add('04b', 'buzz-voice-unrelated', 'A Tune with the bass as a buzz under it, B Chords, C Drums.',
    [chip([buzzVoice(tune, buzzBass(bassNotes())), chords(), allDrums()]).frames]);

  // 05: chords as stabs on steps 0-1, 6-7 and 10-11, cut at their end so the
  // gaps between them are silent; the Echo goes into those gaps.
  const stabs = chordPart(chordNotes([[0, 2], [6, 2], [10, 2]]), 1);
  const stabsCut = (f) => { const a = stabs(f); return a && a.held ? a : null; };
  const p05 = placeEcho([{ name: 'B', owner: stabsCut, free: (f) => !stabsCut(f) }]);
  add('05', 'gap-filling', 'A Tune, B Chords as stabs (steps 0-1, 6-7, 10-11, each cut at its end) with the Echo in the gaps, C Bass. No drums.',
    [chip([tune, p05.channels[0], bass]).frames], [p05.placed + ' of ' + p05.total + ' Echo notes placed (' + p05.summary + ').'].concat(p05.report));

  add('06a', 'chord-speed-1', 'As 01, the chord pattern at 1 frame a note.', [chip([tune, chords(1), bass]).frames]);
  add('06b', 'chord-speed-2', 'As 01, the chord pattern at 2 frames a note.', [chip([tune, chords(2), bass]).frames]);
  add('06c', 'chord-speed-3', 'As 01, the chord pattern at 3 frames a note.', [chip([tune, chords(3), bass]).frames]);

  // 07: the Chords channel gives every other frame to the Echo while an Echo
  // note sounds. The chord pattern moves on only on its own frames.
  const echoAlone = melodic(echoNotes(), FLUTE, LOUD.echo, 'echo');
  const wholeChords = chordNotes();
  const chordAt = chordPart(wholeChords, 1);
  let chordFrames = 0;
  let chordBar = -1;
  const fast = (f) => {
    const bar = Math.floor(f / BAR);
    if (bar !== chordBar) { chordBar = bar; chordFrames = 0; }
    const e = echoAlone(f);
    if (e && f % 2 === 1) return e;
    const a = chordAt(f, chordFrames);
    chordFrames++;
    return a;
  };
  add('07', 'fast-sharing', 'A Tune, B Chords and Echo taking a frame each in turn (the chords have every frame while no Echo note sounds), C Bass. No drums.',
    [chip([tune, fast, bass]).frames]);

  add('08a', 'buzz-bass', 'A Tune, B Chords, C Bass as a buzz alone (shape 8, tone off), cut at the end of each note. No drums.',
    [chip([tune, chords(), buzzBass(bassNotes())]).frames]);
  add('08b', 'buzz-restart', 'As 08a, the envelope shape written (restarting the buzz) every frame.',
    [chip([tune, chords(), buzzBass(bassNotes(), { restartEveryFrame: true })]).frames]);
  add('08c', 'buzz-sweep', 'As 08a, the envelope period rising 12% over the first half of each note and falling back over the second.',
    [chip([tune, chords(), buzzBass(bassNotes(), { sweep: true })]).frames],
    [sweepNote()]);
  add('08d', 'buzz-beating', 'As 08a with the tone on at the bass note, one period sharp (tone period one less).',
    [chip([tune, chords(), buzzBass(bassNotes(), { toneSharp: true })]).frames]);

  // 09: acid. A2 on every step, the envelope (shape 8) at the note, the tone
  // starting S semitones above and dropping 3 a frame to 12 above.
  const A2 = midi('A2');
  const acid = (f) => {
    const age = f % STEP;
    const bar = Math.floor(f / BAR) % 4;
    const S = [32, 36, 40, 48][bar];
    const semis = Math.max(12, S - 3 * age);
    return { tone: periodOf(A2 + semis), noise: null, level: 15, env: { period: core.envelopePeriodForNote(periodOf(A2)), shape: 8, restart: age === 0 }, pri: PRI.bass, part: 'acid' };
  };
  add('09', 'acid', 'A Tune, B Chords, C the acid bass line (A2 on every step). No drums.', [chip([tune, chords(), acid]).frames],
    ['Each note is 6 frames, so the tone falls 15 semitones (frames 0 to 5) and never reaches 12 above: it ends 17, 21, 25 and 33 above in bars 1 to 4. [C: S - 3 x 5]']);

  // 11 and 11b: tail sharing. A channel is free for the Echo where its own
  // part has faded below a loudness (or is silent): 5 in 11, 2 in 11b. The
  // Tune's channel is tried first.
  const tails = (id, name, below, said, snd, soundWords) => {
    const chordsOwner = snd ? chordPart(chordNotes(), 1, null, snd) : chords();
    const p = placeEcho([
      { name: 'A', owner: tune, free: (f) => { const a = tune(f); return !a || a.level < below; } },
      { name: 'B', owner: chordsOwner, free: (f) => { const a = chordsOwner(f); return !a || a.level < below; } },
    ]);
    add(id, name, 'A Tune, B Chords (whole bars, ' + (soundWords || 'as 01') + '), C Bass; the Echo placed where the Tune or the Chords have faded below loudness ' + below + '. No drums.',
      [chip([p.channels[0], p.channels[1], bass]).frames],
      [p.placed + ' of ' + p.total + ' Echo notes placed (' + p.summary + ').', said].concat(p.report));
  };
  tails('11', 'tail-sharing', 5, 'The Electric piano holds at loudness 4 from frame 10 of each chord [C: level 6 x 10 / 15 = 4], so the Echo notes land in the Chords channel and cut the chord there.');
  tails('11b', 'tail-sharing-strict', 2, 'The Electric piano holds at loudness 4 [C: 6 x 10 / 15] and the Flute at 10 [C: 12 x 13 / 15], so neither is ever below 2 while it holds a note: an Echo note finds room only where one of them has stopped or faded after its note ended.');

  tails('11c', 'tail-sharing-fading', 2, 'The pluck falls 10, 9, 7, 6, 5, 3, 2, 1 [C: FDB97531 x 10 / 15, rounded] and is silent from frame 8 of each chord, so the Chords channel is free from frame 7 of every bar.',
    PLUCK, 'played by a pluck fading to silence, FDB97531 then 0');

  add('12', 'attack-only', 'As 02, each drum kept to its first 2 frames.',
    [chip([tune, takingTurns(restartableChords(chordNotes(), 1), drumPart(['kick', 'snare', 'hat'], { attack: 2 })), bass]).frames]);

  // 13: the chord pattern leaves out a note the Tune or the Bass is playing
  // (the same note in any octave) at that moment.
  const tuneHeld = melodic(tuneNotes(), FLUTE, LOUD.tune, 'tune');
  const bassHeld = melodic(bassNotes(), BASS, LOUD.bass, 'bass');
  let emptied = 0;
  const shared = chordPart(chordNotes(), 1, (f, list) => {
    const playing = [tuneHeld(f), bassHeld(f)].filter((a) => a && a.held).map((a) => a.note % 12);
    const left = list.filter((m) => !playing.includes(m % 12));
    if (left.length === 0) emptied++;
    return left;
  });
  const c13 = chip([tune, shared, bass]);
  add('13', 'shared-chord-notes', 'A Tune, B Chords leaving out notes the Tune or the Bass plays, C Bass. No drums.', [c13.frames],
    [emptied + ' frames where all three chord notes were already playing, so the Chords channel is silent.']);

  // 14: the buzz-bass timbre. The Bass alone on C as tone plus buzz: the tone
  // plays the note, the buzz (shape 8) is locked to it at the same pitch, an
  // octave down and two octaves down. Cut at the end of each note.
  for (const [id, ratio, words] of [['14a', 1, 'the same pitch'], ['14b', 2, 'an octave down (envelope period twice)'], ['14c', 4, 'two octaves down (envelope period four times)']]) {
    add(id, 'envelope-ratio-' + ratio, 'A Tune, B Chords, C Bass as tone plus buzz (shape 8): the tone plays the bass note and the buzz is locked to it at ' + words + '. Cut at the end of each note. No drums.',
      [chip([tune, chords(), buzzBass(bassNotes(), { toneAndRatio: ratio })]).frames], [ratioNote(ratio)]);
  }

  add('14d', 'envelope-ratio-2-locked', 'As 14b (the buzz an octave down), with the tone period set from the buzz period (tone = envelope x 8), so the two lock exactly and the pitch is a fraction off. No drums.',
    [chip([tune, chords(), buzzBass(bassNotes(), { toneAndRatio: 2, lockTone: true })]).frames], [ratioNote(2, true)]);

  // 15: self-echo. The Echo goes first into the Tune channel where the Tune is
  // not holding a note (its fade is cut), then into the Bass channel likewise.
  const p15 = placeEcho([
    { name: 'A', owner: tune, free: (f) => { const a = tune(f); return !a || !a.held; } },
    { name: 'C', owner: bass, free: (f) => { const a = bass(f); return !a || !a.held; } },
  ]);
  add('15', 'self-echo', 'A Tune, B Chords, C Bass; the Echo in the Tune channel where it is not holding a note, then in the Bass channel likewise. No drums.',
    [chip([p15.channels[0], chords(), p15.channels[1]]).frames], [p15.placed + ' of ' + p15.total + ' Echo notes placed (' + p15.summary + ').',
      'The Tune rests only in bar 4, steps 12 to 15; an Echo note may now start up to 6 frames late to reach it.'].concat(p15.report));

  // 16: hopping mid-note. Each bar's chord moves channel at step 8 without
  // starting again; the Bass takes the channel the chord leaves.
  const hopChords = chords();
  const inFirstHalf = (f) => (f % BAR) < 8 * STEP;
  const hop = (from, to) => (c) => (f) => {
    if (c === from) return inFirstHalf(f) ? hopChords(f) : bass(f);
    if (c === to) return inFirstHalf(f) ? bass(f) : hopChords(f);
    return tune(f);
  };
  const ac = hop(0, 2);
  add('16a', 'hop-a-to-c', 'Each chord starts on A and moves to C (the centre) at step 8, carrying on; the Bass plays on C, then on A; B Tune. No drums.',
    [chip([ac(0), ac(1), ac(2)]).frames]);
  const ab = hop(0, 1);
  add('16b', 'hop-a-to-b', 'Each chord starts on A and moves to B (from left to right) at step 8, carrying on; the Bass plays on B, then on A; C Tune. No drums.',
    [chip([ab(0), ab(1), ab(2)]).frames]);

  add('10', 'best-by-hand', 'A Tune, B Chords with the Kick and Snare taking turns, C Bass with the hi-hats as hiss on top.',
    [chip([tune, takingTurns(restartableChords(chordNotes(), 1), drumPart(['kick', 'snare'])), hissOnTop(bass, drumPart(['hat']))]).frames]);

  // ---- Batch 04 (section 8): each changes one thing from the piece it is
  // judged against.
  add('01b', 'three-parts-new-bass', 'As 01, the Bass guitar (picked) as now written: FEEDDCCB, holding at B (01 held at 7). No drums.',
    [chip([tune, chords(), melodic(bassNotes(), BASS_NEW, LOUD.bass, 'bass')]).frames],
    ['The Bass holds at loudness 10, against 7 in 01 [C: 14 x 11 / 15 = 10.3 and 14 x 7 / 15 = 6.5, rounded].']);

  const tuneNew = melodic(tuneNotes(), FLUTE_NEW, LOUD.tune, 'tune');
  const p05b = placeEcho([{ name: 'B', owner: stabsCut, free: (f) => !stabsCut(f) }], FLUTE_NEW);
  add('05b', 'gap-filling-new-flute', 'As 05, the Flute\'s breath on frame 0 only (05 breathed on frames 0 and 1), in the Tune and in the Echo. No drums.',
    [chip([tuneNew, p05b.channels[0], bass]).frames], [p05b.placed + ' of ' + p05b.total + ' Echo notes placed (' + p05b.summary + ').'].concat(p05b.report));

  add('02b', 'taking-turns-kick-snare', 'As 02 with no hi-hats: A Tune, B Chords with only the Kick and the Snare taking turns, C Bass.',
    [chip([tune, takingTurns(restartableChords(chordNotes(), 1), drumPart(['kick', 'snare'])), bass]).frames]);

  add('10b', 'best-by-hand-centre-drums', 'A Tune; B Chords with the hi-hats kept to 2 frames taking turns; C Bass with the Kick and the Snare taking turns (the Bass plays its note again from its start after each hit), so the main drums are in the centre.',
    [chip([tune, takingTurns(restartableChords(chordNotes(), 1), drumPart(['hat'], { attack: 2 })),
      takingTurns(restartableMelodic(bassNotes(), BASS, LOUD.bass, 'bass'), drumPart(['kick', 'snare']))]).frames],
    ['On a step with the Kick and a hi-hat (steps 0 and 8), the hi-hat has the noise generator, so the Kick plays its first frame without its click, as in 10.',
      'On a step with the Snare and a hi-hat (steps 4 and 12), the Snare has the noise generator and the hi-hat is silent.',
      'A Bass note the Kick or the Snare interrupts plays again from its start, pick included; one that has ended by then stays silent.']);

  // ---- Batch 05 (section 9): the kept ways together, judged against 00.
  // 10c: piece 12's drums (every drum taking turns with the Chords, kept to
  // its first 2 frames) with the new Flute and the new Bass guitar.
  const bassNew = melodic(bassNotes(), BASS_NEW, LOUD.bass, 'bass');
  const keptDrums = () => takingTurns(restartableChords(chordNotes(), 1), drumPart(['kick', 'snare', 'hat'], { attack: 2 }));
  add('10c', 'kept-ways', 'A Tune (the Flute, breath on frame 0 only); B Chords with every drum taking turns, each kept to its first 2 frames, as in 12; C Bass (the Bass guitar holding at B). The Snare before a hi-hat for the noise, as in batch 04.',
    [chip([tuneNew, keptDrums(), bassNew]).frames],
    ['Only the sounds differ from 12: the Tune and the Bass are 05b\'s Flute and 01b\'s Bass guitar.']);

  // 10d: 10c with the Echo (the new Flute). It goes first into a faded tail,
  // as in 11: the Tune channel, then the Chords channel, wherever its part is
  // below loudness 5 or silent. Where neither has room it goes into a gap,
  // as in 05: the Bass channel where the Bass is silent. The Chords channel
  // takes turns with the drums from frame to frame, so its frames are worked
  // out once, in order, before the Echo looks for room.
  const fixed = (fn) => { const at = Array.from({ length: FRAMES }, (_, f) => fn(f)); return (f) => at[f]; };
  const keptB = fixed(keptDrums());
  const p10d = placeEcho([
    { name: 'A', owner: tuneNew, free: (f) => { const a = tuneNew(f); return !a || a.level < 5; } },
    { name: 'B', owner: keptB, free: (f) => { const a = keptB(f); return !a || a.level < 5; } },
    { name: 'C', owner: bassNew, free: (f) => !bassNew(f) },
  ], FLUTE_NEW);
  // What room there is, for the listing: the quietest the Chords channel
  // gets, and the frames where the Tune has faded below 5 or the Bass is silent.
  const lowestB = Math.min(...Array.from({ length: FRAMES }, (_, f) => { const a = keptB(f); return a ? a.level : 0; }));
  const tuneRoom = Array.from({ length: FRAMES }, (_, f) => f).filter((f) => { const a = tuneNew(f); return !a || a.level < 5; });
  const bassGaps = Array.from({ length: FRAMES }, (_, f) => f).filter((f) => !bassNew(f)).length;
  const p10dNotes = [p10d.placed + ' of ' + p10d.total + ' Echo notes placed (' + p10d.summary + ').'];
  if (p10d.placed === 0) {
    p10dNotes.push('So 10d plays exactly as 10c: by these rules the Echo finds no room.',
      'The Chords channel is never below loudness ' + lowestB + ': a drum comes every 2 steps (12 frames), and the chord starts again after each one, so it never reaches its quiet hold of 4 ' +
        '[C: the Electric piano at loudness 10 plays 10, 9, 8, 7, 7, 6, 6, 5, 5, 5 over the 10 frames between hits: FDCBA99887 x 10 / 15, rounded].',
      'The Tune is below 5 or silent on ' + tuneRoom.length + ' frames, only in its rest at the end of bar 4 (frames ' + tuneRoom.filter((f) => f < FRAMES / 2).slice(0, 1) + ' to ' +
        tuneRoom.filter((f) => f < FRAMES / 2).slice(-1) + ' of each pass), later than the last Echo note of the bar can start. The Bass is silent on ' + bassGaps + ' frames.');
  }
  add('10d', 'kept-ways-with-echo', 'As 10c, with the Echo (the same Flute) as a fifth part: first in a faded tail, as in 11 (the Tune channel, then the Chords channel, where its part is below loudness 5 or silent), then in a gap, as in 05 (the Bass channel where the Bass is silent).',
    [chip(p10d.channels).frames], p10dNotes.concat(p10d.report));

  // ---- Batch 06 (section 10). 10e: as 10c, but after each drum's 2 frames
  // the Chords come back at the point of their own volume shape (and chord
  // pattern) they would have reached had the drum not played, not from the
  // attack. The chord part is asked at its natural age, never restarted.
  const chordsOn = restartableChords(chordNotes(), 1);
  const drumsKept = drumPart(['kick', 'snare', 'hat'], { attack: 2 });
  const carryOn = (f) => drumsKept(f) || chordsOn(f);
  add('10e', 'kept-ways-chord-carries-on', 'As 10c, but the Chords carry on after each drum instead of restarting: after a drum\'s 2 frames the chord plays at the loudness and chord note it would have had if the drum had not played.',
    [chip([tuneNew, carryOn, bassNew]).frames],
    ['Only the Chords channel differs from 10c: the Tune, the Bass and every drum are the same, frame for frame.']);

  // 10f: 10e with the Echo, placed as in 10d: faded tails first (a part
  // below loudness 5 or silent: the Tune channel, then the Chords channel),
  // then gaps (the Bass channel where the Bass is silent).
  const carryB = fixed(carryOn);
  const p10f = placeEcho([
    { name: 'A', owner: tuneNew, free: (f) => { const a = tuneNew(f); return !a || a.level < 5; } },
    { name: 'B', owner: carryB, free: (f) => { const a = carryB(f); return !a || a.level < 5; } },
    { name: 'C', owner: bassNew, free: (f) => !bassNew(f) },
  ], FLUTE_NEW);
  const lowestCarry = Math.min(...Array.from({ length: FRAMES }, (_, f) => { const a = carryB(f); return a ? a.level : 0; }));
  const carryLow = Array.from({ length: FRAMES }, (_, f) => f).filter((f) => { const a = carryB(f); return !a || a.level < 5; }).length;
  const p10fNotes = [p10f.placed + ' of ' + p10f.total + ' Echo notes placed (' + p10f.summary + ').',
    'The Chords channel is below loudness 5 or silent on ' + carryLow + ' of ' + FRAMES + ' frames; its quietest is ' + lowestCarry + '.'];
  if (p10f.placed === 0) p10fNotes.push('So 10f plays exactly as 10e: by these rules the Echo finds no room.');
  p10fNotes.push('Every Echo note, placed or left out, is listed below.');
  const echoLines = echoNotes().map((n) => {
    const said = p10f.report.filter((r) => r.indexOf(where(n)) === 0);
    return said.length ? said[0] : where(n) + ' placed where it starts, whole';
  });
  add('10f', 'kept-ways-chord-carries-on-echo', 'As 10e, with the Echo (the same Flute) as a fifth part: first in a faded tail, as in 11 (the Tune channel, then the Chords channel, where its part is below loudness 5 or silent), then in a gap, as in 05 (the Bass channel where the Bass is silent).',
    [chip(p10f.channels).frames], p10fNotes.concat(echoLines));

  // ---- Batch 07 (section 11): settings by ear. Each changes one thing from the
  // piece it is judged against. 20, 21 and 24 are judged against 01b, so they
  // are 01b's parts (no drums) with the new Flute; 22 against 12 (12's sounds
  // and its drums taking turns, each kept to 2 frames); 23 against 10c.
  const withFlute = (extra) => melodic(tuneNotes(), sound({ ...FLUTE_NEW, ...extra }), LOUD.tune, 'tune');
  const bassGuitar = melodic(bassNotes(), BASS_NEW, LOUD.bass, 'bass');
  const vibNote = (cents, hz, from) => ['Vibrato on every Tune note: ' + cents + ' cents at ' + hz + ' a second from frame ' + from + ', in place of the Flute\'s own (12 cents at 5 a second from frame 14).'];
  for (const [id, name, cents, hz, from, how] of [
    ['20a', 'vibrato-narrow', 12, 5.5, 4, 'against 20b'], ['20b', 'vibrato-medium', 25, 5.5, 4, 'the app now, against 01b'],
    ['20c', 'vibrato-wide', 40, 5.5, 4, 'against 20b'], ['20d', 'vibrato-late', 25, 5, 14, 'against 20b']]) {
    add(id, name, 'As 01b with the new Flute (breath on frame 0 only): vibrato ' + cents + ' cents at ' + hz + ' a second from frame ' + from + ' on every Tune note (' + how + '). No drums.',
      [chip([withFlute({ vibrato: { cents, hz, from } }), chords(), bassGuitar]).frames], vibNote(cents, hz, from));
  }
  for (const [id, name, cents, frames, how] of [
    ['21a', 'slide-in-now', 100, 6, 'the app now, against 01b'], ['21b', 'slide-in-quick', 100, 3, 'against 21a'], ['21c', 'slide-in-wide', 200, 6, 'against 21a']]) {
    add(id, name, 'As 01b with the new Flute: every Tune note slides in from ' + cents + ' cents below over ' + frames + ' frames (' + how + '), and keeps the Flute\'s own vibrato. No drums.',
      [chip([withFlute({ slideIn: { cents, frames } }), chords(), bassGuitar]).frames],
      ['The slide rises in a straight line to the note; from frame ' + frames + ' the note is as in 01b with the new Flute.']);
  }
  // 22: Rock 2 (its own hits: kick 0, 3, 6, 8, 11; snare 4, 12; a hat every
  // step, normal on even steps and soft on odd) with 12's sounds; the drums
  // take turns with the Chords, each kept to its first 2 frames.
  for (const [id, name, strong, normal, soft, how] of [
    ['22a', 'hits-now', 15, 13, 10, 'the app now, against 12'], ['22b', 'hits-wider', 15, 12, 8, 'against 22a'], ['22c', 'hits-closer', 15, 14, 12, 'against 22a']]) {
    const list = beatHits(ROCK2, { X: strong, x: normal, o: soft });
    add(id, name, 'As 12 (the Flute and Bass guitar of 12, the drums taking turns with the Chords, each kept to its first 2 frames) with the drums of Rock 2: strong ' + strong + ', normal ' + normal + ', soft ' + soft + ' (' + how + ').',
      [chip([tune, takingTurns(restartableChords(chordNotes(), 1), drumPart(null, { attack: 2, hitList: list })), bass]).frames],
      ['Rock 2: Kick on steps 0, 3, 6, 8, 11 (strong on 0 and 8, normal on 3, 6, 11); Snare strong on 4 and 12; a Closed hi-hat on every step, normal on even steps and soft on odd.',
        'The drums are Rock 2\'s own, so the hits differ from 12\'s (a Kick on 3, 6, 11 and a hat on every step) as well as their strengths. Where a Kick or Snare and a hat fall on one step the Kick or Snare plays.',
        'A hit\'s loudness scales the drum\'s own frame levels [C: round(loudness x level / 15), as the planner does].']);
  }
  // 23: Fill for me's ranges. The chords of section 2 with the roots Fill for
  // me writes, in 10c's setting; the rhythm stays 10c's (a whole-bar chord,
  // the Bass on its section 2 steps) so only the pitch range differs.
  const fillPiece = (id, name, bassShift, chordShift, said) => {
    const chordList = fillChordNames(chordShift);
    const roots = fillBassRoots(bassShift);
    const drums = takingTurns(restartableChords(chordNotes(null, chordList), 1), drumPart(['kick', 'snare', 'hat'], { attack: 2 }));
    add(id, name, said, [chip([tuneNew, drums, melodic(bassNotes(roots), BASS_NEW, LOUD.bass, 'bass')]).frames],
      ['Bass roots ' + roots.map(noteName).join(', ') + '; chords ' + chordList.map((c) => c.map(noteName).join(' ')).join(' | ') + '.']);
  };
  fillPiece('23a', 'fill-now', 0, 0, 'As 10c with the Bass and Chords as Fill for me writes them now: Bass roots F2 to E3, chord roots G3 to F#4.');
  fillPiece('23b', 'fill-bass-lower', -12, 0, 'As 23a with the Bass roots an octave lower (F1 to E2).');
  fillPiece('23c', 'fill-chords-higher', 0, 12, 'As 23a with the chord roots an octave higher (G4 to F#5).');
  // 24: the Bass as a buzz bass, against 01b.
  add('24a', 'buzz-bass-plain', 'As 01b with the new Flute, the Bass as the Saw buzz bass (chip classics: shape 8, tone off, cut at the end of each note). No drums.',
    [chip([withFlute({}), chords(), buzzBass(bassNotes())]).frames]);
  add('24b', 'buzz-bass-wobble', 'As 24a, the Bass as the Wobble buzz bass: the buzz period moves 30 cents at 4 a second from the start of each note.',
    [chip([withFlute({}), chords(), buzzBass(bassNotes(), { vibrato: { cents: 30, hz: 4, from: 0 } })]).frames],
    ['The buzz period is the in-tune period of the moving pitch, rounded to a whole number each frame.']);

  return pieces;
}

// Pieces not made, and why (none at present).
const SKIPPED = [];

// ---- Writing the files ------------------------------------------------------
// Each render is a batch in its own folder (four-parts-listening.md section
// 4): capture-out/listening/batch-NN-YYYY-MM-DD/, numbered on from the last,
// holding only that render's pieces, its own listing and a copy of piece 00.
// A batch folder is never written into again.
//   --only 05,08c,...   render these pieces (and 00); all of them by default
//   --copy 01b,10c,12   also copy these pieces' files unchanged from the
//                       latest earlier batch that holds them, so every
//                       "against" piece is in the folder
function parseArgs(argv) {
  const o = { only: null, copy: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--only') o.only = argv[++i].split(',').map((x) => x.trim()).filter(Boolean);
    else if (argv[i] === '--copy') o.copy = argv[++i].split(',').map((x) => x.trim()).filter(Boolean);
    else throw new Error('unknown option: ' + argv[i]);
  }
  return o;
}

// The next batch folder's name, from the folders already there.
function nextBatch(names, date) {
  let last = 0;
  for (const name of names) {
    const m = /^batch-(\d+)-/.exec(name);
    if (m) last = Math.max(last, Number(m[1]));
  }
  return 'batch-' + String(last + 1).padStart(2, '0') + '-' + date;
}

function today() {
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}

const fileOf = (p, type) => 'lp-' + p.id + '-' + p.name + '-' + type.toLowerCase() + '.wav';

function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = path.join(ROOT, 'capture-out', 'listening');
  fs.mkdirSync(root, { recursive: true });
  const all = buildPieces();
  if (args.only) {
    const unknown = args.only.filter((id) => !all.some((p) => p.id === id));
    if (unknown.length) throw new Error('no such piece: ' + unknown.join(', '));
  }
  const pieces = args.only ? all.filter((p) => p.id === '00' || args.only.includes(p.id)) : all;
  const earlier = fs.readdirSync(root).filter((n) => /^batch-\d+-/.test(n)).sort().reverse();
  const copies = args.copy.map((id) => {
    const piece = all.find((p) => p.id === id);
    if (!piece) throw new Error('no such piece to copy: ' + id);
    const from = earlier.find((b) => fs.existsSync(path.join(root, b, fileOf(piece, 'AY'))));
    if (!from) throw new Error('piece ' + id + ' is in no earlier batch');
    return { ...piece, copyFrom: from };
  });
  const batch = nextBatch(fs.readdirSync(root), today());
  const out = path.join(root, batch);
  fs.mkdirSync(out);
  const lines = [
    'Four parts: listening pieces (docs/design/four-parts-listening.md)',
    'Batch ' + batch + ': ' + (args.only ? 'pieces ' + args.only.join(', ') + ', with piece 00' + (args.copy.length ? ' and copies of ' + args.copy.join(', ') : '') + ' to compare against.' : 'every piece.'),
    'Made by scripts/make-four-parts-pieces.js with the app\'s own engine. ZX Spectrum 128K: chip clock ' + CLOCK +
      ' Hz, ' + RATE.toFixed(4) + ' frames a second, ACB stereo (A left, B right, C centre), 44,100 Hz 16-bit.',
    'Each piece is the 4-bar tune played twice: ' + FRAMES + ' frames, ' + (FRAMES / RATE).toFixed(2) + ' s.',
    'Every file is made at the level the engine uses for two chips, the level of piece 00, so the pieces can be',
    'compared at the same loudness. This is about 6 dB below an ordinary one-chip WAV from the app.',
    'The one noise generator: where two channels want hiss with different pitches in one frame, the drums win,',
    'then the Bass\'s pick, then the Flute\'s breath; the loser plays without hiss that frame.',
    'Echo notes (05, 05b, 10d, 10f, 11, 11b, 11c, 15) may start up to ' + LATE + ' frames late to find a free channel; each one moved is named.',
    '',
  ];
  const order = (p) => (/^10[a-z]?$/.test(p.id) ? '99' + p.id.slice(2) : p.id);
  for (const p of pieces.concat(copies.filter((c) => !pieces.some((x) => x.id === c.id))).sort((a, b) => order(a).localeCompare(order(b)))) {
    lines.push('lp-' + p.id + '-' + p.name + (p.copyFrom ? ' (a copy, to judge against)' : ''));
    lines.push('  ' + p.layout);
    for (const type of ['AY', 'YM']) {
      const file = fileOf(p, type);
      if (p.copyFrom) {
        fs.copyFileSync(path.join(root, p.copyFrom, file), path.join(out, file));
        lines.push('  ' + file + ': copied unchanged from ' + p.copyFrom);
        continue;
      }
      // A one-chip piece gets a silent second chip, so every file has the same level.
      const chips = p.chips.length === 1 ? [p.chips[0], silentChip()] : p.chips;
      const made = App.formats.exportWAVChips(chips, { clock: CLOCK, rate: RATE, chipType: type, stereo: 'ACB', sampleRate: 44100, bits: 16 });
      if (!made.ok) throw new Error(file + ': ' + made.error);
      fs.writeFileSync(path.join(out, file), made.bytes);
      lines.push('  ' + file + ': ' + FRAMES + ' frames, ' + made.seconds.toFixed(2) + ' s, loudest ' + made.peak.toFixed(3) + ', ' + made.clipped + ' held at full scale');
    }
    if (!p.copyFrom) for (const n of p.notes) lines.push('  ' + n);
    lines.push('');
  }
  for (const s of SKIPPED) { lines.push('lp-' + s.id + '-' + s.name); lines.push('  ' + s.why); lines.push(''); }
  fs.writeFileSync(path.join(out, 'listing.txt'), lines.join('\n'));
  console.log(lines.join('\n'));
}

if (require.main === module) main();

// The song every piece plays, as data, so the planner's tests can give the
// planner the same song and compare what it makes with these pieces.
const material = { tuneNotes, bassNotes, chordNotes, echoNotes, hits, LOUD,
  sounds: { FLUTE, FLUTE_NEW, BASS, BASS_NEW, EPIANO, PLUCK } };

module.exports = { fileOf, fillChordNames, fillBassRoots, buildPieces, SKIPPED, FRAMES, STEP, BAR, LATE, registers, nextBatch, parseArgs, material };
