// SPDX-License-Identifier: GPL-3.0-or-later
// The frames fixture (FMT-032, J4s part 0): the register frames today's code
// plays for every sound of the library, the part sounds, the instrument chips
// and every kit drum, on the 128K and the Pentagon, recorded once, so that
// the later parts (one sound form, one play path, one sounds list) can be
// checked against what the app played before them, register for register.
//
// How a case is played: a song of one block, one chip, speed 1 (a row is a
// frame), a cell on the first channel naming the sound at a note, and a
// note-off after the note's length; or, for a kit drum, a drum's turn
// (`hit`) at one of its three levels. The block runs on past the note's end
// for TAIL frames so the sound's fade is heard in full. The frames are the
// song's own, as core.sequenceSong plays them: channel A's registers, as
// heard (see `heard`).
//
// The fixture lives in tests/golden/sound-frames/frames.json.gz (packed with gzip; frames as
// plain text, a repeated frame written once with its count). To re-record
// (only for a deliberate change to how sounds play, in a commit of its own
// with the reason in its message):
//
//   node tests/helpers/sound-frames.js record
//
// The note lengths are the ones the test songs and starters hold (the
// notes of every block with parts, in frames at the block's pace, listed in
// LENGTHS). The notes: the middle of the sound's range for every length,
// and its lowest and highest for three lengths (a buzz, a cents vibrato and
// a way that depends on the note change with it).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURE = path.join(ROOT, 'tests', 'golden', 'sound-frames', 'frames.json.gz');

const MACHINES = ['ZX128', 'PENTAGON'];
// Every distinct length in frames of a part note in the test songs and
// starters (51 songs, 8 December 2026 code [M: tools survey, 19 December 2026]).
const LENGTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 33, 34, 35, 36, 37, 38,
  39, 40, 41, 42, 43, 48, 50, 51, 52, 54, 55, 56, 57, 63, 64, 66, 67, 69, 72, 73, 75, 78, 83, 84, 86, 96, 99, 100, 111, 112, 117, 125,
  128, 133, 134, 155, 156, 267];
const EDGE_LENGTHS = [12, 48, 267];
const TAIL = 140;
const KIT_LENGTH = 90;

let App = null;
function app() {
  if (App) return App;
  App = require('./plan-guard.js').app();
  require('./harness.js').load('src/presets/instrument-chips.js');
  return App;
}

const clone = (x) => JSON.parse(JSON.stringify(x));

// Every group of cases: { key, kind: 'tone' | 'instrument' | 'drum', lengths,
// ... }. A group is one sound at one note (or one drum at one level), played
// at each of its lengths; its longest is the one recorded whole.
function groups() {
  const A = app();
  const out = [];
  const lib = A.presets.library.sounds;
  Object.keys(lib).sort().forEach((id) => {
    const e = lib[id];
    const range = e.range || [48, 72];
    const mid = Math.floor((range[0] + range[1]) / 2);
    out.push({ key: 'library ' + id + ' note ' + mid, kind: 'tone', sound: e.sound, note: mid, lengths: LENGTHS });
    range.forEach((note) => out.push({ key: 'library ' + id + ' note ' + note, kind: 'tone', sound: e.sound, note: note, lengths: EDGE_LENGTHS }));
  });
  [['partSounds', A.presets.partSounds], ['earlierPartSounds', A.presets.earlierPartSounds]].forEach(([name, set]) => {
    ['tune', 'chords', 'bass'].forEach((part) => {
      const note = part === 'bass' ? 40 : part === 'chords' ? 55 : 64;
      out.push({ key: name + ' ' + part + ' note ' + note, kind: 'tone', sound: set[part].sound, note: note, lengths: LENGTHS });
    });
  });
  A.presets.instrumentChips.ids.forEach((id) => {
    out.push({ key: 'instrument ' + id + ' note 60', kind: 'instrument', chip: id, note: 60, lengths: LENGTHS });
  });
  Object.keys(A.presets.kits).sort().forEach((k) => {
    A.presets.kits[k].drums.forEach((d) => {
      [1, 2, 3].forEach((level) => out.push({ key: 'kit ' + k + ' drum ' + d.id + ' level ' + level, kind: 'drum', kit: k, drum: d.id, level: level, lengths: [0] }));
    });
  });
  return out;
}

function blank(machine, rows) {
  const A = app();
  const s = A.core.createSong({ rows: rows, target: { machine: machine } });
  s.speed = 1;
  A.core.setPlaysOnce(s, true);
  return s;
}
function songOf(c, machine) {
  const A = app();
  const core = A.core;
  if (c.kind === 'drum') {
    const s = blank(machine, KIT_LENGTH);
    s.partSounds = { drums: core.kitCopy(A.presets.kits[c.kit], s.target.clock) };
    core.positionCells(s.patterns[0])[0][0] = { hit: { id: c.drum, level: c.level } };
    return s;
  }
  // Rows of two frames (a block holds 256 rows at most); an odd length
  // starts with one row of three frames.
  const odd = c.length % 2 === 1;
  const offRow = odd ? (c.length - 1) / 2 : c.length / 2;
  const s = blank(machine, offRow + TAIL / 2 + 1);
  s.speed = 2;
  const cells = core.positionCells(s.patterns[0])[0];
  if (c.kind === 'instrument') {
    s.samples.push(A.presets.instrumentChips.make(c.chip));
    s.palette = { name: '', sounds: [{ id: 's', name: 's', kind: 'instrument', sample: s.samples.length - 1 }] };
    cells[0] = { note: c.note, sound: { id: 's' }, volume: 15 };
  } else {
    s.palette = { name: '', sounds: [{ id: 's', name: 's', kind: 'tone', sound: clone(c.sound) }] };
    cells[0] = { note: c.note, sound: { id: 's' } };
  }
  if (odd) {
    cells[0].effects = [{ type: 'speed', frames: 3 }];
    cells[1] = { effects: [{ type: 'speed', frames: 2 }] };
  }
  cells[offRow] = { note: 'release' };
  return s;
}

