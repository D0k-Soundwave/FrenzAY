// SPDX-License-Identifier: GPL-3.0-or-later
// Fits a real-instrument sound of the library to recordings of the real
// instrument: for each instrument and each reference note, the recipe a
// library sound can hold (volume levels and loop, fade, tone or buzz with
// its shape and ratio, hiss, a slide in, vibrato, and the tone-only Lite
// version) whose render through the app's own planner and engine at that
// note sounds closest to the recording. A dev tool: nothing here is
// shipped, the recordings are never committed, and the library is not
// changed; the proposed recipes, scores and listening files are written to
// the output folder for judging by ear.
//
//   node scripts/fit-instrument.js --fetch [<id> ...]  find and download the recordings
//   node scripts/fit-instrument.js [<id> ...] [--quick] fit the sounds with recordings
//   node scripts/fit-instrument.js --r2                 R2 over the whole library
//   node scripts/fit-instrument.js --plain [<id> ...]   the sounds with no recording
//   node scripts/fit-instrument.js --styles             the style starters, old and new
//   node scripts/fit-instrument.js --scales [<id> ...]  a played scale beside ours (after a fit)
//   node scripts/fit-instrument.js --write              proposed.js from the fit files
//   (--fetch and the fit also take --loudness pp|mf: the Iowa notes played softer)
//   node scripts/fit-instrument.js --kits [<kit> ...]   the drums of the kits (scripts/fit-kits.js)
//   node scripts/fit-instrument.js --synth-refs [<id> ...]  synthesis references (use with --refs)
//   node scripts/fit-instrument.js --listen [<id> ...]  listening.json (--refs: the synthesis folder)
//   (each also takes --refs <folder>)
//
// The references folder (capture-out/instrument-refs by default) holds the
// downloaded recordings, refs.json (the files and notes used) and
// sources.tsv; the output goes beside them:
//   proposed.js             the proposed recipes, one per sound changed
//   <id>-fit.json           scores per note, old against new, and the search
//   <id>-plain.json         a sound with no recording: old and new, R1 and R2
//   r2.json                 R2 for every library sound
//   <name>-real.wav         the phrase, notes cut from the recordings
//   <name>-old.wav          the phrase as the library plays it now
//   <name>-new.wav          the phrase with the proposed recipe
//   <name>-layered.wav      release 2 only: the best two-channel form
//   style-<id>-old.wav, style-<id>-new.wav, styles.json
//
// chip-techniques.md (docs/design/presets) gives the hard limits R1 (the
// buzz at the note or above it) and R2 (every sound at its written note),
// both kept by the search, and the families' starting recipes, which are
// starts for the search beside the current recipe and Copy a sound's own.
//
// How close: the Copy a sound comparison (src/analysis/copy-sound.js,
// closenessHeard) with loudness over time weighed as much as tone colour,
// FIT_WEIGHT: loudness 0.4, colour 0.4, pitch 0.2 [A]. Every note is
// played at its own pitch, so pitch over time says little beyond a slide
// or a wobble; the attack and decay and the tone colour are what the
// recipe can change. The default weighting's score is reported beside it.
//
// One recipe per instrument: an instrument's sound must work over its
// whole range, so the search scores a recipe by the middle of its mean and
// its worst note across the reference notes [A].
//
// The search (coordinate descent, our own): a recipe is a small set of
// settings (the genome below); each setting in turn is moved to the values
// around it, and the first move that scores higher is kept, until none
// does or the budget is spent. It starts from the current recipe and from the
// Copy a sound engine's own answer for each reference note, and keeps the
// best. Tone sounds (which are also the Lite version) and buzz sounds are
// searched apart; a buzz sound is proposed only where it is CLEARLY closer
// than the best tone sound, as Copy a sound keeps a less simple kind.
//
// Figures ([A] chosen, [C] computed, [P] published):
//   FIT_WEIGHT loudness 0.4, colour 0.4, pitch 0.2 [A], above.
//   NOTE_CAP 2.5 s [A]: the part of a reference note fitted; the phrase
//     notes are shorter, and a bell's ring past it is not heard in a song.
//   QUIET_DB 40 [A]: a reference note starts and ends where its loudness
//     is this far under the file's loudest; QUIET_GAP 0.15 s [A]: a gap
//     shorter than this between two loud stretches is inside one note.
//   RELEASE_LEVELS 3 [A]: the note is held until its level last sits
//     within 3 chip levels (9 dB [C]: 3 dB a level, src/core/volume.js) of
//     its own middle level; after that the player has let go, and the fade
//     is fitted to it.
//   CLEARLY 3 points [A]: as Copy a sound.
//   SHORT_BUDGET 60, LONG_BUDGET 500 recipes [A]: played from each start,
//     then from the best of them; about half a second a recipe over four
//     notes [M: 30 November 2026, this machine], so an instrument takes
//     about 15 minutes.
//   BUZZ_SHARE 0.9 [A]: a bowed string's or a reed's saw buzz sounds on at
//     least this share of a held note's frames (below).
//   PHRASE: the semitones 0 2 4 5 4 2 0 above the instrument's phrase
//     root, 0.4 s a note and the last held 0.8 s [A]; 20 frames and 40 at
//     50.02 frames a second [C].
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, ROOT } = require('./app-loader.js');
const W = require('./wave-checks.js');
// Node's own fetch (Node 18 and later): only the --fetch step uses it.
const fetch = (...a) => globalThis.fetch(...a);

const FIT_WEIGHT = Object.freeze({ loudness: 0.4, pitch: 0.2, colour: 0.4 });
const NOTE_CAP = 2.5;
const QUIET_DB = 40;
const QUIET_GAP = 0.15;
const RELEASE_LEVELS = 3;
const CLEARLY = 3;
const SHORT_BUDGET = 60;
const LONG_BUDGET = 500;
const PHRASE = { steps: [0, 2, 4, 5, 4, 2, 0], frames: [20, 20, 20, 20, 20, 20, 40] };
// The range notes after the scale: the lowest and the highest fitted note,
// RANGE_FRAMES each [A: 30 frames].
const RANGE_FRAMES = 30;
// A recorded note's clean cut in the phrase: 5 ms in, 20 ms out [A] (D0k, 1 December 2026).
const CUT_IN = 0.005;
const CUT_OUT = 0.02;
// Character first (D0k, 1 December 2026): bowed strings and the
// double reeds and sax are scored on the shape of their overtone spectrum
// as well, CHARACTER_SHARE of the fit [A: 0.3, which weighs it a little
// over the loudness's 0.4 x 0.7 = 0.28 [C]], and held to their rule:
// bowed strings a saw buzz at the note (shape 8 or 12, ratio 1, tone on),
// reeds a tone and a saw buzz at the note or an octave up.
const CHARACTER_SHARE = 0.3;
// The buzz through the note (D0k, 1 December 2026): a bowed string or a
// reed keeps its saw buzz sounding on at least BUZZ_SHARE of the frames
// of a held note [A: 0.9], read from the planner's own registers (the
// channel's envelope bit), so a buzz that never switches on (out of tune,
// so the Lite version plays: chip-techniques.md R3) or stops after a few
// frames fails the character check.
const BUZZ_SHARE = 0.9;
const BOWED = ['violin', 'viola', 'cello', 'doubleBass', 'stringSection', 'fiddle'];
const REEDS = ['oboe', 'bassoon', 'saxophone', 'harmonica'];
// A recipe that fails a waveform check ranks CHECK_PENALTY under its fit,
// and CHECK_EACH more for each check failed on a note [A], so the search
// moves towards fewer failures and a passing recipe always wins; one off
// R1 or R2 ranks under all (BROKEN).
const CHECK_PENALTY = 100;
const CHECK_EACH = 5;
const BROKEN = -1e6;
// The hardware envelope's rising shape (13: up, then held at the top) for
// a note's first frame, the ramp over RAMP_SECONDS [A: 4, 8 and 15 ms,
// all under a frame's 20 ms]: a start faster than volume steps can make.
const RAMP_SECONDS = [0.004, 0.008, 0.015];
const RATE = 44100;

