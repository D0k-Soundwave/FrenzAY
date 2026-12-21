// SPDX-License-Identifier: GPL-3.0-or-later
// The foundation guard, widened (ENG-016, EXP-008; D0k, 12 December 2026:
// a ZX Spectrum 128K or Pentagon song never changes because the structure
// for later machines goes in). tests/helpers/foundation-guard.js holds the
// shipped songs and their exports; this file holds what the later work on one
// song format must also leave exactly as it is, frame for frame, on the 128K
// and the Pentagon, recorded in tests/golden/foundation/wide.json and checked
// by tests/golden/foundation-guard-wide.test.js:
//
//   lessons   each of the 10 Simple lessons and the 2 Pro lessons: every step
//             (a hash of the step's own data: its check, stage and words, and
//             the song the step is played on) and the lesson's song after each
//             of its changes (none made, the first, ... all of them), as the
//             lesson builds it. A step is played on the song with all of the
//             lesson's changes made; the states before are what the converter
//             meets when it applies the changes one by one.
//   beats     each of the library's beats, pasted into a Simple test song's
//             first block the way the drum grid's Use does it (the beat's
//             written version over the block's steps), frames per machine.
//   golden    the 11 golden songs: the 5 recorded song fixtures
//             (tests/golden/fixtures) and the 6 PT3 files (tests/golden/pt3)
//             read through the app's reader.
//   simple    the Simple test songs of tests/helpers/simple-songs.js.
//   files     the older layouts' project files the tests keep that the first
//             guard does not play (the revoice fixture, layout 3), and, for
//             every song of this guard, the project file the app writes: the
//             layout it chose and the frames it plays when opened again (which
//             are the song's own).
//   planner   for every block with parts of every shipped song, Start song,
//             lesson song, golden song and Simple test song: the input the
//             planner is given (core.planBlockInput at the song's pace),
//             written out with its keys in order and undefined, NaN and -0
//             kept apart (as the kept plans do, core.planKeyOf), recorded as
//             its length, its hash and the hash of each part's share, so a
//             difference names the part. A later job that builds this input
//             from cells and labels must rebuild exactly these.
//
// Frames are the register-frame hash of the first guard (framesOf there),
// kept as "count/loop frame/outro frames/hash" for each machine.
//
// To re-record (only for a deliberate change, in a commit of its own that
// says why):
//
//   node tests/helpers/foundation-guard-wide.js record
//
// It is never run by the test runner (tests/helpers is skipped).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const G = require('./foundation-guard.js');

const ROOT = path.resolve(__dirname, '..', '..');
const BASELINE = path.join(ROOT, 'tests', 'golden', 'foundation', 'wide.json');
const MACHINES = G.MACHINES;

let App = null;
function app() {
  if (App) return App;
  G.shippedSongs(); // loads the app as the first guard does
  const { load } = require('./harness.js');
  ['src/presets/lessons.js', 'src/ui/lessons-model.js', 'src/presets/beat-library.js', 'src/ui/beat-model.js'].forEach((f) => load(f));
  App = global.App;
  return App;
}

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

// What a song plays on each machine: { ZX128: 'count/loop/outro/hash', PENTAGON: ... }.
function frames(song) {
  const A = app();
  const out = {};
  for (const machine of MACHINES) {
    const f = G.framesOf(A.core.sequenceSong(require('./song-held.js').held(A.core, A.ui.exportModel.songFor(song, machine))));
    out[machine] = `${f.count}/${f.loop}/${f.outro}/${f.sha}`;
  }
  return out;
}

