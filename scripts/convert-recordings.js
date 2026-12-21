// SPDX-License-Identifier: GPL-3.0-or-later
// One real recording per sound theme turned into a Spectrum song with Copy
// a whole song (CNV-006), to hear how close the theme sounds come. A
// measuring tool only: nothing here is shipped, and the app's presets are
// not changed. The sounds are those proposed for judging by ear
// (scripts/fit-instrument.js writes them to proposed.js), or the library's
// own where none is proposed.
//
//   node scripts/convert-recordings.js <folder> [proposed.js]
//
// The folder holds <theme>-real.wav for each theme (30 s, mono or stereo,
// 16 bits). For each it writes:
//   <theme>-chip.wav          the song as the 128K plays it, stereo ACB
//   <theme>-chip-nodrums.wav  the same without the Drums, where the
//                             recording has no drums (THEMES drumsHeard)
//   <theme><extension>        the song as a project file
//   <theme>.pt3               where PT3 can play it exactly
//   report.json               what was found, approximated and dropped, the
//                             PT3 answer, and how close each part is
//
// How close (Copy a sound's own measure, 0 to 100): the whole song against
// the whole recording; the Tune alone against the tune Pull it out of a mix
// takes from the recording, and the Drums alone against its drums. The
// Bass and the Chords cannot be taken out of a mix by the app, so they are
// not measured on their own. Each pair is first lined up by the delay
// (within MAX_DELAY_S) at which their loudness over time agrees best, as
// the song starts on the converter's grid, not at the recording's first
// sample; and measured over the whole 30 s and over the first FIRST_S
// seconds, where a tempo rounded to whole frames a row has drifted least.
//
// Figures: MAX_DELAY_S 1 [A]: more than a beat at 60 a minute; ENV_S 0.01
// [A]: Copy a sound's own step; FIRST_S 8 [A]: two bars at 120 a minute;
// RATE 44,100 [A]: the recordings' rate.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RATE = 44100;
const MAX_DELAY_S = 1;
const ENV_S = 0.01;
const FIRST_S = 8;
const MACHINE = 'ZX128';

// The sounds of each theme (its family in src/presets/sound-library.js),
// one buzz sound at most a song, and the kit; drumsHeard: whether the
// recording chosen for it has drums.
const THEMES = {
  orchestra: { sounds: { tune: 'bassoon', chords: 'stringSection', bass: 'pizzicatoStrings' }, kit: 'orchestra', drumsHeard: false },
  band: { sounds: { tune: 'leadGuitar', chords: 'cleanGuitar', bass: 'bassPicked' }, kit: 'rock', drumsHeard: true },
  folk: { sounds: { tune: 'fiddle', chords: 'nylonGuitar', bass: 'uprightBass' }, kit: 'hand', drumsHeard: false },
  keys: { sounds: { tune: 'piano', chords: 'piano', bass: 'piano' }, kit: 'hand', drumsHeard: false },
  synth: { sounds: { tune: 'arpPluck', chords: 'neonPad', bass: 'pulseBass' }, kit: 'synthwave', drumsHeard: true },
  scifi: { sounds: { tune: 'beacon', chords: 'starPad', bass: 'spaceDrone' }, kit: 'scifi', drumsHeard: true },
  chip: { sounds: { tune: 'squareLead', chords: 'chordStab', bass: 'sawBuzzBass' }, kit: 'chip', drumsHeard: true }
};
const MELODIC = ['tune', 'chords', 'bass'];

const copy = (x) => JSON.parse(JSON.stringify(x));

// The app's files this tool needs, loaded as the browser loads them.
function loadForTool() {
  const { loadApp, ROOT } = require('./app-loader.js');
  const App = loadApp(['copySong']);
  ['src/presets/sound-library.js', 'src/formats/pt3-tables.js', 'src/formats/pt3.js', 'src/formats/pt3-fit.js'].forEach((rel) => {
    (0, eval)(fs.readFileSync(path.join(ROOT, rel), 'utf8') + '\n//# sourceURL=' + rel);
  });
  return App;
}

