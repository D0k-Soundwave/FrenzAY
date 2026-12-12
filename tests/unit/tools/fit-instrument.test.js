// SPDX-License-Identifier: GPL-3.0-or-later
// The tool that fits a real-instrument sound to recordings of the real
// instrument (scripts/fit-instrument.js): a measuring tool only, nothing of
// it is shipped. Proves it reads WAV and AIFF files alike, cuts a file of
// one note and a run of notes with only dips between them, writes every
// recipe it can search as a valid sound of the library, starts from a
// library sound it can hold, and that a sound of our own engine scores
// itself best against a changed one.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/analysis/copy-sound.js');
load('src/engine/render.js');
load('src/presets/sound-library.js');
const F = require('../../../scripts/fit-instrument.js');
const A = App.analysis;
const core = App.core;

const RATE = 44100;
// A plucked tone at hz from `at` for `len` seconds into x.
function note(x, at, len, hz, amp) {
  const a = Math.round(at * RATE);
  for (let i = 0; i < len * RATE && a + i < x.length; i++) {
    const t = i / RATE;
    x[a + i] += (amp || 0.5) * Math.sin(2 * Math.PI * hz * t) * Math.min(1, t / 0.01) * Math.exp(-t / 1.5);
  }
}
function wav16(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return b;
}
// The same samples as a stereo AIFF, 16 bits, both channels alike.
function aiff16(x) {
  const n = x.length;
  const comm = Buffer.alloc(8 + 18);
  comm.write('COMM', 0); comm.writeUInt32BE(18, 4); comm.writeUInt16BE(2, 8); comm.writeUInt32BE(n, 10); comm.writeUInt16BE(16, 14);
  // 44,100 as an 80-bit extended number: exponent 16383 + 15, mantissa 44100 << 48.
  comm.writeUInt16BE(16383 + 15, 16); comm.writeUInt32BE((44100 << 16) >>> 0, 18); comm.writeUInt32BE(0, 22);
  const ssnd = Buffer.alloc(16 + n * 4);
  ssnd.write('SSND', 0); ssnd.writeUInt32BE(8 + n * 4, 4);
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.max(-1, Math.min(1, x[i])) * 32767);
    ssnd.writeInt16BE(v, 16 + i * 4); ssnd.writeInt16BE(v, 18 + i * 4);
  }
  const head = Buffer.alloc(12);
  head.write('FORM', 0); head.writeUInt32BE(4 + comm.length + ssnd.length, 4); head.write('AIFF', 8);
  return Buffer.concat([head, comm, ssnd]);
}

