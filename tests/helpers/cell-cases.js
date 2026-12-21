// SPDX-License-Identifier: GPL-3.0-or-later
// The cell cases (FMT-029, J4b part 2): what a block of parts plays that
// a block of cells has to play too, now that no converter writes one from
// the other. Each case is two songs: the block of parts, as Simple writes it
// (the planner plays it), and the block of cells written by hand as the
// cell writer will write them. The tests (tests/unit/core/cell-gaps.test.js)
// hold the cells to the parts block live, and to the parts block's frames kept
// in tests/golden/cell-cases/frames.json.gz, so the case still checks after the
// parts path goes. Every register of every frame is kept, a silent channel's
// two mixer bits and tone period aside (a block of parts writes the bits off at
// level 0, a block of cells leaves them on; the chip never plays them: nothing audible).
//
// To re-record the fixture (only when a case is added, or for a deliberate
// change to how a block of parts plays, in a commit of its own with the reason
// in its message):
//
//   node tests/helpers/cell-cases.js record
//
// A case is { key, rows, speed, songs: (machine) -> { parts, cells, sounding } }:
// `sounding` is the channels whose sound the case is about.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURE = path.join(ROOT, 'tests', 'golden', 'cell-cases', 'frames.json.gz');
const MACHINES = ['ZX128', 'PENTAGON'];
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };
const clone = (x) => JSON.parse(JSON.stringify(x));

let App = null;
function app() {
  if (!App) App = require('./plan-guard.js').app();
  return App;
}

// The sounds of the cases, each as a part keeps it.
const LITE = { volume: 'CB|A', fade: 1 };
const SOUNDS = {
  plain: { volume: 'FEDCBA98|7', fade: 2 },
  hissy: { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } },
  layer: { volume: 'EDCBA987|6', fade: 2, slide: { cents: 6, frames: 10000 } },
  glide: { volume: 'EDC|B', fade: 2, glide: 4 },
  freeRatio: { volume: 'F', buzz: { shape: 10, ratio: 2.37, free: true, tone: true }, lite: LITE },
  buzzHiss: { volume: 'F', noise: { period: 7, frames: [0, 1, 2] }, buzz: { shape: 10, ratio: 2, free: true, tone: true }, lite: LITE },
  oneShot: { volume: 'F', buzz: { shape: 9, seconds: 0.3, restarts: [{ at: 6 }] }, lite: LITE },
  atNote: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'DC|B', fade: 2, vibrato: { cents: 10, hz: 5, from: 2 } } },
  outrunLead: { volume: 'F', buzz: { shape: 8, tone: true, ratio: 2 }, glide: 4, vibrato: { cents: 20, hz: 6, from: 20 }, lite: { volume: 'FEDD|D', fade: 2, glide: 4, vibrato: { cents: 20, hz: 6, from: 20 } } },
  drumBed: { volume: 'DDDD|C', fade: 3 }
};

// A song of `blocks` blocks of `rows` steps at `speed`, played once, its
// palette holding every sound above and a drum of its own; `positions` the
// order the blocks play in.
function blank(machine, rows, speed, blocks, positions) {
  const A = app();
  const s = A.core.createSong({ rows, target: { machine } });
  s.speed = speed;
  A.core.setPlaysOnce(s, true);
  s.palette = { name: '', sounds: Object.keys(SOUNDS).map((id) => ({ id, name: id, kind: 'tone', sound: clone(SOUNDS[id]) }))
    .concat([{ id: 'thud', name: 'thud', kind: 'drum', drum: A.core.soundForm.storedDrumAt({ role: 'kick', frames: [{ hz: 90, noise: 2, level: 15 }, { hz: 80, noise: null, level: 13 }, { hz: 70, noise: null, level: 11 }, { hz: null, noise: 4, level: 9 }] }, s.target.clock) }]) };
  for (let i = 1; i < blocks; i++) s.patterns.push(clone(s.patterns[0]));
  s.positions = positions.slice();
  return s;
}
// Held as the app holds a song (FMT-032, FMT-033).
const held = (s) => {
  require('./song-held.js').held(app().core, s);
  return s;
};

