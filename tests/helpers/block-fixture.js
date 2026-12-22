// SPDX-License-Identifier: GPL-3.0-or-later
// The block fixture (J6a part 0): for every block of parts of every song the
// foundation guard holds, at every order position it plays, on the 128K and
// the Pentagon, what today's code gives: the input the planner is handed
// (core.planBlockInput at the pace and the `before` the sequencer plays the
// position with) and the register frames of that position, every register of
// every chip. Later parts that write a block as cells and labels check
// against it: the rebuilt input must deep-equal the recorded one, and the
// written block must play the recorded frames.
//
// The songs are the foundation guard's two lists (tests/helpers/foundation-guard-wide.js
// allSongs: the shipped songs, the Start songs, the lesson songs, the golden
// songs and the Simple test songs) and, for each lesson, the lesson's song
// after each of its changes (the states a lesson step is played on).
//
// The fixture is tests/golden/block-fixture/blocks.json.gz (gzip of one JSON
// text). Two tables hold what repeats once: `inputs` (the planner input as
// text, by the first 16 hex digits of its sha-256) and `frames` (a position's
// frames as run-length text, by the same kind of key); a position names them.
// So positions whose frames are equal (the same block at another position, or
// on the other machine) are stored once.
//
// To re-record (only for a deliberate change to how a block of parts plays,
// or to what the planner is handed, in a commit of its own with the reason in
// its message):
//
//   node tests/helpers/block-fixture.js record
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const W = require('./foundation-guard-wide.js');
const { pack, unpack } = require('./sound-frames.js');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURE = path.join(ROOT, 'tests', 'golden', 'block-fixture', 'blocks.json.gz');
const MACHINES = W.MACHINES;
// GitHub refuses a file over 100 MiB [P: GitHub docs, "About large files on GitHub", read 21 December 2026].
const GITHUB_FILE_LIMIT = 100 * 1024 * 1024;

const key = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);

// Every song the fixture holds, as [id, song].
function songs() {
  const out = W.allSongs();
  W.lessonIds().forEach((id) => {
    const n = W.changesOf(id);
    for (let k = 0; k < n; k++) out.push(['lesson ' + id + ' after ' + k, W.lessonSongAfter(id, k)]);
  });
  return out.filter((s) => s[1]);
}

const hex = (r) => Array.from(r).map((b) => (b < 16 ? '0' : '') + b.toString(16)).join('');
// One frame of every chip, as one text.
const frameText = (heard, i) => heard.chips.map((chip) => hex(chip[i])).join('/');

// One song on one machine: the positions that play a block of parts, as
// [{ position, pattern, pace, from, count, input, frames }] with the two
// tables' entries added to `tables`.
function measure(song, machine, tables) {
  const A = W.app();
  const core = A.core;
  const on = require('./song-held.js').held(core, A.ui.exportModel.songFor(song, machine));
  // What the sequencer hands the planner, by the position that asked: the
  // call is made at the first position that needs a plan, and a position
  // with the same block, pace and `before` takes the plan made.
  const calls = [];
  let at = null;
  const was = core.planBlockFull;
  core.planBlockFull = function (s, pi, pace, listen, before) {
    const input = core.planBlockInput(s, pi, pace, listen, before);
    const entry = { pattern: pi, pace: JSON.stringify(core.paceOf(pace)), before: JSON.stringify(before || null), input: W.canon(input) };
    calls.push(entry);
    // Only the block's own plan, and the first: the song's loop plays the
    // positions again (sequenceSong's second and third passes, which call
    // no watch), and a call made there is another position's plan.
    if (at && !at.entry && entry.pattern === at.pattern) at.entry = entry;
    return was.apply(core, arguments);
  };
  const blocks = [];
  let heard;
  try {
    heard = core.sequenceSong(on, {
      watch: (kind, info) => {
        if (kind !== 'block') return;
        at = { position: info.position, pattern: info.pattern, pace: JSON.stringify(core.paceOf(info.pace)), entry: null };
        if (core.hasPartNotes(on.patterns[info.pattern])) blocks.push(at);
      }
    });
  } finally {
    core.planBlockFull = was;
  }
  // A position that made no call took the plan of an earlier call with the same block and pace.
  blocks.forEach((b) => {
    if (b.entry) return;
    const same = calls.filter((c) => c.pattern === b.pattern && c.pace === b.pace);
    const kinds = new Set(same.map((c) => c.before));
    if (!same.length) throw new Error('no plan for position ' + b.position);
    if (kinds.size > 1) throw new Error('position ' + b.position + ' of pattern ' + b.pattern + ' could have taken a plan with another `before`');
    b.entry = same[0];
  });
  const starts = heard.rows.map((r) => r.frame);
  const out = [];
  blocks.forEach((b) => {
    const first = heard.rows.findIndex((r) => r.position === b.position);
    if (first < 0) return;
    let last = first;
    while (last + 1 < heard.rows.length && heard.rows[last + 1].position === b.position) last++;
    const from = starts[first];
    const to = last + 1 < starts.length ? starts[last + 1] : heard.frames.length;
    const list = [];
    for (let i = from; i < to; i++) list.push(frameText(heard, i));
    const frames = pack(list);
    const fk = key(frames);
    const ik = key(b.entry.input);
    tables.frames[fk] = frames;
    tables.inputs[ik] = b.entry.input;
    out.push({ position: b.position, pattern: b.pattern, pace: b.pace, before: b.entry.before, from, count: to - from, input: ik, frames: fk });
  });
  return out;
}

