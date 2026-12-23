// SPDX-License-Identifier: GPL-3.0-or-later
// The .xay record (the .xay block, part 0): what the exporter writes today for
// every song of the foundation guard (tests/helpers/foundation-guard-wide.js
// allSongs, and each lesson's song after each of its changes, the songs the
// block fixture holds), for the project-file fixtures the tests keep, and for
// every guard song whose blocks of parts are written as labelled cells the way
// tests/helpers/plan-cells-check.js writes them, on the 128K and the Pentagon.
//
// Two files, both gzip of one JSON text, files held once by the first 16 hex
// digits of their sha-256 and named by each entry:
//
//   tests/golden/xay-record/songs.json.gz   songs and project-file fixtures:
//       per song and machine: the path the .xay takes ('fitted' where the
//       planner's frames are written as cells first, 'plain' where the song's
//       own cells are stored), its size, the head (version byte, layout byte),
//       the items and layout bits the data uses (formats.compactUses and the
//       counts of the build's report), the sound ids the cells name (`#N`) and
//       the drum ids their hits name, and the bytes (the reader's input).
//   tests/golden/xay-record/cells.json.gz   every guard song with blocks of
//       parts, all of them written as cells: the cells counted by field (note,
//       sound cells, hit, roll, delay, lite, portamento, speed, ornament,
//       release, spare-column note) and today's .xay of that song of cells.
//
// To re-record (only for a deliberate change to the .xay writer, in a commit of
// its own with the reason in its message):
//
//   node tests/helpers/xay-record.js record
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const B = require('./block-fixture.js');
const W = require('./foundation-guard-wide.js');
const G = require('./foundation-guard.js');
const { held } = require('./song-held.js');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = path.join(ROOT, 'tests', 'golden', 'xay-record');
const SONGS = path.join(DIR, 'songs.json.gz');
const CELLS = path.join(DIR, 'cells.json.gz');
const MACHINES = W.MACHINES;
const clone = (x) => JSON.parse(JSON.stringify(x));
const key = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const hex = (b) => Array.from(b).map((v) => (v < 16 ? '0' : '') + v.toString(16)).join('');

// ---- what the cells of a song hold
// Every list of cells of a song's patterns: channels, then the spare columns.
function cellLists(song) {
  const out = [];
  const seen = new Set();
  (song.positions || []).forEach((pi) => {
    if (seen.has(pi)) return;
    seen.add(pi);
    const p = song.patterns[pi];
    if (!p) return;
    Object.keys(p.channels || {}).forEach((a) => out.push({ list: p.channels[a], spare: false }));
    Object.keys(p.extra || {}).forEach((a) => (p.extra[a] || []).forEach((l) => out.push({ list: l, spare: true })));
  });
  return out;
}

// The cells counted by field.
function countCells(song) {
  const n = { cells: 0, notes: 0, soundCells: 0, hit: 0, roll: 0, delay: 0, lite: 0, portamento: 0, speed: 0, ornament: 0, release: 0, spareNote: 0 };
  cellLists(song).forEach(({ list, spare }) => {
    (list || []).forEach((c) => {
      if (!c) return;
      n.cells++;
      if (c.note !== undefined && c.note !== null) { n.notes++; if (spare) n.spareNote++; }
      if (c.note === 'release') n.release++;
      if (c.sound !== undefined) { n.soundCells++; if (c.sound && c.sound.lite) n.lite++; }
      if (c.hit !== undefined) { n.hit++; if (c.hit && c.hit.roll > 1) n.roll++; }
      if (c.delay !== undefined) n.delay++;
      if (c.ornament !== undefined) n.ornament++;
      (c.effects || []).forEach((e) => {
        if (!e) return;
        if (e.type === 'portamento') n.portamento++;
        if (e.type === 'speed') n.speed++;
      });
    });
  });
  return n;
}

// The sound ids the cells name (`#N`) and the drum ids their hits name.
function idsOf(song) {
  const sounds = new Set();
  const drums = new Set();
  cellLists(song).forEach(({ list }) => (list || []).forEach((c) => {
    if (!c) return;
    if (c.sound && typeof c.sound.id === 'string') sounds.add(c.sound.id);
    if (c.hit && typeof c.hit.id === 'string') drums.add(c.hit.id);
  }));
  const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return { sounds: Array.from(sounds).sort(order), drums: Array.from(drums).sort(order) };
}

// ---- one .xay
// What one song gives as an .xay on one machine, as the exporter makes it
// (the export model's own song for the machine).
function xayOf(A, song, machine, files, asIs) {
  const on = asIs ? song : A.ui.exportModel.songFor(song, machine);
  const x = A.formats.exportXay(on, { target: machine });
  const ids = idsOf(on);
  if (!x.ok) return { refused: String(x.error || x.id), soundIds: ids.sounds, drumIds: ids.drums };
  const r = x.built.report;
  const used = A.formats.compactUses(x.built.data);
  const uses = Object.keys(used).filter((k) => used[k] === true).sort();
  const bytes = x.bytes;
  const fk = key(bytes);
  files[fk] = Buffer.from(bytes).toString('base64');
  return {
    path: r.fitted ? 'fitted' : 'plain',
    size: bytes.length,
    version: bytes[3],
    layoutByte: bytes[4],
    dataHead: hex(bytes.subarray(5, 13)),
    uses,
    effects: used.effects || [],
    counts: { positions: r.positions, patterns: r.patterns, tracks: r.tracks, sounds: r.sounds, ornaments: r.ornaments, notes: r.notes, events: r.events, volumeRows: r.volumeRows },
    shared: r.shared,
    bars: r.bars,
    lineStarts: x.lineStarts || 0,
    items: x.items || [],
    soundIds: ids.sounds,
    drumIds: ids.drums,
    file: fk
  };
}