describe('instrument fitting tool: the recordings', () => {
  const x = new Float32Array(RATE * 2);
  note(x, 0.2, 1.5, 220);
  it('reads a WAV and an AIFF of the same sound alike', () => {
    const w = F.readSound(wav16(x));
    const a = F.readSound(aiff16(x));
    expect(w.rate).toBe(RATE);
    expect(a.rate).toBe(RATE);
    expect(a.samples.length).toBe(w.samples.length);
    let most = 0;
    for (let i = 0; i < w.samples.length; i++) most = Math.max(most, Math.abs(w.samples[i] - a.samples[i]));
    expect(most).toBeLessThan(1e-4);
  });

  it('cuts a run of notes with only dips between them, in order from the first note named', () => {
    // Three notes, each straight after the last: no silence, a dip of
    // about 10 dB where one note gives way to the next.
    const run = new Float32Array(RATE * 7);
    note(run, 0.1, 2.3, 220, 0.5);
    note(run, 2.3, 2.3, 233.08, 0.5);
    note(run, 4.5, 2.3, 246.94, 0.5);
    const notes = F.notesOfFile(F.readSound(wav16(run)), { first: 'A3', count: 3 });
    expect(notes.map((n) => n.midi)).toEqual([57, 58, 59]);
    expect(Math.abs(notes[1].from - 2.3)).toBeLessThan(0.15);
    expect(Math.abs(notes[2].from - 4.5)).toBeLessThan(0.15);
    // Plucked notes with silence between them: each gap is one cut, however
    // long the silence (every point of a silent gap is equally low).
    const plucks = new Float32Array(RATE * 9);
    [0.2, 2.6, 5.2, 7.0].forEach((at, i) => { for (let k = 0; k < 0.8 * RATE; k++) plucks[Math.round(at * RATE) + k] = 0.5 * Math.sin(2 * Math.PI * (220 + 20 * i) * k / RATE) * Math.exp(-k / RATE / 0.15); });
    const cutPlucks = F.notesOfFile(F.readSound(wav16(plucks)), { first: 'A3', count: 4 });
    expect(cutPlucks.map((n) => n.midi)).toEqual([57, 58, 59, 60]);
    [0.2, 2.6, 5.2, 7.0].forEach((at, i) => expect(Math.abs(cutPlucks[i].from - at), 'note ' + i).toBeLessThan(0.05));
    const one = F.notesOfFile(F.readSound(wav16(x)), { first: 'A3', count: 1 });
    expect(one.length).toBe(1);
    expect(Math.abs(one[0].from - 0.2)).toBeLessThan(0.05);
  });

  it('a cut whose measured pitch is not the one its file names is renamed by refs.json, or dropped where no pitch is clear', () => {
    const run = new Float32Array(RATE * 7);
    note(run, 0.1, 2.3, 220, 0.5);
    note(run, 2.3, 2.3, 233.08, 0.5);
    note(run, 4.5, 2.3, 246.94, 0.5);
    const rec = F.readSound(wav16(run));
    // The second cut renamed to the note it sounds, the third dropped.
    const notes = F.notesOfFile(rec, { first: 'A3', count: 3, relabel: { 58: 46, 59: null } });
    expect(notes.map((n) => n.midi)).toEqual([57, 46]);
    expect(Math.abs(notes[1].from - 2.3)).toBeLessThan(0.15);
    const one = F.notesOfFile(rec, { first: 'A3', count: 1, relabel: { 57: 45 } });
    expect(one.map((n) => n.midi)).toEqual([45]);
  });

  it('a file that cannot be cut into the notes it is listed with is left out and named; the other files are still read', () => {
    const os = require('node:os');
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fit-files-'));
    const run = new Float32Array(RATE * 7);
    note(run, 0.1, 2.3, 220, 0.5);
    note(run, 2.3, 2.3, 233.08, 0.5);
    note(run, 4.5, 2.3, 246.94, 0.5);
    fs.writeFileSync(path.join(dir, 'good.wav'), wav16(run));
    // Listed as five notes; it holds three.
    fs.writeFileSync(path.join(dir, 'short.wav'), wav16(run));
    const got = F.notesOfFiles(dir, [{ file: 'good.wav', first: 'A3', count: 3 }, { file: 'short.wav', first: 'C4', count: 5 }]);
    expect(Object.keys(got.takes).map(Number).sort()).toEqual([57, 58, 59]);
    expect(got.leftOut.length).toBe(1);
    expect(got.leftOut[0].file).toBe('short.wav');
    expect(got.leftOut[0].why).toMatch(/3 notes where 5 were expected/);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('a fit note or start note with no recording left takes the nearest recorded note, the lower where two are as near', () => {
    expect(F.nearestRecorded('Eb4', [48, 50, 52, 62, 66])).toBe('D4');
    expect(F.nearestRecorded('C#4', [60, 62])).toBe('C4');
    expect(F.nearestRecorded('C4', [60, 62])).toBe('C4');
    expect(F.nearestRecorded('C6', [55, 70])).toBe('Bb4');
    expect(F.nearestRecorded('C4', [])).toBe(null);
  });
});

// A volume's levels over its first `n` frames of a held note: the loop
// repeats; with none, the last level holds.
function played(volume, n) {
  const levels = volume.replace('|', '').split('').map((c) => parseInt(c, 16));
  const loop = volume.indexOf('|');
  const out = [];
  for (let a = 0; a < n; a++) out.push(a < levels.length ? levels[a] : loop < 0 ? levels[levels.length - 1] : levels[loop + ((a - loop) % (levels.length - loop))]);
  return out;
}

describe('instrument fitting tool: the recipes', () => {
  const g = { a: 2, a0: 9, P: 15, d: 4, M: 11, d2: 3, S: 8, fade: 2, buzz: null, noise: { period: 3, n: 2 }, slide: { cents: -50, frames: 2 }, vib: { cents: 10, hz: 5, from: 10 } };
  it('writes the levels as the genome gives them, the held level as the loop', () => {
    // 9 then 12 rising to 15; 14 13 12 11 falling to 11; 10 9 8 to 8, held.
    expect(F.volumeOf(g)).toBe('9CFEDCBA9|8');
    expect(F.volumeOf(Object.assign({}, g, { a: 0, d: 0, M: 15, d2: 0, S: 15 }))).toBe('F');
  });

  it('every move the search makes from a tone and a buzz genome is a valid sound', () => {
    const buzz = Object.assign({}, g, { buzz: { shape: 8, tone: true, ratio: 2, detune: 0, from: 0, until: 12 } });
    const lite = F.recipeOf(g, null);
    for (const [start, family] of [[g, 'tone'], [buzz, 'buzz']]) {
      const list = F.moves(start, family);
      expect(list.length > 20, family).toBe(true);
      for (const m of list) expect(core.soundErrors(F.recipeOf(m, lite)), JSON.stringify(m)).toEqual([]);
    }
  });

  it('starts from a library sound it can hold, keeping its buzz', () => {
    const tuba = App.presets.library.sounds.tuba.sound;
    const b = F.genomeOfSound(tuba, 'buzz');
    expect(b.buzz.shape).toBe(tuba.buzz.shape);
    expect(b.buzz.ratio).toBe(tuba.buzz.ratio);
    const t = F.genomeOfSound(tuba.lite, 'tone');
    expect(played(F.volumeOf(t), 40)).toEqual(played(tuba.lite.volume, 40));
  });

  it('a sound of our own engine scores itself best, and a changed one lower', () => {
    const machine = core.machines.listed()[0].id;
    const sound = F.recipeOf(g, null);
    const own = A.playSound(sound, 60, 30, 40, { machine: machine, outputStage: true });
    const ref = { midi: 60, rec: own, heard: A.heard(own), held: 30, frames: 40 };
    const same = F.scoreSound(App, sound, [ref], machine);
    const other = F.scoreSound(App, F.recipeOf(Object.assign({}, g, { S: 2, d2: 1 }), null), [ref], machine);
    expect(same.fit).toBe(100);
    expect(other.fit).toBeLessThan(same.fit);
    expect(same.notes[0].closeness).toBe(100);
  });
});

// chip-techniques.md 1 and 3: the hard limits R1 (the buzz at the note or
// above it) and R2 (every sound plays at its written note), and the
// families' starting recipes.
describe('instrument fitting tool: the hard limits and the families', () => {
  const machine = core.machines.listed()[0].id;
  const lib = App.presets.library.sounds;

  it('R1: a buzz at the note or a whole number of times above it keeps to it; a slower buzz breaks it', () => {
    expect(F.breaksR1({ volume: 'F' })).toBe(false);
    expect(F.breaksR1({ volume: 'F', buzz: { shape: 8 } })).toBe(false);
    for (const r of [1, 0.5, 1 / 3, 0.25]) expect(F.breaksR1({ volume: 'F', buzz: { shape: 8, tone: true, ratio: r } }), String(r)).toBe(false);
    for (const r of [2, 2.76, 1.5, 0.75]) expect(F.breaksR1({ volume: 'F', buzz: { shape: 8, tone: true, ratio: r } }), String(r)).toBe(true);
    // The triangles (10, 14) as the saws: ratio 1 is the note. (This test
    // once had a triangle at ratio 1 break R1, read an octave under the
    // note: the planner gave it a saw's period, now half.)
    expect(F.breaksR1({ volume: 'F', buzz: { shape: 10 } })).toBe(false);
    expect(F.breaksR1({ volume: 'F', buzz: { shape: 14, tone: true, ratio: 0.5 } })).toBe(false);
    expect(F.breaksR1({ volume: 'F', buzz: { shape: 10, tone: true, ratio: 0.25 } })).toBe(false);
    expect(F.breaksR1({ volume: 'F', buzz: { shape: 14, ratio: 2 } })).toBe(true);
    // A buzz whose period is set in seconds is a swell, not a pitch.
    expect(F.breaksR1({ volume: 'F', buzz: { shape: 13, seconds: 2 } })).toBe(false);
  });

  it('R1: every buzz move the search makes from a sound on R1 keeps to R1, a change of shape included', () => {
    const g = F.genomeOfSound(lib.saxophone.sound, 'buzz');
    const lite = F.recipeOf(g, null);
    for (const m of F.moves(g, 'buzz')) expect(F.breaksR1(F.recipeOf(m, lite)), JSON.stringify(m.buzz)).toBe(false);
  });

  it('R2 judges no fixed pitch, swell or chord pattern, and a frame-by-frame octave pattern only from C3', () => {
    expect(F.r2Floor(lib.squareLead.sound)).toBe(36);
    expect(F.r2Floor(lib.metallicHit.sound)).toBe(null);
    expect(F.r2Floor(lib.reverseSwell.sound)).toBe(null);
    expect(F.r2Floor(lib.majorArpeggio.sound)).toBe(null);
    expect(F.r2Floor(lib.tremoloOrgan.sound)).toBe(48);
    // A chord pattern on the first frames only (a bell's clang) is judged.
    expect(F.r2Floor(lib.bell.sound)).toBe(48);
  });

  it('R2: a triangle buzz at ratio 1 reads on its note, and at ratio 1/2 an octave up', () => {
    // (This test once read a triangle at ratio 1 an octave under its note.)
    // A2 (45) and A3 (57): a triangle in tune; at C4 it is past the buzz
    // tuning limit and the Lite plays, on the note too.
    [45, 57, 60].forEach((m) => {
      const r = F.checkR2(App, { volume: 'F', buzz: { shape: 10 }, lite: { volume: 'F' } }, m, machine);
      expect(r.ok, String(m)).toBe(true);
    });
    expect(Math.round(F.checkR2(App, { volume: 'F', buzz: { shape: 10, ratio: 0.5 }, lite: { volume: 'F' } }, 45, machine).heard)).toBe(57);
  });

  it('reads the note heard: the lowest note held on a fifth of the frames or more, a blip or a slide above or below not counted', () => {
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const steady = Array.from({ length: 50 }, () => hz(60));
    expect(Math.abs(F.heardNote(steady) - 60)).toBeLessThan(0.01);
    // An octave blip on 3 frames and nothing read on others.
    const blip = [hz(72), hz(72), hz(72), null, null].concat(steady);
    expect(Math.round(F.heardNote(blip))).toBe(60);
    // A slide in from an octave below, spread over many notes.
    const slide = Array.from({ length: 24 }, (_, i) => hz(48 + i / 2)).concat(Array.from({ length: 40 }, () => hz(60)));
    expect(Math.round(F.heardNote(slide))).toBe(60);
    // A sound an octave under its note reads as that.
    expect(Math.round(F.heardNote(Array.from({ length: 30 }, () => hz(48))))).toBe(48);
    expect(F.heardNote([null, null])).toBe(null);
  });

  it('R2: a tone sound reads at its written note; the old sync bass (its buzz twice the tone period) reads an octave under it', () => {
    const ok = F.checkR2(App, lib.squareLead.sound, 60, machine);
    expect(ok.ok).toBe(true);
    expect(Math.abs(ok.heard - 60)).toBeLessThan(0.3);
    const low = F.checkR2(App, { volume: 'F', buzz: { shape: 8, tone: true, ratio: 2 }, lite: { volume: 'F' } }, 48, machine);
    expect(low.ok).toBe(false);
    expect(Math.round(low.heard)).toBe(36);
    // The same buzz at the note keeps to R2.
    expect(F.checkR2(App, { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'F' } }, 48, machine).ok).toBe(true);
  });

  it('takes a reading of a harmonic of the note a recording is filed as for the note itself', () => {
    const f0 = 440 * Math.pow(2, (52 - 69) / 12);
    const heard = { hz: [f0, f0 * 3, f0 * 2 * Math.pow(2, 0.2 / 12), null, f0 * 1.5] };
    const n = F.foldHarmonics(heard, 52);
    expect(n).toBe(2);
    expect(Math.abs(heard.hz[1] - f0)).toBeLessThan(0.01);
    expect(Math.abs(heard.hz[2] / f0 - Math.pow(2, 0.2 / 12))).toBeLessThan(1e-6);
    expect(heard.hz[3]).toBe(null);
    // A fifth above is not a harmonic of the note: left as read.
    expect(heard.hz[4]).toBe(f0 * 1.5);
  });

  it('every family start is a valid sound of the library that keeps to R1, and every library sound named has a family that exists', () => {
    for (const [fam, g] of Object.entries(F.FAMILY_STARTS)) {
      const s = F.recipeOf(g, null);
      expect(core.soundErrors(s), fam).toEqual([]);
      expect(F.breaksR1(s), fam).toBe(false);
    }
    for (const [id, fam] of Object.entries(F.FAMILY_OF)) {
      expect(!!lib[id], id).toBe(true);
      expect(!!F.FAMILY_STARTS[fam], id + ' ' + fam).toBe(true);
    }
  });

  it('a family start keeps the sound\'s own chord pattern, gating and buzz movement, and puts its buzz on R1', () => {
    const neon = F.familyProposal(lib.neonPad.sound, 'pad');
    expect(neon.arp.steps).toEqual(lib.neonPad.sound.arp.steps);
    expect(neon.thicken).toEqual(lib.neonPad.sound.thicken);
    expect(core.soundErrors(neon)).toEqual([]);
    const gated = F.familyProposal(lib.gatedPad.sound, 'pad');
    expect(gated.gate).toEqual(lib.gatedPad.sound.gate);
    const drone = F.familyProposal(lib.drone.sound, null);
    expect(drone.buzz.drift).toEqual(lib.drone.sound.buzz.drift);
    const sync = F.familyProposal(lib.syncBass.sound, null, 0.5);
    expect(sync.buzz.ratio).toBe(0.5);
    expect(F.breaksR1(sync)).toBe(false);
  });

  // D0k, 1 December 2026: a reference is a genuine recording at that note,
  // never one sped up or slowed down; a phrase uses only recorded notes.
  it('the phrase is made of recorded notes only: the scale from the root where those notes are recorded, the next recorded notes where not, then the lowest and highest fitted notes', () => {
    const every = [55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72];
    const full = F.phraseFor(every, 60, [55, 72]);
    expect(full.map((n) => n.note)).toEqual([60, 62, 64, 65, 64, 62, 60, 55, 72]);
    const sparse = F.phraseFor([48, 55, 60, 67, 72, 79], 60, [48, 79]);
    expect(sparse.map((n) => n.note)).toEqual([60, 67, 72, 79, 72, 67, 60, 48, 79]);
    for (const n of sparse) expect(n.off > n.on).toBe(true);
    for (let i = 1; i < full.length; i++) expect(full[i].on).toBe(full[i - 1].off);
  });

  it('the real phrase plays each recording at its own speed, faded in over 5 ms and out over 20 ms', () => {
    const x = new Float32Array(RATE);
    note(x, 0, 1, 220);
    const rec = F.readSound(wav16(x));
    const notes = [{ note: 57, on: 0, off: 20 }];
    const out = F.phraseReal(notes, { 57: { rec: rec, from: 0.1, to: 1, midi: 57 } }, 50);
    // The middle of the note is the recording sample for sample, unchanged in speed.
    const start = Math.round(0.09 * RATE);
    for (const i of [500, 2000, 6000]) expect(Math.abs(out[i] - rec.samples[start + i]) < 1e-6).toBe(true);
    expect(out[0]).toBe(0);
    expect(Math.abs(out[Math.round(0.0025 * RATE)]) <= Math.abs(rec.samples[start + Math.round(0.0025 * RATE)]) * 0.55).toBe(true);
    // Silent once the note and its 20 ms fade are over.
    const end = Math.round((20 / 50) * RATE) + Math.round(0.02 * RATE);
    expect(out[end + 10]).toBe(0);
    expect(() => F.phraseReal([{ note: 58, on: 0, off: 20 }], { 57: { rec: rec, from: 0.1, to: 1, midi: 57 } }, 50)).toThrow();
  });

  it('of several takes of a note, the cleanest is used: the one without a click at its start', () => {
    const clean = new Float32Array(RATE);
    note(clean, 0.1, 0.8, 220);
    const clicky = new Float32Array(RATE);
    note(clicky, 0.1, 0.8, 220);
    for (let i = 0; i < 60; i++) clicky[Math.round(0.1 * RATE) + i] += (i % 2 ? 0.9 : -0.9);
    const takes = [
      { rec: F.readSound(wav16(clicky)), from: 0.1, to: 0.9, midi: 57, file: 'b' },
      { rec: F.readSound(wav16(clean)), from: 0.1, to: 0.9, midi: 57, file: 'a' }
    ];
    expect(F.cleanestTake(App, takes).file).toBe('a');
  });
});

// D0k, 1 December 2026: the waveform checks, the character rules for
// bowed strings and reeds, and the hardware envelope at a note's start.
describe('instrument fitting tool: waveform checks and character', () => {
  const g = { a: 2, a0: 9, P: 15, d: 4, M: 11, d2: 3, S: 8, fade: 2, buzz: null, noise: { period: 3, n: 2 }, slide: { cents: -50, frames: 2 }, vib: { cents: 10, hz: 5, from: 10 } };
  it('a recipe that fails a waveform check ranks under every one that passes, and one off R1 or R2 under all', () => {
    const pass = { fit: 40, keeps: true, checksOk: true, failed: 0 };
    const fail = { fit: 90, keeps: true, checksOk: false, failed: 1 };
    const failMore = { fit: 90, keeps: true, checksOk: false, failed: 3 };
    const broken = { fit: 99, keeps: false, checksOk: true, failed: 0 };
    expect(F.rankOf(pass) > F.rankOf(fail)).toBe(true);
    expect(F.rankOf(fail) > F.rankOf(failMore)).toBe(true);
    expect(F.rankOf(failMore) > F.rankOf(broken)).toBe(true);
  });
  it('scores every note with the four checks beside the fit', () => {
    const machine = core.machines.listed()[0].id;
    const sound = F.recipeOf(g, null);
    const own = A.playSound(sound, 60, 30, 40, { machine: machine, outputStage: true });
    const stretches = F.loudStretches(own);
    const ref = { midi: 60, rec: own, heard: A.heard(own), held: 30, frames: 40, on: 0, off: stretches[stretches.length - 1].to };
    const s = F.scoreSound(App, sound, [ref], machine);
    expect(s.checksOk).toBe(true);
    for (const k of ['clicks', 'noise', 'cycle', 'ramps']) expect(s.notes[0].checks[k] !== undefined, k).toBe(true);
  });
  it('bowed strings keep a saw buzz at the note; reeds a tone and a saw buzz at the note or an octave up; others have no such rule', () => {
    const bowed = { buzz: { shape: 8, tone: true, ratio: 1 } };
    expect(F.characterRule('violin', bowed)).toBe(true);
    expect(F.characterRule('violin', { buzz: null })).toBe(false);
    expect(F.characterRule('cello', { buzz: { shape: 10, tone: true, ratio: 1 } })).toBe(false);
    expect(F.characterRule('stringSection', { buzz: { shape: 8, tone: true, ratio: 0.5 } })).toBe(false);
    expect(F.characterRule('oboe', { buzz: { shape: 8, tone: true, ratio: 0.5 } })).toBe(true);
    expect(F.characterRule('bassoon', { buzz: { shape: 12, tone: true, ratio: 1 } })).toBe(true);
    expect(F.characterRule('saxophone', { buzz: { shape: 8, tone: false, ratio: 1 } })).toBe(false);
    expect(F.characterRule('harmonica', { buzz: null })).toBe(false);
    expect(F.characterRule('clarinet', { buzz: null })).toBe(true);
    expect(F.characterRule('flute', { buzz: null })).toBe(true);
  });
  it('chip, synth and sci-fi sounds that hold a buzz today have the held-buzz rule; bowed strings and reeds the character rule; others none', () => {
    const lib = App.presets.library;
    expect(F.buzzRuleOf('syncBass', lib.sounds.syncBass)).toBe('held buzz');
    expect(F.buzzRuleOf('violin', lib.sounds.violin)).toBe('character');
    expect(F.buzzRuleOf('oboe', lib.sounds.oboe)).toBe('character');
    // The bass guitar holds a buzz today but is a band sound.
    expect(lib.sounds.bassFingered.family).toBe('band');
    expect(F.buzzRuleOf('bassFingered', lib.sounds.bassFingered)).toBe(null);
    const fams = lib.families.filter((f) => ['chip', 'synth', 'scifi'].indexOf(f.id) >= 0);
    const toneOnly = fams.reduce((a, f) => a.concat(f.sounds), []).filter((id) => { const b = lib.sounds[id].sound.buzz; return !b || !!(b.seconds && b.until); });
    expect(toneOnly.length > 0).toBe(true);
    toneOnly.forEach((id) => expect(F.buzzRuleOf(id, lib.sounds[id]), id).toBe(null));
    const held = fams.reduce((a, f) => a.concat(f.sounds), []).filter((id) => F.buzzRuleOf(id, lib.sounds[id]) === 'held buzz');
    // 23: the Space drone holds its buzz again, on the saw at the bottom of its range, then on its triangle design (D0k, 8 December 2026;
    // 22 while it played its Lite alone after the style palettes' tuning, 23 before); 22: the Octave
    // buzz bass out of the library by D0k's marks (the same day; 23 before).
    expect(lib.sounds.octaveBuzzBass).toBe(undefined);
    expect(held.length).toBe(22);
  });
  it('the held-buzz rule keeps a buzz that passes R1 to R3 and every waveform check unless a tone recipe is more than 3 points higher; otherwise the usual rule', () => {
    const pass = (fit) => ({ fit: fit, keeps: true, checksOk: true, failed: 0 });
    expect(F.CLEARLY).toBe(3);
    expect(F.useBuzzOf('held buzz', pass(70), pass(72.9))).toBe(true);
    expect(F.useBuzzOf('held buzz', pass(70), pass(73))).toBe(true);
    expect(F.useBuzzOf('held buzz', pass(70), pass(73.1))).toBe(false);
    // A buzz that fails a waveform check, or R1 or R2, is not kept by the rule.
    expect(F.useBuzzOf('held buzz', { fit: 95, keeps: true, checksOk: false, failed: 1 }, pass(88))).toBe(false);
    expect(F.useBuzzOf('held buzz', { fit: 80, keeps: false, checksOk: true, failed: 0 }, pass(70))).toBe(false);
    // The usual rule: a buzz only where it is clearly closer.
    expect(F.useBuzzOf(null, pass(72.8), pass(72.4))).toBe(false);
    expect(F.useBuzzOf(null, pass(75.4), pass(72.4))).toBe(true);
    // The character rule: the buzz wherever it keeps to R1 and R2.
    expect(F.useBuzzOf('character', pass(60), pass(75))).toBe(true);
    expect(F.useBuzzOf('character', { fit: 80, keeps: false, checksOk: true }, pass(60))).toBe(false);
  });
  it('a bowed string or a reed keeps its saw buzz sounding through the held note: on 90% of its frames or more passes, a buzz that stops after a few frames or never starts fails', () => {
    const machine = core.machines.listed()[0].id;
    const saw = { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'F' } };
    const whole = F.buzzThrough(App, saw, 48, 40, machine);
    expect(whole.held).toBe(40);
    expect(whole.share >= F.BUZZ_SHARE).toBe(true);
    expect(whole.ok).toBe(true);
    const brief = F.buzzThrough(App, Object.assign({}, saw, { buzz: { shape: 8, tone: true, until: 3 } }), 48, 40, machine);
    expect(brief.frames <= 3).toBe(true);
    expect(brief.ok).toBe(false);
    const none = F.buzzThrough(App, { volume: 'F' }, 48, 40, machine);
    expect(none.frames).toBe(0);
    expect(none.ok).toBe(false);
  });
  it('a buzz that stops early is a failed check for a bowed string and a reed, and no check for a sound without the rule', () => {
    const machine = core.machines.listed()[0].id;
    const brief = { volume: 'F', buzz: { shape: 8, tone: true, until: 3 }, lite: { volume: 'F' } };
    const own = A.playSound(brief, 48, 30, 40, { machine: machine, outputStage: true });
    const stretches = F.loudStretches(own);
    const ref = { midi: 48, rec: own, heard: A.heard(own), held: 30, frames: 40, on: 0, off: stretches[stretches.length - 1].to };
    for (const id of ['cello', 'oboe']) {
      const s = F.scoreSound(App, brief, [ref], machine, id);
      expect(s.notes[0].checks.buzz.ok, id).toBe(false);
      expect(s.notes[0].checks.failed.some((x) => x.indexOf('buzz through the note') === 0), id).toBe(true);
      expect(s.checksOk, id).toBe(false);
    }
    const free = F.scoreSound(App, brief, [ref], machine, 'flute');
    expect(free.notes[0].checks.buzz).toBe(null);
    expect(free.notes[0].checks.failed.some((x) => x.indexOf('buzz through the note') === 0)).toBe(false);
  });
  it('the buzz through the note is judged only where the chip can hold an allowed saw buzz in tune; elsewhere the Lite version plays and the note is listed, not failed', () => {
    const machine = core.machines.listed()[0].id;
    const clock = core.CLOCKS[machine];
    const inTune = (m, ratio) => Math.abs(core.buzzCentsOut(core.noteToFrequency(m), clock, 8, ratio)) <= core.BUZZ_TUNING_CENTS;
    // A note where a saw at the note is out of tune and one where it is in tune.
    let off = -1;
    let on = -1;
    for (let m = 48; m <= 96 && (off < 0 || on < 0); m++) {
      if (off < 0 && !inTune(m, 1) && !inTune(m, 0.5)) off = m;
      if (on < 0 && m > 60 && inTune(m, 1)) on = m;
    }
    expect(off > 0 && on > 0).toBe(true);
    expect(F.buzzReach(App, 'cello', off, machine)).toBe(false);
    expect(F.buzzReach(App, 'cello', on, machine)).toBe(true);
    expect(F.buzzReach(App, 'flute', on, machine)).toBe(false);
    const saw = { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'F' } };
    const refAt = (m) => {
      const own = A.playSound(saw, m, 30, 40, { machine: machine, outputStage: true });
      const stretches = F.loudStretches(own);
      return { midi: m, rec: own, heard: A.heard(own), held: 30, frames: 40, on: 0, off: stretches[stretches.length - 1].to };
    };
    const s = F.scoreSound(App, saw, [refAt(off), refAt(on)], machine, 'cello');
    expect(s.notes[0].checks.buzz.judged).toBe(false);
    expect(s.notes[0].checks.buzz.frames).toBe(0);
    expect(s.notes[0].checks.failed.some((x) => x.indexOf('buzz through the note') === 0)).toBe(false);
    expect(s.notes[1].checks.buzz.judged).toBe(true);
    expect(s.notes[1].checks.buzz.ok).toBe(true);
  });
  it("reads the share of a sound's energy above 5 kHz: a low sine has almost none, white noise about the share of the band it covers", () => {
    const n = RATE;
    const sine = new Float32Array(n);
    const hiss = new Float32Array(n);
    let seed = 7;
    for (let i = 0; i < n; i++) {
      sine[i] = Math.sin((2 * Math.PI * 220 * i) / RATE);
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      hiss[i] = seed / 0x7fffffff - 0.5;
    }
    expect(F.energyAbove(sine, RATE, 5000)).toBeLessThan(0.001);
    // 5 kHz to 22.05 kHz of 0 to 22.05 kHz: 0.773 [C].
    expect(Math.abs(F.energyAbove(hiss, RATE, 5000) - 0.773)).toBeLessThan(0.05);
  });
  it("a bowed string's Lite version keeps its brightness with a fast octave flicker", () => {
    const lite = F.liteFor('violin', { volume: 'A|C' });
    expect(lite.arp.steps).toEqual([0, 12]);
    expect(lite.arp.speed).toBe(1);
    expect(F.liteFor('clarinet', { volume: 'A|C' }).arp).toBe(undefined);
  });
  it("the hardware envelope's rising shape at a note's start is a valid sound that keeps to R1", () => {
    const r = F.recipeOf(Object.assign({}, g, { buzz: null, ramp: 0.008 }), null);
    expect(r.buzz.shape).toBe(13);
    expect(r.buzz.tone).toBe(true);
    expect(r.buzz.seconds).toBe(0.008);
    expect(r.buzz.until).toBe(1);
    expect(core.soundErrors(r)).toEqual([]);
    expect(F.breaksR1(r)).toBe(false);
    expect(F.moves(Object.assign({}, g, { buzz: null, ramp: null }), 'tone').some((x) => x.ramp)).toBe(true);
  });
});