// Every register of a frame, one text; a silent channel's two mixer bits and
// tone period aside (nothing audible).
function asHeard(r) {
  const x = Array.from(r);
  for (let c = 0; c < 3; c++) {
    if ((x[8 + c] & 0x1f) !== 0) continue;
    x[7] &= ~(9 << c);
    x[2 * c] = 0;
    x[2 * c + 1] = 0;
  }
  return x.join(',');
}
// Both songs of a case, played.
function play(song) {
  const A = app();
  const v = A.core.validateSong(held(song));
  if (v.errors.length) throw new Error('the song check refuses it: ' + v.errors.join('; '));
  return A.core.sequenceSong(held(song)).frames;
}
const textOf = (frames) => frames.map(asHeard);

// Frames as run-length text "frame*count;frame*count", and back (the frames fixture's form).
const frames = require('./sound-frames.js');
const pack = frames.pack;
const unpack = frames.unpack;

// ---------------------------------------------------------------------------
// The channel a part's note is heard on: where the planner put it, at the
// frame it starts (plan.sources), so the cells write it there.
function channelsOf(partsSong, patternIndex, startRow, keys) {
  const A = app();
  const pace = A.core.songPace(partsSong);
  const plan = A.allocator.plan(A.core.blockPlan(partsSong, patternIndex, pace));
  const f = A.core.rowStarts(partsSong, patternIndex, pace)[startRow];
  const out = {};
  keys.forEach((k) => { out[k] = plan.sources[f].indexOf(k); });
  return { plan, channels: out };
}

// ---------------------------------------------------------------------------
// The cases.
const cases = [];
const add = (c) => cases.push(c);

// A part sound of the song's own, by its part: the cells name it by its id.
function ownSounds(s, own, cellsToo) {
  s.partSounds = clone(own);
  if (cellsToo) Object.keys(own).forEach((k) => s.palette.sounds.push({ id: own[k].id, name: own[k].name, kind: 'tone', sound: clone(own[k].sound) }));
}

// 1. The volume table: a song's own table scales a note's level, in a block of
// parts as in a block of cells (core.channelLevel).
function volumeTable() {
  const levels = [];
  for (let v = 0; v < 16; v++) {
    levels.push([]);
    for (let l = 0; l < 16; l++) levels[v].push(v === 0 || l === 0 ? 0 : Math.max(1, Math.min(15, Math.round(v * l / 15 * 0.8) + (l > 8 ? 1 : 0))));
  }
  return { name: 'case table', levels };
}
add({
  key: 'volume table',
  songs(machine) {
    const make = (s) => { s.volumeTable = volumeTable(); return s; };
    const p = make(blank(machine, 16, 3, 1, [0]));
    p.patterns[0].parts = { tune: [{ row: 2, length: 6, note: 62, sound: 'plain', loudness: 9 }] };
    const c = make(blank(machine, 16, 3, 1, [0]));
    app().core.positionCells(c.patterns[0])[0][2] = { note: 62, sound: { id: 'plain' }, volume: 9 };
    app().core.positionCells(c.patterns[0])[0][8] = { note: 'release' };
    return { parts: p, cells: c, sounding: [0] };
  }
});

// 2. A buzz's period with noise: a sound with its own hiss under its buzz, and a
// buzz held while another part's drum hisses on another channel.
add({
  key: 'buzz period with the sound\'s own noise',
  songs(machine) {
    const p = blank(machine, 16, 3, 1, [0]);
    p.patterns[0].parts = { tune: [{ row: 2, length: 6, note: 57, sound: 'buzzHiss' }] };
    const c = blank(machine, 16, 3, 1, [0]);
    app().core.positionCells(c.patterns[0])[0][2] = { note: 57, sound: { id: 'buzzHiss' } };
    app().core.positionCells(c.patterns[0])[0][8] = { note: 'release' };
    return { parts: p, cells: c, sounding: [0] };
  }
});
add({
  key: 'buzz period with a drum\'s noise on another channel',
  songs(machine) {
    const parts = { tune: [{ row: 2, length: 8, note: 57, sound: 'freeRatio' }], drums: [{ row: 4, drum: 'snare' }, { row: 7, drum: 'hat' }] };
    const p = blank(machine, 16, 3, 1, [0]);
    p.patterns[0].parts = clone(parts);
    const { channels } = channelsOf(p, 0, 2, ['tune:0']);
    const d = channelsOf(p, 0, 4, ['drums:0']).channels['drums:0'];
    const e = channelsOf(p, 0, 7, ['drums:1']).channels['drums:1'];
    const c = blank(machine, 16, 3, 1, [0]);
    const cells = app().core.positionCells(c.patterns[0]);
    cells[channels['tune:0']][2] = { note: 57, sound: { id: 'freeRatio' } };
    cells[channels['tune:0']][10] = { note: 'release' };
    cells[d][4] = { note: 'off', hit: { id: 'snare' } };
    cells[e][7] = { note: 'off', hit: { id: 'hat' } };
    return { parts: p, cells: c, sounding: [channels['tune:0'], d, e] };
  }
});