// ---- the songs
// Project-file fixtures the tests keep, as [id, song]: the guard's list (the
// own-sounds saved files, the golden songs as the older layouts read them) and the revoice file.
function projectFixtures() {
  const A = W.app();
  const out = [];
  // The guard's own list of project files (no songs given: its fixtures only), and the kept older layout.
  G.projectFiles([]).concat(W.keptFiles()).forEach(([id, text]) => {
    const r = A.core.readProject(text);
    if (r.ok) out.push(['project ' + id, r.song]);
  });
  return out;
}

function measureSongs() {
  const A = W.app();
  const files = {};
  const songs = {};
  B.songs().concat(projectFixtures()).forEach(([id, song]) => {
    const per = {};
    MACHINES.forEach((m) => { per[m] = xayOf(A, song, m, files); });
    songs[id] = per;
  });
  return { songs, files };
}

// Every guard song with blocks of parts, written as cells, block by block,
// each from the planner input of the first position it plays at.
function cellsSong(A, song, machine, fixture, id) {
  const core = A.core;
  const on = held(core, A.ui.exportModel.songFor(song, machine));
  const out = clone(on);
  const done = new Set();
  const unsaid = {};
  fixture.songs[id][machine].forEach((p) => {
    if (done.has(p.pattern)) return;
    done.add(p.pattern);
    const made = core.planCells.fromParts(on, p.pattern, JSON.parse(p.pace), JSON.parse(p.before));
    made.starts = core.rowStarts(on, p.pattern, JSON.parse(p.pace));
    const res = core.planCells.write(out, p.pattern, made);
    delete out.patterns[p.pattern].parts;
    res.unsaid.forEach((u) => { unsaid[u.why] = (unsaid[u.why] || 0) + 1; });
  });
  return { song: out, unsaid };
}

function measureCells() {
  const A = W.app();
  const fixture = B.read();
  const songs = new Map(B.songs());
  const files = {};
  const out = {};
  Object.keys(fixture.songs).forEach((id) => {
    const per = {};
    MACHINES.forEach((m) => {
      const made = cellsSong(A, songs.get(id), m, fixture, id);
      const e = xayOf(A, made.song, m, files, true);
      e.blocks = new Set(fixture.songs[id][m].map((p) => p.pattern)).size;
      e.cells = countCells(made.song);
      e.errors = A.core.validateSong(made.song).errors.length;
      e.unsaid = made.unsaid;
      per[m] = e;
    });
    out[id] = per;
  });
  return { songs: out, files };
}

// ---- the files
function text(about, m) {
  const lines = ['{"about":' + JSON.stringify(about) + ',"machines":' + JSON.stringify(MACHINES) + ',"songs":{'];
  const ids = Object.keys(m.songs);
  ids.forEach((id, i) => lines.push(JSON.stringify(id) + ':' + JSON.stringify(m.songs[id]) + (i + 1 < ids.length ? ',' : '')));
  lines.push('},"files":{');
  const fk = Object.keys(m.files);
  fk.forEach((k, i) => lines.push(JSON.stringify(k) + ':' + JSON.stringify(m.files[k]) + (i + 1 < fk.length ? ',' : '')));
  lines.push('}}');
  return lines.join('\n') + '\n';
}
function readFile(file) { return fs.existsSync(file) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8')) : null; }
const readSongs = () => readFile(SONGS);
const readCells = () => readFile(CELLS);
// A recorded file's bytes.
const bytesOf = (rec, entry) => new Uint8Array(Buffer.from(rec.files[entry.file], 'base64'));

function record() {
  const began = Date.now();
  fs.mkdirSync(DIR, { recursive: true });
  const a = measureSongs();
  fs.writeFileSync(SONGS, zlib.gzipSync(text('The .xay record of the songs (tests/helpers/xay-record.js). Re-record only for a deliberate change to the .xay writer, in a commit of its own.', a), { level: 9 }));
  const c = measureCells();
  fs.writeFileSync(CELLS, zlib.gzipSync(text('The .xay record of the guard songs written as cells (tests/helpers/xay-record.js). Re-record only for a deliberate change to the .xay writer, in a commit of its own.', c), { level: 9 }));
  console.log('recorded ' + Object.keys(a.songs).length + ' songs and ' + Object.keys(c.songs).length + ' songs of cells, ' + ((Date.now() - began) / 1000).toFixed(1) + ' s');
}

module.exports = { MACHINES, measureSongs, measureCells, xayOf, countCells, idsOf, projectFixtures, readSongs, readCells, bytesOf, SONGS, CELLS, key };

if (require.main === module) {
  if (process.argv[2] === 'record') record();
  else console.log('usage: node tests/helpers/xay-record.js record');
}
