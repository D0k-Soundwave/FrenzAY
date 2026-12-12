// SPDX-License-Identifier: GPL-3.0-or-later
// MOD import benchmark (FMT-011): every module in the benchmark folder
// made into a song by File, Import's own route (App.conversion.importMOD),
// and the song's notes scored against the module's own notes
// (App.conversion.modNotes, with the samples' measured pitches), row for
// step. A dev tool: the modules are never committed.
//
//   node scripts/benchmark-mod.js [folder]   (default capture-out/benchmark/mod/files)
//
// Scored per module (each a share, 0 to 1):
//   notes   the melodic notes (Tune, Chords and Bass together) found on the
//           same step at the same note: F of the two shares (recall,
//           precision); "name" the same with the note's name only, as
//           range fitting may move a whole part by octaves;
//   parts   the same F per part, against the module's channels the import
//           gave that part;
//   drums   the drum hits on the same step (kind not judged);
//   tempo   the song's beats a minute against the module's first.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, ROOT } = require('./app-loader.js');

function fOf(want, got, same) {
  const used = new Set();
  let found = 0;
  want.forEach((w) => {
    const i = got.findIndex((g, k) => !used.has(k) && same(w, g));
    if (i >= 0) { used.add(i); found++; }
  });
  const r = want.length ? found / want.length : 1;
  const p = got.length ? found / got.length : 1;
  // Nothing to find and nothing found: not scored (null).
  if (!want.length && !got.length) return { found, want: 0, got: 0, f: null };
  return { found, want: want.length, got: got.length, f: r + p > 0 ? 2 * r * p / (r + p) : 0 };
}

function songNotes(song, part) {
  const out = [];
  let at = 0;
  song.positions.forEach((pi) => {
    const pat = song.patterns[pi];
    (pat.parts[part] || []).forEach((n) => out.push({ step: at + n.row, note: n.note, drum: n.drum }));
    at += pat.rows;
  });
  return out;
}

function main() {
  const dir = path.resolve(process.argv[2] || path.join(ROOT, 'capture-out', 'benchmark', 'mod', 'files'));
  const App = loadApp(['mod']);
  const C = App.conversion;
  const files = fs.readdirSync(dir).filter((f) => /\.mod$/i.test(f)).sort();
  const rows = [];
  files.forEach((file) => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, file)));
    const began = Date.now();
    const r = C.importMOD(bytes, { machine: 'ZX128' });
    const ms = Date.now() - began;
    if (!r.ok) { console.log(file + ': refused, ' + r.id); return; }
    const mod = App.formats.readMOD(bytes);
    const offsets = mod.samples.map((_, i) => { const s = r.report.samples.find((x) => x.n === i + 1); return s ? s.offset : 0; });
    const kinds = {};
    r.report.samples.forEach((s) => { kinds[s.n] = s.kind; });
    const truth = C.modNotes(mod, { offsets });
    const melodic = truth.notes.filter((n) => kinds[n.sample] !== 'drum').map((n) => ({ step: n.tick, note: n.note, channel: n.channel + 1 }));
    const drums = truth.notes.filter((n) => kinds[n.sample] === 'drum').map((n) => ({ step: n.tick }));
    const ours = {};
    ['tune', 'chords', 'bass', 'drums'].forEach((p) => { ours[p] = songNotes(r.song, p); });
    const all = ours.tune.concat(ours.chords, ours.bass);
    const exact = fOf(melodic, all, (w, g) => w.step === g.step && w.note === g.note);
    const named = fOf(melodic, all, (w, g) => w.step === g.step && (w.note - g.note) % 12 === 0);
    const parts = {};
    ['tune', 'chords', 'bass'].forEach((p) => {
      const chans = r.report.parts[p] || [];
      // A part no channel was given (the Chords holding only notes kept from
      // the Tune or the Bass) is not scored by channel.
      parts[p] = !chans.length ? { f: null } : fOf(melodic.filter((n) => chans.indexOf(n.channel) >= 0), ours[p], (w, g) => w.step === g.step && (w.note - g.note) % 12 === 0);
    });
    const hits = fOf(drums, ours.drums.filter((h, i, a) => a.findIndex((x) => x.step === h.step) === i), (w, g) => w.step === g.step);
    // De-duplicated truth hits: two drum channels on one step are one hit
    // the Drums part can hold.
    const modBpm = Math.round(60e6 / truth.tempos[0].usPerBeat);
    const songBpm = Math.round(App.core.frameRate('ZX128') * 60 / (r.song.speed * 4));
    const row = { file, ms, rows: truth.rows, notes: melodic.length, exact: exact.f, name: named.f, tune: parts.tune.f, chords: parts.chords.f, bass: parts.bass.f, drums: hits.f, hits: drums.length, modBpm, songBpm, parts: r.report.parts, samples: r.report.samples, report: r.report.notes };
    rows.push(row);
    const pct = (x) => (x === null ? '  - ' : x.toFixed(2));
    console.log(file.padEnd(22) + ' notes ' + pct(exact.f) + ' (name ' + pct(named.f) + ', ' + melodic.length + ')  tune ' + pct(parts.tune.f) + '  chords ' + pct(parts.chords.f) + '  bass ' + pct(parts.bass.f) +
      '  drums ' + pct(hits.f) + ' (' + drums.length + ')  bpm ' + songBpm + '/' + modBpm + '  ' + (ms / 1000).toFixed(1) + ' s');
    console.log('  parts ' + JSON.stringify(r.report.parts) + '; samples ' + r.report.samples.filter((s) => s.kind !== 'unused').map((s) => s.n + ':' + s.kind + (s.drum ? '(' + s.drum + ')' : '') + ' ' + Math.round(s.closeness)).join(', '));
    console.log('  report ' + r.report.notes.map((n) => n.id + (n.values.effect ? ' ' + n.values.effect : '') + (n.values.n !== undefined ? ' ' + n.values.n : '')).join('; '));
  });
  if (rows.length) {
    const mean = (k) => { const v = rows.map((r) => r[k]).filter((x) => x !== null); return v.length ? (v.reduce((t, x) => t + x, 0) / v.length).toFixed(2) : '-'; };
    console.log('MEAN over ' + rows.length + ': notes ' + mean('exact') + ' (name ' + mean('name') + ')  tune ' + mean('tune') + '  chords ' + mean('chords') + '  bass ' + mean('bass') + '  drums ' + mean('drums'));
    const out = path.join(ROOT, 'capture-out', 'benchmark', 'results', 'mod.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(rows, null, 2));
  }
}

main();
