// SPDX-License-Identifier: GPL-3.0-or-later
// Copy a whole song (CNV-006) judged against the notes known to be in the
// recording (scripts/score-notes.js): a measuring tool only. Nothing here is
// shipped, and the benchmark data it reads is never committed.
//
//   node scripts/benchmark-copy-song.js known [label]
//     Known-answer pieces: scores of our own writing (public-domain tunes
//     and our own), each part played with real recorded notes (the
//     instrument recordings of capture-out/instrument-refs, real drum hits
//     from capture-out/benchmark/drums), so every note is known; each made
//     into a song and scored. Writes capture-out/benchmark/known/<id>.wav
//     and .json (the known notes), and results/known-<label>.json.
//   node scripts/benchmark-copy-song.js slakh [label] [seconds]
//     BabySlakh: each song's mixture (its first `seconds`, 60 unless given)
//     against the MIDI of the instruments heard in it.
//   node scripts/benchmark-copy-song.js slakh-truth [seconds]
//     Only the BabySlakh known notes, written to truth/.
//   node scripts/benchmark-copy-song.js tool <name> <folder> [set]
//     A reference tool's notes (<folder>/<piece>.mid or .json, one for each
//     piece measured) scored the same way, beside ours.
//
// Each piece is scored (score-notes.js): the copy lined up on the known
// notes first (one map for every part), then Tune and Bass note by note
// (precision, recall, F; F with offsets; F by note name), every note
// together, chords per beat, drums (kick, snare, hi-hat), tempo and key.
// The gate (DSK figures [A]): Tune and Bass F 0.8, chords 70% on the
// known-answer pieces before anything is rendered for listening.
//
// The known notes' parts: the known-answer pieces name theirs. A benchmark
// song's Bass is its bass instruments' notes (the lowest line under C4
// where it has none), its Tune the top line of the rest (score-notes.js
// topLine), drums its drum notes by the General MIDI numbers (35 and 36
// kick; 37, 38 and 40 snare; 42, 44 and 46 hi-hat [P: General MIDI 1
// percussion key map]); the others are left out. Its key is read from its
// notes by the converter's own rule (the major or minor scale holding the
// most, the home note counted half again and its fifth a quarter), so the
// key figure says whether the copy's notes lead to the key its known notes
// do.
//
// Figures [A]: SECONDS 60, a minute of each benchmark song (the converter
// takes about a fifth of the time it measures [M, 1 December 2026]);
// GAINS, the parts' levels in a known-answer mix; FADE_S 0.04 and RING_S
// 0.25, how a held note ends and how long a plucked one rings past its end.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const S = require('./score-notes.js');

const ROOT = path.resolve(__dirname, '..');
const BENCH = path.join(ROOT, 'capture-out', 'benchmark');
const REFS = path.join(ROOT, 'capture-out', 'instrument-refs');
const RATE = 44100;
const SECONDS = 60;
const GATE = { tune: 0.8, bass: 0.8, chords: 0.7 };
const GAINS = { tune: 1, bass: 0.9, chords: 0.4, kick: 0.9, snare: 0.7, hat: 0.3 };
const FADE_S = 0.04;
const PITCH_CENTS = 50;
const PEAK_SHARE = 0.9;
const RING_S = 0.25;
const PLUCKED = new Set(['piano', 'harp', 'pizzicatoStrings', 'nylonGuitar', 'marimba', 'xylophone', 'vibraphone', 'kalimba', 'glockenspiel', 'harpsichord', 'uprightBass']);
const NOTE_NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KICK = [35, 36];
const SNARE = [37, 38, 40];
const HAT = [42, 44, 46];

// ---- scores of our own writing -------------------------------------------