// proposed.js as the listening page loads it: -> { id: sound }
function readProposed(text) {
  const box = { window: {} };
  vm.runInNewContext(text, box);
  return box.window.proposedSounds || {};
}

// The parts' sounds for a theme, as the Sounds stage keeps them in a song
// (song.partSounds), the proposed sound where there is one.
function partSoundsFor(App, theme, proposed) {
  const th = THEMES[theme];
  const lib = App.presets.library.sounds;
  const out = {};
  MELODIC.forEach((part) => {
    const id = th.sounds[part];
    const e = lib[id];
    out[part] = { id: id, name: e.name, sound: copy(proposed && proposed[id] ? proposed[id] : e.sound) };
  });
  out.drums = th.kit;
  return out;
}
// Which parts play a proposed sound.
function proposedParts(App, theme, proposed) {
  return MELODIC.filter((part) => !!(proposed && proposed[THEMES[theme].sounds[part]]));
}

function withoutDrums(song) {
  const s = copy(song);
  s.patterns.forEach((p) => { p.parts.drums = []; });
  return s;
}
function onlyPart(song, part) {
  const s = copy(song);
  s.patterns.forEach((p) => { Object.keys(p.parts).forEach((k) => { if (k !== part) p.parts[k] = []; }); });
  return s;
}

// A recording made into a song with the theme's sounds; saved as a project
// file and, where PT3 plays it exactly, as PT3.
// -> { ok, song, report, project (text), pt3 } or Copy a whole song's refusal
function convertOne(App, samples, rate, theme, proposed, title) {
  const A = App.analysis;
  const rec = A.recording([samples], rate);
  const r = App.conversion.copySong(rec, { machine: MACHINE, title: title || theme });
  if (!r.ok) return r;
  const song = r.song;
  song.partSounds = Object.assign({}, song.partSounds, partSoundsFor(App, theme, proposed));
  App.core.soundForm.songAtClock(song);
  const check = App.core.validateSong(song);
  if (!check.ok) throw new Error(theme + ': the song is not valid: ' + check.errors[0]);
  const project = App.core.writeProject(song);
  if (!project.ok) throw new Error(theme + ': ' + project.error);
  let pt3;
  try { pt3 = App.formats.exportPT3(song); } catch (e) { pt3 = { ok: false, error: e.message, reasons: [{ id: 'error', values: { message: e.message } }] }; }
  return { ok: true, song: song, report: r.report, project: project.text, pt3: pt3 };
}

// The song as the machine plays it, every block in order, through the
// planner and the sound engine. -> { left, right, frames }
function renderSong(App, song, sampleRate, stereo) {
  const core = App.core;
  const frames = [];
  song.positions.forEach((pi) => { core.planBlock(song, pi, song.speed).forEach((f) => frames.push(Array.prototype.slice.call(f))); });
  const machine = song.target.machine;
  const r = App.engine.renderOffline(frames, { clock: song.target.clock || core.CLOCKS[machine], rate: core.frameRate(machine), sampleRate: sampleRate || RATE, chipType: 'AY', stereo: stereo || App.engine.DEFAULT_STEREO });
  return { left: r.left, right: r.right, frames: frames.length };
}

