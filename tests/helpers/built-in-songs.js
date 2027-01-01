// SPDX-License-Identifier: GPL-3.0-or-later
// The built-in songs on the one format (FMT-029; src/presets/built-in-songs.js):
// each done entry's definition, in the existing preset shape, built as the
// app builds it (ui.startModel), held as the app holds a song (every sound
// in the one sound form at the song's chip clock, every instrument stored,
// each column's first note naming its sound: tests/helpers/song-held.js),
// and every block of parts written by the planner as labelled tracker cells
// (core.planCells.writtenAt, at the first position the block plays, or the
// song's own pace for a block the order does not play). Used by
// tests/unit/presets/built-in-songs.test.js and by the emulator check's tape
// maker below; the switch-over moves this route into the app's start path.
//
//   node tests/helpers/built-in-songs.js tapes <folder>
//       writes <id>-128k.tap and <id>-pentagon.tap for every done song, as
//       Export writes them, into <folder> (outside the repo's tracked files)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./harness.js');
const W = require('./foundation-guard-wide.js');
const { held } = require('./song-held.js');

const clone = (x) => JSON.parse(JSON.stringify(x));

function app() {
  const A = W.app();
  if (!A.presets.purposeStarters) load('src/presets/purpose-starters.js');
  if (!A.presets.builtInSongs) load('src/presets/built-in-songs.js');
  return A;
}

// The live definition an entry is made from (the existing preset shape).
function definition(e) {
  const P = app().presets;
  const [list, id] = e.from.split(/\.(.*)/s);
  if (list === 'songs') return id === 'demo' ? P.songs.demo : P.songs.examples.find((d) => d.id === id.replace(/^examples\./, ''));
  if (list === 'purposeStarters') return P.purposeStarters.list.find((d) => d.id === id);
  if (list === 'starterTunes') return ['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => P.starterTunes[k] || []).find((d) => d.id === id);
  throw new Error('no definition at ' + e.from);
}

// The live song an entry's definition builds today (a song of parts).
function liveSong(e) {
  const S = app().ui.startModel;
  const list = e.from.split('.')[0];
  if (list === 'songs') return S.buildSong(definition(e));
  if (list === 'purposeStarters') return S.buildPurposeSong(definition(e).id);
  return S.buildStarterTune(definition(e));
}

// The song an entry is made from: a new song's own definition (route 'new':
// entry.song, in the shape of the definition it replaces, built as the app
// builds that kind: an example song's shape, a starter tune's, or a purpose
// starter's, which also sets whether it plays once and its profile as
// ui.startModel.buildPurposeSong does), or the live song its definition
// builds today.
function madeFrom(e) {
  if (e.route !== 'new') return liveSong(e);
  const S = app().ui.startModel;
  const list = e.from.split('.')[0];
  if (list === 'songs') return S.buildSong(clone(e.song));
  const song = S.buildStarterTune(clone(e.song));
  if (list === 'purposeStarters') {
    app().core.setPlaysOnce(song, !e.song.loops);
    song.meta.profile = e.song.profile === 'game' ? 'game-safe' : 'showcase';
  }
  return song;
}

// The entry's song on the one format.
function oneFormat(e) {
  const A = app();
  const core = A.core;
  const s = clone(held(core, clone(madeFrom(e))));
  for (let pi = 0; pi < s.patterns.length; pi++) {
    if (core.blockKind(s, pi) !== 'parts') continue;
    const ctx = core.planCells.contextsOf(s, [pi])[0] || { pace: core.songPace(s), before: null };
    s.patterns[pi] = core.planCells.writtenAt(s, pi, ctx);
  }
  return s;
}

// The done entries (their batch's route chosen).
function done() { return app().presets.builtInSongs.list.filter((e) => e.route); }

// The files Export makes of a song for one machine: { id: bytes }, and the refusals.
function exportsOf(song, machine, ids) {
  const M = app().ui.exportModel;
  const made = M.makeFiles(song, M.cleanChoice({ target: machine, files: ids, own: true }), { untitled: 'Song' });
  const files = {};
  made.files.forEach((f) => { files[f.id] = f.bytes; });
  return { files, errors: made.errors };
}

module.exports = { app, definition, liveSong, madeFrom, oneFormat, done, exportsOf };

if (require.main === module) {
  if (process.argv[2] !== 'tapes' || !process.argv[3]) {
    console.log('usage: node tests/helpers/built-in-songs.js tapes <folder>');
    process.exit(1);
  }
  const dir = path.resolve(process.argv[3]);
  fs.mkdirSync(dir, { recursive: true });
  for (const e of done()) {
    const song = oneFormat(e);
    for (const [machine, name] of [['ZX128', '128k'], ['PENTAGON', 'pentagon']]) {
      const x = exportsOf(song, machine, ['tap']);
      if (!x.files.tap) throw new Error(e.id + ' ' + machine + ': no tape (' + x.errors.map((r) => r.error).join('; ') + ')');
      fs.writeFileSync(path.join(dir, e.id + '-' + name + '.tap'), x.files.tap);
      console.log(e.id + '-' + name + '.tap ' + x.files.tap.length);
    }
  }
}