// 'B4:2 C#5:2 r:4' -> [{ step, len, pitch }] from step `at`; lengths in
// sixteenths.
function midiOf(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error('not a note: ' + name);
  return 12 * (+m[3] + 1) + NOTE_NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
function lineOf(text) {
  const out = [];
  let at = 0;
  text.trim().split(/\s+/).forEach((tok) => {
    const [name, len] = tok.split(':');
    if (name !== 'r') out.push({ step: at, len: +len, pitch: midiOf(name) });
    at += +len;
  });
  return { notes: out, steps: at };
}
// 'Bm:16 F#:16' -> triads, the root between G3 and F#4.
function chordsOf(text) {
  const out = [];
  let at = 0;
  text.trim().split(/\s+/).forEach((tok) => {
    const [name, len] = tok.split(':');
    const m = /^([A-G])(#|b)?(m?)$/.exec(name);
    let root = NOTE_NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    root = ((root % 12) + 12) % 12;
    const r = root >= 7 ? 48 + root : 60 + root;
    [0, m[3] ? 3 : 4, 7].forEach((d) => out.push({ step: at, len: +len, pitch: r + d }));
    at += +len;
  });
  return { notes: out, steps: at };
}
// 'k...s...' a bar of sixteenths, repeated over `steps`.
function drumsOf(pattern, steps) {
  const out = [];
  const p = pattern.replace(/\s+/g, '');
  for (let s = 0; s < steps; s++) {
    const c = p[s % p.length];
    if (c === 'k' || c === 'b') out.push({ step: s, drum: 'kick' });
    if (c === 's' || c === 'b') out.push({ step: s, drum: 'snare' });
    if (c === 'h' || c === 'k' || c === 's') out.push({ step: s, drum: 'hat' });
  }
  return out;
}

const KNOWN = [
  {
    id: 'mountain', title: 'Grieg, In the Hall of the Mountain King (theme, our arrangement)', bpm: 120, key: { tonic: 11, mode: 'minor' },
    sounds: { tune: 'clarinet', bass: 'pizzicatoStrings', chords: 'stringSection' },
    tune: 'B4:2 C#5:2 D5:2 E5:2 F#5:2 D5:2 F#5:4 F5:2 C#5:2 F5:4 E5:2 C5:2 E5:4 B4:2 C#5:2 D5:2 E5:2 F#5:2 D5:2 F#5:2 B5:2 A5:2 F#5:2 D5:2 F#5:2 A5:8 ' +
      'F#5:2 G#5:2 A#5:2 B5:2 C#6:2 A#5:2 C#6:4 D6:2 A#5:2 D6:4 C#6:2 A#5:2 C#6:4 F#5:2 G#5:2 A#5:2 B5:2 C#6:2 A#5:2 C#6:2 F#6:2 E6:2 C#6:2 A#5:2 C#6:2 E6:8',
    bass: 'B2:2 F#3:2 B2:2 F#3:2 B2:2 F#3:2 B2:2 F#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 B2:2 F#3:2 B2:2 F#3:2 B2:2 F#3:2 B2:2 F#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 ' +
      'F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 B2:2 F#3:2 B2:2 F#3:2 B2:2 F#3:2 B2:2 F#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2 F#2:2 C#3:2',
    chords: 'Bm:16 F#:16 Bm:16 F#:16 F#:16 Bm:16 F#:16 F#:16'
  },
  {
    id: 'k545', title: 'Mozart, Sonata K. 545, I (opening, our setting)', bpm: 128, key: { tonic: 0, mode: 'major' },
    sounds: { tune: 'piano', bass: 'piano' },
    tune: 'C5:8 E5:4 G5:4 B4:6 C5:1 D5:1 C5:4 r:4 A5:8 G5:4 C6:4 G5:4 F5:2 E5:2 F5:4 E5:4 ' +
      'A4:1 B4:1 C5:1 D5:1 E5:1 F5:1 G5:1 A5:1 G5:1 F5:1 E5:1 D5:1 C5:1 B4:1 A4:1 G4:1 F4:1 G4:1 A4:1 B4:1 C5:1 D5:1 E5:1 F5:1 E5:1 D5:1 C5:1 B4:1 A4:1 G4:1 F4:1 E4:1 ' +
      'D4:1 E4:1 F4:1 G4:1 A4:1 B4:1 C5:1 D5:1 C5:1 B4:1 A4:1 G4:1 F4:1 E4:1 D4:1 C4:1 B3:4 G4:4 E4:4 C4:4',
    bass: 'C3:2 G3:2 E3:2 G3:2 C3:2 G3:2 E3:2 G3:2 D3:2 G3:2 F3:2 G3:2 C3:2 G3:2 E3:2 G3:2 C3:2 A3:2 F3:2 A3:2 C3:2 G3:2 E3:2 G3:2 B2:2 G3:2 D3:2 G3:2 C3:2 G3:2 E3:2 G3:2 ' +
      'C3:4 r:4 C3:4 r:4 D3:4 r:4 D3:4 r:4 B2:4 r:4 B2:4 r:4 G2:4 G3:4 C3:8',
    chords: ''
  },
  {
    id: 'joy', title: 'Joy to the World (hymn, our setting)', bpm: 100, key: { tonic: 2, mode: 'major' },
    sounds: { tune: 'trumpet', bass: 'uprightBass', chords: 'softOrgan' }, drums: 'k...s...k.k.s...',
    tune: 'D5:4 C#5:3 B4:1 A4:6 G4:2 F#4:4 E4:4 D4:6 A4:2 B4:6 B4:2 C#5:6 C#5:2 D5:12 D5:2 D5:2 ' +
      'D5:2 C#5:2 B4:2 A4:2 A4:3 G4:1 F#4:2 D5:2 D5:2 C#5:2 B4:2 A4:2 A4:3 G4:1 F#4:2 F#4:2 F#4:2 F#4:2 F#4:2 F#4:1 G4:1 A4:6 G4:1 F#4:1 E4:2 E4:2 E4:2 E4:1 F#4:1 G4:6 F#4:1 E4:1 D4:16',
    bass: 'D3:8 A2:8 D3:8 A2:8 G2:8 A2:8 D3:8 D3:8 D3:4 A2:4 D3:4 A2:4 D3:4 A2:4 D3:4 A2:4 D3:8 D3:8 A2:8 A2:8 A2:8 E3:8 D3:16',
    chords: 'D:8 A:8 D:8 A:8 G:8 A:8 D:16 D:8 D:8 D:8 D:8 D:16 A:16 A:8 A:8 D:16'
  },
  {
    id: 'band', title: 'Rock in A minor (our own)', bpm: 110, key: { tonic: 9, mode: 'minor' },
    sounds: { tune: 'saxophone', bass: 'uprightBass', chords: 'nylonGuitar' }, drums: 'k.h.s.h.k.k.s.h.',
    tune: 'E5:4 C5:2 D5:2 E5:4 A4:4 F5:4 E5:2 D5:2 C5:8 G5:4 E5:2 D5:2 C5:4 E5:4 D5:6 B4:2 G4:8 ' +
      'A5:4 G5:2 E5:2 C5:4 E5:4 F5:2 F5:2 A5:4 G5:8 E5:2 G5:2 E5:2 D5:2 C5:4 B4:4 A4:16',
    bass: 'A2:4 A2:4 A2:4 A2:4 F2:4 F2:4 F2:4 F2:4 C3:4 C3:4 C3:4 C3:4 G2:4 G2:4 G2:4 G2:4 A2:4 A2:4 E2:4 E2:4 F2:4 F2:4 F2:4 F2:4 C3:4 C3:4 G2:4 G2:4 A2:16',
    chords: 'Am:4 Am:4 Am:4 Am:4 F:4 F:4 F:4 F:4 C:4 C:4 C:4 C:4 G:4 G:4 G:4 G:4 Am:8 E:8 F:16 C:8 G:8 Am:16'
  },
  {
    id: 'folk', title: 'Reel in G (our own)', bpm: 96, key: { tonic: 7, mode: 'major' },
    sounds: { tune: 'violin', bass: 'doubleBass', chords: 'nylonGuitar' },
    tune: 'G4:2 B4:2 D5:2 B4:2 G5:2 D5:2 B4:2 D5:2 C5:2 E5:2 G5:2 E5:2 C5:2 E5:2 D5:2 C5:2 B4:2 D5:2 G5:2 B5:2 A5:2 G5:2 F#5:2 E5:2 D5:2 E5:2 F#5:2 G5:2 A5:2 F#5:2 D5:2 F#5:2 ' +
      'G5:2 F#5:2 E5:2 D5:2 B4:2 D5:2 G4:2 B4:2 C5:2 B4:2 A4:2 G4:2 E4:2 G4:2 C5:2 E5:2 D5:2 B4:2 G4:2 B4:2 A4:2 C5:2 F#4:2 A4:2 G4:4 B4:4 G4:8',
    bass: 'G2:8 G2:8 C3:8 C3:8 G2:8 G2:8 D3:8 D3:8 G2:8 G2:8 C3:8 A2:8 D3:8 D3:8 G2:16',
    chords: 'G:8 G:8 C:8 C:8 G:8 G:8 D:8 D:8 G:8 G:8 C:8 Am:8 D:8 D:8 G:16'
  }
];

// The known notes of a piece, twice through: { tune, bass, chords, drums,
// beats, bpm, key, seconds } in seconds.
function knownNotes(piece) {
  const stepS = 60 / piece.bpm / 4;
  const parts = { tune: lineOf(piece.tune), bass: lineOf(piece.bass), chords: piece.chords ? chordsOf(piece.chords) : { notes: [], steps: 0 } };
  const steps = Math.max(parts.tune.steps, parts.bass.steps, parts.chords.steps);
  const lead = 4;
  const timed = (list) => {
    const out = [];
    for (let t = 0; t < 2; t++) list.forEach((x) => out.push({ on: (lead + t * steps + x.step) * stepS, off: (lead + t * steps + x.step + x.len) * stepS, pitch: x.pitch }));
    return out;
  };
  const drums = piece.drums ? drumsOf(piece.drums, 2 * steps).map((d) => ({ on: (lead + d.step) * stepS, drum: d.drum })) : [];
  const beats = [];
  for (let s = 0; s <= 2 * steps; s += 4) beats.push((lead + s) * stepS);
  return { tune: timed(parts.tune.notes), bass: timed(parts.bass.notes), chords: timed(parts.chords.notes), drums, beats, bpm: piece.bpm, key: piece.key, seconds: (lead + 2 * steps + 8) * stepS };
}

// ---- playing the known notes with real recordings ------------------------

// A note's pitch, by the normalised difference of the sound with itself
// (the first lag whose likeness is within PEAK_SHARE of the best) over
// 0.1 s from 50 ms in. -> Hz, or 0 where it has none.
function pitchOf(x, rate) {
  const from = Math.round(0.05 * rate);
  const n = Math.round(0.1 * rate);
  if (x.length < from + 2 * n) return 0;
  const lo = Math.floor(rate / 2000);
  const hi = Math.ceil(rate / 30);
  const like = new Float64Array(hi + 1);
  let best = 0;
  for (let lag = lo; lag <= hi; lag++) {
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = from; i < from + n; i++) { ab += x[i] * x[i + lag]; aa += x[i] * x[i]; bb += x[i + lag] * x[i + lag]; }
    like[lag] = 2 * ab / (aa + bb || 1);
    if (like[lag] > best) best = like[lag];
  }
  if (best < 0.5) return 0;
  for (let lag = lo + 1; lag < hi; lag++) {
    if (like[lag] >= PEAK_SHARE * best && like[lag] >= like[lag - 1] && like[lag] >= like[lag + 1]) {
      const a = like[lag - 1];
      const b = like[lag];
      const c = like[lag + 1];
      const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
      return rate / (lag + shift);
    }
  }
  return 0;
}

// A recorded note's pitch: the median of the analysis's pitch reading over
// 80 ms windows [A] every 40 ms across its middle 80%, the clear ones
// only (one window's reading took a guitar's high partial for its pitch:
// 1284 Hz for a B-flat at 117 Hz [M, 1 December 2026]).
function notePitch(App, x, rate) {
  const size = Math.round(0.08 * rate);
  const out = [];
  for (let at = Math.round(0.1 * x.length); at + size < 0.9 * x.length; at += Math.round(size / 2)) {
    const r = App.analysis.pitchAt(x, rate, at, size, 30, 2000);
    if (r.hz && r.clear > 0.5) out.push(r.hz);
  }
  out.sort((p, q) => p - q);
  return out.length ? out[out.length >> 1] : 0;
}
function loadSamples(App, ids, dropped) {
  const F = require('./fit-instrument.js');
  const refs = JSON.parse(fs.readFileSync(path.join(REFS, 'refs.json'), 'utf8'));
  const out = {};
  ids.forEach((id) => {
    const entry = refs[id];
    if (!entry) throw new Error('no recordings for ' + id);
    const notes = [];
    entry.files.forEach((f) => {
      const file = path.join(REFS, f.file);
      if (!fs.existsSync(file)) return;
      const rec = F.readSound(fs.readFileSync(file));
      let cuts;
      try { cuts = F.notesOfFile(rec, f); } catch { return; }
      cuts.forEach((c) => {
        const a = Math.round(c.from * rec.rate);
        const b = Math.round(c.to * rec.rate);
        const x = rec.samples.slice(a, b);
        // Each note to one loudness (over its first half second).
        let p = 0;
        const n = Math.min(x.length, Math.round(0.5 * rec.rate));
        for (let i = 0; i < n; i++) p += x[i] * x[i];
        const rms = Math.sqrt(p / Math.max(1, n)) || 1;
        for (let i = 0; i < x.length; i++) x[i] *= 0.1 / rms;
        // A note whose own pitch is not the one its file names (a run of
        // notes cut a note off) is left out: kept where either reading,
        // the first clear lag or the median over the note, is its name
        // (each misreads some notes the other reads right).
        const offOf = (hz) => (hz ? 12 * Math.log2(hz / (440 * Math.pow(2, (c.midi - 69) / 12))) : NaN);
        const named = (off) => Math.abs(off - 12 * Math.round(off / 12)) <= PITCH_CENTS / 100;
        const offs = [offOf(pitchOf(x, rec.rate)), offOf(notePitch(App, x, rec.rate))];
        if (!offs.some(named)) { dropped.push(id + ' ' + c.midi + ' (' + offs.map((o) => (isNaN(o) ? 'no pitch' : o.toFixed(2))).join(' or ') + ' semitones)'); return; }
        notes.push({ midi: c.midi, rate: rec.rate, x });
      });
    });
    if (!notes.length) throw new Error('no notes cut for ' + id);
    out[id] = notes;
  });
  return out;
}
function readDrum(file) {
  const F = require('./fit-instrument.js');
  const rec = F.readSound(fs.readFileSync(file));
  let peak = 0;
  for (const v of rec.samples) peak = Math.max(peak, Math.abs(v));
  const x = rec.samples.map((v) => v * 0.6 / (peak || 1));
  return { rate: rec.rate, x };
}
// One recorded sound into the mix at `on`, moved to `pitch` (linear
// interpolation), `until` seconds long at most, fading at the end.
function addNote(mix, sample, on, until, ratio, gain) {
  const step = ratio * sample.rate / RATE;
  const start = Math.round(on * RATE);
  const n = Math.min(Math.floor((sample.x.length - 1) / step), Math.round(until * RATE));
  const fade = Math.round(FADE_S * RATE);
  for (let i = 0; i < n && start + i < mix.length; i++) {
    const t = i * step;
    const k = Math.floor(t);
    const v = sample.x[k] + (sample.x[k + 1] - sample.x[k]) * (t - k);
    const g = i > n - fade ? (n - i) / fade : 1;
    if (start + i >= 0) mix[start + i] += gain * g * v;
  }
}
function renderKnown(App, piece, truth) {
  const ids = Object.values(piece.sounds);
  const dropped = [];
  const samples = loadSamples(App, Array.from(new Set(ids)), dropped);
  if (dropped.length) console.log('  ' + piece.id + ': recorded notes not used, off their names: ' + dropped.join(', '));
  const mix = new Float32Array(Math.round(truth.seconds * RATE));
  ['tune', 'bass', 'chords'].forEach((part) => {
    const id = piece.sounds[part];
    if (!id) return;
    truth[part].forEach((x) => {
      const best = samples[id].slice().sort((a, b) => Math.abs(a.midi - x.pitch) - Math.abs(b.midi - x.pitch))[0];
      const ring = PLUCKED.has(id) ? RING_S : 0;
      addNote(mix, best, x.on, x.off - x.on + ring, Math.pow(2, (x.pitch - best.midi) / 12), GAINS[part]);
    });
  });
  if (truth.drums.length) {
    const kit = {};
    fs.readdirSync(path.join(BENCH, 'drums')).forEach((f) => {
      const d = /^BDrum/.test(f) ? 'kick' : /^snare/.test(f) ? 'snare' : /^HiHat/.test(f) ? 'hat' : null;
      if (d) kit[d] = readDrum(path.join(BENCH, 'drums', f));
    });
    truth.drums.forEach((h) => addNote(mix, kit[h.drum], h.on, 1, 1, GAINS[h.drum]));
  }
  let peak = 0;
  for (const v of mix) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < mix.length; i++) mix[i] *= 0.8 / (peak || 1);
  return mix;
}