// Loudness over time, ENV_S a step (root mean square).
function envelope(x, rate) {
  const step = Math.max(1, Math.round(ENV_S * rate));
  const out = new Float64Array(Math.floor(x.length / step));
  for (let i = 0; i < out.length; i++) {
    let q = 0;
    for (let j = i * step; j < (i + 1) * step; j++) q += x[j] * x[j];
    out[i] = Math.sqrt(q / step);
  }
  return out;
}
// The delay (seconds, up to `most` either way) by which b follows a: where
// their loudness over time agrees best (correlation of the changes).
function delayOf(a, b, rate, most) {
  const ea = envelope(a, rate);
  const eb = envelope(b, rate);
  const rise = (e) => { const o = new Float64Array(e.length); for (let i = 1; i < e.length; i++) o[i] = Math.max(0, e[i] - e[i - 1]); return o; };
  const ra = rise(ea);
  const rb = rise(eb);
  const span = Math.round((most === undefined ? MAX_DELAY_S : most) / ENV_S);
  let best = { d: 0, v: -Infinity };
  for (let d = -span; d <= span; d++) {
    let v = 0;
    for (let i = 0; i < ra.length; i++) { const j = i + d; if (j >= 0 && j < rb.length) v += ra[i] * rb[j]; }
    if (v > best.v) best = { d: d, v: v };
  }
  return best.d * Math.max(1, Math.round(ENV_S * rate)) / rate;
}
// b moved earlier by `delay` seconds (later where negative), cut or padded
// to `length` samples.
function shifted(b, rate, delay, length) {
  const out = new Float32Array(length);
  const at = Math.round(delay * rate);
  for (let i = 0; i < length; i++) { const j = i + at; if (j >= 0 && j < b.length) out[i] = b[j]; }
  return out;
}
// How close b is to a, lined up first: over the whole and over the first
// FIRST_S seconds. -> { delay, whole: { closeness, loudness, pitch, colour }, first: {...} }
function closeOf(App, a, b, rate) {
  const A = App.analysis;
  const delay = delayOf(a, b, rate);
  const lined = shifted(b, rate, delay, a.length);
  const parts = (x, y) => A.closenessParts(A.heard(A.recording([x], rate)), A.heard(A.recording([y], rate)));
  const n = Math.min(a.length, Math.round(FIRST_S * rate));
  return { delay: Math.round(delay * 1000) / 1000, whole: parts(a, lined), first: parts(a.subarray(0, n), lined.subarray(0, n)) };
}

function mono(r) {
  const out = new Float32Array(r.left.length);
  for (let i = 0; i < out.length; i++) out[i] = (r.left[i] + r.right[i]) / 2;
  return out;
}

// A stereo WAV, 16 bits, scaled so the louder side peaks at `peak` (-1 dB).
function wavStereo(left, right, rate, peak) {
  let top = 0;
  for (let i = 0; i < left.length; i++) top = Math.max(top, Math.abs(left[i]), Math.abs(right[i]));
  const k = top > 0 ? (peak || 0.89) / top : 0;
  const n = left.length;
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  const s = (v) => Math.round(Math.max(-1, Math.min(1, v * k)) * 32767);
  for (let i = 0; i < n; i++) { b.writeInt16LE(s(left[i]), 44 + i * 4); b.writeInt16LE(s(right[i]), 46 + i * 4); }
  return b;
}

// The notes of a part, every block in order: -> [{ step, note }]
function notesOf(song, part) {
  const out = [];
  song.positions.forEach((pi, b) => {
    const p = song.patterns[pi];
    (p.parts[part] || []).forEach((n) => out.push({ step: b * p.rows + n.row, length: n.length, note: n.note, drum: n.drum }));
  });
  return out;
}
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const nameOf = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
// The key the notes fit best: the major or minor scale with the most of
// the notes' lengths in it, weighting the tonic's own notes. -> 'A minor'
function keyOf(notes) {
  const weight = new Array(12).fill(0);
  notes.forEach((n) => { weight[n.note % 12] += n.length || 1; });
  const major = [0, 2, 4, 5, 7, 9, 11];
  const minor = [0, 2, 3, 5, 7, 8, 10];
  let best = null;
  for (let t = 0; t < 12; t++) {
    [['major', major], ['minor', minor]].forEach(([name, sc]) => {
      const v = sc.reduce((s, d) => s + weight[(t + d) % 12], 0) + 0.5 * weight[t] + 0.25 * weight[(t + 7) % 12];
      if (!best || v > best.v) best = { v: v, key: NAMES[t] + ' ' + name };
    });
  }
  const all = weight.reduce((s, v) => s + v, 0);
  return best && all > 0 ? best.key : null;
}
function rangeOf(notes) {
  if (!notes.length) return null;
  let lo = 999;
  let hi = -1;
  notes.forEach((n) => { lo = Math.min(lo, n.note); hi = Math.max(hi, n.note); });
  return nameOf(lo) + ' to ' + nameOf(hi);
}

function readWav(file) {
  const { readSound } = require('./fit-instrument.js');
  return readSound(fs.readFileSync(file));
}