// ---- lessons
function lessonIds() {
  const A = app();
  const d = A.presets.lessons;
  return d.simple.map((l) => l.id).concat((d.pro || []).map((l) => l.id));
}
// The lesson's song after its first `k` changes (a Pro lesson has none).
function lessonSongAfter(id, k) {
  const A = app();
  const lesson = A.ui.lessonsModel.find(id);
  if (lesson.pro) return A.ui.lessonsModel.buildProSong();
  const all = lesson.changes;
  lesson.changes = all.slice(0, k);
  try { return A.ui.lessonsModel.buildSong(id); } finally { lesson.changes = all; }
}
function changesOf(id) {
  const lesson = app().ui.lessonsModel.find(id);
  return lesson.pro ? 0 : (lesson.changes || []).length;
}
// { steps: { n: { def, state } }, states: { k: frames } }.
function measureLesson(id) {
  const A = app();
  const M = A.ui.lessonsModel;
  const last = changesOf(id);
  const states = {};
  for (let k = 0; k <= last; k++) states[k] = frames(lessonSongAfter(id, k));
  const steps = {};
  M.steps(id).forEach((s) => { steps[s.n] = { def: sha(JSON.stringify(s)).slice(0, 16), state: last }; });
  return { steps, states };
}

// ---- beats
function beatList() { return app().ui.beatModel.all(); }
function beatSong(beat) {
  const A = app();
  const { simpleSong } = require('./simple-songs.js');
  const song = simpleSong(A, {});
  const block = song.patterns[0];
  const c = A.ui.beatModel.choose(beat, 0, false);
  block.parts.drums = A.ui.beatModel.hits(c.beat, block.rows);
  return song;
}
function measureBeat(beat) { return frames(beatSong(beat)); }

// ---- golden songs and Simple test songs
function goldenSongs() {
  const A = app();
  const fx = path.join(ROOT, 'tests', 'golden', 'fixtures');
  const out = fs.readdirSync(fx).filter((n) => n.endsWith('.song.json')).sort()
    .map((n) => ['golden ' + n.replace(/\.song\.json$/, ''), require('./song-held.js').held(app().core, JSON.parse(fs.readFileSync(path.join(fx, n), 'utf8')))]);
  const pt = path.join(ROOT, 'tests', 'golden', 'pt3');
  fs.readdirSync(pt).filter((n) => n.endsWith('.pt3')).sort()
    .forEach((n) => out.push(['golden ' + n, A.formats.importPT3(fs.readFileSync(path.join(pt, n))).song]));
  return out;
}
function simpleSongs() {
  const A = app();
  const { SONGS, simpleSong } = require('./simple-songs.js');
  return Object.keys(SONGS).map((name) => ['simple ' + name, simpleSong(A, SONGS[name])]);
}

// ---- the project files
// Every song of the guard as [id, song], for the files and the planner input.
function allSongs() {
  const A = app();
  const S = A.ui.startModel;
  const out = G.shippedSongs().map(([id, s]) => ['shipped ' + id, s]);
  A.presets.styles.list.forEach((s) => out.push(['Start ' + s.id, S.buildStarterSong(s.id)]));
  A.presets.styles.list.forEach((s) => out.push(['Start empty ' + s.id, S.buildStarterSong(s.id, { empty: true })]));
  lessonIds().forEach((id) => out.push(['lesson ' + id, lessonSongAfter(id, changesOf(id))]));
  return out.concat(goldenSongs(), simpleSongs());
}
// The project file of a song neutral of the app's name, and what opening it plays.
function measureFile(song) {
  const A = app();
  const text = A.core.writeProject(song).text;
  const r = A.core.readProject(text);
  if (!r.ok) return { layout: JSON.parse(text).version, refused: r.error };
  return { layout: JSON.parse(text).version, frames: frames(r.song) };
}
// The older layouts' files the tests keep that the first guard does not play.
function keptFiles() {
  const f = path.join(ROOT, 'tests', 'fixtures', 'revoice', 'little-orchestra-before.json');
  return [['revoice little-orchestra-before (layout 3)', fs.readFileSync(f, 'utf8')]];
}
function playKept(text) {
  const A = app();
  const r = A.core.readProject(text);
  if (!r.ok) return { refused: r.error };
  return { layout: JSON.parse(text).version, frames: frames(r.song) };
}