// D0k, 1 December 2026: a scale played by a musician is the
// reference wherever one exists; ours plays the same notes with the same
// timing as that recording.
describe('instrument fitting tool: a played scale as the reference', () => {
  it('our notes follow the recording: the same notes, each starting and ending on the frame nearest the recording, never overlapping', () => {
    const cuts = [{ midi: 60, from: 0.51, to: 1.2 }, { midi: 61, from: 1.19, to: 1.9 }, { midi: 62, from: 1.95, to: 2.5 }];
    const notes = F.scaleTiming(cuts, 50, 0.5);
    expect(notes.map((n) => n.note)).toEqual([60, 61, 62]);
    expect(notes[0].on).toBe(1);
    expect(notes[1].on).toBe(Math.round((1.19 - 0.5) * 50));
    expect(notes[0].off).toBe(notes[1].on);
    expect(notes[2].off).toBe(Math.round((2.5 - 0.5) * 50));
    for (const n of notes) expect(n.off > n.on).toBe(true);
  });
  it('lists a played run for the bowed strings and the winds, read from the run file names', () => {
    for (const id of ['violin', 'viola', 'cello', 'doubleBass', 'flute', 'oboe', 'bassoon', 'clarinet', 'trumpet', 'frenchHorn', 'trombone', 'tuba']) expect(!!F.SCALES[id], id).toBe(true);
    const m = F.SCALES.viola.match.exec('Viola.arco.sulC.pp.Db4C5.aiff');
    expect([m[1], m[2], m[3]]).toEqual(['pp', 'Db4', 'C5']);
    const t = F.SCALES.trombone.match.exec('TenorTrombone.pp. E2B2.aiff');
    expect([t[2], t[3]]).toEqual(['E2', 'B2']);
  });
  it('picks the loudest run that holds the phrase root, else the nearest', () => {
    const runs = [
      { name: 'a', dyn: 'pp', first: 60, last: 71 }, { name: 'b', dyn: 'ff', first: 60, last: 71 }, { name: 'c', dyn: 'ff', first: 72, last: 83 }
    ];
    expect(F.pickRun(runs, 64).name).toBe('b');
    expect(F.pickRun(runs, 80).name).toBe('c');
    expect(F.pickRun(runs, 90).name).toBe('c');
  });
});