// ---- benchmark songs: BabySlakh -----------------------------------------

// The seconds of each tick of a MIDI file read by App.formats.readMIDI.
function timeline(midi) {
  const tempos = midi.tempos.length && midi.tempos[0].tick === 0 ? midi.tempos : [{ tick: 0, usPerBeat: 500000 }].concat(midi.tempos);
  return (tick) => {
    let s = 0;
    for (let i = 0; i < tempos.length; i++) {
      const end = i + 1 < tempos.length ? Math.min(tick, tempos[i + 1].tick) : tick;
      if (end <= tempos[i].tick) break;
      s += (end - tempos[i].tick) * tempos[i].usPerBeat / 1e6 / midi.ppq;
    }
    return s;
  };
}
function stemsOf(dir) {
  const out = [];
  let cur = null;
  fs.readFileSync(path.join(dir, 'metadata.yaml'), 'utf8').split(/\r?\n/).forEach((line) => {
    const head = /^ {2}(S\d\d):\s*$/.exec(line);
    if (head) { cur = { id: head[1], cls: '', drum: false, program: -1 }; out.push(cur); return; }
    if (!/^ {4}/.test(line)) { cur = null; return; }
    const kv = /^ {4}(\w+): (.*)$/.exec(line);
    if (!cur || !kv) return;
    if (kv[1] === 'inst_class') cur.cls = kv[2].trim();
    if (kv[1] === 'is_drum') cur.drum = kv[2].trim() === 'true';
    if (kv[1] === 'program_num') cur.program = +kv[2];
  });
  return out.filter((s) => fs.existsSync(path.join(dir, 'stems', s.id + '.wav')) && fs.existsSync(path.join(dir, 'MIDI', s.id + '.mid')));
}
// The octave a bass stem sounds in against its MIDI, read from the stem's own
// audio: the median of (the pitch heard in the middle of a note - the note
// written) over up to OCTAVE_NOTES notes of OCTAVE_LONG_S or more, to the
// nearest octave. [M, 1 December 2026: the bass parts of BabySlakh sound an
// octave under their MIDI in most songs; read only for the bass parts,
// one note at a time, as the reading needs one note sounding.]
const OCTAVE_NOTES = 30;
const OCTAVE_LONG_S = 0.15;
function octaveOf(stem, notes) {
  const long = notes.filter((x) => x.off - x.on >= OCTAVE_LONG_S).slice(0, 4 * OCTAVE_NOTES);
  const step = Math.max(1, Math.floor(long.length / OCTAVE_NOTES));
  const diffs = [];
  for (let i = 0; i < long.length; i += step) {
    const x = long[i];
    const mid = Math.round(((x.on + x.off) / 2 - 0.1) * stem.rate);
    if (mid < 0 || mid + Math.round(0.3 * stem.rate) > stem.samples.length) continue;
    const hz = pitchOf(stem.samples.subarray(mid, mid + Math.round(0.3 * stem.rate)), stem.rate);
    if (hz) diffs.push(69 + 12 * Math.log2(hz / 440) - x.pitch);
  }
  if (diffs.length < 3) return 0;
  diffs.sort((a, b) => a - b);
  return 12 * Math.round(diffs[diffs.length >> 1] / 12);
}