// 3. Thicken: a second layer, a few cents low and a level softer, on a free channel.
add({
  key: 'thicken on a note',
  songs(machine) {
    const own = { tune: { id: 'mine', name: 'mine', sound: SOUNDS.plain, thicken: true } };
    const p = blank(machine, 16, 3, 1, [0]);
    ownSounds(p, own, false);
    p.patterns[0].parts = { tune: [{ row: 2, length: 6, note: 62 }] };
    const at = channelsOf(p, 0, 2, ['tune:0', 'thicken:tune:0']).channels;
    const c = blank(machine, 16, 3, 1, [0]);
    ownSounds(c, own, true);
    const cells = app().core.positionCells(c.patterns[0]);
    cells[at['tune:0']][2] = { note: 62, sound: { id: 'mine' } };
    cells[at['tune:0']][8] = { note: 'release' };
    cells[at['thicken:tune:0']][2] = { note: 62, sound: { id: 'layer' } };
    cells[at['thicken:tune:0']][8] = { note: 'release' };
    return { parts: p, cells: c, sounding: [at['tune:0'], at['thicken:tune:0']] };
  }
});

// 4. A glide into a note: the note's sound glides from the note before.
add({
  key: 'glide into a note',
  songs(machine) {
    const parts = { tune: [{ row: 1, length: 3, note: 60, sound: 'glide' }, { row: 5, length: 2, note: 67, sound: 'glide', loudness: 9 }] };
    const p = blank(machine, 16, 3, 1, [0]);
    p.patterns[0].parts = clone(parts);
    const c = blank(machine, 16, 3, 1, [0]);
    const cells = app().core.positionCells(c.patterns[0]);
    cells[0][1] = { note: 60, sound: { id: 'glide' } };
    cells[0][4] = { note: 'release' };
    cells[0][5] = { note: 67, sound: { id: 'glide' }, volume: 9 };
    cells[0][7] = { note: 'release' };
    return { parts: p, cells: c, sounding: [0] };
  }
});

// 4b. The Outrun lead, the one library sound whose glide the planner plays: a glide
// from the note before, a buzz at the note's period and a vibrato.
add({
  key: 'glide of the Outrun lead',
  songs(machine) {
    const list = [[1, 6, 60], [8, 6, 67]];
    const p = blank(machine, 16, 3, 1, [0]);
    p.patterns[0].parts = { tune: list.map(([row, length, note]) => ({ row, length, note, sound: 'outrunLead' })) };
    const c = blank(machine, 16, 3, 1, [0]);
    const cells = app().core.positionCells(c.patterns[0]);
    list.forEach(([row, length, note]) => { cells[0][row] = { note, sound: { id: 'outrunLead' } }; cells[0][row + length] = { note: 'release' }; });
    return { parts: p, cells: c, sounding: [0] };
  }
});