// The recordings each library sound is fitted to (the University of
// Iowa Musical Instrument Samples, "may be downloaded and used for any
// projects, without restrictions"; VCSL and VSCO 2 CE, CC0 1.0). Each
// source: the site, the page or folder that lists the files, and a pattern
// of the file name whose group is the note (flats on Iowa, sharps on
// VCSL and VSCO). `octave` moves a source's note names where the files are
// named an octave from the note they sound [M: read at fetch time]. A
// file of a run of notes (the Iowa guitar's octave files) gives its first
// and last note in its name: `run: true`.
// Iowa's single-note files are ff only; the older mf files are runs of a
// semitone each, so the single notes are used wherever they exist.
const IOWA_PAGE = (page) => 'https://theremin.music.uiowa.edu/MIS-Pitches-2012/MIS' + page + '2012.html';
// Each pattern's one group is the note.
const iowa = (page, match) => ({ site: 'iowa', page: page, match: match });
const vcsl = (folder, match, octave) => ({ site: 'vcsl', folder: folder, match: match, octave: octave || 0 });
const vsco = (folder, match, octave) => ({ site: 'vsco', folder: folder, match: match, octave: octave || 0 });
const SOURCES = {
  // Band
  saxophone: [vcsl('Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato', /^BrettTenor_NV_Main_([A-G]#?\d)_vl3_rr1\.wav$/, 1)],
  // Orchestra
  violin: [iowa('Violin', /^Violin\.arco\.ff\.sul[A-G]\.([A-G]b?\d)\.stereo\.aif$/)],
  viola: [iowa('Viola', /^Viola\.arco\.ff\.sul[A-G]\.([A-G]b?\d)\.stereo\.aif$/)],
  cello: [iowa('Cello', /^Cello\.arco\.ff\.sul[A-G]\.([A-G]b?\d)\.stereo\.aif$/)],
  // The bass's E-string files read about 2 semitones under their names [M:
  // A2 on the E string -2.13, on the A, D and G strings -0.33 to +0.04;
  // 1 December 2026]: the other strings first, the E string last.
  doubleBass: [iowa('DoubleBass', /^Bass\.arco\.ff\.sul[ADGC]\.([A-G]b?\d)\.stereo\.aif$/), iowa('DoubleBass', /^Bass\.arco\.ff\.sulE\.([A-G]b?\d)\.stereo\.aif$/)],
  pizzicatoStrings: [iowa('Cello', /^Cello\.pizz\.ff\.sul[A-G]\.([A-G]b?\d)\.stereo\.aif$/), iowa('Violin', /^Violin\.pizz\.ff\.sul[A-G]\.([A-G]b?\d)\.stereo\.aif$/)],
  stringSection: [vsco('Strings/Cello Section/susvib', /^susvib_([A-G]#?\d)_v3_1\.wav$/, 1), vsco('Strings/Violin Section/susVib', /^VlnEns_susVib_([A-G]#?\d)_v2\.wav$/, 1)],
  flute: [iowa('Flute', /^Flute\.vib\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  piccolo: [vsco('Woodwinds/Piccolo/Sus', /^piccolo_([A-G]#?\d)_sustain1\.wav$/, 1)],
  clarinet: [iowa('BbClarinet', /^BbClarinet\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  oboe: [iowa('Oboe', /^Oboe\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  bassoon: [iowa('Bassoon', /^Bassoon\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  trumpet: [iowa('BbTrumpet', /^Trumpet\.vib\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  trombone: [iowa('TenorTrombone', /^TenorTrombone\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  frenchHorn: [iowa('Horn', /^Horn\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  tuba: [iowa('Tuba', /^Tuba\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  harp: [vcsl('Chordophones/Composite Chordophones/Concert Harp', /^KSHarp_([A-G]#?\d)_f1\.wav$/)],
  glockenspiel: [iowa('Bells', /^bells\.brass\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  tubularBell: [vcsl('Idiophones/Struck Idiophones/Tubular Bells 2', /^TB_hit_([A-G]#?\d)_v4_1\.wav$/)],
  // Folk
  nylonGuitar: [{ site: 'iowaOld', page: 'https://theremin.music.uiowa.edu/MISguitar.html', match: /^Guitar\.mf\.sul_?[A-G]\.([A-G]b?\d)([A-G]b?\d)\.stereo\.aif$/, run: true }],
  fiddle: [iowa('Violin', /^Violin\.arco\.ff\.sul[A-G]\.([A-G]b?\d)\.stereo\.aif$/)],
  recorder: [vcsl('Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/Sustain', /^AltRecorder_Sus_([A-G]#?\d)_rr1_Main\.wav$/, 1), vcsl('Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain', /^SopRecorder_Sus_([A-G]#?\d)_rr1_Main\.wav$/, 1)],
  harmonica: [vcsl('Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Normal', /^Hohner-Special20_Normal_([A-G]#?\d)\.wav$/, 1)],
  uprightBass: [iowa('DoubleBass', /^Bass\.pizz\.ff\.sul[ADGC]\.([A-G]b?\d)\.stereo\.aif$/), iowa('DoubleBass', /^Bass\.pizz\.ff\.sulE\.([A-G]b?\d)\.stereo\.aif$/)],
  // Keys & mallets
  piano: [vcsl('Chordophones/Zithers/Grand Piano, Steinway B/Sus', /^JHPiano_Sus_Close_([A-G]#?\d)_vl3_rr1\.wav$/)],
  harpsichord: [vcsl('Chordophones/Zithers/Harpsichord, French/Sustains', /^Harpsi2_Normal_([A-G]#?\d)_rr1_Main\.wav$/, 1)],
  churchOrgan: [vcsl('Aerophones/Edge-blown Aerophones/Pipe Organ/Loud', /^Rode_Man3Open_([A-G]#?\d)\.wav$/)],
  softOrgan: [vcsl('Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet', /^NT5_Man3Quiet_([A-G]#?\d)_rr1\.wav$/, 1)],
  marimba: [iowa('Marimba', /^Marimba\.rubber\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  xylophone: [iowa('xylophone', /^Xylophone\.hardrubber\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  vibraphone: [iowa('Vibraphone', /^Vibraphone\.sustain\.ff\.([A-G]b?\d)\.stereo\.aif$/)],
  kalimba: [vcsl('Idiophones/Plucked Idiophones/Kalimba, Tanzania', /^MBira3_pluck_Main_([A-G]#?\d)_k\d+_50_100_rr2\.wav$/)]
};
// The same notes at another loudness. The Iowa 2012 pages the fit uses
// hold ff alone [M: 2 December 2026, their file lists]; pp and mf are only
// on the older pages, as runs of a semitone at a time (SCALES), so 'pp' and
// 'mf' read those runs, cut into notes as the nylon guitar's are. Sounds
// with no such run are left out; 'ff' is SOURCES itself.
function sourcesAtLoudness(level) {
  if (level === 'ff') return SOURCES;
  const out = {};
  Object.keys(SCALES).forEach((id) => {
    const r = SCALES[id];
    out[id] = [{ site: 'iowaOld', page: r.page, match: new RegExp(r.match.source.replace('(pp|mf|ff)', level), r.match.flags), run: true }];
  });
  return out;
}
const SITE_LICENCE = {
  iowa: 'University of Iowa MIS: may be downloaded and used for any projects, without restrictions (https://theremin.music.uiowa.edu/MIS.html)',
  iowaOld: 'University of Iowa MIS: may be downloaded and used for any projects, without restrictions (https://theremin.music.uiowa.edu/MIS.html)',
  vcsl: 'CC0 1.0 (VCSL LICENSE, https://github.com/sgossner/VCSL)',
  vsco: 'CC0 1.0 (VSCO 2 CE LICENSE, https://github.com/sgossner/VSCO-2-CE)'
};
const REPO = { vcsl: 'sgossner/VCSL', vsco: 'sgossner/VSCO-2-CE' };
// How many notes an instrument is fitted on, across its range [A: four,
// as the first fit].
const FIT_NOTES = 4;
// Takes of one note fetched where a source has several (the same note on
// another string, another round of the same player), for the cleanest
// [A: 3].
const TAKES = 3;

// ---- note names ------------------------------------------------------------
const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiOfName(name) {
  const m = /^([A-G])([b#]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('not a note name: ' + name);
  return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const nameOfMidi = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);

// ---- sound files -----------------------------------------------------------
// An AIFF's sample rate: an 80-bit extended number, big-endian.
function extended(b, at) {
  const exp = ((b[at] & 0x7f) << 8) | b[at + 1];
  let mant = 0;
  for (let i = 0; i < 8; i++) mant = mant * 256 + b[at + 2 + i];
  if (exp === 0 && mant === 0) return 0;
  return (b[at] & 0x80 ? -1 : 1) * mant * Math.pow(2, exp - 16383 - 63);
}
// A WAV (whole numbers of 8, 16, 24 or 32 bits, or 32-bit fractions) or an
// AIFF (whole numbers, big-endian) as one channel, the channels averaged.
// -> { rate, samples: Float32Array }
function readSound(bytes) {
  const b = Buffer.from(bytes);
  const tag = (at) => b.toString('latin1', at, at + 4);
  let rate = 0;
  let channels = 0;
  let bits = 0;
  let float = false;
  let data = null;
  let big = false;
  if (tag(0) === 'RIFF' && tag(8) === 'WAVE') {
    for (let at = 12; at + 8 <= b.length;) {
      const id = tag(at);
      const size = b.readUInt32LE(at + 4);
      if (id === 'fmt ') {
        const format = b.readUInt16LE(at + 8);
        channels = b.readUInt16LE(at + 10);
        rate = b.readUInt32LE(at + 12);
        bits = b.readUInt16LE(at + 22);
        const sub = format === 0xfffe ? b.readUInt16LE(at + 32) : format;
        if (sub !== 1 && sub !== 3) throw new Error('a WAV of format ' + sub + ' is not read');
        float = sub === 3;
      } else if (id === 'data') data = b.subarray(at + 8, Math.min(b.length, at + 8 + size));
      at += 8 + size + (size & 1);
    }
  } else if (tag(0) === 'FORM' && (tag(8) === 'AIFF' || tag(8) === 'AIFC')) {
    big = true;
    for (let at = 12; at + 8 <= b.length;) {
      const id = tag(at);
      const size = b.readUInt32BE(at + 4);
      if (id === 'COMM') {
        channels = b.readUInt16BE(at + 8);
        bits = b.readUInt16BE(at + 14);
        rate = extended(b, at + 16);
        if (tag(8) === 'AIFC' && tag(at + 26) !== 'NONE') throw new Error('a compressed AIFF is not read');
      } else if (id === 'SSND') {
        const offset = b.readUInt32BE(at + 8);
        data = b.subarray(at + 16 + offset, Math.min(b.length, at + 8 + size));
      }
      at += 8 + size + (size & 1);
    }
  } else throw new Error('not a WAV or AIFF file');
  if (!data || !rate || !channels || !bits) throw new Error('the sound file has no sound');
  const width = bits / 8;
  const n = Math.floor(data.length / (width * channels));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const at = (i * channels + c) * width;
      let v;
      if (float) v = big ? data.readFloatBE(at) : data.readFloatLE(at);
      else if (width === 1) v = big ? data.readInt8(at) / 128 : (data[at] - 128) / 128;
      else v = (big ? data.readIntBE(at, width) : data.readIntLE(at, width)) / Math.pow(2, bits - 1);
      sum += v;
    }
    out[i] = sum / channels;
  }
  return { rate: rate, samples: out };
}

// A mono WAV, 16 bits, of samples -1 to 1 scaled to `peak` (0.89, -1 dB).
function wavOf(samples, rate, peak) {
  let top = 0;
  for (let i = 0; i < samples.length; i++) top = Math.max(top, Math.abs(samples[i]));
  const k = top > 0 ? (peak || 0.89) / top : 0;
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i] * k)) * 32767), 44 + i * 2);
  return b;
}

// ---- notes cut from a recording -------------------------------------------
// The loud stretches of a recording, 10 ms at a time: each from where it
// rises over QUIET_DB under the loudest to where it last falls under it,
// short gaps joined. -> [{ from, to }] in seconds
function loudStretches(rec) {
  const hop = Math.round(rec.rate * 0.01);
  const env = [];
  let top = 0;
  for (let at = 0; at + hop <= rec.samples.length; at += hop) {
    let p = 0;
    for (let i = at; i < at + hop; i++) p += rec.samples[i] * rec.samples[i];
    const v = Math.sqrt(p / hop);
    env.push(v);
    if (v > top) top = v;
  }
  const line = top * Math.pow(10, -QUIET_DB / 20);
  const out = [];
  let start = -1;
  let last = -1;
  env.forEach((v, i) => {
    if (v < line) return;
    if (start >= 0 && (i - last) * 0.01 <= QUIET_GAP) { last = i; return; }
    if (start >= 0) out.push({ from: start * 0.01, to: (last + 1) * 0.01 });
    start = i;
    last = i;
  });
  if (start >= 0) out.push({ from: start * 0.01, to: (last + 1) * 0.01 });
  return out;
}
// The notes of one file: { first, count } as refs.json lists them. A
// file of one note is its loudest stretch. A run of notes (the Iowa
// octave files play each note straight after the last, with a dip of
// about 10 dB [M: 30 November 2026, Bassoon.mf.C2B2] and no silence) is
// cut at its count - 1 deepest dips in loudness, read every 10 ms
// smoothed over 50 ms [A], at least MIN_NOTE apart. A cut whose
// measured pitch is not the note its file names is renamed by the entry's
// relabel ({ named midi: sounding midi }), or dropped where it maps to
// null (no clear pitch). -> [{ midi, from, to }]
const MIN_NOTE = 0.8;      // seconds [A]: the Iowa notes are about 2 s
function notesOfFile(rec, entry) {
  const relabel = entry.relabel || {};
  return cutsOfFile(rec, entry)
    .map((c) => (Object.prototype.hasOwnProperty.call(relabel, c.midi) ? Object.assign(c, { midi: relabel[c.midi] }) : c))
    .filter((c) => c.midi !== null);
}
// Every note of a sound's files, by MIDI note. A run file whose dips do
// not give the count it is listed with (an Iowa file may hold fewer notes
// than its name says, or a soft note may not dip) is left out and named,
// so the other files still give their notes.
// -> { takes: { midi: [{ rec, from, to, file, midi }] }, leftOut: [{ file, why }] }
function notesOfFiles(refsDir, files) {
  const takes = {};
  const leftOut = [];
  files.forEach((entry) => {
    const rec = readSound(fs.readFileSync(path.join(refsDir, entry.file)));
    let notes;
    try { notes = notesOfFile(rec, entry); } catch (e) { leftOut.push({ file: entry.file, why: e.message }); return; }
    notes.forEach((n) => { (takes[n.midi] = takes[n.midi] || []).push({ rec: rec, from: n.from, to: n.to, file: entry.file, midi: n.midi }); });
  });
  return { takes: takes, leftOut: leftOut };
}
// The recorded note nearest a note name, the lower where two are as
// near. -> a note name, or null where nothing is recorded
function nearestRecorded(name, midis) {
  if (!midis.length) return null;
  const want = midiOfName(name);
  const best = midis.slice().sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b)[0];
  return nameOfMidi(best);
}
function cutsOfFile(rec, entry) {
  const first = midiOfName(entry.first);
  const stretches = loudStretches(rec);
  if (!stretches.length) throw new Error('the file is silent');
  const from = stretches[0].from;
  const to = stretches[stretches.length - 1].to;
  if (entry.count === 1) {
    const s = stretches.slice().sort((a, b) => (b.to - b.from) - (a.to - a.from))[0];
    return [{ midi: first, from: s.from, to: s.to }];
  }
  const hop = Math.round(rec.rate * 0.01);
  const env = [];
  for (let at = 0; at + hop <= rec.samples.length; at += hop) {
    let p = 0;
    for (let i = at; i < at + hop; i++) p += rec.samples[i] * rec.samples[i];
    env.push(p / hop);
  }
  const db = env.map((_, i) => {
    let p = 0;
    let n = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(env.length - 1, i + 2); j++) { p += env[j]; n++; }
    return 10 * Math.log10(p / n + 1e-12);
  });
  const lo = Math.ceil(from / 0.01);
  const hi = Math.floor(to / 0.01);
  const span = Math.round(MIN_NOTE / 0.01);
  // A dip: the lowest point within MIN_NOTE either way, how deep against
  // the loudest point within MIN_NOTE either way.
  const dips = [];
  for (let i = lo + span; i < hi - span; i++) {
    let low = true;
    let top = -Infinity;
    for (let j = i - span; j <= i + span && low; j++) { if (db[j] < db[i]) low = false; if (db[j] > top) top = db[j]; }
    if (low) dips.push({ i: i, depth: top - db[i] });
  }
  // Notes with silence between them are the loud stretches themselves.
  if (stretches.length === entry.count) return stretches.map((s, i) => ({ midi: first + i, from: s.from, to: s.to }));
  // The deepest dips, one in any MIN_NOTE: every point of a silent gap is
  // as low as the next, and a gap is one cut, not many.
  dips.sort((a, b) => b.depth - a.depth);
  const chosen = [];
  dips.forEach((d) => { if (chosen.length < entry.count - 1 && chosen.every((c) => Math.abs(c.i - d.i) >= span)) chosen.push(d); });
  const cuts = chosen.map((d) => d.i * 0.01).sort((a, b) => a - b);
  if (cuts.length !== entry.count - 1) throw new Error('found ' + (cuts.length + 1) + ' notes where ' + entry.count + ' were expected');
  const edges = [from].concat(cuts, [to]);
  // Each note from where it is first loud after its cut to where it is
  // last loud before the next.
  return cuts.concat([to]).map((end, i) => {
    const inside = stretches.filter((s) => s.to > edges[i] && s.from < end);
    const a = inside.length ? Math.max(edges[i], inside[0].from) : edges[i];
    const b = inside.length ? Math.min(end, inside[inside.length - 1].to) : end;
    return { midi: first + i, from: a, to: b };
  });
}
// A part of a recording, from and to in seconds, as the analysis's recording.
function cut(App, rec, from, to) {
  const a = Math.max(0, Math.round(from * rec.rate));
  const b = Math.min(rec.samples.length, Math.round(to * rec.rate));
  return App.analysis.recording([rec.samples.slice(a, b)], rec.rate);
}

// A reference note ready to fit: the recording from its start, at most
// NOTE_CAP long, read as heard; its frames at the machine's rate, and the
// frames it is held for (RELEASE_LEVELS).
function referenceNote(App, rec, note, machine) {
  const A = App.analysis;
  const fps = App.core.frameRate(machine);
  const from = Math.max(0, note.from - 0.01);
  const to = Math.min(note.to, from + NOTE_CAP);
  const part = cut(App, rec, from, to);
  const m = A.measure(part, { machine: machine });
  let peak = 0;
  m.frames.forEach((f) => { if (f.level > peak) peak = f.level; });
  const levels = m.frames.map((f) => A.levelFor(peak > 0 ? f.level / peak : 0, machine));
  const n = levels.length;
  const middle = A.median(levels.slice(Math.floor(n / 4), Math.max(Math.floor(n / 4) + 1, Math.floor((3 * n) / 4))));
  let held = n;
  if (note.to <= from + NOTE_CAP) {
    held = 1;
    levels.forEach((l, i) => { if (l >= middle - RELEASE_LEVELS) held = i + 1; });
  }
  const heard = A.heard(part);
  const folded = foldHarmonics(heard, note.midi);
  // Where the note starts and is let go in the cut, for the waveform
  // checks; a note cut at NOTE_CAP has no letting go to compare.
  const capped = note.to > from + NOTE_CAP;
  return { midi: note.midi, rec: part, heard: heard, folded: folded, frames: n, held: Math.max(1, Math.min(n, held)), levels: levels, seconds: (to - from), fps: fps,
    on: note.from - from, off: capped ? null : note.to - from, capped: capped };
}

// ---- the genome: the settings the search moves ----------------------------
// { a, a0, P, d, M, d2, S, fade,                the volume levels
//   buzz: null | { shape, tone, ratio, detune, from, until },
//   noise: null | { period, n },               hiss on the first n frames
//   slide: null | { cents, frames }, vib: null | { cents, hz, from },
//   arp: null | { up, speed, frames }        the note and `up` semitones above
//                                             (a list: the note and each of them)
//   steps: null | { by, n },                  pitch steps: `by` on the first n frames
//                                             (a list: one a frame, then the note)
//   ramp: null | seconds }                    a tone sound's first frame made by the
//                                             hardware envelope rising (shape 13)
// The levels: from a0 rising to P over a frames, falling to M over d
// frames, then to S over d2 frames, S held as the loop.
const hex = (levels) => levels.map((l) => l.toString(16).toUpperCase()).join('');
function levelsOf(g) {
  const out = [];
  for (let i = 0; i < g.a; i++) out.push(Math.round(g.a0 + ((g.P - g.a0) * i) / g.a));
  out.push(g.P);
  for (let j = 1; j <= g.d; j++) out.push(Math.round(g.P + ((g.M - g.P) * j) / g.d));
  if (!g.d) out.push(g.M);
  for (let j = 1; j <= g.d2; j++) out.push(Math.round(g.M + ((g.S - g.M) * j) / g.d2));
  if (!g.d2) out.push(g.S);
  // Trailing levels equal to the held one are written once, as the loop.
  while (out.length > 1 && out[out.length - 2] === g.S) out.pop();
  return out;
}
function volumeOf(g) {
  const levels = levelsOf(g);
  const head = levels.slice(0, -1);
  return (head.length ? hex(head) + '|' : '') + hex([levels[levels.length - 1]]);
}
// The genome as a sound of the library; a buzz sound carries `lite`, the
// best tone sound, as its Lite version (a tone-only sound of its own).
function recipeOf(g, lite) {
  const s = { volume: volumeOf(g) };
  if (g.fade) s.fade = g.fade;
  if (g.noise) s.noise = { period: g.noise.period, frames: Array.from({ length: g.noise.n }, (_, i) => i) };
  if (g.slide) s.slide = { cents: g.slide.cents, frames: g.slide.frames };
  if (g.vib) s.vibrato = { cents: g.vib.cents, hz: g.vib.hz, from: g.vib.from };
  if (g.arp) {
    s.arp = { steps: [0].concat(g.arp.up), speed: g.arp.speed };
    if (g.arp.frames) s.arp.frames = g.arp.frames;
  }
  if (g.steps) s.pitch = (Array.isArray(g.steps.by) ? g.steps.by.slice() : Array.from({ length: g.steps.n }, () => g.steps.by)).concat([0]);
  if (g.ramp && !g.buzz) {
    s.buzz = { shape: 13, tone: true, seconds: g.ramp, until: 1 };
    s.lite = lite ? JSON.parse(JSON.stringify(lite)) : { volume: s.volume };
  }
  if (g.buzz) {
    const b = { shape: g.buzz.shape };
    if (g.buzz.tone) b.tone = true;
    if (g.buzz.ratio !== 1) b.ratio = g.buzz.ratio;
    if (g.buzz.detune) b.detune = g.buzz.detune;
    if (g.buzz.from) b.from = g.buzz.from;
    if (g.buzz.until) b.until = g.buzz.until;
    s.buzz = b;
    s.lite = lite ? JSON.parse(JSON.stringify(lite)) : { volume: s.volume };
  }
  return s;
}
// Levels (0 to 15, one a frame) as the genome's volume settings, closely.
function envelopeOf(levels) {
  const n = levels.length;
  let top = 0;
  levels.forEach((l, i) => { if (l > levels[top]) top = i; });
  const P = Math.max(1, levels[top]);
  const tail = levels.slice(top + 1);
  const S = tail.length ? tail[tail.length - 1] : P;
  // The knee: the frame after the peak where the fall slows, the level
  // there as M, by the straight pair of lines closest to the levels.
  let best = { err: Infinity, k: 0 };
  for (let k = 0; k <= tail.length; k++) {
    const M = k ? tail[k - 1] : P;
    let err = 0;
    for (let j = 0; j < tail.length; j++) {
      const want = j < k ? P + ((M - P) * (j + 1)) / k : M + ((S - M) * (j + 1 - k)) / Math.max(1, tail.length - k);
      err += (want - tail[j]) * (want - tail[j]);
    }
    if (err < best.err) best = { err: err, k: k };
  }
  const M = best.k ? tail[best.k - 1] : P;
  return { a: Math.min(12, top), a0: n ? levels[0] : P, P: P, d: best.k, M: M, d2: Math.max(0, tail.length - best.k), S: S };
}

// The moves the search tries for each setting from a genome. RATIOS are
// the buzz periods a start may hold (as the library writes them: times the
// tone's period); the search moves only among R1_RATIOS, the buzz at the
// note or a whole number of times faster (chip-techniques.md R1).
const RATIOS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 2.76, 3, 3.5, 4, 5, 6, 8];
const R1_RATIOS = [1, 0.5, 1 / 3, 0.25];
const ARP_UP = [12, 19, 24, 7, [12, 19, 24], [12, 19], [1, 3]];
const sameUp = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
function moves(g, family) {
  const out = [];
  const set = (fn) => { const x = JSON.parse(JSON.stringify(g)); fn(x); out.push(x); };
  // The sound's kind first (the buzz, hiss, pitch movement, arp), then its
  // levels: a level move changes little alone, and there are many.
  if (family === 'buzz' && g.buzz) {
    R1_RATIOS.forEach((v) => { const r = ratioFor(v, g.buzz.shape); if (r !== g.buzz.ratio) set((x) => { x.buzz.ratio = r; }); });
    // A new shape keeps the pitch heard: the same ratio for every shape.
    [8, 10, 12, 14].forEach((sh) => { if (sh !== g.buzz.shape) set((x) => { x.buzz.shape = sh; x.buzz.ratio = ratioFor(heardFactor(g.buzz), sh); }); });
    set((x) => { x.buzz.tone = !g.buzz.tone; });
    [-2, -1, 1, 2].forEach((by) => { const v = clampInt(g.buzz.detune + by, -8, 8); if (v !== g.buzz.detune) set((x) => { x.buzz.detune = v; }); });
    const until = g.buzz.until || 0;
    [-8, -2, 2, 8].forEach((by) => { const v = clampInt(until + by, 0, 125); if (v !== until) set((x) => { x.buzz.until = v || null; }); });
    if (until) set((x) => { x.buzz.until = null; });
    [-2, 2].forEach((by) => { const v = clampInt(g.buzz.from + by, 0, 20); if (v !== g.buzz.from) set((x) => { x.buzz.from = v; }); });
  }
  // A tone sound's start made by the hardware envelope's rising shape.
  if (family === 'tone') {
    if (!g.ramp) RAMP_SECONDS.forEach((v) => set((x) => { x.ramp = v; }));
    else {
      set((x) => { x.ramp = null; });
      RAMP_SECONDS.forEach((v) => { if (v !== g.ramp) set((x) => { x.ramp = v; }); });
    }
  }
  // Hiss on the first frames: none, or a period and a count.
  if (!g.noise) [[1, 1], [3, 1], [6, 2], [12, 2]].forEach(([p, n]) => set((x) => { x.noise = { period: p, n: n }; }));
  else {
    set((x) => { x.noise = null; });
    [-4, -1, 1, 4].forEach((by) => { const v = clampInt(g.noise.period + by, 0, 31); if (v !== g.noise.period) set((x) => { x.noise.period = v; }); });
    [-1, 1].forEach((by) => { const v = clampInt(g.noise.n + by, 1, 8); if (v !== g.noise.n) set((x) => { x.noise.n = v; }); });
  }
  if (!g.slide) [[-50, 2], [-100, 3], [50, 2]].forEach(([c, f]) => set((x) => { x.slide = { cents: c, frames: f }; }));
  else {
    set((x) => { x.slide = null; });
    [-50, -20, 20, 50].forEach((by) => set((x) => { x.slide.cents = g.slide.cents + by; }));
    [-1, 1].forEach((by) => { const v = clampInt(g.slide.frames + by, 1, 12); if (v !== g.slide.frames) set((x) => { x.slide.frames = v; }); });
  }
  if (!g.vib) [[10, 5, 10], [20, 5.5, 15]].forEach(([c, hz, f]) => set((x) => { x.vib = { cents: c, hz: hz, from: f }; }));
  else {
    set((x) => { x.vib = null; });
    [-5, 5].forEach((by) => { const v = Math.max(2, g.vib.cents + by); if (v !== g.vib.cents) set((x) => { x.vib.cents = v; }); });
    [-0.5, 0.5].forEach((by) => { const v = Math.max(3, Math.min(9, g.vib.hz + by)); if (v !== g.vib.hz) set((x) => { x.vib.hz = v; }); });
    [-5, 5].forEach((by) => { const v = Math.max(0, g.vib.from + by); if (v !== g.vib.from) set((x) => { x.vib.from = v; }); });
  }
  // A chord pattern on the note: the note and one above it, a frame or two
  // each, on every frame or the first few (an upper partial heard as tone
  // colour, the bells' own way in the library).
  if (!g.arp) ARP_UP.forEach((up) => set((x) => { x.arp = { up: up, speed: 1, frames: 0 }; }));
  else {
    set((x) => { x.arp = null; });
    ARP_UP.forEach((up) => { if (!sameUp(up, g.arp.up)) set((x) => { x.arp.up = up; }); });
    set((x) => { x.arp.speed = g.arp.speed === 1 ? 2 : 1; });
    [-4, -1, 1, 4].forEach((by) => { const v = clampInt(g.arp.frames + by, 0, 60); if (v !== g.arp.frames) set((x) => { x.arp.frames = v; }); });
  }
  // Pitch steps: the first frames that many semitones off the note.
  if (!g.steps) [[12, 1], [-12, 1], [7, 1]].forEach(([by, n]) => set((x) => { x.steps = { by: by, n: n }; }));
  else {
    set((x) => { x.steps = null; });
    [12, -12, 7, 19, 24, [12, 19], [24, 12]].forEach((by) => { if (!sameUp(by, g.steps.by)) set((x) => { x.steps = { by: by, n: Array.isArray(by) ? by.length : g.steps.n || 1 }; }); });
    if (!Array.isArray(g.steps.by)) [-1, 1].forEach((by) => { const v = clampInt(g.steps.n + by, 1, 6); if (v !== g.steps.n) set((x) => { x.steps.n = v; }); });
  }
  const ints = [['P', 1, 15], ['S', 0, 15], ['M', 0, 15], ['d', 0, 125], ['d2', 0, 125], ['a', 0, 12], ['a0', 0, 15], ['fade', 0, 12]];
  ints.forEach(([k, lo, hi]) => {
    [-1, 1, -2, 2, -4, 4, -8, 8].forEach((by) => {
      const v = clampInt(g[k] + by, lo, hi);
      if (v !== g[k]) set((x) => { x[k] = v; });
    });
  });
  return out;
}

// ---- the hard limits (chip-techniques.md 1) ---------------------------------
// R1: the buzz runs at the note or above it: its period the tone's, or a
// half, a third or a quarter of it. A buzz whose period is set in seconds
// (a swell) has no pitch of its own and is not held to it.
// The repeating triangle shapes (10, 14) rise and fall in one cycle, two
// ramps; the planner gives them half a saw's period, so ratio 1 is the
// note for every shape (core.buzzPeriodForNote). Before that a triangle
// at ratio 1 sounded an octave under the note [M: Round buzz bass, shape
// 10, read C3 at C4 and C2 at C3; 30 November 2026], and this tool
// counted a triangle at half the ratio.
const heardFactor = (b) => (b.ratio === undefined ? 1 : b.ratio);
const ratioFor = (factor) => factor;
function breaksR1(sound) {
  const b = sound && sound.buzz;
  if (!b || b.seconds) return false;
  const f = heardFactor(b);
  return !R1_RATIOS.some((v) => Math.abs(v - f) < 1e-9);
}
// The note heard from a pitch track (Hz, null where nothing is read): the
// lowest semitone read on at least R2_SHARE of the frames read, as the
// middle of the readings within half a semitone of it. A blip above the
// note or a slide into it is too short to count; a chord pattern's lowest
// note is its root. -> a MIDI note with its fraction, or null
//   R2_SHARE 0.2 [A]: a fifth of the note.
const R2_SHARE = 0.2;
const midiOfHz = (hz) => 69 + 12 * Math.log2(hz / 440);
function heardNote(hzList) {
  const m = hzList.filter((v) => v !== null && v > 0).map(midiOfHz);
  if (!m.length) return null;
  const count = {};
  m.forEach((v) => { const k = Math.round(v); count[k] = (count[k] || 0) + 1; });
  const bins = Object.keys(count).map(Number).filter((k) => count[k] >= R2_SHARE * m.length).sort((a, b) => a - b);
  if (!bins.length) return null;
  const near = m.filter((v) => Math.abs(v - bins[0]) <= 0.5).sort((a, b) => a - b);
  return near[Math.floor(near.length / 2)];
}
// R2: a sound plays at its written note, within R2_CENTS, read from the
// sound held R2_HELD frames through the app's planner and engine.
//   R2_CENTS 30 [A: chip-techniques.md R2]. R2_HELD 60 frames [A], 1.2 s.
//   R2_FLOOR MIDI 36 (C2, 65 Hz) [A]: under it the app's pitch reader
//   (a 46 ms window) reads few cycles and often nothing, so lower notes
//   are not checked.
//   R2_FLOOR_ARP MIDI 48 (C3) [C]: a chord pattern changes note every
//   frame, 20 ms, which holds 1.3 cycles of C2 and 2.6 of C3; under C3
//   the reader cannot read one frame's note.
const R2_CENTS = 30;
const R2_HELD = 60;
const R2_FLOOR = 36;
const R2_FLOOR_ARP = 48;
// Whether R2 can judge a sound, and from which note: a fixed pitch (hz)
// or a buzz swell set in seconds has no written note; a chord pattern on
// the whole note (a step that is not an octave) is heard as the chord, and
// the reader reads the chord's common period, not its root.
// -> the lowest note judged, or null where R2 does not judge the sound
function r2Floor(sound) {
  if (sound.hz || (sound.buzz && sound.buzz.seconds)) return null;
  if (sound.arp && !sound.arp.frames && sound.arp.steps.some((v) => v % 12 !== 0)) return null;
  return sound.arp ? R2_FLOOR_ARP : R2_FLOOR;
}
function r2Of(heard, midi) {
  const at = heardNote(heard.hz);
  return { written: midi, heard: at === null ? null : Math.round(at * 100) / 100, ok: at !== null && Math.abs(at - midi) * 100 <= R2_CENTS };
}
function checkR2(App, sound, midi, machine) {
  const ours = App.analysis.playSound(sound, midi, R2_HELD, R2_HELD + 10, { machine: machine });
  return r2Of(App.analysis.heard(ours), midi);
}
// A recording's pitch track with every reading that is a harmonic (2nd to
// 6th) of the note it is filed as, within half a semitone, taken as the
// note itself: the app's pitch reader takes the strongest repeat, and a
// bassoon's or a horn's fundamental is weak [M: Bassoon E3 and D4, the
// octave file and the single-note ff file alike, read 19 and 12 semitones
// high, 30 November 2026]. Changes heard.hz in place. -> how many changed
const HARMONICS = [2, 3, 4, 5, 6];
function foldHarmonics(heard, midi) {
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  let n = 0;
  heard.hz.forEach((hz, i) => {
    if (hz === null || !(hz > 0)) return;
    for (const h of HARMONICS) {
      if (Math.abs(12 * Math.log2(hz / (f0 * h))) <= 0.5) { heard.hz[i] = hz / h; n++; return; }
    }
  });
  return n;
}

// R2 over the whole library (every family, the kits apart): each sound at
// the bottom of its range (not under R2_FLOOR), its middle and its top; a
// sound of no range at C4 (60); a sound of a fixed pitch (hz) has no
// written note and is left out. `sound` picks the version played: the
// sound itself, or its Lite version. -> [{ id, name, family, written,
// heard, ok }], one a note checked
function r2Notes(entry, sound) {
  const floor = r2Floor(sound);
  if (floor === null) return [];
  if (!entry.range) return [60];
  const lo = Math.max(entry.range[0], floor);
  const hi = Math.max(lo, entry.range[1]);
  return Array.from(new Set([lo, Math.round((lo + hi) / 2), hi]));
}
function r2Report(App, machine, pick) {
  const out = [];
  const lib = App.presets.library;
  lib.families.filter((f) => !f.kits).forEach((f) => f.sounds.forEach((id) => {
    const e = lib.sounds[id];
    const sound = pick ? pick(e) : e.sound;
    if (!sound) return;
    r2Notes(e, sound).forEach((m) => {
      const r = checkR2(App, sound, m, machine);
      out.push({ id: id, name: e.name, family: f.id, written: nameOfMidi(m), heard: r.heard === null ? null : r.heard, heardName: r.heard === null ? null : nameOfMidi(Math.round(r.heard)), ok: r.ok });
    });
  }));
  return out;
}

// ---- the families' starting recipes (chip-techniques.md 3) ------------------
// Each as a genome; every figure is the table's [A] starting point, or the
// middle of a range it gives. Loudness in chip levels 0 to 15, at 50 frames
// a second.
const buzzAt = (shape, tone, ratio) => ({ shape: shape, tone: tone, ratio: ratio, detune: 0, from: 0, until: null });
const heldAt = (a, a0, P) => ({ a: a, a0: a0, P: P, d: 0, M: P, d2: 0, S: P });
const PLAIN = { buzz: null, noise: null, slide: null, vib: null, arp: null, steps: null };
const fam = (levels, more) => Object.assign({}, PLAIN, levels, more);
const FAMILY_STARTS = {
  // Swell 6 frames to 13, hold; scoop from -30 cents over 3 frames;
  // vibrato 20 cents at 5.5 Hz from frame 10; a frame of quiet hiss.
  bowed: fam(heldAt(6, 4, 13), { fade: 3, buzz: buzzAt(8, true, 1), noise: { period: 1, n: 1 }, slide: { cents: -30, frames: 3 }, vib: { cents: 20, hz: 5.5, from: 10 } }),
  // Swell 4 frames, a small dip after the attack, hold; scoop -60 cents
  // over 3 frames; vibrato late and light.
  brass: fam({ a: 4, a0: 6, P: 15, d: 3, M: 13, d2: 0, S: 13 }, { fade: 3, buzz: buzzAt(8, true, 1), slide: { cents: -60, frames: 3 }, vib: { cents: 10, hz: 5, from: 20 } }),
  // Horn and tuba: the triangle buzz at the note.
  roundBrass: fam({ a: 4, a0: 6, P: 15, d: 3, M: 13, d2: 0, S: 13 }, { fade: 3, buzz: buzzAt(10, false, 1), slide: { cents: -60, frames: 3 }, vib: { cents: 10, hz: 5, from: 20 } }),
  // Clarinet: tone, swell 3 frames, vibrato 12 cents from frame 10.
  clarinet: fam(heldAt(3, 8, 13), { fade: 2, vib: { cents: 12, hz: 5, from: 10 } }),
  // Oboe, bassoon, sax: tone and a saw buzz an octave up.
  reed: fam(heldAt(3, 8, 13), { fade: 2, buzz: buzzAt(8, true, 0.5), vib: { cents: 12, hz: 5, from: 10 } }),
  // Flutes and whistles: tone, swell 4 frames; breath for 2 frames; the
  // ornament up a semitone and a minor third on the first 3 frames.
  flute: fam(heldAt(4, 6, 12), { fade: 2, noise: { period: 1, n: 2 }, vib: { cents: 10, hz: 5, from: 10 }, arp: { up: [1, 3], speed: 1, frames: 3 } }),
  // Plucked: full at once, decay over 20 frames, a short tail; the octave
  // blip on frame 0 and a frame of hiss for the pick.
  plucked: fam({ a: 0, a0: 15, P: 15, d: 20, M: 4, d2: 6, S: 0 }, { fade: 2, noise: { period: 3, n: 1 }, steps: { by: 12, n: 1 } }),
  // Electric guitar and the like: the same with a saw buzz at the note.
  electric: fam({ a: 0, a0: 15, P: 15, d: 20, M: 9, d2: 10, S: 7 }, { fade: 2, buzz: buzzAt(8, true, 1), noise: { period: 3, n: 1 }, steps: { by: 12, n: 1 } }),
  // Piano: high start, fast fall to 10, then a slow fade; the hammer's
  // octave blip on frame 0.
  piano: fam({ a: 0, a0: 15, P: 15, d: 4, M: 10, d2: 40, S: 3 }, { fade: 2, steps: { by: 12, n: 1 } }),
  // Mallets: full at once, decay over 12 frames; the two-octave blip.
  mallet: fam({ a: 0, a0: 15, P: 15, d: 12, M: 0, d2: 0, S: 0 }, { fade: 1, steps: { by: 24, n: 1 } }),
  // Vibraphone: a longer decay and a slow vibrato.
  vibes: fam({ a: 0, a0: 15, P: 15, d: 20, M: 5, d2: 20, S: 0 }, { fade: 2, vib: { cents: 10, hz: 4, from: 0 }, steps: { by: 24, n: 1 } }),
  // Bells: full at once, a very long decay; the clang from the note and
  // +12, +19, +24 a frame each, for the first 15 frames.
  bell: fam({ a: 0, a0: 15, P: 15, d: 60, M: 6, d2: 40, S: 0 }, { fade: 4, arp: { up: [12, 19, 24], speed: 1, frames: 15 } }),
  // Steel drum: decay over 20 frames; +12 and +19 on frames 0 and 1.
  steel: fam({ a: 0, a0: 15, P: 15, d: 20, M: 0, d2: 0, S: 0 }, { fade: 2, steps: { by: [12, 19], n: 2 } }),
  // Organ: full at once, hold, cut; the octave a frame each for drawbars.
  organ: fam(heldAt(0, 14, 14), { fade: 0, arp: { up: 12, speed: 1, frames: 0 } }),
  // Pads and choirs: fade in slowly, hold, fade out; slow vibrato.
  pad: fam(heldAt(12, 2, 12), { fade: 6, vib: { cents: 8, hz: 4, from: 0 } })
};
// The family of each library sound that has one in the table; sounds of
// no family keep their own recipe, put on R1 and R2.
const FAMILY_OF = {
  bassFingered: 'plucked', bassPicked: 'plucked', slapBass: 'plucked', cleanGuitar: 'plucked', mutedGuitar: 'plucked',
  overdrivenGuitar: 'electric', powerChord: 'electric', leadGuitar: 'electric', electricPiano: 'piano', rockOrgan: 'organ', saxophone: 'reed',
  violin: 'bowed', viola: 'bowed', cello: 'bowed', doubleBass: 'bowed', pizzicatoStrings: 'plucked', stringSection: 'bowed',
  flute: 'flute', piccolo: 'flute', clarinet: 'clarinet', oboe: 'reed', bassoon: 'reed', trumpet: 'brass', trombone: 'brass',
  frenchHorn: 'roundBrass', tuba: 'roundBrass', harp: 'plucked', glockenspiel: 'mallet', tubularBell: 'bell', choir: 'pad',
  nylonGuitar: 'plucked', steelGuitar: 'plucked', banjo: 'plucked', mandolin: 'plucked', fiddle: 'bowed', tinWhistle: 'flute',
  recorder: 'flute', accordion: 'reed', harmonica: 'reed', bagpipe: 'reed', uprightBass: 'plucked',
  dulcimer: 'piano', sitar: 'electric',
  piano: 'piano', honkyTonk: 'piano', harpsichord: 'plucked', churchOrgan: 'organ', softOrgan: 'organ', celesta: 'mallet',
  musicBox: 'mallet', marimba: 'mallet', xylophone: 'mallet', vibraphone: 'vibes', steelDrum: 'steel', kalimba: 'plucked',
  toyPiano: 'mallet', lofiKeys: 'piano',
  neonPad: 'pad', chorusPad: 'pad', arpPluck: 'plucked', sunsetBell: 'bell', coldPad: 'pad', cathedralOrgan: 'organ',
  starPad: 'pad', bell: 'bell', tremoloOrgan: 'organ', slowArpeggioPad: 'pad', gatedPad: 'pad', echoPluck: 'plucked', staccatoPluck: 'plucked'
};
// What a sound keeps of its own when a family's start is put in its place:
// its chord pattern, gating, glide, Thicken layer and fixed pitch, and a
// buzz that moves (drift, sweep, restart, a detuned tone, a swell).
const OWN = ['arp', 'gate', 'glide', 'thicken', 'hz'];
const MOVING_BUZZ = ['drift', 'sweep', 'restartEvery', 'toneDetune', 'seconds'];
// A sound with no recording, as chip-techniques.md 1 to 3 make it: the
// family's start (keeping what is the sound's own), or with no family the
// sound itself; in both, a buzz off R1 is put at `ratio` (one of
// R1_RATIOS; chosen by the caller,
// 1 when none is given).
// -> a sound of the library
function familyProposal(old, family, ratio) {
  const copy = (x) => JSON.parse(JSON.stringify(x));
  let s;
  if (family) {
    const g = FAMILY_STARTS[family];
    const lite = recipeOf(Object.assign({}, g, { buzz: null }), null);
    s = recipeOf(g, lite);
    OWN.forEach((k) => { if (old[k] !== undefined) s[k] = copy(old[k]); });
    if (old.buzz && MOVING_BUZZ.some((k) => old.buzz[k] !== undefined)) {
      s.buzz = copy(old.buzz);
      s.volume = old.volume;
      if (!s.lite) s.lite = copy(old.lite || lite);
    }
    if (s.lite && s.arp) s.lite.arp = copy(s.arp);
  } else s = copy(old);
  if (s.buzz && breaksR1(s)) {
    const r = ratioFor(ratio === undefined ? 1 : ratio, s.buzz.shape);
    if (r === 1) delete s.buzz.ratio; else s.buzz.ratio = r;
  }
  if (!s.buzz) delete s.lite;
  return s;
}

// ---- scoring ---------------------------------------------------------------
// A sound played at each reference note, held and cut as the recording is,
// against the recording. -> { fit, notes: [{ note, fit, closeness, parts }] }
function scoreSound(App, sound, refs, machine, id) {
  const A = App.analysis;
  const floor = r2Floor(sound);
  const fps = App.core.frameRate(machine);
  const levelFor = (amp) => A.levelFor(amp, machine);
  const withCharacter = id !== undefined && (BOWED.indexOf(id) >= 0 || REEDS.indexOf(id) >= 0);
  const notes = refs.map((r) => {
    const ours = A.playSound(sound, r.midi, r.held, r.frames, { machine: machine, sampleRate: r.rec.rate, outputStage: true });
    const h = A.heard(ours);
    const heardFit = A.closenessHeard(r.heard, h, FIT_WEIGHT);
    const checks = waveChecks(ours, r, fps, levelFor);
    checks.buzz = withCharacter ? Object.assign(buzzThrough(App, sound, r.midi, r.held, machine), { judged: buzzReach(App, id, r.midi, machine) }) : null;
    if (checks.buzz && checks.buzz.judged && !checks.buzz.ok) checks.failed.push('buzz through the note (' + checks.buzz.frames + ' of ' + checks.buzz.held + ' frames)');
    return {
      note: nameOfMidi(r.midi),
      r2: floor !== null && r.midi >= floor ? r2Of(h, r.midi) : null,
      fit: withCharacter ? Math.round(((1 - CHARACTER_SHARE) * heardFit + CHARACTER_SHARE * checks.character.closeness) * 10) / 10 : heardFit,
      heardFit: heardFit,
      closeness: A.closenessHeard(r.heard, h),
      parts: A.closenessParts(r.heard, h, FIT_WEIGHT),
      checks: checks
    };
  });
  const fits = notes.map((n) => n.fit);
  const mean = fits.reduce((s, v) => s + v, 0) / fits.length;
  // R2 at every reference note the pitch reader reaches.
  const keeps = notes.every((n) => !n.r2 || n.r2.ok);
  const failed = notes.reduce((t, n) => t + n.checks.failed.length, 0);
  return { fit: (mean + Math.min.apply(null, fits)) / 2, mean: mean, worst: Math.min.apply(null, fits), keeps: keeps, checksOk: failed === 0, failed: failed, notes: notes };
}
// The waveform checks (scripts/wave-checks.js) of our note against the
// reference: ours starts at 0 and is let go after `held` frames; the
// reference where its cut says. A reference cut at NOTE_CAP has no
// release to compare: its end is not judged.
// -> { clicks, noise, cycle, ramps, character, failed: ['clicks at the start', ...] }
function waveChecks(ours, r, fps, levelFor) {
  // Both are let go after `held` frames; each sound ends where it last
  // falls under QUIET_DB (ours) or where its cut says (the reference).
  const quiet = loudStretches({ samples: ours.samples, rate: ours.rate });
  const end = quiet.length ? quiet[quiet.length - 1].to : ours.samples.length / ours.rate;
  const o = { samples: ours.samples, rate: ours.rate, midi: r.midi, on: 0, off: r.capped ? null : end, release: r.capped ? null : r.held / fps };
  const ref = { samples: r.rec.samples, rate: r.rec.rate, midi: r.midi, on: r.on || 0, off: r.capped ? null : r.off, release: r.capped ? null : r.held / fps };
  const c = W.checkNote(o, ref, levelFor);
  const failed = [];
  if (c.clicks.start.fails.length) failed.push('clicks at the start (' + c.clicks.start.fails.join(', ') + ')');
  if (!r.capped && c.clicks.end.fails.length) failed.push('clicks at the end (' + c.clicks.end.fails.join(', ') + ')');
  if (!c.noise.ok) failed.push('extra buzz or hiss');
  if (!c.ramps.attack.ok) failed.push('attack ramp');
  if (!r.capped && !c.ramps.release.ok) failed.push('release ramp');
  return { clicks: c.clicks, noise: c.noise, cycle: c.cycle, ramps: c.ramps, character: c.character, failed: failed };
}
// A score as the search ranks it: R1 and R2 are hard limits, so a recipe
// that breaks either ranks under every one that keeps to them; a recipe
// that fails a waveform check ranks under every one that passes them all.
const rankOf = (v) => (v.keeps === false ? BROKEN : v.checksOk === false ? v.fit - CHECK_PENALTY - CHECK_EACH * (v.failed || 1) : v.fit);

// How much of a held note the buzz sounds (BUZZ_SHARE above): the note
// planned alone, `held` frames, and the frames whose channel has its
// envelope bit set. -> { frames, held, share, ok }
function buzzThrough(App, sound, midi, held, machine) {
  const plan = App.allocator.plan({ machine: machine, length: held, parts: { tune: { sound: sound, notes: [{ note: midi, on: 0, off: held }] } } });
  let on = 0;
  for (let i = 0; i < held && i < plan.frames.length; i++) {
    const f = plan.frames[i];
    if ((f[8] | f[9] | f[10]) & 0x10) on++;
  }
  const share = held ? on / held : 0;
  return { frames: on, held: held, share: Math.round(share * 1000) / 1000, ok: share >= BUZZ_SHARE };
}
// Whether the chip can hold the saw buzz a sound's character rule allows
// (bowed strings at the note; reeds at the note or an octave up) in tune at
// a note, within the planner's limit (core.BUZZ_TUNING_CENTS, R3), with the
// song's tuning as written. Where it cannot, every recipe plays its Lite
// version there, so the buzz through the note is not judged on that note
// [M, 1 December 2026, 128K: a saw at the note is out of tune on C4, G4,
// Ab4, C5, C#5, E5 and more above; at the note or an octave up on fewer].
// False for a sound without the rule.
function buzzReach(App, id, midi, machine) {
  const ratios = BOWED.indexOf(id) >= 0 ? [1] : REEDS.indexOf(id) >= 0 ? [1, 0.5] : [];
  const core = App.core;
  const hz = core.noteToFrequency(midi);
  return ratios.some((r) => Math.abs(core.buzzCentsOut(hz, core.CLOCKS[machine], 8, r)) <= core.BUZZ_TUNING_CENTS);
}
// The character rule of a sound (CHARACTER_SHARE above): true when the
// recipe keeps to it, or the sound has none.
function characterRule(id, sound) {
  const b = sound && sound.buzz;
  const saw = !!b && (b.shape === 8 || b.shape === 12) && !b.seconds;
  const ratio = b ? (b.ratio === undefined ? 1 : b.ratio) : null;
  if (BOWED.indexOf(id) >= 0) return !!(saw && b.tone && ratio === 1);
  if (REEDS.indexOf(id) >= 0) return !!(saw && b.tone && (ratio === 1 || ratio === 0.5));
  return true;
}
// Which buzz rule a sound is fitted under. 'character': bowed strings and
// reeds keep their saw buzz wherever it keeps to R1 and R2 (D0k, 1 December
// 2026: character first). 'held buzz': chip classics, synthwave and
// darkwave and sci-fi sounds that hold a buzz today (a buzz that is the
// sound, a slow swell included, not a hardware envelope start: a start
// has `until`) keep it wherever a buzz recipe
// passes R1 to R3 and every waveform check, even when a tone recipe scores
// up to CLEARLY points higher (2 December 2026, under D0k's "each
// instrument keeps its character", 1 December). R3 is the planner's own:
// a buzz note out of tune plays the Lite version, in every render scored.
// null: the usual rule, a buzz only where it is CLEARLY closer.
const HELD_BUZZ_FAMILIES = ['chip', 'synth', 'scifi'];
function buzzRuleOf(id, entry) {
  if (BOWED.indexOf(id) >= 0 || REEDS.indexOf(id) >= 0) return 'character';
  const b = entry && entry.sound && entry.sound.buzz;
  if (entry && HELD_BUZZ_FAMILIES.indexOf(entry.family) >= 0 && b && !(b.seconds && b.until)) return 'held buzz';
  return null;
}
// Whether the buzz recipe is proposed over the tone recipe under a rule.
function useBuzzOf(rule, buzz, tone) {
  if (rule === 'character') return buzz.keeps !== false;
  if (rule === 'held buzz' && buzz.keeps !== false && buzz.checksOk && rankOf(tone) <= rankOf(buzz) + CLEARLY) return true;
  return rankOf(buzz) >= rankOf(tone) + CLEARLY;
}
// A sound's Lite version (the tone it plays where its buzz would be out of
// tune): for bowed strings the tone with a fast octave flicker, which keeps
// some of the saw's brightness (D0k, 1 December 2026), else the tone as it is.
function liteFor(id, tone) {
  const lite = JSON.parse(JSON.stringify(tone));
  if (BOWED.indexOf(id) >= 0) lite.arp = { steps: [0, 12], speed: 1 };
  return lite;
}

/// ---- the range check: every note keeps the instrument's character -----------
// D0k, 1 December 2026: "compare each note in the scale to the starter
// note to ensure it retains the characteristic through the entire scale",
// every note of the sound's range, not only the scale's. Each note of ours
// is measured against our own starting note (the phrase's root), and the
// real instrument's notes against its own starting note; a note of ours
// fails a trait where it differs from our starting note by more than the
// real instrument's note does, plus that trait's margin. The traits:
//   shape     the overtone spectrum's shape: the first 12 harmonics'
//             shares in dB (each floored at -40 dB), mean difference, dB
//   formant   the band where the weight sits: the harmonics' centre of
//             weight in Hz, difference in semitones
//   attack    onset (40 dB under the loudest 5 ms) to within 3 dB of the
//             steady part's middle level, ms
//   release   let go to 20 dB under the level at letting go, ms (where both
//             notes are let go inside the recording)
//   noise     the share of the steady part away from the harmonics, dB
//   vibrato   the pitch's wobble over the steady part, RMS cents
// and rule R2 on every note the pitch reader reaches: a note not read
// within 30 cents of itself fails 'pitch' (no allowance: a hard limit).
// Margins (RANGE_MARGIN):
//   shape 3 dB [A]: one chip volume step (3 dB, src/core/volume.js) a
//     harmonic, the finest change the chip can make to a level.
//   formant 4 semitones [A]: about a third of an octave, the ear's
//     critical band over most of the range [P: Zwicker's critical bands are
//     roughly a third of an octave wide above 500 Hz], so a centre moved
//     within one band is not heard as a moved body.
//   attack and release 40 ms [C]: the player sets a level once a frame
//     (20 ms at 50.02 frames a second); each of the two notes is read to
//     a frame, so two frames is the reading's own spread.
//   noise 3 dB [A]: one chip volume step, as shape.
//   vibrato 10 cents [A]: a guess; a third of the 30-cent tuning limit.
// RANGE_HELD 50 frames [A: 1 s] held, RANGE_TOTAL 75 with the release: the
// steady part read is the middle half of the note (scripts/wave-checks.js),
// half a second.
// Where a note was not recorded, the real instrument's difference is read
// between the nearest recorded notes below and above, in a straight line by
// note [A]; outside the recorded notes, the nearest's.
const RANGE_MARGIN = Object.freeze({ shape: 3, formant: 4, attack: 40, release: 40, noise: 3, vibrato: 10 });
const RANGE_TRAITS = Object.keys(RANGE_MARGIN);
const RANGE_HELD = 50;
const RANGE_TOTAL = 75;
const TRAIT_WINDOW = 0.005;
const VIBRATO_SPAN = 100;
// A note's traits. note: { samples, rate, midi, on (s), off (s or null),
// release (s from the start of the samples, or null) }.
function traitsOf(App, note) {
  const w = W.harmonicWeights(note);
  const f0 = 440 * Math.pow(2, (note.midi - 69) / 12);
  const db = w.map((v) => 10 * Math.log10(Math.max(v, 1e-4)));
  const total = w.reduce((a, b) => a + b, 0) || 1e-30;
  const centre = (w.reduce((a, v, i) => a + v * (i + 1), 0) / total) * f0;
  // Loudness in 5 ms windows from the note's start.
  const x = note.samples;
  const step = Math.max(1, Math.round(TRAIT_WINDOW * note.rate));
  const on = Math.max(0, Math.round((note.on || 0) * note.rate));
  const lv = [];
  for (let a = on; a + step <= x.length; a += step) {
    let e = 0;
    for (let i = a; i < a + step; i++) e += x[i] * x[i];
    lv.push(10 * Math.log10(e / step + 1e-20));
  }
  const top = lv.length ? Math.max.apply(null, lv) : 0;
  const start = lv.findIndex((v) => v >= top - QUIET_DB);
  // Full: within 3 dB of the steady part's middle level, not of the
  // loudest window, which a wobble or a beat moves about.
  const sp = W.spanOf(note);
  const mid = lv.slice(Math.max(0, Math.floor((sp.steadyFrom - on) / step)), Math.max(1, Math.floor((sp.steadyTo - on) / step)));
  const held = mid.length ? App.analysis.median(mid) : top;
  const full = lv.findIndex((v) => v >= held - 3);
  const attack = start >= 0 && full >= start ? (full - start) * TRAIT_WINDOW * 1000 : null;
  let release = null;
  if (note.release !== null && note.release !== undefined) {
    const k = Math.round((note.release * note.rate - on) / step);
    if (k >= 0 && k < lv.length) {
      const at = lv[k];
      const j = lv.findIndex((v, i) => i > k && v <= at - 20);
      release = j > k ? (j - k) * TRAIT_WINDOW * 1000 : null;
    }
  }
  const noise = 10 * Math.log10(Math.max(W.betweenHarmonics(note), 1e-4));
  // The wobble: the pitch read over the steady part, in cents from its
  // middle; readings more than VIBRATO_SPAN cents off (an octave read, a
  // harmonic) are left out [A].
  const span = sp;
  let vibrato = null;
  try {
    const A = App.analysis;
    const m = A.measure(A.recording([note.samples], note.rate), { from: span.steadyFrom / note.rate, to: span.steadyTo / note.rate });
    const c = m.frames.filter((f) => f.hz).map((f) => 1200 * Math.log2(f.hz / f0));
    if (c.length >= 3) {
      const mid = A.median(c);
      const near = c.filter((v) => Math.abs(v - mid) <= VIBRATO_SPAN).map((v) => v - mid);
      vibrato = near.length ? Math.sqrt(near.reduce((a, v) => a + v * v, 0) / near.length) : null;
    }
  } catch { vibrato = null; }
  // The note heard (rule R2's reading: the lowest note held on a fifth of
  // the frames read), MIDI with its fraction, or null.
  const heard = heardNote(App.analysis.heard(App.analysis.recording([note.samples], note.rate)).hz);
  return { db: db, formant: centre, attack: attack, release: release, noise: noise, vibrato: vibrato, heard: heard };
}
// The difference of two notes' traits, trait by trait (null where either
// has none).
function traitDistance(a, b) {
  const both = (k) => a[k] !== null && a[k] !== undefined && b[k] !== null && b[k] !== undefined;
  let shape = 0;
  for (let i = 0; i < a.db.length; i++) shape += Math.abs(a.db[i] - b.db[i]);
  return {
    shape: shape / a.db.length,
    formant: Math.abs(12 * Math.log2(a.formant / b.formant)),
    attack: both('attack') ? Math.abs(a.attack - b.attack) : null,
    release: both('release') ? Math.abs(a.release - b.release) : null,
    noise: Math.abs(a.noise - b.noise),
    vibrato: both('vibrato') ? Math.abs(a.vibrato - b.vibrato) : null
  };
}
// The real instrument's difference at a note: its own where recorded, else
// read between the nearest recorded notes. byNote: { midi: distance }.
// -> a distance (a trait null where neither neighbour has it), or null
// where nothing was recorded
function allowanceAt(byNote, midi) {
  const have = Object.keys(byNote).map(Number).sort((a, b) => a - b);
  if (!have.length) return null;
  if (byNote[midi]) return byNote[midi];
  const lo = have.filter((m) => m < midi).pop();
  const hi = have.find((m) => m > midi);
  const out = {};
  RANGE_TRAITS.forEach((k) => {
    const a = lo === undefined ? null : byNote[lo][k];
    const b = hi === undefined ? null : byNote[hi][k];
    if ((a === null || a === undefined) && (b === null || b === undefined)) out[k] = null;
    else if (a === null || a === undefined) out[k] = b;
    else if (b === null || b === undefined) out[k] = a;
    else out[k] = a + ((b - a) * (midi - lo)) / (hi - lo);
  });
  return out;
}
// The traits a note of ours fails: its difference from our starting note
// over the real instrument's at that note plus the margin. -> [trait]
function failedTraits(ours, allowance) {
  return RANGE_TRAITS.filter((k) => ours[k] !== null && allowance && allowance[k] !== null && allowance[k] !== undefined && ours[k] > allowance[k] + RANGE_MARGIN[k]);
}
// A sound held at a note as the range check plays it, ready for traitsOf.
function rangeNote(App, sound, midi, machine) {
  const fps = App.core.frameRate(machine);
  const rec = App.analysis.playSound(sound, midi, RANGE_HELD, RANGE_TOTAL, { machine: machine, sampleRate: RATE, outputStage: true });
  const quiet = loudStretches({ samples: rec.samples, rate: rec.rate });
  const end = quiet.length ? quiet[quiet.length - 1].to : rec.samples.length / rec.rate;
  return { samples: rec.samples, rate: rec.rate, midi: midi, on: 0, off: Math.max(RANGE_HELD / fps, end), release: RANGE_HELD / fps };
}
// A reference note (referenceNote) ready for traitsOf.
function realNote(r) {
  return { samples: r.rec.samples, rate: r.rec.rate, midi: r.midi, on: r.on || 0, off: r.capped ? null : r.off, release: r.capped ? null : r.held / r.fps };
}
// The real instrument's notes as traits, and each one's difference from
// its starting note. real: [{ midi, note (as realNote gives) }], start:
// the starting note (one of them). -> { traits: { midi }, byNote: { midi } }
function realAllowances(App, real, start) {
  const traits = {};
  real.forEach((r) => { traits[r.midi] = traitsOf(App, r.note); });
  if (!traits[start]) throw new Error('the starting note ' + nameOfMidi(start) + ' was not recorded');
  const byNote = {};
  Object.keys(traits).forEach((m) => { byNote[m] = traitDistance(traits[m], traits[start]); });
  return { traits: traits, byNote: byNote };
}
// The range check of one sound: every note of `notes` against our own
// starting note, with the real instrument's allowance; and each note
// against the real recording's same note, where it was recorded.
// opts: { machine, start, notes, real (realAllowances), traitsOf: (midi)
// -> traits (optional, to share renders) }.
// -> { start, notes: [{ note, midi, ours, allowance, fails, vsReal }], pass, fail }
const round1 = (d) => { const o = {}; Object.keys(d).forEach((k) => { o[k] = d[k] === null ? null : Math.round(d[k] * 10) / 10; }); return o; };
// The way of a sound a note plays (the planner's `ranges`).
function wayAt(sound, m) {
  let w = sound;
  (sound.ranges || []).forEach((r) => { if (m >= r.from) w = r.sound; });
  return w;
}
// Whether a note keeps rule R2 where R2 judges it (r2Floor).
function pitchKept(sound, m, heard) {
  const floor = r2Floor(sound);
  if (floor === null || m < floor) return true;
  return heard !== null && heard !== undefined && Math.abs(heard - m) * 100 <= R2_CENTS;
}
function rangeCheck(App, sound, opts) {
  const at = opts.traitsOf || ((m) => traitsOf(App, rangeNote(App, sound, m, opts.machine)));
  const start = at(opts.start);
  const out = opts.notes.map((m) => {
    const t = m === opts.start ? start : at(m);
    const ours = traitDistance(t, start);
    const allowance = allowanceAt(opts.real.byNote, m);
    const fails = m === opts.start ? [] : failedTraits(ours, allowance);
    // Rule R2 on every note the pitch reader reaches: a note that does not
    // read within R2_CENTS of itself fails 'pitch', the starting note too.
    if (!pitchKept(wayAt(sound, m), m, t.heard)) fails.push('pitch');
    const vs = opts.real.traits[m] ? round1(traitDistance(t, opts.real.traits[m])) : null;
    return { note: nameOfMidi(m), midi: m, ours: round1(ours), allowance: allowance ? round1(allowance) : null, heard: t.heard === null ? null : Math.round(t.heard * 100) / 100, fails: fails, vsReal: vs };
  });
  return {
    start: nameOfMidi(opts.start),
    notes: out,
    pass: out.filter((n) => !n.fails.length).map((n) => n.note),
    fail: out.filter((n) => n.fails.length).map((n) => n.note)
  };
}
// How far a range check is from passing: the excess over the allowance,
// in margins, summed over the failed traits. -> 0 when it passes
function rangeExcess(check) {
  let e = 0;
  // A note off its pitch counts one margin.
  check.notes.forEach((n) => n.fails.forEach((k) => { e += k === 'pitch' ? 1 : (n.ours[k] - n.allowance[k] - RANGE_MARGIN[k]) / RANGE_MARGIN[k]; }));
  return Math.round(e * 10) / 10;
}
// Two range checks ranked: fewer failing notes, then less excess.
// -> negative where a is better
function rangeOrder(a, b) {
  return a.fail.length - b.fail.length || rangeExcess(a) - rangeExcess(b);
}

/// ---- ways by range: the character held across the range ---------------------
// A sound may play other ways on other notes so its character holds (one
// sound, one name; the planner's `ranges`). The ways tried, at no cost to
// the player (the sample-lab research, section 4.2):
//   proposed       the fit's own recipe
//   saw            the buzz at the note as a saw, the tone on
//   gate           the formant gate: the saw buzz carries the note and the
//                  tone sits a whole number of times above it, near the
//                  instrument's formant (`buzz.gate`)
//   triangle       the triangle buzz at the note, tone off: the one dark
//                  colour the chip has, for dark low notes
//   triangleGate   the triangle buzz with the gate
//   learnt         the tone with its levels learnt frame by frame from the
//                  recording of the starting note
//   ...Still       each buzz way without its vibrato
//   lite           the tone (the Lite version): only where nothing else
//                  keeps the character, and then reported
// A buzz way where its buzz is out of tune (or its gate sweeps too fast)
// plays its Lite version there, as the planner does; it is then the lite
// way at that note.
// The buzz ways are tried only for a sound whose recipe has a buzz.
const LEARNT_LINES = 64;
// The instrument's formant: where the weight of its recorded notes sits,
// as the middle over its notes of the frequency of each note's strongest
// harmonic (the bassoon's at 442 to 553 Hz on every note, the research
// measured). real: { traits } of realAllowances, keyed by MIDI note.
// -> Hz
function formantOf(real) {
  const list = Object.keys(real.traits).map((m) => {
    const db = real.traits[m].db;
    let k = 0;
    db.forEach((v, i) => { if (v > db[k]) k = i; });
    return (k + 1) * 440 * Math.pow(2, (Number(m) - 69) / 12);
  }).sort((a, b) => a - b);
  return list.length ? Math.round(list[Math.floor(list.length / 2)]) : null;
}
// Levels learnt frame by frame: a reference note's levels (chip levels a
// frame, 15 at its loudest; referenceNote) for its held frames, moved down
// so its loudest is `top`, at most LEARNT_LINES lines [P: the compact
// player's sound lines, compact-player-spec section 6], the last level held
// as the loop. -> a volume string
function learntVolume(levels, held, top) {
  const n = Math.max(1, Math.min(held, LEARNT_LINES, levels.length));
  const shift = 15 - Math.max(1, Math.min(15, top));
  const list = levels.slice(0, n).map((l) => Math.max(0, l - shift));
  while (list.length > 1 && list[list.length - 1] === list[list.length - 2]) list.pop();
  const head = list.slice(0, -1);
  return (head.length ? hex(head) + '|' : '') + hex([list[list.length - 1]]);
}
// The ways tried for a sound. proposed: the fit's recipe; lite: its Lite
// version (the tone); formant: Hz or null; learnt: a volume string or null.
// -> [{ name, sound }], no two alike
function waysFor(proposed, lite, formant, learnt) {
  const out = [{ name: 'proposed', sound: proposed }, { name: 'lite', sound: lite }];
  if (learnt) out.push({ name: 'learnt', sound: Object.assign(JSON.parse(JSON.stringify(lite)), { volume: learnt }) });
  const b = proposed.buzz;
  if (b && !b.seconds) {
    const base = JSON.parse(JSON.stringify(proposed));
    delete base.ranges;
    const keep = {};
    ['detune', 'from', 'until'].forEach((k) => { if (b[k] !== undefined) keep[k] = b[k]; });
    const way = (buzz) => Object.assign(JSON.parse(JSON.stringify(base)), { buzz: Object.assign({}, keep, buzz), lite: JSON.parse(JSON.stringify(lite)) });
    out.push({ name: 'saw', sound: way({ shape: 8, tone: true }) });
    out.push({ name: 'triangle', sound: way({ shape: 10 }) });
    if (formant) {
      out.push({ name: 'gate', sound: way({ shape: 8, tone: true, gate: formant }) });
      out.push({ name: 'triangleGate', sound: way({ shape: 10, tone: true, gate: formant }) });
    }
    // Each buzz way also without its vibrato (Still): the buzz's period
    // is a whole number, so on higher notes a vibrato moves it in steps
    // of tens of cents [M: the bassoon's gate read 25 to 33 cents of wobble
    // from D4 up, against 12 asked, 1 December 2026].
    if (base.vibrato) {
      out.filter((w) => w.sound.buzz).forEach((w) => {
        const still = JSON.parse(JSON.stringify(w.sound));
        delete still.vibrato;
        out.push({ name: w.name + 'Still', sound: still });
      });
    }
  }
  const seen = new Set();
  return out.filter((w) => {
    const k = JSON.stringify(w.sound);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
// Whether a sound plays its own way at a note (a buzz way: its buzz in
// tune and its gate slow enough), read from the planner's report.
function ownWayAt(App, sound, midi, machine) {
  if (!sound.buzz || sound.buzz.seconds) return true;
  const r = App.allocator.plan({ machine: machine, length: 2, parts: { tune: { sound: sound, notes: [{ note: midi, on: 0, off: 2 }] } } });
  return !r.report.decisions.some((d) => d.what === 'out-of-tune');
}
// The traits of every way at every note, a way that falls back to its
// Lite version standing as the lite way there; a way that breaks rule R2
// at a note has none there.
// -> { ways, at: { name: { midi: traits | null } }, own: { name: { midi: bool } } }
function wayTraits(App, ways, notes, machine) {
  const at = {};
  const own = {};
  ways.forEach((w) => {
    at[w.name] = {};
    own[w.name] = {};
    notes.forEach((m) => {
      own[w.name][m] = ownWayAt(App, w.sound, m, machine);
      const t = own[w.name][m] ? traitsOf(App, rangeNote(App, w.sound, m, machine)) : null;
      // A way off its note there (rule R2) is not offered there.
      at[w.name][m] = t && pitchKept(w.sound, m, t.heard) ? t : null;
    });
  });
  return { ways: ways, at: at, own: own };
}
// The way each note plays so the most notes keep the starting note's
// character. From the starting note's way (`first`), outwards from the
// starting note in both directions, a note keeps the way the note before
// it plays (a buzz way out of tune there playing its Lite version, as the
// planner does) unless another way fails fewer traits against the starting
// note; then it takes the way with the fewest, then the least excess, then
// the nearest to the real recording (its own note, or the nearest
// recorded), in margins. A way out of tune at a note is not offered there
// (its Lite version is the lite way).
// -> { first, by: { midi: name } }
function chooseWays(T, first, start, notes, real) {
  const S = T.at[first][start];
  const recorded = Object.keys(real.traits).map(Number);
  const nearest = (m) => recorded.reduce((p, r) => (p === null || Math.abs(r - m) < Math.abs(p - m) ? r : p), null);
  const norm = (d) => RANGE_TRAITS.reduce((a, k) => a + (d[k] === null ? 0 : d[k] / RANGE_MARGIN[k]), 0);
  const valuesAt = (m) => {
    const allowance = allowanceAt(real.byNote, m);
    const out = {};
    T.ways.forEach((w) => {
      const t = T.at[w.name][m];
      if (!t) return;
      const d = traitDistance(t, S);
      const fails = failedTraits(d, allowance);
      const excess = fails.reduce((a, k) => a + (d[k] - allowance[k] - RANGE_MARGIN[k]) / RANGE_MARGIN[k], 0);
      const r = nearest(m);
      out[w.name] = [fails.length, excess, r === null ? 0 : norm(traitDistance(t, real.traits[r]))];
    });
    return out;
  };
  const better = (v, b) => v[0] < b[0] || (v[0] === b[0] && (v[1] < b[1] - 1e-9 || (Math.abs(v[1] - b[1]) <= 1e-9 && v[2] < b[2])));
  const by = {};
  by[start] = first;
  const walk = (list) => {
    let cur = first;
    list.forEach((m) => {
      const vs = valuesAt(m);
      const names = Object.keys(vs);
      if (!names.length) { by[m] = 'lite'; return; }
      const fewest = Math.min.apply(null, names.map((k) => vs[k][0]));
      if (vs[cur] && vs[cur][0] === fewest) { by[m] = cur; return; }
      if (!vs[cur] && T.own[cur] && T.own[cur][m] === false && vs.lite && vs.lite[0] === fewest) { by[m] = 'lite'; return; }
      const best = names.reduce((p, k) => (p === null || better(vs[k], vs[p]) ? k : p), null);
      by[m] = best;
      cur = best;
    });
  };
  const sorted = notes.slice().sort((a, b) => a - b);
  walk(sorted.filter((m) => m > start));
  walk(sorted.filter((m) => m < start).reverse());
  return { first: first, by: by };
}
// The sound that plays each note its chosen way: the lowest note's way as
// the sound, then a range wherever the way changes. A buzz way that falls
// back to its Lite version on a note where the lite way was chosen keeps
// going (the same sound plays). -> { sound, ways: [{ from, way }] }
function soundByRange(T, choice, notes) {
  const sorted = notes.slice().sort((a, b) => a - b);
  const sound = (name) => JSON.parse(JSON.stringify(T.ways.find((w) => w.name === name).sound));
  const runs = [];
  sorted.forEach((m) => {
    const want = choice.by[m];
    const cur = runs.length ? runs[runs.length - 1].way : null;
    if (cur === want) return;
    if (cur && want === 'lite' && T.own[cur] && T.own[cur][m] === false) return;
    runs.push({ from: m, way: want });
  });
  const top = sound(runs[0].way);
  if (runs.length > 1) top.ranges = runs.slice(1).map((r) => ({ from: r.from, sound: sound(r.way) }));
  return { sound: top, ways: runs };
}
// The notes each way plays in a sound by range, as note names, and the
// notes left on the Lite version (the tone): -> { [way]: [names], lite: [names] }
function wayNotes(T, built, notes) {
  const out = {};
  const sorted = notes.slice().sort((a, b) => a - b);
  sorted.forEach((m) => {
    const run = built.ways.filter((r) => r.from <= m).pop() || built.ways[0];
    const plays = T.own[run.way] && T.own[run.way][m] === false ? 'lite' : run.way;
    (out[plays] = out[plays] || []).push(nameOfMidi(m));
  });
  return out;
}

// Coordinate descent from one genome: the moves from the genome are tried
// in turn, the first that scores higher is kept and the moves are made
// again from there, until none scores higher or `budget` recipes have been
// played. Recipes already played are remembered, in `cache`.
// -> { genome, score, tried }
function descend(App, start, family, refs, machine, lite, budget, cache, id) {
  let tried = 0;
  const value = (g) => {
    const key = family + JSON.stringify(g);
    if (!cache.has(key)) {
      const s = recipeOf(g, lite);
      const errors = App.core.soundErrors(s);
      const ruled = family === 'buzz' && !characterRule(id, s);
      cache.set(key, errors.length || breaksR1(s) || ruled ? { fit: -1, keeps: false } : scoreSound(App, s, refs, machine, id));
      tried++;
    }
    return cache.get(key);
  };
  let g = start;
  let best = value(g);
  let moved = true;
  while (moved && tried < budget) {
    moved = false;
    for (const x of moves(g, family)) {
      if (tried >= budget) break;
      const v = value(x);
      if (rankOf(v) > rankOf(best) + 1e-9) { g = x; best = v; moved = true; break; }
    }
  }
  return { genome: g, score: best, tried: tried, done: !moved };
}

// The genome closest to a sound of the library or of Copy a sound, for a
// start: its volume as the genome's levels; its hiss, slide, vibrato and
// buzz kept where the genome can hold them.
function genomeOfSound(sound, family) {
  const levels = sound.volume.replace('|', '').split('').map((c) => parseInt(c, 16));
  const g = Object.assign(envelopeOf(levels), { fade: Math.min(12, sound.fade || 0), buzz: null, noise: null, slide: null, vib: null, arp: null, steps: null, ramp: null });
  if (sound.buzz && sound.buzz.shape === 13 && sound.buzz.seconds && sound.buzz.until === 1) g.ramp = sound.buzz.seconds;
  if (sound.arp && sound.arp.steps.length >= 2 && sound.arp.steps[0] === 0) g.arp = { up: sound.arp.steps.length === 2 ? sound.arp.steps[1] : sound.arp.steps.slice(1), speed: Math.min(2, sound.arp.speed || 1), frames: sound.arp.frames || 0 };
  const p = sound.pitch;
  if (Array.isArray(p) && p.length >= 2 && p[p.length - 1] === 0 && p[0] !== 0) {
    const head = p.slice(0, -1);
    g.steps = head.every((v) => v === p[0]) ? { by: p[0], n: Math.min(6, head.length) } : { by: head, n: head.length };
  }
  if (sound.noise && Array.isArray(sound.noise.frames)) g.noise = { period: sound.noise.period, n: Math.min(8, Math.max(1, sound.noise.frames.length)) };
  if (sound.slide) g.slide = { cents: Math.round(sound.slide.cents), frames: Math.min(12, sound.slide.frames) };
  if (sound.vibrato) g.vib = { cents: Math.round(sound.vibrato.cents), hz: Math.max(3, Math.min(9, Math.round(sound.vibrato.hz * 2) / 2)), from: sound.vibrato.from || 0 };
  if (family === 'buzz') {
    g.ramp = null;
    const b = sound.buzz && !sound.buzz.seconds ? sound.buzz : { shape: 8, tone: true, ratio: 1 };
    const ratio = RATIOS.reduce((p, v) => (Math.abs(v - (b.ratio || 1)) < Math.abs(p - (b.ratio || 1)) ? v : p), 1);
    g.buzz = { shape: [8, 10, 12, 14].indexOf(b.shape) >= 0 ? b.shape : 8, tone: !!b.tone, ratio: ratio, detune: b.detune || 0, from: b.from || 0, until: b.until || null };
  }
  return g;
}

// ---- the phrase ------------------------------------------------------------
// The phrase as notes { note, on, off } in frames: the scale PHRASE.steps
// from the root, then the lowest and highest notes of `range`. Only notes
// that were recorded are used (a reference is a genuine recording at its
// note, never one played faster or slower): where every note of the scale
// is recorded it is the scale; where one is not, the next three recorded
// notes above the root stand for its upper notes. `recorded` is a list of
// MIDI notes, `range` a list whose lowest and highest are played after it;
// with no list, the scale from the root as written (a sound with no
// recording).
function phraseFor(recorded, root, range) {
  const have = recorded ? Array.from(new Set(recorded.map(Number))).sort((a, b) => a - b) : null;
  let r = root;
  if (have && have.indexOf(r) < 0) r = have.reduce((p, m) => (Math.abs(m - root) < Math.abs(p - root) ? m : p), have[0]);
  let ups = PHRASE.steps.slice(1, 4).map((st) => r + st);
  if (have && !ups.every((m) => have.indexOf(m) >= 0)) ups = have.filter((m) => m > r).slice(0, 3);
  const scale = [r].concat(ups);
  const order = scale.concat(scale.slice(0, -1).reverse());
  const frames = order.map((_, i) => (i === order.length - 1 ? PHRASE.frames[PHRASE.frames.length - 1] : PHRASE.frames[0]));
  if (range && range.length) {
    order.push(Math.min.apply(null, range), Math.max.apply(null, range));
    frames.push(RANGE_FRAMES, RANGE_FRAMES);
  }
  let on = 0;
  return order.map((note, i) => {
    const n = { note: note, on: on, off: on + frames[i] };
    on = n.off;
    return n;
  });
}
function phraseNotes(root) { return phraseFor(null, root, null); }
// The phrase as a sound plays it: the planner and the engine, one part.
// `notes` from phraseFor, or a root for the scale alone.
function phraseOurs(App, sound, notes, machine) {
  const list = Array.isArray(notes) ? notes : phraseNotes(notes);
  const length = list[list.length - 1].off + 50;
  const plan = App.allocator.plan({ machine: machine, length: length, parts: { tune: { sound: sound, notes: list } } });
  const core = App.core;
  const r = App.engine.renderOffline(plan.frames.map((f) => Array.prototype.slice.call(f)), { clock: core.CLOCKS[machine], rate: core.frameRate(machine), sampleRate: RATE, chipType: 'AY', stereo: 'MONO', machine: machine });
  return r.left;
}
// The phrase from the recordings: each note's own recording from its start
// (10 ms before it rises), at its own speed, at its place in time, faded in
// over CUT_IN and out over CUT_OUT after the note's end. A note with no
// recording is an error: the phrase is made by phraseFor from recorded
// notes. A recording at another rate is read at RATE by straight lines
// between its samples (the same speed: only the rate of reading changes).
function phraseReal(notes, fileNotes, fps) {
  const length = Math.round(((notes[notes.length - 1].off + 50) / fps) * RATE);
  const out = new Float32Array(length);
  const inN = Math.max(1, Math.round(CUT_IN * RATE));
  const outN = Math.max(1, Math.round(CUT_OUT * RATE));
  notes.forEach((n) => {
    const src = fileNotes[n.note];
    if (!src) throw new Error('no recording of ' + nameOfMidi(n.note) + ' for the phrase');
    const at = Math.round((n.on / fps) * RATE);
    const len = Math.round(((n.off - n.on) / fps) * RATE);
    const k = src.rec.rate / RATE;
    const start = Math.max(0, src.from - 0.01) * src.rec.rate;
    for (let i = 0; i < len + outN && at + i < length; i++) {
      const x = start + i * k;
      const j = Math.floor(x);
      if (j + 1 >= src.rec.samples.length) break;
      const v = src.rec.samples[j] + (src.rec.samples[j + 1] - src.rec.samples[j]) * (x - j);
      const g = Math.min(i / inN, i < len ? 1 : 1 - (i - len) / outN);
      out[at + i] += v * Math.max(0, g);
    }
  });
  return out;
}
// Of several takes of one note, the cleanest: the fewest clicks at its
// start (each of the edge measures of scripts/wave-checks.js over its
// click limit, by how far) and the steadiest pitch (the spread of the
// pitch read over its middle half, in cents, a twentieth counting as one
// [A]). takes: [{ rec, from, to, midi, file }] -> the take
function cleanestTake(App, takes) {
  if (takes.length === 1) return takes[0];
  const A = App.analysis;
  const marks = takes.map((t) => {
    const e = W.edge({ samples: t.rec.samples, rate: t.rec.rate, midi: t.midi, on: t.from, off: t.to }, 'start');
    const over = Math.max(0, e.step - W.CLICK_LIMIT.step) + Math.max(0, e.hf - W.CLICK_LIMIT.hf) + Math.max(0, e.offset - W.CLICK_LIMIT.offset);
    let spread = 0;
    try {
      const len = t.to - t.from;
      const m = A.measure(A.recording([t.rec.samples], t.rec.rate), { from: t.from + len / 4, to: t.from + (3 * len) / 4 });
      const cents = m.frames.filter((f) => f.hz).map((f) => 1200 * Math.log2(f.hz / 440));
      if (cents.length > 1) {
        const mean = cents.reduce((a, b) => a + b, 0) / cents.length;
        spread = Math.sqrt(cents.reduce((a, b) => a + (b - mean) * (b - mean), 0) / cents.length);
      }
    } catch { spread = 0; }
    return { take: t, mark: over + spread / 20 };
  });
  marks.sort((a, b) => a.mark - b.mark);
  return marks[0].take;
}

// ---- fetching the recordings -------------------------------------------------
// The files a source lists, with the note each sounds.
// -> [{ url, name, midi }] or, for runs, [{ url, name, first, count }]
async function getText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'instrument-fit-tool' } });
  if (!r.ok) throw new Error(url + ': ' + r.status);
  return r.text();
}
async function cachedText(url, file) {
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const t = await getText(url);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, t);
  return t;
}
// The sound files a page links to: .aif on the 2012 pages, .aiff on the
// older ones.
function soundLinksOf(html) {
  const out = [];
  const re = /href="([^"]+\.aiff?)"/gi;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}
async function listSource(src, refsDir) {
  const out = [];
  if (src.site === 'iowa' || src.site === 'iowaOld') {
    const page = src.site === 'iowa' ? IOWA_PAGE(src.page) : src.page;
    const html = await cachedText(page, path.join(refsDir, 'listings', path.basename(page)));
    for (const link of soundLinksOf(html)) {
      const url = new URL(link.replace(/\/\/+/g, '/'), page).href;
      const name = decodeURIComponent(url.split('/').pop());
      const k = src.match.exec(name);
      if (!k) continue;
      if (src.run) out.push({ url: url, name: name, first: midiOfName(k[1]), count: midiOfName(k[2]) - midiOfName(k[1]) + 1 });
      else out.push({ url: url, name: name, midi: midiOfName(k[1]) + 12 * (src.octave || 0) });
    }
  } else {
    const repo = REPO[src.site];
    const tree = JSON.parse(await cachedText('https://api.github.com/repos/' + repo + '/git/trees/master?recursive=1', path.join(refsDir, 'listings', src.site + '-tree.json')));
    tree.tree.forEach((t) => {
      if (t.type !== 'blob' || path.posix.dirname(t.path) !== src.folder) return;
      const name = path.posix.basename(t.path);
      const k = src.match.exec(name);
      if (!k) return;
      out.push({ url: 'https://raw.githubusercontent.com/' + repo + '/master/' + t.path.split('/').map(encodeURIComponent).join('/'), name: name, midi: midiOfName(k[1]) + 12 * (src.octave || 0) });
    });
  }
  return out;
}
// The notes a sound is fitted on: FIT_NOTES recorded notes in its range,
// nearest to points spread across the part of the range recorded [A: a
// tenth in from each end]; the phrase's root near the middle; and the
// files that hold them and the phrase's notes.
function pickNotes(avail, range) {
  const inRange = avail.filter((a) => a.midi >= range[0] && a.midi <= range[1]);
  if (!inRange.length) return null;
  const lo = Math.min.apply(null, inRange.map((a) => a.midi));
  const hi = Math.max.apply(null, inRange.map((a) => a.midi));
  const nearest = (t, list) => list.reduce((p, a) => (!p || Math.abs(a.midi - t) < Math.abs(p.midi - t) ? a : p), null);
  const fit = [];
  for (let i = 0; i < FIT_NOTES; i++) {
    const t = lo + ((hi - lo) * (0.1 + (0.8 * i) / (FIT_NOTES - 1)));
    const left = inRange.filter((a) => fit.indexOf(a) < 0);
    if (left.length) fit.push(nearest(t, left));
  }
  fit.sort((a, b) => a.midi - b.midi);
  const root = nearest(Math.max(lo, Math.min(hi - 5, (lo + hi) / 2 - 2)), inRange);
  // The scale's notes where recorded (phraseFor), never a nearest note
  // to be played faster or slower.
  const notes = phraseFor(avail.map((a) => a.midi), root.midi, null).map((n) => n.note);
  const phrase = Array.from(new Set(notes)).map((m) => avail.find((a) => a.midi === m)).filter(Boolean);
  return { fit: fit, root: root, phrase: phrase };
}
async function download(url, file) {
  if (fs.existsSync(file)) return;
  const r = await fetch(url, { headers: { 'User-Agent': 'instrument-fit-tool' } });
  if (!r.ok) throw new Error(url + ': ' + r.status);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
// Finds, downloads and lists the recordings of each sound named, into
// refs.json (the files, their notes, the fit notes and the phrase's root)
// and sources.tsv (each file's address and licence).
async function fetchRefs(App, ids, refsDir, log, sources) {
  const from = sources || SOURCES;
  const listFile = path.join(refsDir, 'refs.json');
  const refs = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : {};
  const tsvFile = path.join(refsDir, 'sources.tsv');
  const tsv = fs.existsSync(tsvFile) ? fs.readFileSync(tsvFile, 'utf8') : 'url\tlicence\tfile\n';
  const lines = [];
  for (const id of ids) {
    const lib = App.presets.library.sounds[id];
    const avail = [];
    const takes = [];
    const sites = {};
    if (!from[id]) { log(id + ': no source at this loudness'); continue; }
    for (const src of from[id]) {
      for (const f of await listSource(src, refsDir)) {
        const notes = f.count ? Array.from({ length: f.count }, (_, i) => f.first + i) : [f.midi];
        notes.forEach((m) => {
          if (!avail.some((a) => a.midi === m)) avail.push({ midi: m, file: f, site: src.site });
          else if (!f.count && takes.filter((a) => a.midi === m).length < TAKES - 1) takes.push({ midi: m, file: f, site: src.site });
        });
        sites[f.url] = src.site;
      }
    }
    const pick = pickNotes(avail, lib.range);
    if (!pick) { log(id + ': no recording in its range'); continue; }
    const files = [];
    const chosen = pick.fit.concat(pick.phrase);
    const more = takes.filter((t) => chosen.some((a) => a.midi === t.midi));
    for (const a of chosen.concat(more)) {
      if (files.some((x) => x.url === a.file.url)) continue;
      const local = (a.site === 'iowaOld' ? 'iowa' : a.site) + '/' + a.file.name;
      await download(a.file.url, path.join(refsDir, local));
      files.push(a.file.count ? { file: local, first: nameOfMidi(a.file.first), count: a.file.count, url: a.file.url } : { file: local, first: nameOfMidi(a.file.midi), count: 1, url: a.file.url });
      if (tsv.indexOf(a.file.url) < 0 && lines.every((l) => l.indexOf(a.file.url) < 0)) lines.push(a.file.url + '\t' + SITE_LICENCE[a.site] + '\t' + local);
    }
    refs[id] = { fit: pick.fit.map((a) => nameOfMidi(a.midi)), root: nameOfMidi(pick.root.midi), files: files };
    log(id + ': ' + files.length + ' files; fit ' + refs[id].fit.join(' ') + '; phrase from ' + refs[id].root);
  }
  fs.writeFileSync(listFile, JSON.stringify(refs, null, 1));
  fs.writeFileSync(tsvFile, tsv + lines.map((l) => l + '\n').join(''));
  return refs;
}

// ---- a played scale as the reference ------------------------------------------
// The University of Iowa's older pages hold runs played by the musician, a
// semitone at a time over an octave or so, at pp, mf or ff. Where one
// exists, ours plays the same notes with the same timing, so the two are
// heard and measured side by side, the moves from note to note included.
// Each: the page and a pattern of the file name whose groups are the
// loudness and the run's first and last note.
const OLD_IOWA = (page) => 'https://theremin.music.uiowa.edu/' + page;
const run = (page, match) => ({ page: OLD_IOWA(page), match: match });
const SCALES = {
  violin: run('MISviolin.html', /^Violin\.arco\.(pp|mf|ff)\.sul[A-G]\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  fiddle: run('MISviolin.html', /^Violin\.arco\.(pp|mf|ff)\.sul[A-G]\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  viola: run('MISviola.html', /^Viola\.arco\.sul[A-G]\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  cello: run('MIScello.html', /^Cello\.arco\.(pp|mf|ff)\.sul[A-G]\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  doubleBass: run('MISdoublebass.html', /^Bass\.arco\.(pp|mf|ff)\.sul[A-G]\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  flute: run('MISflute.html', /^Flute\.vib\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  oboe: run('MISoboe.html', /^Oboe\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  bassoon: run('MISbassoon.html', /^Bassoon\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  clarinet: run('MISBbclarinet.html', /^BbClar\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  trumpet: run('MISBbtrumpet.html', /^Trumpet\.vib\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  frenchHorn: run('MISFrenchhorn.html', /^Horn\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  trombone: run('MIStenortrombone.html', /^TenorTrombone\.(pp|mf|ff)\. ?([A-G]b?\d)([A-G]b?\d)\.aiff$/),
  tuba: run('MIStuba.html', /^Tuba\.(pp|mf|ff)\.([A-G]b?\d)([A-G]b?\d)\.aiff$/)
};
const LOUDNESS = { pp: 0, mf: 1, ff: 2 };
// The run to use: of those holding `root`, the loudest (the fitted notes
// are ff); with none holding it, the nearest, the loudest of those.
// runs: [{ name, dyn, first, last }]
function pickRun(runs, root) {
  const dist = (r) => (root < r.first ? r.first - root : root > r.last ? root - r.last : 0);
  return runs.slice().sort((a, b) => dist(a) - dist(b) || LOUDNESS[b.dyn] - LOUDNESS[a.dyn])[0] || null;
}
// The notes cut from a run (notesOfFile), from `start` seconds of the
// recording, as notes for the planner: each on and off on the frame
// nearest the recording's, a note ending where the next begins if they
// would overlap.
function scaleTiming(cuts, fps, start) {
  const notes = cuts.map((c) => ({ note: c.midi, on: Math.round((c.from - start) * fps), off: Math.round((c.to - start) * fps) }));
  notes.forEach((n, i) => {
    if (i + 1 < notes.length && n.off > notes[i + 1].on) n.off = notes[i + 1].on;
    if (n.off <= n.on) n.off = n.on + 1;
  });
  return notes;
}
// The played scale of one sound, as recorded and as ours plays it with the
// old and the proposed recipe: <name>-scale-real.wav, -scale-old.wav,
// -scale-new.wav and <id>-scale.json (the run, its notes and how close
// each of ours is to the recording, note by note, as the mean over the run).
async function scaleOf(App, id, refsDir, machine, log) {
  const src = SCALES[id];
  if (!src) return null;
  const html = await cachedText(src.page, path.join(refsDir, 'listings', path.basename(src.page)));
  const runs = [];
  const re = /href="([^"]+\.aiff?)"/gi;
  let m;
  while ((m = re.exec(html))) {
    const url = new URL(m[1].replace(/ /g, '%20'), src.page).href;
    const name = decodeURIComponent(url.split('/').pop());
    const k = src.match.exec(name);
    if (k) runs.push({ url: url, name: name, dyn: k[1], first: midiOfName(k[2]), last: midiOfName(k[3]) });
  }
  const fit = JSON.parse(fs.readFileSync(path.join(refsDir, id + '-fit.json'), 'utf8'));
  const inst = JSON.parse(fs.readFileSync(path.join(refsDir, 'refs.json'), 'utf8'))[id];
  const chosen = pickRun(runs, midiOfName(inst.root));
  if (!chosen) { log(id + ': no played run listed'); return null; }
  const local = 'iowa/' + chosen.name.replace(/ /g, '');
  await download(chosen.url, path.join(refsDir, local));
  const tsvFile = path.join(refsDir, 'sources.tsv');
  const tsv = fs.readFileSync(tsvFile, 'utf8');
  if (tsv.indexOf(chosen.url) < 0) fs.appendFileSync(tsvFile, chosen.url + '\t' + SITE_LICENCE.iowa + '\t' + local + '\n');
  const rec = readSound(fs.readFileSync(path.join(refsDir, local)));
  let cuts;
  try {
    cuts = notesOfFile(rec, { first: nameOfMidi(chosen.first), count: chosen.last - chosen.first + 1 });
  } catch (e) {
    log(id + ': ' + chosen.name + ' could not be cut into its notes (' + e.message + ')');
    return { id: id, run: chosen.name, error: e.message };
  }
  const fps = App.core.frameRate(machine);
  const start = Math.max(0, cuts[0].from - 0.01);
  const notes = scaleTiming(cuts, fps, start);
  const endS = Math.min(rec.samples.length / rec.rate, cuts[cuts.length - 1].to + 0.3);
  const real = Float32Array.from(rec.samples.slice(Math.round(start * rec.rate), Math.round(endS * rec.rate)));
  W.fadeEdges(real, rec.rate, CUT_IN, CUT_OUT);
  const realAt = rec.rate === RATE ? real : (() => {
    const n = Math.round((real.length * RATE) / rec.rate);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i * rec.rate) / RATE; const j = Math.floor(x); out[i] = (real[j] || 0) + ((real[j + 1] || 0) - (real[j] || 0)) * (x - j); }
    return out;
  })();
  const base = baseOf(fit.name);
  const A = App.analysis;
  const play = (sound) => {
    // As long as the recording, so the two are read over the same frames.
    const x = new Float32Array(realAt.length);
    const made = phraseOurs(App, sound, notes, machine);
    x.set(made.subarray(0, Math.min(made.length, x.length)));
    // How close, note by note (each note's own frames, ours against the
    // recording's), as the mean over the run.
    let sum = 0;
    notes.forEach((n) => {
      const a = Math.round((n.on / fps) * RATE);
      const b = Math.min(x.length, Math.round((n.off / fps) * RATE));
      sum += A.closenessHeard(A.heard(A.recording([realAt.subarray(a, b)], RATE)), A.heard(A.recording([x.subarray(a, b)], RATE)), FIT_WEIGHT);
    });
    return { x: x, close: Math.round((sum / notes.length) * 10) / 10 };
  };
  const old = play(fit.old.sound);
  const now = play(fit.proposed.sound);
  fs.writeFileSync(path.join(refsDir, base + '-scale-real.wav'), wavOf(realAt, RATE));
  fs.writeFileSync(path.join(refsDir, base + '-scale-old.wav'), wavOf(old.x, RATE));
  fs.writeFileSync(path.join(refsDir, base + '-scale-new.wav'), wavOf(now.x, RATE));
  const result = { id: id, run: chosen.name, url: chosen.url, loudness: chosen.dyn, notes: notes.map((n) => ({ note: nameOfMidi(n.note), on: n.on, off: n.off })), close: { old: old.close, proposed: now.close } };
  fs.writeFileSync(path.join(refsDir, id + '-scale.json'), JSON.stringify(result, null, 1));
  log(id + ': played run ' + chosen.name + ' (' + notes.length + ' notes): old ' + old.close.toFixed(1) + ', proposed ' + now.close.toFixed(1));
  return result;
}

// ---- one instrument --------------------------------------------------------
// A sound of the library put on R1: a buzz off it moved to the note. A
// start for the search.
function onR1(g) {
  if (!g.buzz) return g;
  const x = JSON.parse(JSON.stringify(g));
  const f = heardFactor(x.buzz);
  if (!R1_RATIOS.some((v) => Math.abs(v - f) < 1e-9)) x.buzz.ratio = ratioFor(1, x.buzz.shape);
  return x;
}
// The sound's file name in the listening files: "Choir "aah"" -> choir-aah.
const baseOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Several parts through the planner and the engine, mono, as samples.
function renderParts(App, parts, length, machine, sampleRate) {
  const core = App.core;
  const plan = App.allocator.plan({ machine: machine, length: length, parts: parts });
  return App.engine.renderOffline(plan.frames.map((f) => Array.prototype.slice.call(f)), { clock: core.CLOCKS[machine], rate: core.frameRate(machine), sampleRate: sampleRate || RATE, chipType: 'AY', stereo: 'MONO' }).left;
}
// The two-channel proposals of chip-techniques.md 4 (release 2 only), from
// a one-channel sound: each a function of the notes -> the planner's
// parts. A second channel "quieter" or "at about half" is its levels
// QUIETER lower [A: 2 levels, 6 dB, about half the loudness heard].
//   DETUNE 6 cents [A: the middle of 3 to 8]; ECHO 24 frames [A: 4 rows
//   at 6 frames a row, inside 3 to 6 rows].
const QUIETER = 2;
const DETUNE = 6;
const ECHO = 24;
function quieter(sound) {
  const s = JSON.parse(JSON.stringify(sound));
  const down = (v) => v.replace(/[0-9A-F]/g, (c) => Math.max(0, parseInt(c, 16) - QUIETER).toString(16).toUpperCase());
  s.volume = down(s.volume);
  if (s.lite) s.lite.volume = down(s.lite.volume);
  (s.ranges || []).forEach((r) => {
    r.sound.volume = down(r.sound.volume);
    if (r.sound.lite) r.sound.lite.volume = down(r.sound.lite.volume);
  });
  return s;
}
// The tone and the buzz layers are made from the sound's lowest way (a
// sound by range keeps its ways only where it plays whole).
function layeredForms(sound) {
  const base = JSON.parse(JSON.stringify(sound));
  delete base.ranges;
  const tone = base.buzz ? JSON.parse(JSON.stringify(base.lite)) : base;
  const withBuzz = base.buzz ? sound : Object.assign(JSON.parse(JSON.stringify(base)), { buzz: { shape: 8 }, lite: JSON.parse(JSON.stringify(base)) });
  const shift = (notes, by, late) => notes.map((n) => ({ note: n.note + by, on: n.on + late, off: n.off + late }));
  return [
    { name: 'detuned pair', parts: (notes) => ({ tune: { sound: tone, notes: notes, thicken: { cents: DETUNE } } }) },
    { name: 'octave pair', parts: (notes) => ({ tune: { sound: sound, notes: notes }, bass: { sound: quieter(tone), notes: shift(notes, 12, 0) } }) },
    { name: 'two waves', parts: (notes) => ({ tune: { sound: tone, notes: notes }, bass: { sound: withBuzz, notes: notes } }) },
    { name: 'echo', parts: (notes) => ({ tune: { sound: sound, notes: notes }, bass: { sound: quieter(sound), notes: shift(notes, 0, ECHO) } }) }
  ];
}
function scoreParts(App, form, refs, machine) {
  const A = App.analysis;
  const fits = refs.map((r) => {
    const x = renderParts(App, form.parts([{ note: r.midi, on: 0, off: r.held }]), r.frames, machine, r.rec.rate);
    return { note: nameOfMidi(r.midi), fit: A.closenessHeard(r.heard, A.heard(A.recording([x], r.rec.rate)), FIT_WEIGHT) };
  });
  const v = fits.map((n) => n.fit);
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  return { fit: (mean + Math.min.apply(null, v)) / 2, notes: fits };
}

// The share of a sound's energy above `hz` (0 to 1): power spectra of
// ENERGY_WINDOW-sample windows (Hann, end to end) summed over the sound,
// the bins above `hz` against all. For the brightness of a phrase, ours
// against the recording's (a harsh sound has more above 5 kHz).
//   ENERGY_WINDOW 4096 samples [A: 93 ms at 44,100 a second, 10.8 Hz bins].
const ENERGY_WINDOW = 4096;
function energyAbove(samples, rate, hz) {
  let all = 0;
  let above = 0;
  for (let at = 0; at + ENERGY_WINDOW <= samples.length; at += ENERGY_WINDOW) {
    const sp = W.spectrum(samples, at, ENERGY_WINDOW, rate);
    for (let k = 1; k < sp.power.length; k++) {
      all += sp.power[k];
      if (k * sp.binHz >= hz) above += sp.power[k];
    }
  }
  return all > 0 ? above / all : 0;
}
// A score's checks in a few words for the log.
function checksLine(score) {
  if (!score || score.keeps === false) return '';
  return score.checksOk ? ', every check passed' : ', ' + score.failed + ' check' + (score.failed === 1 ? '' : 's') + ' failed';
}
function startClicks(score) {
  return score.notes.filter((n) => n.checks.clicks.start.fails.length).length + ' of ' + score.notes.length + ' notes';
}
// A score's four checks and character for the report: per note, what
// failed; over the notes, the mean shape correlation and character.
function summary(score) {
  const mean = (f) => Math.round((score.notes.reduce((t, n) => t + f(n), 0) / score.notes.length) * 1000) / 1000;
  return {
    fit: score.fit, passes: score.checksOk,
    clicks: score.notes.every((n) => n.checks.failed.every((x) => x.indexOf('clicks') < 0)),
    noise: score.notes.every((n) => n.checks.noise.ok),
    ramps: score.notes.every((n) => n.checks.failed.every((x) => x.indexOf('ramp') < 0)),
    waveform: mean((n) => n.checks.cycle.correlation),
    character: mean((n) => n.checks.character.closeness),
    even: { ours: mean((n) => n.checks.character.ours.even), ref: mean((n) => n.checks.character.ref.even) },
    upper: { ours: mean((n) => n.checks.character.ours.upper), ref: mean((n) => n.checks.character.ref.upper) },
    // The buzz through the note on the notes judged, and the notes where
    // the chip cannot hold the buzz in tune (the Lite version plays).
    buzz: score.notes[0] && score.notes[0].checks.buzz ? (() => {
      const judged = score.notes.filter((n) => n.checks.buzz.judged);
      return { ok: judged.every((n) => n.checks.buzz.ok), least: judged.length ? Math.min.apply(null, judged.map((n) => n.checks.buzz.share)) : null,
        outOfReach: score.notes.filter((n) => !n.checks.buzz.judged).map((n) => n.note) };
    })() : null,
    failed: score.notes.filter((n) => n.checks.failed.length).map((n) => n.note + ': ' + n.checks.failed.join('; ')),
    // Each check by name, passed on every reference note or failed on one.
    checks: checkNames(score)
  };
}
// The checks a score passed and failed, by name: R2 at the reference notes,
// clicks, extra buzz or hiss, the attack and release ramps, and the buzz
// through the note where the sound has the character rule.
// -> { passed: [names], failed: [names] }
function checkNames(score) {
  const has = (word) => score.notes.some((n) => n.checks.failed.some((x) => x.indexOf(word) >= 0));
  const list = [['R2', score.keeps !== false], ['clicks', !has('clicks')], ['extra buzz or hiss', !has('extra buzz')], ['ramps', !has('ramp')]];
  if (score.notes[0] && score.notes[0].checks.buzz) list.push(['buzz through the note', !has('buzz through the note')]);
  return { passed: list.filter((x) => x[1]).map((x) => x[0]), failed: list.filter((x) => !x[1]).map((x) => x[0]) };
}
// Where a reference file came from, as sources.tsv says.
function sourceOf(refsDir, file) {
  const tsv = path.join(refsDir, 'sources.tsv');
  if (!fs.existsSync(tsv)) return null;
  const line = fs.readFileSync(tsv, 'utf8').split('\n').find((l) => l.split('\t')[2] === file);
  return line ? line.split('\t')[0] : null;
}

function fitInstrument(App, id, refsDir, outDir, opts) {
  const o = opts || {};
  const log = o.log || (() => {});
  const listFile = path.join(refsDir, 'refs.json');
  const inst = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8'))[id] : null;
  if (!inst) throw new Error('no recordings listed for ' + id + ': run with --fetch first');
  const machine = App.core.machines.listed()[0].id;
  const fps = App.core.frameRate(machine);
  const lib = App.presets.library.sounds[id];
  if (!lib) throw new Error('no library sound ' + id);
  const old = lib.sound;
  const family = FAMILY_OF[id] || null;

  // Every note of the files, by MIDI note: the cleanest take where there
  // are several.
  const { takes, leftOut } = notesOfFiles(refsDir, inst.files);
  leftOut.forEach((l) => log('  ' + l.file + ': left out, ' + l.why));
  const fileNotes = {};
  Object.keys(takes).forEach((m) => { fileNotes[m] = cleanestTake(App, takes[m]); });
  Object.keys(takes).forEach((m) => { if (takes[m].length > 1) log('  ' + nameOfMidi(Number(m)) + ': ' + takes[m].length + ' takes, the cleanest ' + fileNotes[m].file); });
  // A fit or start note whose file was left out takes the nearest note
  // still recorded.
  const recorded = Object.keys(fileNotes).map(Number);
  const resolve = (name) => {
    const got = nearestRecorded(name, recorded);
    if (got && got !== name) log('  ' + name + ': not recorded, ' + got + ' used');
    return got || name;
  };
  const fitNames = inst.fit.map(resolve).filter((n, i, all) => all.indexOf(n) === i);
  const rootName = resolve(inst.root);
  const refs = fitNames.map((name) => {
    const midi = midiOfName(name);
    const src = fileNotes[midi];
    if (!src) throw new Error('no recording of ' + name);
    const r = referenceNote(App, src.rec, { midi: midi, from: src.from, to: src.to }, machine);
    // The pitch the recording sounds, read where it is steady, beside the
    // note it is filed as.
    const m = App.analysis.measure(r.rec, { machine: machine });
    const hz = m.frames.filter((f) => f.hz !== null).map((f) => App.analysis.midiOf(f.hz));
    r.readAs = hz.length ? Math.round(App.analysis.median(hz) * 10) / 10 : null;
    r.file = src.file;
    log('  ' + name + ': ' + r.seconds.toFixed(2) + ' s, ' + r.frames + ' frames, held ' + r.held + ', read as MIDI ' + r.readAs + ' (' + midi + '), ' + r.folded + ' harmonic readings taken as the note');
    return r;
  });

  const oldScore = scoreSound(App, old, refs, machine, id);
  log('  old recipe: fit ' + oldScore.fit.toFixed(1) + (oldScore.keeps ? '' : ' (breaks R2)') + (breaksR1(old) ? ' (breaks R1)' : '') + checksLine(oldScore));
  // The recipe D0k kept from the last fit, where he kept one.
  const kept = o.kept && o.kept[id] ? o.kept[id] : null;
  const keptScore = kept ? scoreSound(App, kept, refs, machine, id) : null;
  if (kept) log('  kept recipe: fit ' + keptScore.fit.toFixed(1) + (keptScore.keeps ? '' : ' (breaks R2)') + checksLine(keptScore));

  // Copy a sound's answer for each reference note: starts for the search.
  const copies = refs.map((r) => {
    const c = App.analysis.copySound(r.rec, { machine: machine, held: r.held });
    return c.ok ? { note: nameOfMidi(r.midi), kind: c.kind, closeness: c.closeness, sound: c.sound } : null;
  }).filter(Boolean);
  copies.forEach((c) => log('  Copy a sound at ' + c.note + ': ' + c.kind + ', ' + c.closeness + '% by its own measure'));

  // A short descent from every start, then a long one from the best.
  const run = (kind, starts, lite) => {
    const cache = new Map();
    let best = null;
    starts.forEach((st, i) => {
      const r = descend(App, st.genome, kind, refs, machine, lite, o.quick ? 20 : SHORT_BUDGET, cache, id);
      r.from = st.from;
      log('  ' + kind + ' start ' + (i + 1) + ' (' + st.from + '): ' + r.score.fit.toFixed(1) + (r.score.keeps === false ? ' (breaks R1, R2 or its character rule)' : checksLine(r.score)));
      if (!best || rankOf(r.score) > rankOf(best.score)) best = r;
    });
    if (!o.quick) {
      const r = descend(App, best.genome, kind, refs, machine, lite, LONG_BUDGET, cache, id);
      r.from = best.from;
      log('  ' + kind + ' from the best start: ' + r.score.fit.toFixed(1) + (r.done ? ' (no move closer)' : ' (budget spent)') + checksLine(r.score));
      best = r;
    }
    best.played = cache.size;
    return best;
  };
  // Starts: the family's (chip-techniques.md 3), the current recipe, and
  // Copy a sound's answers; every buzz start put on R1.
  const fg = family ? FAMILY_STARTS[family] : null;
  const toneStarts = (fg ? [{ from: 'family start (' + family + ')', genome: Object.assign({}, fg, { buzz: null }) }] : [])
    .concat([{ from: 'current recipe', genome: genomeOfSound(old.buzz ? old.lite : old, 'tone') }])
    .concat(copies.map((c) => ({ from: 'Copy a sound at ' + c.note, genome: genomeOfSound(c.sound.buzz ? c.sound.lite : c.sound, 'tone') })));
  const tone = run('tone', o.quick ? toneStarts.slice(0, 1) : toneStarts, null);
  // The Lite version: the tone result without the hardware envelope's
  // start (a Lite version is tone only), with a bowed string's flicker.
  const liteSound = liteFor(id, recipeOf(Object.assign({}, tone.genome, { ramp: null }), null));
  const buzzStarts = (fg && fg.buzz ? [{ from: 'family start (' + family + ')', genome: JSON.parse(JSON.stringify(fg)) }] : [])
    .concat([{ from: 'current recipe', genome: onR1(genomeOfSound(old, 'buzz')) }])
    .concat(copies.filter((c) => c.sound.buzz).map((c) => ({ from: 'Copy a sound at ' + c.note, genome: onR1(genomeOfSound(c.sound, 'buzz')) })));
  // The buzz search keeps the tone sound's levels as its start's, where
  // they fit better than the current recipe's.
  buzzStarts.push({ from: 'tone result with the current buzz', genome: onR1(Object.assign(JSON.parse(JSON.stringify(tone.genome)), { buzz: genomeOfSound(old, 'buzz').buzz })) });
  const buzz = run('buzz', o.quick ? buzzStarts.slice(0, 1) : buzzStarts, liteSound);
  // Bowed strings and reeds keep their buzz wherever it keeps to its rule
  // and to R1 and R2; chip and synth sounds that hold a buzz keep it where
  // it passes every check (buzzRuleOf).
  const buzzRule = buzzRuleOf(id, lib);
  const useBuzz = useBuzzOf(buzzRule, buzz.score, tone.score);
  const chosen = useBuzz ? buzz : tone;
  let proposed = useBuzz ? recipeOf(chosen.genome, liteSound) : recipeOf(chosen.genome, null);
  if (!useBuzz && !proposed.buzz) delete proposed.lite;
  let proposedScore = chosen.score;
  // The hardware envelope's start, tried on the chosen tone sound both ways.
  const rampTrial = useBuzz ? { tried: false, why: 'the sound uses the buzz for its colour, so the envelope cannot also make its start' } : (() => {
    const withR = Object.assign({}, chosen.genome, { ramp: chosen.genome.ramp || 0.008 });
    const without = Object.assign({}, chosen.genome, { ramp: null });
    const a = scoreSound(App, recipeOf(withR, null), refs, machine, id);
    const b = scoreSound(App, recipeOf(without, null), refs, machine, id);
    return { tried: true, seconds: withR.ramp, with: { fit: a.fit, checksOk: a.checksOk, failed: a.failed, startClicks: startClicks(a) }, without: { fit: b.fit, checksOk: b.checksOk, failed: b.failed, startClicks: startClicks(b) }, helps: rankOf(a) > rankOf(b), chosen: !!chosen.genome.ramp };
  })();
  if (rampTrial.tried) log('  hardware envelope start (' + rampTrial.seconds * 1000 + ' ms): fit ' + rampTrial.with.fit.toFixed(1) + ', start clicks ' + rampTrial.with.startClicks + '; without: fit ' + rampTrial.without.fit.toFixed(1) + ', start clicks ' + rampTrial.without.startClicks + (rampTrial.helps ? ' (helps)' : ' (does not help)'));
  // The range check (D0k, 1 December 2026): every note of the sound's
  // range against the starting note, the phrase's root, beside the real
  // instrument's own notes; and the ways by range made from the proposal
  // and from a kept recipe.
  const entryRange = lib.range || [Math.min.apply(null, refs.map((r) => r.midi)), Math.max.apply(null, refs.map((r) => r.midi))];
  const rangeNotes = [];
  for (let m = entryRange[0]; m <= entryRange[1]; m++) rangeNotes.push(m);
  const realList = Object.keys(fileNotes).map(Number).sort((a, b) => a - b).map((m) => {
    const src = fileNotes[m];
    return { midi: m, ref: referenceNote(App, src.rec, { midi: m, from: src.from, to: src.to }, machine) };
  });
  const startMidi = midiOfName(rootName);
  const real = realAllowances(App, realList.map((r) => ({ midi: r.midi, note: realNote(r.ref) })), startMidi);
  const startRef = realList.find((r) => r.midi === startMidi).ref;
  const formant = formantOf(real);
  const top = Math.max.apply(null, liteSound.volume.replace('|', '').split('').map((c) => parseInt(c, 16)));
  const ro = { id: id, notes: rangeNotes, start: startMidi, real: real, formant: formant, learnt: learntVolume(startRef.levels, startRef.held, top), refs: refs, machine: machine };
  log('  range ' + nameOfMidi(entryRange[0]) + ' to ' + nameOfMidi(entryRange[1]) + ' from ' + rootName + ', ' + realList.length + ' notes recorded, formant ' + formant + ' Hz');
  const oldRange = rangeCheck(App, old, ro);
  log('  old recipe: ' + rangeLine(oldRange));
  const newWays = waysFit(App, proposed, proposedScore, liteSound, ro);
  log('  proposed as one way: ' + rangeLine(newWays.single));
  newWays.tried.forEach((t) => log('  ways from ' + t.first + ': ' + t.ways.map((w) => w.way + ' from ' + w.from).join(', ') + '; ' + t.fail + ' notes fail'));
  newWays.refused.forEach((r) => log('  by range from ' + r.first + ' (' + r.fail + ' notes fail) not offered: ' + r.why));
  let rangeChosen = 'one way';
  let proposedRange = newWays.single;
  let byWay = null;
  if (newWays.best) {
    proposed = newWays.best.sound;
    proposedScore = newWays.best.score;
    proposedRange = newWays.best.check;
    byWay = newWays.best.byWay;
    rangeChosen = 'by range from ' + newWays.best.first;
    log('  proposed by range: ' + rangeLine(proposedRange) + checksLine(proposedScore));
  }
  // A kept recipe stays unless a new one keeps the character better across
  // the range and passes every check (D0k, 1 December 2026); the kept
  // recipe's own ways by range are such a new one.
  let keptStays = false;
  let keptRange = null;
  let keptWays = null;
  if (kept) {
    const kw = waysFit(App, kept, keptScore, kept.lite || liteSound, ro);
    keptRange = kw.single;
    log('  kept recipe: ' + rangeLine(keptRange));
    keptWays = kw.best;
    if (keptWays) log('  kept recipe by range: ' + rangeLine(keptWays.check) + checksLine(keptWays.score));
    const passes = (sc) => sc.checksOk && sc.keeps !== false;
    const options = [{ name: rangeChosen, sound: proposed, score: proposedScore, check: proposedRange, byWay: byWay }];
    if (keptWays) options.push({ name: 'kept recipe by range from ' + keptWays.first, sound: keptWays.sound, score: keptWays.score, check: keptWays.check, byWay: keptWays.byWay });
    const winner = options.filter((x) => passes(x.score) && rangeOrder(x.check, keptRange) < 0).sort((a, b) => rangeOrder(a.check, b.check) || rankOf(b.score) - rankOf(a.score))[0];
    if (winner) {
      proposed = winner.sound;
      proposedScore = winner.score;
      proposedRange = winner.check;
      byWay = winner.byWay;
      rangeChosen = winner.name + ', over the kept recipe';
    } else {
      keptStays = true;
      proposed = JSON.parse(JSON.stringify(kept));
      proposedScore = keptScore;
      proposedRange = keptRange;
      byWay = null;
      rangeChosen = 'the kept recipe';
    }
  }
  log('  chosen: ' + rangeChosen + '; ' + rangeLine(proposedRange));

  // Release 2 only: the best two-channel form of the proposal.
  const forms = layeredForms(proposed).map((f) => Object.assign({ form: f }, scoreParts(App, f, refs, machine)));
  // Bowed strings and reeds: the layered form with both waves is the one
  // to hear against the one channel (D0k, 1 December 2026), whichever scores higher.
  forms.forEach((f) => log('  two channels, ' + f.form.name + ': ' + f.fit.toFixed(1)));
  const layered = forms.reduce((p, f) => (!p || f.fit > p.fit ? f : p), null);

  // The listening files.
  // The phrase: recorded notes only, the low, middle and high of the range
  // after the scale.
  const root = midiOfName(rootName);
  const base = baseOf(lib.name);
  const phrase = phraseFor(Object.keys(fileNotes).map(Number), root, refs.map((r) => r.midi));
  const length = phrase[phrase.length - 1].off + 50;
  const phrases = { real: phraseReal(phrase, fileNotes, fps), old: phraseOurs(App, old, phrase, machine), new: phraseOurs(App, proposed, phrase, machine) };
  if (kept) phrases.kept = phraseOurs(App, kept, phrase, machine);
  fs.writeFileSync(path.join(outDir, base + '-real.wav'), wavOf(phrases.real, RATE));
  fs.writeFileSync(path.join(outDir, base + '-old.wav'), wavOf(phrases.old, RATE));
  fs.writeFileSync(path.join(outDir, base + '-new.wav'), wavOf(phrases.new, RATE));
  if (kept) fs.writeFileSync(path.join(outDir, base + '-kept.wav'), wavOf(phrases.kept, RATE));
  // The energy above 5 kHz of each phrase as heard (ours through the
  // machine's output stage, phraseOurs), in percent.
  const above5k = {};
  Object.keys(phrases).forEach((k) => { above5k[k] = Math.round(energyAbove(phrases[k], RATE, 5000) * 10000) / 100; });
  fs.writeFileSync(path.join(outDir, base + '-layered.wav'), wavOf(renderParts(App, layered.form.parts(phrase), length, machine), RATE));
  // Every note of the range in turn, old and new, for the ear.
  const everyNote = rangeRun(rangeNotes);
  fs.writeFileSync(path.join(outDir, base + '-range-old.wav'), wavOf(phraseOurs(App, old, everyNote, machine), RATE));
  fs.writeFileSync(path.join(outDir, base + '-range-new.wav'), wavOf(phraseOurs(App, proposed, everyNote, machine), RATE));

  const result = {
    id: id, name: lib.name, family: family, machine: machine, weight: FIT_WEIGHT,
    references: refs.map((r) => ({ note: nameOfMidi(r.midi), file: r.file, source: sourceOf(refsDir, r.file), takes: takes[r.midi].length, seconds: Math.round(r.seconds * 100) / 100, frames: r.frames, held: r.held, readAs: r.readAs, folded: r.folded })),
    phrase: phrase.map((n) => ({ note: nameOfMidi(n.note), file: fileNotes[n.note].file, source: sourceOf(refsDir, fileNotes[n.note].file) })),
    old: { sound: old, score: oldScore, breaksR1: breaksR1(old), checks: summary(oldScore) },
    kept: kept ? { sound: kept, score: keptScore, checks: summary(keptScore), stays: keptStays } : null,
    rampTrial: rampTrial,
    buzzRule: buzzRule, useBuzz: useBuzz,
    tone: { sound: liteSound, from: tone.from, played: tone.played, score: tone.score },
    buzz: { sound: recipeOf(buzz.genome, liteSound), from: buzz.from, played: buzz.played, score: buzz.score },
    proposed: { kind: proposed.buzz && !(proposed.buzz.seconds && proposed.buzz.until) ? 'buzz' : 'tone', sound: proposed, score: proposedScore, r2: R2_PROOF(App, lib, proposed, machine), checks: summary(proposedScore), kept: keptStays },
    layered: { form: layered.form.name, fit: layered.fit, notes: layered.notes, all: forms.map((f) => ({ form: f.form.name, fit: f.fit })) },
    copies: copies.map((c) => ({ note: c.note, kind: c.kind, closeness: c.closeness })),
    above5k: above5k,
    range: {
      notes: [nameOfMidi(entryRange[0]), nameOfMidi(entryRange[1])], start: rootName, recorded: realList.map((r) => nameOfMidi(r.midi)), formant: formant, margin: RANGE_MARGIN,
      before: rangeSummary(oldRange), kept: keptRange ? rangeSummary(keptRange) : null, oneWay: rangeSummary(newWays.single),
      tried: newWays.tried, keptTried: keptWays ? { first: keptWays.first, ways: keptWays.ways } : null,
      chosen: rangeChosen, after: rangeSummary(proposedRange), byWay: byWay
    }
  };
  fs.writeFileSync(path.join(outDir, id + '-fit.json'), JSON.stringify(result, null, 2));
  return result;
}
// At the fit notes a way is offered only where it fails no more waveform
// checks than the recipe does there (each way scored at the fit notes as
// the search scores a recipe), so a sound by range adds no failure there.
// Changes T in place.
function blockAtFitNotes(App, T, score, o) {
  if (!o.refs.length) return;
  const own = {};
  score.notes.forEach((n) => { own[midiOfName(n.note)] = n.checks.failed.length; });
  T.ways.forEach((w) => {
    const sc = scoreSound(App, w.sound, o.refs, o.machine, o.id);
    sc.notes.forEach((n) => {
      const m = midiOfName(n.note);
      if (T.at[w.name][m] && n.checks.failed.length > own[m]) T.at[w.name][m] = null;
    });
  });
}
// The range check and the ways by range for one sound, after its search.
// The real instrument: every recorded note, against the phrase's root as
// the starting note. From the recipe `sound` (the proposal, or D0k's kept
// recipe) each way that keeps the sound's rule plays the starting note in
// turn and every other note takes its way (chooseWays); of the sounds by
// range so made, the one whose range check is best (rangeOrder), then the
// best fit, is offered against the recipe as it is.
// o: { id, notes, start, real, formant, learnt, refs, machine }
// -> { single: check, best: { sound, ways, first, check, score, byWay } | null }
function waysFit(App, sound, score, lite, o) {
  const single = rangeCheck(App, sound, { machine: o.machine, start: o.start, notes: o.notes, real: o.real });
  const flat = JSON.parse(JSON.stringify(sound));
  delete flat.ranges;
  const ways = waysFor(flat, lite, o.formant, o.learnt);
  const T = wayTraits(App, ways, o.notes, o.machine);
  blockAtFitNotes(App, T, score, o);
  const buzzy = !!(flat.buzz && !flat.buzz.seconds);
  const firsts = ways.filter((w) => T.own[w.name][o.start] && T.at[w.name][o.start] && (buzzy ? w.sound.buzz && characterRule(o.id, w.sound) : w.name === 'proposed'));
  const seen = new Set([JSON.stringify(sound)]);
  const made = [];
  firsts.forEach((w) => {
    const choice = chooseWays(T, w.name, o.start, o.notes, o.real);
    const built = soundByRange(T, choice, o.notes);
    const key = JSON.stringify(built.sound);
    if (seen.has(key) || App.core.soundErrors(built.sound).length) return;
    seen.add(key);
    const check = rangeCheck(App, built.sound, { machine: o.machine, start: o.start, notes: o.notes, real: o.real });
    made.push({ sound: built.sound, ways: built.ways.map((r) => ({ from: nameOfMidi(r.from), way: r.way })), first: w.name, check: check, byWay: wayNotes(T, built, o.notes) });
  });
  made.sort((a, b) => rangeOrder(a.check, b.check));
  // Offered only where it keeps the character better, keeps R2 and fails
  // no more waveform checks than the recipe as it is: the best by the range
  // check that does, each tried in turn; the reasons of those refused.
  const refused = [];
  let best = null;
  for (const m of made) {
    if (rangeOrder(m.check, single) >= 0) break;
    m.score = scoreSound(App, m.sound, o.refs, o.machine, o.id);
    const why = m.score.keeps === false ? 'breaks R2' : m.score.failed > score.failed ? 'fails ' + m.score.failed + ' waveform checks against ' + score.failed + ' (' + checkNames(m.score).failed.join(', ') + ')' : null;
    if (!why) { best = m; break; }
    refused.push({ first: m.first, fail: m.check.fail.length, why: why });
  }
  return { single: single, tried: made.map((m) => ({ first: m.first, ways: m.ways, fail: m.check.fail.length, excess: rangeExcess(m.check) })), best: best, refused: refused };
}
// A range check as one line: how many notes pass, and the notes that fail.
function rangeLine(check) {
  return check.pass.length + ' of ' + check.notes.length + ' notes keep the character' + (check.fail.length ? '; fail ' + check.fail.join(' ') : '');
}
// A range check as the report keeps it: the notes that pass and fail, and
// each failing note's traits.
function rangeSummary(check) {
  return {
    start: check.start, pass: check.pass, fail: check.fail, excess: rangeExcess(check),
    failing: check.notes.filter((n) => n.fails.length).map((n) => ({ note: n.note, fails: n.fails, ours: n.ours, allowance: n.allowance }))
  };
}
// Every note of a range in turn, RANGE_RUN_FRAMES each, for the ear.
//   RANGE_RUN_FRAMES 20 [A: 0.4 s, the phrase's note].
const RANGE_RUN_FRAMES = 20;
function rangeRun(notes) {
  return notes.slice().sort((a, b) => a - b).map((m, i) => ({ note: m, on: i * RANGE_RUN_FRAMES, off: (i + 1) * RANGE_RUN_FRAMES }));
}

// R2 for a proposed sound over its whole range, as r2Report reads it.
function R2_PROOF(App, entry, sound, machine) {
  return r2Notes(entry, sound).map((m) => Object.assign({ note: nameOfMidi(m) }, checkR2(App, sound, m, machine)));
}

// ---- sounds with no recording -----------------------------------------------
// chip-techniques.md 1 to 3 without a recording to fit: the family's start,
// keeping the sound's own (familyProposal), or with no family the sound
// itself; a buzz off R1 put at the R1 ratio that keeps to R2 and sounds
// closest to the current sound in loudness and tone colour (its pitch is
// what is being put right): PLAIN_WEIGHT loudness 0.5, colour 0.5 [A].
const PLAIN_WEIGHT = Object.freeze({ loudness: 0.5, pitch: 0, colour: 0.5 });
function plainProposal(App, id, outDir, machine) {
  const A = App.analysis;
  const lib = App.presets.library.sounds[id];
  const old = lib.sound;
  const family = FAMILY_OF[id] || null;
  const range = lib.range || [60, 60];
  const mid = Math.round((Math.max(range[0], R2_FLOOR) + range[1]) / 2);
  const heardOld = A.heard(A.playSound(old, mid, R2_HELD, R2_HELD + 30, { machine: machine }));
  const candidates = R1_RATIOS.map((f) => familyProposal(old, family, f))
    .filter((s, i, all) => all.findIndex((t) => JSON.stringify(t) === JSON.stringify(s)) === i)
    .map((s) => {
      const r2 = R2_PROOF(App, lib, s, machine);
      const close = A.closenessHeard(heardOld, A.heard(A.playSound(s, mid, R2_HELD, R2_HELD + 30, { machine: machine })), PLAIN_WEIGHT);
      return { sound: s, r2: r2, keeps: r2.every((x) => x.ok), close: close };
    });
  const best = candidates.reduce((p, c) => (!p || (c.keeps && !p.keeps) || (c.keeps === p.keeps && c.close > p.close) ? c : p), null);
  const unchanged = JSON.stringify(best.sound) === JSON.stringify(old);
  const root = Math.max(range[0], Math.min(range[1] - 5, mid - 2));
  const base = baseOf(lib.name);
  fs.writeFileSync(path.join(outDir, base + '-old.wav'), wavOf(phraseOurs(App, old, root, machine), RATE));
  if (!unchanged) fs.writeFileSync(path.join(outDir, base + '-new.wav'), wavOf(phraseOurs(App, best.sound, root, machine), RATE));
  const result = {
    id: id, name: lib.name, family: family, machine: machine, unchanged: unchanged,
    old: { sound: old, breaksR1: breaksR1(old), r2: R2_PROOF(App, lib, old, machine) },
    proposed: { sound: best.sound, breaksR1: breaksR1(best.sound), r2: best.r2, keeps: best.keeps, closeToOld: best.close }
  };
  fs.writeFileSync(path.join(outDir, id + '-plain.json'), JSON.stringify(result, null, 2));
  return result;
}

// ---- the style starters, old and new ----------------------------------------
// Each style starter (src/presets/styles.js) built as the Start screen
// builds it, played through once with its sounds as they are and once with
// the proposed ones, every block in order, mono.
const STARTER_FILES = ['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js', 'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js'];
function renderStarters(App, proposed, outDir, log) {
  const core = App.core;
  const loaded = App.files.start;
  STARTER_FILES.forEach((rel) => { if (loaded.indexOf(rel) < 0) (0, eval)(fs.readFileSync(path.join(ROOT, rel), 'utf8') + '\n//# sourceURL=' + rel); });
  const out = [];
  App.presets.styles.list.filter((st) => !st.nothing).forEach((st) => {
    const files = {};
    ['old', 'new'].forEach((which) => {
      const song = App.ui.startModel.buildStarter(st.id);
      ['tune', 'chords', 'bass'].forEach((part) => {
        const id = st.sounds[part];
        const e = App.presets.library.sounds[id];
        const sound = which === 'new' && proposed[id] ? proposed[id] : e.sound;
        const before = song.partSounds && typeof song.partSounds[part] === 'object' ? song.partSounds[part] : {};
        song.partSounds = Object.assign({}, song.partSounds, { [part]: Object.assign({}, before, { id: id, name: e.name, sound: JSON.parse(JSON.stringify(sound)) }) });
      });
      const frames = [];
      song.positions.forEach((pi) => { core.planBlock(song, pi, song.speed).forEach((f) => frames.push(Array.prototype.slice.call(f))); });
      const machine = song.target.machine;
      const r = App.engine.renderOffline(frames, { clock: song.target.clock || core.CLOCKS[machine], rate: core.frameRate(machine), sampleRate: RATE, chipType: 'AY', stereo: 'MONO' });
      const name = 'style-' + st.id + '-' + which + '.wav';
      fs.writeFileSync(path.join(outDir, name), wavOf(r.left, RATE));
      files[which] = { file: name, seconds: Math.round((frames.length / core.frameRate(machine)) * 10) / 10 };
    });
    const changed = ['tune', 'chords', 'bass'].filter((p) => proposed[st.sounds[p]]).map((p) => st.sounds[p]);
    out.push({ id: st.id, sounds: st.sounds, changed: changed, files: files });
    log(st.id + ': ' + files.old.seconds + ' s; proposed sounds: ' + (changed.join(', ') || 'none'));
  });
  fs.writeFileSync(path.join(outDir, 'styles.json'), JSON.stringify(out, null, 1));
  return out;
}

// proposed.js: every proposal, fitted (-fit.json) and plain (-plain.json),
// the plain ones left out where they are the sound unchanged.
function proposals(outDir) {
  const out = {};
  const notes = {};
  fs.readdirSync(outDir).filter((f) => /-(fit|plain)\.json$/.test(f)).sort().forEach((f) => {
    const r = JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8'));
    if (r.unchanged) return;
    out[r.id] = r.proposed.sound;
    notes[r.id] = r.old.score ? r.name + ': fit ' + r.proposed.score.fit.toFixed(1) + ' against ' + r.old.score.fit.toFixed(1) + ' for the current recipe'
      : r.name + ': no recording; ' + (r.family ? 'the ' + r.family + ' start' : 'its own recipe') + ' on R1 and R2';
  });
  return { sounds: out, notes: notes };
}
function writeProposed(outDir) {
  const p = proposals(outDir);
  const parts = Object.keys(p.sounds).map((id) => '  // ' + p.notes[id] + '\n  ' + JSON.stringify(id) + ': ' + JSON.stringify(p.sounds[id]));
  const text = '// Proposed recipes from scripts/fit-instrument.js, for judging by ear.\n' +
    '// Not part of the app: nothing in src/presets has been changed.\n' +
    'window.proposedSounds = {\n' + parts.join(',\n') + '\n};\n';
  fs.writeFileSync(path.join(outDir, 'proposed.js'), text);
  return p.sounds;
}

//   node scripts/fit-instrument.js --fetch [<id> ...]   find and download the recordings
//   node scripts/fit-instrument.js [<id> ...] [--quick]  fit (all sounds with recordings)
//   node scripts/fit-instrument.js --r2                  R2 over the library -> r2.json
//   node scripts/fit-instrument.js --plain [<id> ...]    sounds with no recording
//   node scripts/fit-instrument.js --styles              the style starters, old and new
// The recipes D0k kept from the last fit (1 December 2026): KEPT from the
// proposals of that fit, saved once as proposed-kept.js before a new fit
// rewrites proposed.js.
const KEPT = ['cello', 'clarinet', 'frenchHorn', 'harp', 'pizzicatoStrings'];
function readKept(refsDir) {
  const keptFile = path.join(refsDir, 'proposed-kept.js');
  const now = path.join(refsDir, 'proposed.js');
  if (!fs.existsSync(keptFile) && fs.existsSync(now)) fs.copyFileSync(now, keptFile);
  if (!fs.existsSync(keptFile)) return {};
  const scope = {};
  new Function('window', fs.readFileSync(keptFile, 'utf8'))(scope);
  const out = {};
  KEPT.forEach((id) => { if (scope.proposedSounds && scope.proposedSounds[id]) out[id] = scope.proposedSounds[id]; });
  return out;
}

async function main(argv) {
  const args = argv.slice();
  const at = args.indexOf('--refs');
  let refsDir = at >= 0 ? path.resolve(args.splice(at, 2)[1]) : path.join(ROOT, 'capture-out', 'instrument-refs');
  const flag = (f) => args.indexOf(f) >= 0;
  // --loudness pp|mf: the Iowa recordings played softer (sourcesAtLoudness),
  // in their own references folder unless --refs names one.
  const ln = args.indexOf('--loudness');
  const level = ln >= 0 ? args.splice(ln, 2)[1] : 'ff';
  const sources = sourcesAtLoudness(level);
  if (level !== 'ff' && at < 0) refsDir = path.join(ROOT, 'capture-out', 'instrument-refs-' + level);
  const ids = args.filter((a) => !a.startsWith('--'));
  const App = loadApp(['analysis']);
  (0, eval)(fs.readFileSync(path.join(ROOT, 'src/presets/sound-library.js'), 'utf8') + '\n//# sourceURL=src/presets/sound-library.js');
  const machine = App.core.machines.listed()[0].id;
  const lib = App.presets.library;
  const log = (s) => console.log(s);
  if (flag('--fetch')) { fs.mkdirSync(refsDir, { recursive: true }); await fetchRefs(App, ids.length ? ids : Object.keys(sources), refsDir, log, sources); return; }
  // The drums, basses and synth sounds (scripts/fit-kits.js).
  const KF = require('./fit-kits.js');
  const H = { readSound: readSound, wavOf: wavOf, loudStretches: loudStretches, download: download, pickNotes: pickNotes, nameOfMidi: nameOfMidi };
  if (flag('--kits')) {
    (0, eval)(fs.readFileSync(path.join(ROOT, 'src/presets/beats.js'), 'utf8') + '\n//# sourceURL=src/presets/beats.js');
    await KF.runKits(App, H, ids.length ? ids : (App.presets.EARLIER_KITS || App.presets.KITS), path.join(refsDir, 'kits'), path.join(ROOT, 'capture-out', 'benchmark'), log, machine);
    return;
  }
  if (flag('--synth-refs')) {
    const all = lib.families.filter((f) => ['chip', 'synth', 'scifi'].indexOf(f.id) >= 0).reduce((a, f) => a.concat(f.sounds), []).concat(['bassFingered', 'bassPicked', 'slapBass']);
    KF.writeSynthRefs(App, H, ids.length ? ids : all, refsDir, log);
    return;
  }
  if (flag('--listen')) {
    const parent = path.dirname(refsDir);
    const d = KF.writeListening(App, { synth: refsDir, refs: path.join(parent, 'instrument-refs'), fitted: ids, kits: path.join(parent, 'instrument-refs', 'kits') }, path.join(parent, 'listening.json'));
    d.tables.forEach((t) => log(t.name + ': ' + t.rows.length + ' sounds'));
    return;
  }
  if (flag('--r2')) {
    const r = r2Report(App, machine);
    fs.writeFileSync(path.join(refsDir, 'r2.json'), JSON.stringify(r, null, 1));
    r.filter((x) => !x.ok).forEach((x) => log(x.family + '\t' + x.name + '\t' + x.written + '\t' + (x.heard === null ? 'no reading' : x.heardName + ' (' + x.heard + ')')));
    return;
  }
  if (flag('--plain')) {
    const listFile = path.join(refsDir, 'refs.json');
    const fitted = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : {};
    const all = lib.families.filter((f) => !f.kits).reduce((a, f) => a.concat(f.sounds), []);
    (ids.length ? ids : all.filter((id) => !fitted[id])).forEach((id) => {
      const r = plainProposal(App, id, refsDir, machine);
      log(id + ': ' + (r.unchanged ? 'unchanged' : 'proposed') + (r.proposed.keeps ? '' : ' (still breaks R2)'));
    });
    writeProposed(refsDir);
    return;
  }
  if (flag('--styles')) { renderStarters(App, writeProposed(refsDir), refsDir, log); return; }
  if (flag('--write')) { writeProposed(refsDir); return; }
  if (flag('--scales')) {
    for (const id of (ids.length ? ids : Object.keys(SCALES))) await scaleOf(App, id, refsDir, machine, log);
    return;
  }
  const list = ids.length ? ids : Object.keys(sources);
  const kept = readKept(refsDir);
  // One sound that cannot be fitted is named and the rest still run.
  const failed = [];
  list.forEach((id) => {
    const t0 = Date.now();
    console.log(id + ':');
    let r;
    try { r = fitInstrument(App, id, refsDir, refsDir, { quick: flag('--quick'), log: log, kept: kept }); } catch (e) { failed.push(id); console.log('  not fitted: ' + e.message); return; }
    console.log('  proposed ' + r.proposed.kind + ': fit ' + r.proposed.score.fit.toFixed(1) + ' (old ' + r.old.score.fit.toFixed(1) + '), ' + Math.round((Date.now() - t0) / 1000) + ' s');
    console.log('  ' + JSON.stringify(r.proposed.sound));
  });
  writeProposed(refsDir);
  if (failed.length) { console.log('not fitted: ' + failed.join(', ')); process.exitCode = 1; }
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });

module.exports = {
  FIT_WEIGHT, SOURCES, sourcesAtLoudness, soundLinksOf, PHRASE, readSound, wavOf, loudStretches, notesOfFile, notesOfFiles, nearestRecorded, levelsOf, volumeOf, recipeOf,
  envelopeOf, genomeOfSound, moves, scoreSound, phraseNotes, phraseFor, phraseReal, cleanestTake, rankOf, characterRule, liteFor, CLEARLY, buzzRuleOf, useBuzzOf, midiOfName, nameOfMidi,
  BUZZ_SHARE, buzzThrough, buzzReach, energyAbove, checkNames, R1_RATIOS, breaksR1, r2Floor, heardNote, checkR2, r2Report, foldHarmonics, FAMILY_STARTS, FAMILY_OF, familyProposal,
  pickNotes, layeredForms, onR1, SCALES, pickRun, scaleTiming, phraseOurs, baseOf, RANGE_FRAMES, RATE,
  RANGE_MARGIN, RANGE_TRAITS, traitsOf, traitDistance, allowanceAt, failedTraits, rangeNote, realNote, realAllowances, rangeCheck, rangeExcess, rangeOrder, wayAt, pitchKept,
  formantOf, learntVolume, waysFor, ownWayAt, wayTraits, chooseWays, soundByRange, wayNotes, waysFit, rangeRun, referenceNote
};