function slakhTruth(App, dir, seconds) {
  const F = require('./fit-instrument.js');
  const out = { tune: [], bass: [], chords: [], drums: [], all: [], beats: [], bpm: 120, key: null, seconds, stems: [], octaves: {} };
  let first = null;
  stemsOf(dir).forEach((s) => {
    const midi = App.formats.readMIDI(new Uint8Array(fs.readFileSync(path.join(dir, 'MIDI', s.id + '.mid'))));
    if (!midi.ok) return;
    const at = timeline(midi);
    if (!first) first = midi;
    out.stems.push(s.cls + (s.drum ? ' (drums)' : ''));
    let shift = 0;
    if (s.cls === 'Bass') {
      const written = midi.notes.map((n) => ({ on: at(n.tick), off: at(n.tick + n.length), pitch: n.note })).filter((x) => x.on < seconds);
      shift = octaveOf(F.readSound(fs.readFileSync(path.join(dir, 'stems', s.id + '.wav'))), written);
      out.octaves[s.id + ' ' + s.cls] = shift;
    }
    midi.notes.forEach((n) => {
      const on = at(n.tick);
      if (on >= seconds) return;
      const x = { on, off: Math.min(seconds, at(n.tick + n.length)), pitch: n.note + (s.drum ? 0 : shift) };
      if (s.drum) {
        const d = KICK.includes(n.note) ? 'kick' : SNARE.includes(n.note) ? 'snare' : HAT.includes(n.note) ? 'hat' : null;
        if (d) out.drums.push({ on, drum: d });
        return;
      }
      out.all.push(x);
      if (s.cls === 'Bass') out.bass.push(x);
    });
  });
  if (!out.bass.length) out.bass = S.bottomLine(out.all);
  const bassSet = new Set(out.bass);
  out.tune = S.topLine(out.all.filter((x) => !bassSet.has(x)));
  out.chords = out.all.filter((x) => !bassSet.has(x));
  if (first) {
    const at = timeline(first);
    out.bpm = Math.round(60e6 / (first.tempos.length ? first.tempos[0].usPerBeat : 500000) * 10) / 10;
    for (let t = 0; at(t) < seconds; t += first.ppq) out.beats.push(at(t));
  }
  out.key = keyOfNotes(out.all);
  return out;
}
// The converter's rule for the key (copy-song.js keyOf), on timed notes.
function keyOfNotes(notes) {
  const w = new Array(12).fill(0);
  notes.forEach((x) => { w[((x.pitch % 12) + 12) % 12] += x.off - x.on; });
  const major = [0, 2, 4, 5, 7, 9, 11];
  const minor = [0, 2, 3, 5, 7, 8, 10];
  let best = null;
  for (let t = 0; t < 12; t++) {
    [['major', major], ['minor', minor]].forEach(([mode, sc]) => {
      const v = sc.reduce((a, d) => a + w[(t + d) % 12], 0) + 0.5 * w[t] + 0.25 * w[(t + 7) % 12];
      if (!best || v > best.v) best = { v, tonic: t, mode };
    });
  }
  return best && best.v > 0 ? { tonic: best.tonic, mode: best.mode } : null;
}