function measureAll() {
  const tables = { inputs: {}, frames: {} };
  const out = {};
  songs().forEach(([id, song]) => {
    const per = {};
    let any = false;
    MACHINES.forEach((m) => { per[m] = measure(song, m, tables); any = any || per[m].length > 0; });
    if (any) out[id] = per;
  });
  return { songs: out, inputs: tables.inputs, frames: tables.frames };
}

function text(m) {
  const lines = ['{"about":' + JSON.stringify('The block fixture (tests/helpers/block-fixture.js). Re-record only for a deliberate change, in a commit of its own.') + ',"machines":' + JSON.stringify(MACHINES) + ',"songs":{'];
  const ids = Object.keys(m.songs);
  ids.forEach((id, i) => lines.push(JSON.stringify(id) + ':' + JSON.stringify(m.songs[id]) + (i + 1 < ids.length ? ',' : '')));
  lines.push('},"inputs":{');
  const ik = Object.keys(m.inputs);
  ik.forEach((k, i) => lines.push(JSON.stringify(k) + ':' + JSON.stringify(m.inputs[k]) + (i + 1 < ik.length ? ',' : '')));
  lines.push('},"frames":{');
  const fk = Object.keys(m.frames);
  fk.forEach((k, i) => lines.push(JSON.stringify(k) + ':' + JSON.stringify(m.frames[k]) + (i + 1 < fk.length ? ',' : '')));
  lines.push('}}');
  return lines.join('\n') + '\n';
}

function read() {
  return fs.existsSync(FIXTURE) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(FIXTURE)).toString('utf8')) : null;
}

function record() {
  const began = Date.now();
  const m = measureAll();
  const t = text(m);
  const gz = zlib.gzipSync(t, { level: 9 });
  if (gz.length > GITHUB_FILE_LIMIT) throw new Error('the fixture is over the 100 MiB file limit');
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, gz);
  const positions = Object.values(m.songs).reduce((n, per) => n + MACHINES.reduce((k, mc) => k + per[mc].length, 0), 0);
  console.log(`recorded ${Object.keys(m.songs).length} songs, ${positions} positions (both machines), ${Object.keys(m.inputs).length} inputs, ${Object.keys(m.frames).length} distinct frame runs, ${t.length} bytes of text, ${gz.length} bytes gzip, ${((Date.now() - began) / 1000).toFixed(1)} s`);
}

module.exports = { MACHINES, songs, measure, measureAll, read, record, key, unpack, FIXTURE, GITHUB_FILE_LIMIT };

if (require.main === module) {
  if (process.argv[2] === 'record') record();
  else console.log('usage: node tests/helpers/block-fixture.js record');
}
