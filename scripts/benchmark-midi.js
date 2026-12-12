// SPDX-License-Identifier: GPL-3.0-or-later
// MIDI import benchmark (FMT-010): every MIDI file given made into a song
// by File, Import's own route (App.conversion.importMIDI), and the song's
// melodic notes scored against the file's own notes, step for step. A dev
// tool: the files are never committed.
//
//   node scripts/benchmark-midi.js file.mid [more.mid ...]
//
// Scored per file (each a share, 0 to 1):
//   notes   the melodic notes (every channel but 10) found in the Tune,
//           Chords or Bass on the same step (a sixteenth, the import's) at
//           the same note: F of the two shares (recall, precision); "name"
//           the same with the note's name only, as range fitting may move a
//           whole part by octaves;
//   parts   the same F (by name) per part, against the channels the import
//           gave that part.
// Also printed: the import's `together` (left out) and `together-kept`.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, ROOT } = require('./app-loader.js');

// F of found notes, matched one to one, notes indexed by step.
function fOf(want, got, same) {
  const byStep = new Map();
  got.forEach((g, k) => { if (!byStep.has(g.step)) byStep.set(g.step, []); byStep.get(g.step).push(k); });
  const used = new Set();
  let found = 0;
  want.forEach((w) => {
    const k = (byStep.get(w.step) || []).find((i) => !used.has(i) && same(w, got[i]));
    if (k !== undefined) { used.add(k); found++; }
  });
  if (!want.length && !got.length) return { found, f: null };
  const r = want.length ? found / want.length : 1;
  const p = got.length ? found / got.length : 1;
  return { found, f: r + p > 0 ? 2 * r * p / (r + p) : 0 };
}

function songNotes(song, part) {
  const out = [];
  let at = 0;
  song.positions.forEach((pi) => {
    const pat = song.patterns[pi];
    (pat.parts[part] || []).forEach((n) => out.push({ step: at + n.row, note: n.note }));
    at += pat.rows;
  });
  return out;
}

function main() {
  const files = process.argv.slice(2);
  const App = loadApp(['midi']);
  const rows = [];
  files.forEach((file) => {
    const bytes = new Uint8Array(fs.readFileSync(file));
    const began = Date.now();
    const r = App.conversion.importMIDI(bytes, { machine: 'ZX128' });
    const ms = Date.now() - began;
    const name = path.basename(path.dirname(file)) + '/' + path.basename(file);
    if (!r.ok) { console.log(name + ': refused, ' + r.id); return; }
    const read = App.formats.readMIDI(bytes);
    const tick = read.ppq / 4;
    const melodic = read.notes.filter((n) => n.channel !== 9).map((n) => {
      let note = n.note;
      while (note < 21) note += 12;
      while (note > 119) note -= 12;
      return { step: Math.round(n.tick / tick), note, channel: n.channel + 1 };
    });
    const ours = {};
    ['tune', 'chords', 'bass'].forEach((p) => { ours[p] = songNotes(r.song, p); });
    const all = ours.tune.concat(ours.chords, ours.bass);
    const exact = fOf(melodic, all, (w, g) => w.note === g.note);
    const named = fOf(melodic, all, (w, g) => (w.note - g.note) % 12 === 0);
    const parts = {};
    ['tune', 'chords', 'bass'].forEach((p) => {
      const chans = r.report.parts[p] || [];
      parts[p] = fOf(melodic.filter((n) => chans.indexOf(n.channel) >= 0), ours[p], (w, g) => (w.note - g.note) % 12 === 0);
    });
    const said = (id) => { const n = r.report.notes.find((x) => x.id === id); return n ? n.values.n : 0; };
    const row = { file: name, ms, notes: melodic.length, exact: exact.f, name: named.f, tune: parts.tune.f, chords: parts.chords.f, bass: parts.bass.f, dropped: said('together'), kept: said('together-kept'), parts: r.report.parts };
    rows.push(row);
    const pct = (x) => (x === null ? '  - ' : x.toFixed(2));
    console.log(name.padEnd(28) + ' notes ' + pct(exact.f) + ' (name ' + pct(named.f) + ', ' + melodic.length + ')  tune ' + pct(parts.tune.f) + '  chords ' + pct(parts.chords.f) +
      '  bass ' + pct(parts.bass.f) + '  together dropped ' + row.dropped + ' kept ' + row.kept + '  ' + (ms / 1000).toFixed(1) + ' s');
  });
  if (rows.length) {
    const mean = (k) => { const v = rows.map((x) => x[k]).filter((x) => x !== null); return v.length ? (v.reduce((t, x) => t + x, 0) / v.length).toFixed(2) : '-'; };
    const sum = (k) => rows.reduce((t, x) => t + x[k], 0);
    console.log('MEAN over ' + rows.length + ': notes ' + mean('exact') + ' (name ' + mean('name') + ')  tune ' + mean('tune') + '  chords ' + mean('chords') + '  bass ' + mean('bass') +
      '  together dropped ' + sum('dropped') + ' kept ' + sum('kept'));
    const out = path.join(ROOT, 'capture-out', 'benchmark', 'results', 'midi.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(rows, null, 2));
  }
}

main();