// ---- scoring ---------------------------------------------------------------

const median = (xs) => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); return s[s.length >> 1]; };

// est: { tune, bass, chords, drums } timed; truth as knownNotes or
// slakhTruth. -> the row of figures
function scoreParts(truth, est, found) {
  const refAll = truth.all || truth.tune.concat(truth.bass, truth.chords);
  const estAll = est.tune.concat(est.bass, est.chords);
  const lined = S.align(refAll, estAll);
  const w = (list) => S.warp(list, lined.map);
  const e = { tune: w(est.tune), bass: w(est.bass), chords: w(est.chords), drums: w(est.drums) };
  const all = e.tune.concat(e.bass, e.chords);
  const row = {
    tune: S.noteScores(truth.tune, e.tune),
    bass: S.noteScores(truth.bass, e.bass),
    all: S.noteScores(refAll, all),
    chords: S.chordScore(refAll, all, truth.beats).share,
    drums: S.drumScores(truth.drums, e.drums),
    scale: lined.scale,
    tuneLength: { est: median(e.tune.map((x) => x.off - x.on)), ref: median(truth.tune.map((x) => x.off - x.on)) }
  };
  if (found) {
    row.tempo = S.tempoScore(truth.bpm, found.bpm);
    row.bpm = found.bpm;
    const k = found.keySignature;
    const tonic = k ? (((k.fifths * 7) % 12) + 12 + (k.mode === 'minor' ? 9 : 0)) % 12 : null;
    row.key = k ? S.keyScore(truth.key, { tonic, mode: k.mode }) : 0;
    row.tuneFrom = found.tuneFrom;
  }
  return row;
}