describe('instrument fitting tool: the range check (every note keeps the character of the starting note)', () => {
  const machine = 'ZX128';
  // A steady note of `len` seconds at hz, the harmonics given as amplitudes,
  // with an optional vibrato in cents at 5.5 Hz.
  const steady = (midi, harmonics, vibCents) => {
    const hz = 440 * Math.pow(2, (midi - 69) / 12);
    const x = new Float32Array(RATE);
    let ph = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / RATE;
      ph += (2 * Math.PI * hz * Math.pow(2, ((vibCents || 0) * Math.sin(2 * Math.PI * 5.5 * t)) / 1200)) / RATE;
      let v = 0;
      harmonics.forEach((a, h) => { v += a * Math.sin((h + 1) * ph); });
      x[i] = 0.3 * v * Math.min(1, t / 0.01);
    }
    return { samples: x, rate: RATE, midi: midi, on: 0, off: null, release: null };
  };

  it('reads the traits: the centre of weight of a pure tone is its note, of a bright one higher; a wobble shows as vibrato', () => {
    const pure = F.traitsOf(App, steady(57, [1]));
    expect(Math.abs(12 * Math.log2(pure.formant / 220)) < 1).toBe(true);
    const bright = F.traitsOf(App, steady(57, [1, 0.8, 0.7, 0.6, 0.5]));
    expect(bright.formant > 1.8 * pure.formant).toBe(true);
    // The overtone shapes differ by far more than the 3 dB margin.
    expect(F.traitDistance(bright, pure).shape > F.RANGE_MARGIN.shape).toBe(true);
    expect(F.traitDistance(pure, pure)).toEqual({ shape: 0, formant: 0, attack: 0, release: null, noise: 0, vibrato: 0 });
    const wobble = F.traitsOf(App, steady(57, [1], 30));
    expect(wobble.vibrato > F.RANGE_MARGIN.vibrato).toBe(true);
    expect(pure.vibrato < 3).toBe(true);
  });

  it('the real instrument\'s difference at a note not recorded is read between the nearest recorded notes, the nearest\'s outside them', () => {
    const d = (v) => ({ shape: v, formant: v, attack: v, release: null, noise: v, vibrato: v });
    const byNote = { 60: d(0), 64: d(4), 72: d(2) };
    expect(F.allowanceAt(byNote, 64).shape).toBe(4);
    expect(F.allowanceAt(byNote, 62).shape).toBe(2);
    expect(F.allowanceAt(byNote, 68).formant).toBe(3);
    expect(F.allowanceAt(byNote, 50).attack).toBe(0);
    expect(F.allowanceAt(byNote, 80).noise).toBe(2);
    expect(F.allowanceAt(byNote, 62).release).toBe(null);
    expect(F.allowanceAt({}, 60)).toBe(null);
  });

  it('a note fails a trait only where it differs from the start by more than the real note does, plus the margin', () => {
    const allowance = { shape: 2, formant: 1, attack: 10, release: null, noise: 0, vibrato: 5 };
    const m = F.RANGE_MARGIN;
    expect(F.failedTraits({ shape: 2 + m.shape, formant: 1 + m.formant, attack: 10 + m.attack, release: 500, noise: m.noise, vibrato: 5 + m.vibrato }, allowance)).toEqual([]);
    expect(F.failedTraits({ shape: 2.1 + m.shape, formant: 0, attack: 11 + m.attack, release: 500, noise: 0, vibrato: null }, allowance)).toEqual(['shape', 'attack']);
  });

  it('a sound whose upper notes change their way fails there and passes below, against a real instrument that keeps one colour', () => {
    const plain = { volume: 'F' };
    // Over C4 the notes flicker an octave up every frame: a different colour.
    const ways = { volume: 'F', ranges: [{ from: 60, sound: { volume: 'F', arp: { steps: [0, 12], speed: 1 } } }] };
    const notes = [48, 53, 57, 60, 64];
    const real = F.realAllowances(App, notes.map((m) => ({ midi: m, note: F.rangeNote(App, plain, m, machine) })), 48);
    const same = F.rangeCheck(App, plain, { machine, start: 48, notes, real });
    expect(same.fail).toEqual([]);
    expect(same.pass.length).toBe(5);
    expect(same.notes[0].vsReal.shape).toBe(0);
    const changed = F.rangeCheck(App, ways, { machine, start: 48, notes, real });
    expect(changed.pass).toEqual(['C3', 'F3', 'A3']);
    expect(changed.fail).toEqual(['C4', 'E4']);
    expect(F.rangeExcess(changed) > 0).toBe(true);
    expect(F.rangeOrder(same, changed) < 0).toBe(true);
  });
});