// 5. Lite: a note whose buzz is out of tune plays its Lite version (the sound's tone-only
// form), and a Lite version named.
function outOfTuneNote(machine) {
  const A = app();
  for (let note = 48; note < 96; note++) {
    const s = blank(machine, 16, 3, 1, [0]);
    s.patterns[0].parts = { tune: [{ row: 2, length: 6, note, sound: 'atNote' }] };
    held(s);
    if (A.allocator.plan(A.core.blockPlan(s, 0, A.core.songPace(s))).report.decisions.some((d) => d.what === 'out-of-tune')) return note;
  }
  throw new Error('no note out of tune');
}
for (const named of [false, true]) {
  add({
    key: named ? 'lite named' : 'lite where the buzz is out of tune',
    songs(machine) {
      const note = outOfTuneNote(machine);
      const p = blank(machine, 16, 3, 1, [0]);
      p.patterns[0].parts = { tune: [{ row: 2, length: 6, note, sound: 'atNote' }] };
      const c = blank(machine, 16, 3, 1, [0]);
      app().core.positionCells(c.patterns[0])[0][2] = { note, sound: named ? { id: 'atNote', lite: true } : { id: 'atNote' } };
      app().core.positionCells(c.patterns[0])[0][8] = { note: 'release' };
      return { parts: p, cells: c, sounding: [0] };
    }
  });
}

// 6. The envelope state: the buzz's shape in force and written, across notes of
// different sounds (a buzz, no buzz, a one-shot buzz struck again, the buzz back).
add({
  key: 'envelope state across notes',
  songs(machine) {
    const list = [[1, 3, 57, 'freeRatio'], [5, 2, 64, 'plain'], [8, 4, 60, 'oneShot'], [13, 2, 52, 'freeRatio']];
    const p = blank(machine, 16, 3, 1, [0]);
    p.patterns[0].parts = { tune: list.map(([row, length, note, sound]) => ({ row, length, note, sound })) };
    const c = blank(machine, 16, 3, 1, [0]);
    const cells = app().core.positionCells(c.patterns[0]);
    list.forEach(([row, length, note, sound]) => { cells[0][row] = { note, sound: { id: sound } }; cells[0][row + length] = { note: 'release' }; });
    return { parts: p, cells: c, sounding: [0] };
  }
});