function copyAndScore(App, samples, rate, truth) {
  const rec = App.analysis.recording([samples], rate);
  const t0 = Date.now();
  const r = App.conversion.copySong(rec, { machine: 'ZX128' });
  if (!r.ok) return { ok: false, reason: r.reason };
  const est = S.songNotes(r.song, r.report.found.grid, r.report);
  const row = scoreParts(truth, est, r.report.found);
  row.ms = Date.now() - t0;
  return { ok: true, row, song: r.song, report: r.report };
}

const f2 = (v) => (v === undefined || v === null ? '  -  ' : v.toFixed(2));
function printRow(id, row) {
  if (!row) { console.log(id.padEnd(12) + ' refused'); return; }
  const d = row.drums;
  const drum = d.kick.ref + d.snare.ref + d.hat.ref ? f2(d.kick.f) + ' ' + f2(d.snare.f) + ' ' + f2(d.hat.f) : '  -    -    - ';
  console.log(id.padEnd(12) + ' tune ' + f2(row.tune.f) + ' (' + f2(row.tune.p) + '/' + f2(row.tune.r) + ', off ' + f2(row.tune.fOff) + ', name ' + f2(row.tune.fChroma) + ')' +
    '  bass ' + f2(row.bass.f) + ' (off ' + f2(row.bass.fOff) + ', name ' + f2(row.bass.fChroma) + ')  all ' + f2(row.all.f) + '  chords ' + f2(row.chords) +
    '  drums k/s/h ' + drum + (row.tempo ? '  bpm ' + row.bpm + (row.tempo.ok ? '' : row.tempo.octave ? ' (x2)' : ' (off)') + '  key ' + f2(row.key) : '') +
    '  len ' + f2(row.tuneLength.est) + '/' + f2(row.tuneLength.ref));
}
function summary(rows) {
  const ok = rows.filter((r) => r.row);
  const mean = (get) => ok.reduce((a, r) => a + get(r.row), 0) / Math.max(1, ok.length);
  const s = { n: ok.length, tune: mean((r) => r.tune.f), bass: mean((r) => r.bass.f), all: mean((r) => r.all.f), chords: mean((r) => r.chords), tuneName: mean((r) => r.tune.fChroma), bassName: mean((r) => r.bass.fChroma) };
  console.log('MEAN'.padEnd(12) + ' tune ' + f2(s.tune) + ' (name ' + f2(s.tuneName) + ')  bass ' + f2(s.bass) + ' (name ' + f2(s.bassName) + ')  all ' + f2(s.all) + '  chords ' + f2(s.chords) + '  over ' + s.n);
  return s;
}