describe('instrument fitting tool: ways by range (the character held across the range)', () => {
  const traits = (top, formant) => ({ db: Array.from({ length: 12 }, (_, i) => (i === top ? 0 : -20)), formant: formant, attack: 20, release: null, noise: -30, vibrato: 2 });
  const zero = { shape: 0, formant: 0, attack: 0, release: null, noise: 0, vibrato: 0 };

  it('the formant is the middle of the recorded notes\' strongest harmonics, in Hz', () => {
    // A2 (110 Hz) strongest at the 4th harmonic, A3 at the 2nd, A4 at the 1st: 440 Hz each.
    const real = { traits: { 45: traits(3, 0), 57: traits(1, 0), 69: traits(0, 0) } };
    expect(F.formantOf(real)).toBe(440);
  });

  it('levels learnt frame by frame: moved down to the sound\'s loudest, the last held as the loop, at most 64 lines', () => {
    expect(F.learntVolume([5, 10, 15, 14, 13, 13, 13], 7, 13)).toBe('38DC|B');
    expect(F.learntVolume([15], 1, 15)).toBe('F');
    const long = F.learntVolume(Array.from({ length: 100 }, (_, i) => 15 - (i % 2)), 100, 15);
    expect(long.replace('|', '').length).toBe(64);
  });

  it('a buzz recipe is tried with the saw, the triangle, the gate at the formant, learnt levels and the tone; every way a valid sound; a tone recipe keeps to tone ways', () => {
    const lite = { volume: 'D', vibrato: { cents: 10, hz: 5, from: 10 } };
    const buzz = { volume: 'F', fade: 2, buzz: { shape: 8, tone: true }, lite: lite };
    const ways = F.waysFor(buzz, lite, 470, '9C|D');
    expect(ways.map((w) => w.name)).toEqual(['proposed', 'lite', 'learnt', 'triangle', 'gate', 'triangleGate']);
    ways.forEach((w) => expect(core.soundErrors(w.sound), w.name).toEqual([]));
    expect(ways.find((w) => w.name === 'gate').sound.buzz).toEqual({ shape: 8, tone: true, gate: 470 });
    expect(ways.find((w) => w.name === 'learnt').sound.volume).toBe('9C|D');
    expect(F.waysFor({ volume: 'F' }, { volume: 'F' }, 470, null).map((w) => w.name)).toEqual(['proposed']);
    expect(F.waysFor({ volume: 'E' }, { volume: 'F' }, 470, '9F').map((w) => w.name)).toEqual(['proposed', 'lite', 'learnt']);
  });

  it('each note takes the way that keeps the starting note\'s character; a buzz out of tune leaves its note to the Lite without a new range', () => {
    const proposed = { name: 'proposed', sound: { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'D' } } };
    const lite = { name: 'lite', sound: { volume: 'D' } };
    const gate = { name: 'gate', sound: { volume: 'F', buzz: { shape: 8, tone: true, gate: 470 }, lite: { volume: 'D' } } };
    const A = traits(2, 400);
    const B = traits(0, 200);
    // At 48 and 50 the buzz plays; at 60 and 62 it is out of tune; the gate
    // keeps A's colour at 60 only.
    const T = {
      ways: [proposed, lite, gate],
      own: { proposed: { 48: true, 50: true, 60: false, 62: false }, lite: { 48: true, 50: true, 60: true, 62: true }, gate: { 48: true, 50: true, 60: true, 62: false } },
      at: {
        proposed: { 48: A, 50: A, 60: null, 62: null },
        lite: { 48: B, 50: B, 60: B, 62: B },
        gate: { 48: traits(5, 900), 50: traits(5, 900), 60: A, 62: null }
      }
    };
    const real = { traits: { 48: A }, byNote: { 48: zero } };
    const notes = [48, 50, 60, 62];
    const choice = F.chooseWays(T, 'proposed', 48, notes, real);
    expect(choice.by).toEqual({ 48: 'proposed', 50: 'proposed', 60: 'gate', 62: 'lite' });
    const built = F.soundByRange(T, choice, notes);
    expect(built.ways).toEqual([{ from: 48, way: 'proposed' }, { from: 60, way: 'gate' }]);
    expect(built.sound.ranges).toEqual([{ from: 60, sound: gate.sound }]);
    expect(core.soundErrors(built.sound)).toEqual([]);
    expect(F.wayNotes(T, built, notes)).toEqual({ proposed: ['C3', 'D3'], gate: ['C4'], lite: ['D4'] });
    // With no gate, the buzz's own fallback covers the top: no range at all.
    const T2 = { ways: [proposed, lite], own: { proposed: T.own.proposed, lite: T.own.lite }, at: { proposed: T.at.proposed, lite: T.at.lite } };
    const b2 = F.soundByRange(T2, F.chooseWays(T2, 'proposed', 48, notes, real), notes);
    expect(b2.sound).toEqual(proposed.sound);
  });

  it('every note of a range in turn, 20 frames each, from the lowest', () => {
    expect(F.rangeRun([50, 48, 49])).toEqual([{ note: 48, on: 0, off: 20 }, { note: 49, on: 20, off: 40 }, { note: 50, on: 40, off: 60 }]);
  });
});