function main(argv) {
  const dir = argv[0];
  if (!dir) { console.log('usage: node scripts/convert-recordings.js <folder> [proposed.js]'); return; }
  const proposed = argv[1] ? readProposed(fs.readFileSync(argv[1], 'utf8')) : {};
  const App = loadForTool();
  const ext = App.identity.fileExtension;
  const out = {};
  Object.keys(THEMES).forEach((theme) => {
    const file = path.join(dir, theme + '-real.wav');
    if (!fs.existsSync(file)) { console.log(theme + ': no recording'); return; }
    const t0 = Date.now();
    const real = readWav(file);
    const c = convertOne(App, real.samples, real.rate, theme, proposed);
    if (!c.ok) { out[theme] = { ok: false, reason: c.reason }; console.log(theme + ': ' + c.reason); return; }
    const song = c.song;
    fs.writeFileSync(path.join(dir, theme + ext), c.project);
    if (c.pt3.ok) fs.writeFileSync(path.join(dir, theme + '.pt3'), Buffer.from(c.pt3.bytes));
    const whole = renderSong(App, song, real.rate);
    fs.writeFileSync(path.join(dir, theme + '-chip.wav'), wavStereo(whole.left, whole.right, real.rate));
    const close = { song: closeOf(App, real.samples, mono(whole), real.rate) };
    if (!THEMES[theme].drumsHeard) {
      const quiet = renderSong(App, withoutDrums(song), real.rate);
      fs.writeFileSync(path.join(dir, theme + '-chip-nodrums.wav'), wavStereo(quiet.left, quiet.right, real.rate));
      close.songWithoutDrums = closeOf(App, real.samples, mono(quiet), real.rate);
    }
    const A = App.analysis;
    const rec = A.recording([real.samples], real.rate);
    const tuneOnly = renderSong(App, onlyPart(song, 'tune'), real.rate, 'MONO');
    close.tune = closeOf(App, A.takeFromMix(rec, 'tune').samples, tuneOnly.left, real.rate);
    if (notesOf(song, 'drums').length) {
      const drumsOnly = renderSong(App, onlyPart(song, 'drums'), real.rate, 'MONO');
      close.drums = closeOf(App, A.takeFromMix(rec, 'drums').samples, drumsOnly.left, real.rate);
    }
    const melodic = notesOf(song, 'tune').concat(notesOf(song, 'chords'), notesOf(song, 'bass'));
    const drumKinds = {};
    notesOf(song, 'drums').forEach((h) => { drumKinds[h.drum] = (drumKinds[h.drum] || 0) + 1; });
    out[theme] = {
      ok: true,
      sounds: song.partSounds,
      proposedParts: proposedParts(App, theme, proposed),
      found: c.report.found,
      key: keyOf(melodic),
      ranges: { tune: rangeOf(notesOf(song, 'tune')), chords: rangeOf(notesOf(song, 'chords')), bass: rangeOf(notesOf(song, 'bass')) },
      drums: drumKinds,
      approximated: c.report.approximated,
      dropped: c.report.dropped,
      offers: (c.report.offers || []).map((x) => ({ id: x.id, values: x.values })),
      blocks: song.positions.length,
      speed: song.speed,
      seconds: Math.round(whole.frames / App.core.frameRate(MACHINE) * 10) / 10,
      pt3: c.pt3.ok ? { ok: true, bytes: c.pt3.bytes.length, notes: c.pt3.notes } : { ok: false, reasons: c.pt3.reasons || [], error: c.pt3.error },
      close: close,
      ms: Date.now() - t0
    };
    console.log(theme + ': ' + JSON.stringify({ found: c.report.found.parts, bpm: c.report.found.bpm, key: out[theme].key, pt3: c.pt3.ok, song: close.song.whole.closeness, tune: close.tune.whole.closeness, drums: close.drums ? close.drums.whole.closeness : null }));
  });
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(out, null, 1));
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { THEMES, MAX_DELAY_S, FIRST_S, loadForTool, readProposed, partSoundsFor, proposedParts, withoutDrums, onlyPart, convertOne, renderSong, delayOf, closeOf, wavStereo, keyOf, rangeOf };