// ---- commands --------------------------------------------------------------

function loadForTool() {
  const { loadApp } = require('./app-loader.js');
  return loadApp(['copySong', 'midi']);
}
function wavMono(samples, rate) {
  const F = require('./fit-instrument.js');
  return F.wavOf(samples, rate, 1);
}

function runKnown(label) {
  const App = loadForTool();
  const dir = path.join(BENCH, 'known');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(BENCH, 'results'), { recursive: true });
  const rows = [];
  KNOWN.forEach((piece) => {
    const truth = knownNotes(piece);
    const mix = renderKnown(App, piece, truth);
    fs.writeFileSync(path.join(dir, piece.id + '.wav'), wavMono(mix, RATE));
    fs.writeFileSync(path.join(dir, piece.id + '.json'), JSON.stringify(truth));
    const c = copyAndScore(App, mix, RATE, truth);
    rows.push({ id: piece.id, row: c.ok ? c.row : null, reason: c.reason });
    printRow(piece.id, c.ok ? c.row : null);
  });
  const s = summary(rows);
  const pass = rows.every((r) => r.row && r.row.tune.f >= GATE.tune && r.row.bass.f >= GATE.bass && (r.row.chords >= GATE.chords));
  console.log('GATE (tune and bass F ' + GATE.tune + ', chords ' + GATE.chords + ' on every piece): ' + (pass ? 'passed' : 'not passed'));
  fs.writeFileSync(path.join(BENCH, 'results', 'known-' + (label || 'run') + '.json'), JSON.stringify({ rows, summary: s, pass }, null, 1));
}

// The songs are at 16,000 a second, too slow for the chip's own rendering
// (How close): moved to RATE by straight lines between samples.
function toRate(x, rate) {
  if (rate === RATE) return x;
  const n = Math.floor(x.length * RATE / rate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * rate / RATE;
    const k = Math.floor(t);
    out[i] = k + 1 < x.length ? x[k] + (x[k + 1] - x[k]) * (t - k) : x[x.length - 1];
  }
  return out;
}