// ---- the planner's input
function canon(v) {
  const keyed = (x) => {
    if (x === undefined) return { '\u0000': 'undefined' };
    if (typeof x === 'number' && (x !== x || x === Infinity || x === -Infinity || (x === 0 && 1 / x < 0))) return { '\u0000': x === 0 ? '-0' : String(x) };
    return x;
  };
  const walk = (x) => {
    x = keyed(x);
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') {
      const o = {};
      Object.keys(x).sort().forEach((k) => { o[k] = walk(x[k]); });
      return o;
    }
    return x;
  };
  return JSON.stringify(walk(v));
}
// One block's input as { bytes, sha, parts: { name: first 16 of a hash } }.
function inputOf(song, index) {
  const A = app();
  const input = A.core.planBlockInput(song, index, A.core.songPace(song));
  const text = canon(input);
  const rest = {};
  Object.keys(input).filter((k) => k !== 'parts').forEach((k) => { rest[k] = input[k]; });
  const parts = { rest: sha(canon(rest)).slice(0, 16) };
  Object.keys(input.parts || {}).sort().forEach((k) => { parts[k] = sha(canon(input.parts[k])).slice(0, 16); });
  return { bytes: text.length, sha: sha(text), parts };
}
// { blockIndex: input record } for every block with parts of a song.
function measureInputs(song) {
  const A = app();
  const out = {};
  song.patterns.forEach((p, i) => { if (A.core.hasPartNotes(p)) out[i] = inputOf(song, i); });
  return out;
}

function readBaseline() {
  return fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : null;
}

// Each entry of a section on a line of its own: small, and a diff reads well.
function written(out) {
  const lines = ['{', ' "about": ' + JSON.stringify(out.about) + ','];
  const names = Object.keys(out).filter((k) => k !== 'about');
  names.forEach((name, n) => {
    lines.push(' ' + JSON.stringify(name) + ': {');
    const keys = Object.keys(out[name]);
    keys.forEach((k, i) => lines.push('  ' + JSON.stringify(k) + ': ' + JSON.stringify(out[name][k]) + (i + 1 < keys.length ? ',' : '')));
    lines.push(' }' + (n + 1 < names.length ? ',' : ''));
  });
  lines.push('}');
  return lines.join('\n') + '\n';
}

function record() {
  const began = Date.now();
  const out = {
    about: 'The widened foundation guard baseline (tests/helpers/foundation-guard-wide.js). Re-record only for a deliberate change, in a commit of its own.',
    lessons: {}, beats: {}, golden: {}, simple: {}, files: {}, planner: {}
  };
  lessonIds().forEach((id) => { out.lessons[id] = measureLesson(id); });
  beatList().forEach((e) => { out.beats[e.beat.id] = measureBeat(e.beat); });
  goldenSongs().forEach(([id, song]) => { out.golden[id] = frames(song); });
  simpleSongs().forEach(([id, song]) => { out.simple[id] = frames(song); });
  keptFiles().forEach(([name, text]) => { out.files[name] = playKept(text); });
  const songs = allSongs();
  songs.forEach(([id, song]) => { out.files['written ' + id] = measureFile(song); });
  songs.forEach(([id, song]) => { const m = measureInputs(song); if (Object.keys(m).length) out.planner[id] = m; });
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  const text = written(out);
  fs.writeFileSync(BASELINE, text);
  const blocks = Object.values(out.planner).reduce((n, m) => n + Object.keys(m).length, 0);
  console.log(`Recorded ${Object.keys(out.lessons).length} lessons, ${Object.keys(out.beats).length} beats, ${Object.keys(out.golden).length} golden, ${Object.keys(out.simple).length} simple, ${Object.keys(out.files).length} files, ${blocks} planner blocks in ${Object.keys(out.planner).length} songs, ${Buffer.byteLength(text)} bytes, ${((Date.now() - began) / 1000).toFixed(1)} s: ${path.relative(ROOT, BASELINE)}`);
}

module.exports = {
  MACHINES, app, frames, lessonIds, changesOf, lessonSongAfter, measureLesson, beatList, measureBeat, goldenSongs, simpleSongs, allSongs,
  measureFile, keptFiles, playKept, measureInputs, canon, readBaseline, BASELINE
};

if (require.main === module) {
  if (process.argv[2] !== 'record') {
    console.log('usage: node tests/helpers/foundation-guard-wide.js record');
    process.exit(2);
  }
  record();
}