// Channel A's registers of one frame as heard: tone, level, mixer bits (1
// tone off, 2 noise off), noise period, buzz period and the shape written
// (255: none). What the chip cannot play is left out, so a later path that
// keeps other values there still matches: at level 0 the mixer bits and the
// tone period (a silent channel), the noise period where the noise is off,
// the buzz period where the level does not use it.
function heard(r) {
  const level = r[8];
  const toneOff = (r[7] & 1) !== 0;
  const noiseOff = (r[7] & 8) !== 0;
  if ((level & 0x1f) === 0) return '0,0,3,0,0,' + r[13];
  const buzz = (level & 0x10) !== 0;
  return [toneOff ? 0 : r[0] | (r[1] << 8), level, (toneOff ? 1 : 0) | (noiseOff ? 2 : 0), noiseOff ? 0 : r[6],
    buzz ? r[11] | (r[12] << 8) : 0, r[13]].join(',');
}

// The frames of one case on one machine: one text per frame.
function play(c, machine) {
  const A = app();
  const song = songOf(c, machine);
  require('./song-held.js').held(A.core, song);
  const v = A.core.validateSong(song);
  if (v.errors.length) throw new Error(c.key + ' ' + c.length + ': ' + v.errors.join('; '));
  return A.core.sequenceSong(song).frames.map((r, i) => {
    if ((r[9] & 0x1f) !== 0 || (r[10] & 0x1f) !== 0) throw new Error(c.key + ' ' + c.length + ': channel B or C sounds at frame ' + i);
    return heard(r);
  });
}
const caseOf = (g, n) => Object.assign({}, g, { length: n });

// Frames as run-length text "frame*count;frame*count", and back.
function pack(frames) {
  const parts = [];
  let last = null;
  let n = 0;
  frames.forEach((x) => {
    if (x === last) { n++; return; }
    if (last !== null) parts.push(last + '*' + n);
    last = x;
    n = 1;
  });
  if (last !== null) parts.push(last + '*' + n);
  return parts.join(';');
}
function unpack(text) {
  const out = [];
  if (text === '') return out;
  text.split(';').forEach((p) => {
    const at = p.lastIndexOf('*');
    const n = +p.slice(at + 1);
    for (let i = 0; i < n; i++) out.push(p.slice(0, at));
  });
  return out;
}

// A group on one machine, as kept: its longest length whole, and for each
// shorter length the frames after the note's end (the frames before it are
// the longest's, which holds for every sound: a note does not know where it
// will end); a length whose early frames differ is kept whole, marked "!".
function keep(g, machine) {
  const longest = Math.max.apply(null, g.lengths);
  const base = play(caseOf(g, longest), machine);
  const out = { base: pack(base), tails: {} };
  g.lengths.forEach((n) => {
    if (n === longest) return;
    const frames = play(caseOf(g, n), machine);
    const same = frames.slice(0, n).every((x, i) => x === base[i]);
    out.tails[n] = same ? pack(frames.slice(n)) : '!' + pack(frames);
  });
  return out;
}
// The frames a kept group holds for length n, one text each.
function expand(kept, n) {
  const t = kept.tails[n];
  if (t === undefined) return unpack(kept.base);
  if (t[0] === '!') return unpack(t.slice(1));
  return unpack(kept.base).slice(0, n).concat(unpack(t));
}

function record() {
  const out = {
    about: 'The frames fixture (tests/helpers/sound-frames.js). Re-record only for a deliberate change to how sounds play, in a commit of its own.',
    machines: MACHINES,
    groups: {}
  };
  const list = groups();
  list.forEach((g) => { out.groups[g.key] = MACHINES.map((m) => keep(g, m)); });
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  const lines = Object.keys(out.groups).map((k) => JSON.stringify(k) + ':' + JSON.stringify(out.groups[k]));
  const text = '{"about":' + JSON.stringify(out.about) + ',"machines":' + JSON.stringify(MACHINES) + ',"groups":{\n' + lines.join(',\n') + '\n}}\n';
  fs.writeFileSync(FIXTURE, zlib.gzipSync(text, { level: 9 }));
  console.log('recorded ' + list.length + ' groups on ' + MACHINES.length + ' machines, ' + text.length + ' bytes');
}
function read() {
  return fs.existsSync(FIXTURE) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(FIXTURE)).toString('utf8')) : null;
}

module.exports = { MACHINES, groups, caseOf, songOf, heard, play, keep, expand, read, record, pack, unpack, FIXTURE };

if (require.main === module) {
  if (process.argv[2] === 'record') record();
  else console.log('usage: node tests/helpers/sound-frames.js record');
}