function slakhDirs() {
  const base = path.join(BENCH, 'slakh', 'babyslakh_16k');
  return fs.readdirSync(base).filter((d) => /^Track\d+$/.test(d)).map((d) => path.join(base, d));
}
function runSlakh(label, seconds) {
  const App = loadForTool();
  const F = require('./fit-instrument.js');
  const secs = seconds || SECONDS;
  const tdir = path.join(BENCH, 'truth');
  fs.mkdirSync(tdir, { recursive: true });
  fs.mkdirSync(path.join(BENCH, 'results'), { recursive: true });
  const rows = [];
  slakhDirs().forEach((dir) => {
    const id = path.basename(dir);
    const truth = slakhTruth(App, dir, secs);
    fs.writeFileSync(path.join(tdir, 'slakh-' + id + '.json'), JSON.stringify(truth));
    const rec = F.readSound(fs.readFileSync(path.join(dir, 'mix.wav')));
    const samples = toRate(rec.samples.slice(0, Math.round(secs * rec.rate)), rec.rate);
    const c = copyAndScore(App, samples, RATE, truth);
    rows.push({ id, row: c.ok ? c.row : null, reason: c.reason });
    printRow(id, c.ok ? c.row : null);
  });
  const s = summary(rows);
  fs.writeFileSync(path.join(BENCH, 'results', 'slakh-' + (label || 'run') + '.json'), JSON.stringify({ rows, summary: s }, null, 1));
}

function slakhTruthOnly(seconds) {
  const App = loadForTool();
  const tdir = path.join(BENCH, 'truth');
  fs.mkdirSync(tdir, { recursive: true });
  slakhDirs().forEach((dir) => {
    const truth = slakhTruth(App, dir, seconds || SECONDS);
    fs.writeFileSync(path.join(tdir, 'slakh-' + path.basename(dir) + '.json'), JSON.stringify(truth));
    console.log(path.basename(dir) + ' ' + JSON.stringify(truth.octaves));
  });
}

// A reference tool's notes: a MIDI file (drum notes on channel 10 by the
// General MIDI numbers; bass by the programs 32 to 39, else the lowest line)
// or a JSON list of { on, off, pitch, drum? }.
function toolNotes(App, file) {
  let notes = [];
  let drums = [];
  let bass = null;
  if (/\.json$/.test(file)) {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    notes = j.notes || [];
    drums = j.drums || [];
    if (j.bass) bass = j.bass;
  } else {
    const midi = App.formats.readMIDI(new Uint8Array(fs.readFileSync(file)));
    const at = timeline(midi);
    const programOf = (ch) => { const p = midi.programs.filter((x) => x.channel === ch); return p.length ? p[0].program : 0; };
    const bassNotes = [];
    midi.notes.forEach((n) => {
      const x = { on: at(n.tick), off: at(n.tick + n.length), pitch: n.note };
      if (n.channel === 9) {
        const d = KICK.includes(n.note) ? 'kick' : SNARE.includes(n.note) ? 'snare' : HAT.includes(n.note) ? 'hat' : null;
        if (d) drums.push({ on: x.on, drum: d });
        return;
      }
      notes.push(x);
      const p = programOf(n.channel);
      if (p >= 32 && p <= 39) bassNotes.push(x);
    });
    if (bassNotes.length) bass = bassNotes;
  }
  if (!bass) bass = S.bottomLine(notes);
  const bs = new Set(bass);
  const rest = notes.filter((x) => !bs.has(x));
  return { tune: S.topLine(rest), bass, chords: rest, drums };
}
function runTool(name, folder, set) {
  const App = loadForTool();
  const rows = [];
  const truths = set === 'known'
    ? KNOWN.map((p) => ({ id: p.id, truth: JSON.parse(fs.readFileSync(path.join(BENCH, 'known', p.id + '.json'), 'utf8')) }))
    : fs.readdirSync(path.join(BENCH, 'truth')).filter((f) => f.startsWith(set + '-')).map((f) => ({ id: f.slice(set.length + 1, -5), truth: JSON.parse(fs.readFileSync(path.join(BENCH, 'truth', f), 'utf8')) }));
  truths.forEach(({ id, truth }) => {
    const file = ['.mid', '.json'].map((x) => path.join(folder, id + x)).find((f) => fs.existsSync(f));
    if (!file) { console.log(id.padEnd(12) + ' no notes from ' + name); return; }
    const est = toolNotes(App, file);
    const cut = (list) => list.filter((x) => x.on < truth.seconds);
    const row = scoreParts(truth, { tune: cut(est.tune), bass: cut(est.bass), chords: cut(est.chords), drums: cut(est.drums) }, null);
    rows.push({ id, row });
    printRow(id, row);
  });
  const s = summary(rows);
  fs.writeFileSync(path.join(BENCH, 'results', set + '-tool-' + name + '.json'), JSON.stringify({ rows, summary: s }, null, 1));
}

function main(argv) {
  const cmd = argv[0];
  if (cmd === 'known') return runKnown(argv[1]);
  if (cmd === 'slakh') return runSlakh(argv[1], argv[2] ? +argv[2] : 0);
  if (cmd === 'slakh-truth') return slakhTruthOnly(argv[1] ? +argv[1] : 0);
  if (cmd === 'tool') return runTool(argv[1], argv[2], argv[3] || 'known');
  console.log('usage: node scripts/benchmark-copy-song.js known [label] | slakh [label] [seconds] | tool <name> <folder> [known|slakh]');
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { pitchOf, KNOWN, knownNotes, lineOf, chordsOf, drumsOf, midiOf, scoreParts, keyOfNotes, timeline, toolNotes, GATE };