describe('instrument fitting tool: rule R2 on every note of the range check', () => {
  it('a note off its pitch by more than 30 cents fails \'pitch\' where the reader reaches, with no allowance', () => {
    expect(F.pitchKept({ volume: 'F' }, 60, 60.2)).toBe(true);
    expect(F.pitchKept({ volume: 'F' }, 60, 60.4)).toBe(false);
    expect(F.pitchKept({ volume: 'F' }, 60, null)).toBe(false);
    // Under the reader's floor (C2), and for a fixed pitch, nothing is judged.
    expect(F.pitchKept({ volume: 'F' }, 30, null)).toBe(true);
    expect(F.pitchKept({ volume: 'F', hz: 440 }, 60, null)).toBe(true);
    const ways = { volume: 'F', ranges: [{ from: 60, sound: { volume: 'F', pitch: [12] } }] };
    expect(F.wayAt(ways, 59)).toBe(ways);
    expect(F.wayAt(ways, 60)).toBe(ways.ranges[0].sound);
    const plain = { volume: 'F' };
    const notes = [48, 55, 60];
    const real = F.realAllowances(App, notes.map((m) => ({ midi: m, note: F.rangeNote(App, plain, m, 'ZX128') })), 48);
    const c = F.rangeCheck(App, ways, { machine: 'ZX128', start: 48, notes, real });
    expect(c.notes[2].fails).toContain('pitch');
    expect(c.notes[1].fails).toEqual([]);
    expect(Math.round(c.notes[2].heard)).toBe(72);
  });
});

describe('instrument fitting tool: the two-channel forms of a sound by range', () => {
  it('every form of a sound whose lowest way is a tone and whose upper way has a buzz is a valid sound', () => {
    const s = { volume: 'D', ranges: [{ from: 60, sound: { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'D' } } }] };
    F.layeredForms(s).forEach((f) => {
      const parts = f.parts([{ note: 64, on: 0, off: 10 }]);
      Object.keys(parts).forEach((k) => expect(core.soundErrors(parts[k].sound), f.name + ' ' + k).toEqual([]));
    });
  });
});
