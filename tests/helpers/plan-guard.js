// SPDX-License-Identifier: GPL-3.0-or-later
// The planner's guard for "every display edits every song" (docs/design/every-view.md,
// build job 1): the planner's whole answer for every block with parts of
// every song the tests ship (the demo, the examples, the starter tunes, the
// Start songs with their tune and empty, the Pro lesson song, the real PT3
// files) is recorded once, before the planner learns to say where each sound
// came from, and must stay exactly that: frames, lanes, voices, the report
// and the ends, at the song's own pace and at its plain speed. The new
// `sources` list is left out of the comparison; everything else is the
// planner's answer as it was.
//
// To re-record (only for a deliberate change to what the planner plays, in a
// commit of its own with the reason in its message):
//
//   node tests/helpers/plan-guard.js record
//   node tests/helpers/plan-guard.js played    (the frames and project files)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const BASELINE = path.join(ROOT, 'tests', 'golden', 'every-view', 'plans.json');
// Build job 2: the frames each song plays and its project file, recorded
// before part notes learned to hold every field a cell can.
const PLAYED = path.join(ROOT, 'tests', 'golden', 'every-view', 'played.json');

let App = null;
function app() {
  if (App) return App;
  const { load } = require('./harness.js');
  ['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
    'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
    'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js',
    'src/presets/lessons.js', 'src/ui/lessons-model.js'].forEach((f) => load(f));
  const { loadApp } = require('../../scripts/app-loader.js');
  App = loadApp(['formats', 'export']);
  return App;
}

// Every song the guard holds, as [id, song].
function songs() {
  const A = app();
  const S = A.ui.startModel;
  const T = A.presets.starterTunes;
  const list = [['demo', S.buildSong(A.presets.songs.demo)]]
    .concat(A.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
    .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => ['starter ' + d.id, S.buildStarterTune(d)])))
    .concat(A.presets.styles.list.map((s) => ['Start ' + s.id, S.buildStarterSong(s.id)]))
    .concat(A.presets.styles.list.map((s) => ['Start empty ' + s.id, S.buildStarterSong(s.id, { empty: true })]))
    .concat([['the Pro lesson song', A.ui.lessonsModel.buildProSong()]]);
  const dir = path.join(ROOT, 'tests', 'golden', 'pt3');
  fs.readdirSync(dir).filter((f) => f.endsWith('.pt3')).sort()
    .forEach((f) => list.push(['pt3 ' + f, A.formats.importPT3(fs.readFileSync(path.join(dir, f))).song]));
  return list;
}

// The planner's answer for one block at one pace, without `sources`, as text.
function answerOf(song, patternIndex, pace) {
  const A = app();
  const r = A.allocator.plan(A.core.blockPlan(song, patternIndex, pace));
  const out = {};
  Object.keys(r).forEach((k) => { if (k !== 'sources') out[k] = r[k]; });
  return JSON.stringify(out);
}

// One song: { blocks, sha } over every block with parts, at its pace and its plain speed.
function measure(song) {
  const A = app();
  const h = crypto.createHash('sha256');
  let blocks = 0;
  song.patterns.forEach((p, i) => {
    if (!A.core.hasPartNotes(p)) return;
    blocks++;
    h.update('block ' + i + '\n');
    h.update(answerOf(song, i, A.core.songPace(song)));
    h.update('\nspeed\n');
    h.update(answerOf(song, i, song.speed));
  });
  return { blocks: blocks, sha: h.digest('hex') };
}

// One song as it plays and saves: { frames (count, loop and a hash of every
// chip's register frames and the outro), project (length and hash of the
// project file, the app's name and version read as placeholders) }. Every
// export of a block with parts is made from these frames (YM, PSG, VGM, WAV,
// the compact and stream forms, PT3 by fitting), so a song whose frames and
// project file hold still exports as before.
function played(song) {
  const A = app();
  const heard = A.core.sequenceSong(song);
  const h = crypto.createHash('sha256');
  const add = (chips) => chips.forEach((frames, c) => {
    h.update('chip ' + c + ' ' + frames.length + '\n');
    frames.forEach((r) => h.update(Uint8Array.from(r)));
  });
  h.update('loop ' + heard.loopFrame + '\n');
  add(heard.chips);
  h.update('outro\n');
  add(heard.outro && heard.outro.chips ? heard.outro.chips : []);
  const text = A.core.writeProject(song).text.split(A.identity.name + ' ' + A.version).join('{app} {version}');
  return {
    frames: { count: heard.frames.length, loop: heard.loopFrame, sha: h.digest('hex') },
    project: { length: text.length, sha: crypto.createHash('sha256').update(text).digest('hex') }
  };
}
function readPlayed() {
  return fs.existsSync(PLAYED) ? JSON.parse(fs.readFileSync(PLAYED, 'utf8')) : null;
}

function readBaseline() {
  return fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : null;
}

function record() {
  const out = { about: 'The planner guard baseline (tests/helpers/plan-guard.js). Re-record only for a deliberate change, in a commit of its own.', songs: {} };
  songs().forEach(([id, song]) => { out.songs[id] = measure(song); });
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  fs.writeFileSync(BASELINE, JSON.stringify(out, null, 1) + '\n');
  console.log('recorded ' + Object.keys(out.songs).length + ' songs');
}

function recordPlayed() {
  const out = { about: 'The frames and project files guard (tests/helpers/plan-guard.js played). Re-record only for a deliberate change, in a commit of its own.', songs: {} };
  songs().forEach(([id, song]) => { out.songs[id] = played(song); });
  fs.writeFileSync(PLAYED, JSON.stringify(out, null, 1) + '\n');
  console.log('recorded ' + Object.keys(out.songs).length + ' songs played');
}

module.exports = { app, songs, measure, readBaseline, played, readPlayed };

if (require.main === module) {
  if (process.argv[2] === 'record') record();
  else if (process.argv[2] === 'played') recordPlayed();
  else {
    console.log('usage: node tests/helpers/plan-guard.js record | played');
    process.exit(1);
  }
}