// 7. A block that follows a different block at different positions: the 18
// blocks of the shipped songs (measured 21 December 2026 with the review
// script measure-positions.js: 14 songs; a block played at two or more
// positions whose previous block is not always the same, the loop's end counting
// as the block before position 0). Each case plays the song's own order of
// blocks (at 16 rows a block and the song's speed), every block holding a tune of
// sounds with a glide, a bass, a drum and a tempo change near its end, written differently in
// each block, so what a block's start takes from the block before it (the pace the block
// before ended at) is heard at every position the block plays. The case's name gives the
// song, the block and the positions it plays at.
const POSITIONS = [
  ['ode-to-joy', 1, [0, 1, 2, 1], 6],
  ['irish-washerwoman', 0, [0, 0, 1, 1], 12],
  ['irish-washerwoman', 1, [0, 0, 1, 1], 12],
  ['toccata', 1, [0, 1, 1, 2, 1, 3], 6],
  ['infernal-galop', 0, [0, 0, 1, 1, 0, 0], 4],
  ['infernal-galop', 1, [0, 0, 1, 1, 0, 0], 4],
  ['envelope-dance', 1, [0, 1, 1, 2, 1, 2, 3], 6],
  ['neon-drive', 1, [0, 1, 2, 2, 1, 2, 3], 6],
  ['neon-drive', 2, [0, 1, 2, 2, 1, 2, 3], 6],
  ['cold-city', 1, [0, 1, 1, 2, 1, 2, 3], 6],
  ['deep-space', 1, [0, 1, 2, 1, 3], 8],
  ['red-alert', 1, [0, 1, 1, 2, 1, 3], 5],
  ['press-start', 0, [0, 0, 1], 5],
  ['level-1', 0, [0, 0, 1, 1, 0], 5],
  ['level-1', 1, [0, 0, 1, 1, 0], 5],
  ['boss-fight', 1, [0, 1, 1, 2, 1], 4],
  ['starter metal', 1, [0, 1, 2, 3, 4, 1, 2, 5], 4],
  ['starter drumAndBass', 1, [0, 1, 2, 1, 3], 4]
];
// A block's notes, written differently in each block (b) of each song (k).
const blockNotes = (k, b) => {
  const o = (k % 5) + 2 * b;
  return {
    tune: [{ row: 0, length: 3, note: 60 + o, sound: 'glide' }, { row: 4, length: 3, note: 64 + o, sound: 'plain', loudness: 12 }, { row: 8, length: 8, note: 67 - o % 4, sound: 'glide' }],
    bass: [{ row: 0, length: 7, note: 40 + b + (k % 3), sound: 'drumBed' }, { row: 9, length: 6, note: 43 + b, sound: 'drumBed' }],
    drums: [{ row: 13, drum: b % 2 ? 'snare' : 'kick' }]
  };
};
POSITIONS.forEach(([song, block, positions, speed], k) => {
  add({
    key: 'block ' + block + ' of ' + song + ' at positions ' + positions.map((p, i) => (p === block ? i : -1)).filter((i) => i >= 0).join(', '),
    songs(machine) {
      const blocks = Math.max.apply(null, positions) + 1;
      const p = blank(machine, 16, speed, blocks, positions);
      const c = blank(machine, 16, speed, blocks, positions);
      const sounding = new Set();
      for (let b = 0; b < blocks; b++) {
        const n = blockNotes(k, b);
        p.patterns[b].parts = clone(n);
        // A tempo cell near the block's end (a speed on a step) makes the steps after it last
        // that many frames, into the block after it, so each block starts at the pace the block
        // before it ended at. Both songs hold it: it is the song's, not a part's.
        [p, c].forEach((s) => { app().core.positionCells(s.patterns[b])[0][10] = { effects: [{ type: 'speed', frames: speed + 1 + b }] }; });
        const keys = n.tune.map((x, i) => 'tune:' + i).concat(n.bass.map((x, i) => 'bass:' + i)).concat(n.drums.map((x, i) => 'drums:' + i));
        const rows = n.tune.map((x) => x.row).concat(n.bass.map((x) => x.row)).concat(n.drums.map((x) => x.row));
        const cells = app().core.positionCells(c.patterns[b]);
        keys.forEach((key, i) => {
          const ch = channelsOf(p, b, rows[i], [key]).channels[key];
          if (ch < 0) throw new Error(key + ' is not heard at row ' + rows[i] + ' of block ' + b);
          sounding.add(ch);
          const part = key.split(':')[0];
          const note = n[part][+key.split(':')[1]];
          if (part === 'drums') { cells[ch][note.row] = { note: 'off', hit: { id: note.drum } }; return; }
          // A column's volume carries on to the next note, so each note writes its own.
          cells[ch][note.row] = { note: note.note, sound: { id: note.sound }, volume: note.loudness === undefined ? 15 : note.loudness };
          if (note.row + note.length < 16) cells[ch][note.row + note.length] = { note: 'release' };
        });
      }
      return { parts: p, cells: c, sounding: Array.from(sounding) };
    }
  });
});

module.exports = { MACHINES, NAME, cases, add, blank, held, play, textOf, asHeard, channelsOf, pack, unpack, ownSounds, SOUNDS, app, clone, FIXTURE };

// ---------------------------------------------------------------------------
// The fixture: each case's block of parts, as the planner plays it.
function keyOf(c, machine) { return c.key + ' | ' + NAME[machine]; }
function record() {
  const out = {};
  for (const c of cases) for (const m of MACHINES) out[keyOf(c, m)] = pack(textOf(play(c.songs(m).parts)));
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  const lines = Object.keys(out).map((k) => JSON.stringify(k) + ':' + JSON.stringify(out[k]));
  const text = '{"about":"The cell cases fixture (tests/helpers/cell-cases.js): each case\'s block of parts as the planner plays it. Re-record only when a case is added or for a deliberate change, in a commit of its own.","frames":{\n' + lines.join(',\n') + '\n}}\n';
  fs.writeFileSync(FIXTURE, zlib.gzipSync(text, { level: 9 }));
  console.log('recorded ' + Object.keys(out).length + ' cases, ' + text.length + ' bytes');
}
function read() {
  return fs.existsSync(FIXTURE) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(FIXTURE)).toString('utf8')).frames : null;
}
module.exports.keyOf = keyOf;
module.exports.read = read;

if (require.main === module && process.argv[2] === 'record') record();
