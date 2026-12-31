// SPDX-License-Identifier: GPL-3.0-or-later
// The foundation guard's measurements (ENG-016, EXP-008; D0k, 12 December
// 2026: a ZX Spectrum 128K or Pentagon song never grows by a byte or slows
// by a T-state because the structure for later machines goes in). For every
// shipped song (the demo, the examples, the starter tunes) on the 128K and
// the Pentagon it measures what the app makes of it today, and the guard
// tests (tests/golden/foundation-guard.test.js and
// foundation-guard-full.test.js) compare that with the baseline kept in
// tests/golden/foundation/baseline.json.
//
// To re-record the baseline (only for a deliberate change, in a commit of
// its own that says why):
//
//   node tests/helpers/foundation-guard.js record
//
// It is never run by the test runner (tests/helpers is skipped).
//
// What is measured, per song and machine:
//   The files are each file the export dialog writes, as its length and a
//   hash of its bytes; the builds are the ones behind the .tap and the
//   .asm: the form chosen, the player size, the working memory, the song
//   data size, the block size and the slowest frame in T-states as the game
//   build counts it.
//   quick    the stream of chip register frames the engine plays (a hash of
//            every register of every frame of every chip, the loop frame
//            and the outro); the project file, PT3 where it is offered
//            (else the reason it is not), .psg, .ym, .vgm, .musicxml.
//   exports  the .xay, and in each song form (smallest, compact, stream)
//            the .tap, .tzx, .asm and bare binaries, and the builds; and the
//            mixed form's listening .tap and .tzx (EXP-017, test-only: made
//            by formats.exportTap with form 'mixed', as the dialog would
//            make a .tap) and its build.
//   full     the rendered WAV (once through, 16 bits, as the dialog makes
//            it by default); and each form's game build (compact, stream)
//            run on the Z80: the slowest and the typical (middle) frame in
//            T-states and a hash of the register frames the player writes.
//   projects every shipped song saved as a project file and opened again,
//            and the older layouts' saved files the tests already keep,
//            each played on both machines: a hash of its register frames.
// The quick test (tests/golden/foundation-guard.test.js) checks quick and
// projects for every song, and exports for the QUICK_SONGS; the full test
// (foundation-guard-full.test.js) checks exports for the other songs, and
// full for every song. The split is by time (measured 12 December 2026):
// every Spectrum export, the stream form's too, fits the song to the
// compact form first (about 0.6 s a song and machine), and the WAV takes
// about 0.6 s; the whole guard takes about 90 s.
//
// The project file holds the app's name and version as text (savedWith,
// meta.createdWith); that one span is read as "{app} {version}" before the
// hash, so renaming the app or stamping a release does not move the guard.
// Every other byte of every file is hashed as written.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const BASELINE = path.join(ROOT, 'tests', 'golden', 'foundation', 'baseline.json');
const MACHINES = ['ZX128', 'PENTAGON'];
const Z80_MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
// The files made once a machine (the song form does not change them), the
// song forms, and the files of a form.
const ONCE = { quick: ['project', 'pt3', 'psg', 'ym', 'vgm', 'musicxml'], exports: ['xay'] };
const FORMS = ['smallest', 'compact', 'stream'];
const BY_FORM = ['tap', 'tzx', 'asm'];
// The songs whose Spectrum exports the quick test checks: the demo (the
// song every new user hears first), a starter tune in layout 6 (seventh
// chords) and one in layout 8 (marked notes, the buzz bass).
const QUICK_SONGS = ['demo', 'starter blues', 'starter drumAndBass'];

let App = null;
let z80 = null;
function app() {
  if (App) return App;
  const { load } = require('./harness.js');
  ['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
    'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
    'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
  const { loadApp } = require('../../scripts/app-loader.js');
  App = loadApp(['formats', 'export', 'optimise', 'fixes', 'musicxml']);
  load('src/formats/mixed.js');
  z80 = require('./z80-harness.js');
  return App;
}

// The shipped songs, as the PT3 test lists them (tests/unit/presets/pt3-shipped.test.js):
// [[id, song]].
function shippedSongs() {
  const A = app();
  const S = A.ui.startModel;
  const T = A.presets.starterTunes;
  return [['demo', S.buildSong(A.presets.songs.demo)]]
    .concat(A.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
    .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => ['starter ' + d.id, S.buildStarterTune(d)])));
}

const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const fileOf = (bytes) => ({ length: bytes.length, sha: sha(bytes) });

// The register frames of every chip, the loop frame and the outro, as one hash.
function framesOf(heard) {
  const h = crypto.createHash('sha256');
  const add = (chips) => chips.forEach((frames, c) => {
    h.update('chip ' + c + ' ' + frames.length + '\n');
    frames.forEach((r) => h.update(Uint8Array.from(r)));
  });
  h.update('loop ' + heard.loopFrame + '\n');
  add(heard.chips);
  const outro = heard.outro && heard.outro.chips ? heard.outro.chips : [];
  h.update('outro\n');
  add(outro);
  return { count: heard.frames.length, loop: heard.loopFrame, outro: outro.length ? outro[0].length : 0, sha: h.digest('hex') };
}

// The project file with the app's name and version read as placeholders.
function neutralProject(bytes) {
  const A = app();
  const mark = A.identity.name + ' ' + A.version;
  return Buffer.from(Buffer.from(bytes).toString('utf8').split(mark).join('{app} {version}'), 'utf8');
}

// The files of one makeFiles call, keyed by kind and the end of the name
// after the song's own (.asm, .bin, -song.bin ...); refusals by their reason.
function filesOf(song, machine, ids, form, prefix, out) {
  const A = app();
  const model = A.ui.exportModel;
  const choice = model.cleanChoice({ target: machine, files: ids, own: true });
  const made = model.makeFiles(song, choice, { untitled: 'Song' });
  const base = A.core.projectFileName(song, 'Song').replace(/\.[^.]*$/, '');
  for (const f of made.files) {
    // The project file's ending is the identity file's: kept out of the baseline.
    const end = f.id === 'project' ? 'file' : f.name.startsWith(base) ? f.name.slice(base.length) : f.name;
    const bytes = f.id === 'project' ? neutralProject(f.bytes) : Buffer.from(f.bytes);
    out[prefix + f.id + ' ' + end] = fileOf(bytes);
  }
  for (const e of made.errors) out[prefix + e.id + ' refused'] = { refused: String(e.error) };
  // Files the song is not offered (PT3 for a song not written for it).
  for (const id of ids) {
    const off = model.offFor(id, song, machine);
    if (off) out[prefix + id + ' not offered'] = { refused: off };
  }
  return out;
}

// The builds behind the .tap and the .asm, for one form.
function tapBuild(cut, machine, form) {
  const F = app().formats;
  const o = form === 'smallest' ? {} : { form };
  const sp = F.buildSpectrum(cut, Object.assign({ target: machine }, o));
  return sp.ok
    ? { form: sp.form, player: sp.playerBuild.size, work: sp.playerBuild.workSize, block: sp.bytes, memoryCompact: sp.memory.compact, memoryStream: sp.memory.stream }
    : { refused: sp.id || sp.error };
}
function gameBuild(cut, machine, form) {
  const F = app().formats;
  const o = form === 'smallest' ? {} : { form };
  const g = F.buildGame(cut, Object.assign({ target: machine, address: F.GAME ? F.GAME.DEFAULT_ADDRESS : 32768 }, o));
  const game = g.ok
    ? { form: g.form, player: g.playerBuild.size, work: g.workSize, data: g.data.length, block: g.bin.length, slowestT: g.slowestT, contendedT: g.contendedT }
    : { refused: g.id || g.error };
  return { game, built: g.ok ? g : null };
}

// The mixed form's listening tape (EXP-017; not offered in the dialog yet):
// the .tap and .tzx as the dialog would write them from the song cut to its
// loop end, named as the file, and the build behind them.
function mixedFiles(cut, machine, name, files, builds) {
  const F = app().formats;
  const r = F.exportTap(cut, { target: machine, name, form: 'mixed' });
  if (!r.ok) {
    files['mixed tap .tap'] = files['mixed tzx .tzx'] = { refused: String(r.error) };
    builds['mixed .tap'] = { refused: r.id || r.error };
    return;
  }
  files['mixed tap .tap'] = fileOf(Buffer.from(r.bytes));
  files['mixed tzx .tzx'] = fileOf(Buffer.from(F.tzxFromTap(r.bytes)));
  const sp = r.spectrum;
  builds['mixed .tap'] = { form: sp.form, player: sp.playerBuild.size, work: sp.playerBuild.workSize, block: sp.bytes, memory: sp.memory.mixed, slowestPlayT: sp.mixed.slowest };
}

// One song on one machine: { quick, exports, full }, each only when `parts`
// (a list of those names) holds it.
function measure(song, machine, parts) {
  const A = app();
  const model = A.ui.exportModel;
  const on = model.songFor(song, machine);
  const heard = A.core.sequenceSong(on);
  const cut = A.core.loopCut(on);
  const out = {};
  if (parts.includes('quick')) out.quick = { frames: framesOf(heard), files: filesOf(song, machine, ONCE.quick, 'smallest', '', {}) };
  if (parts.includes('exports')) {
    const files = filesOf(song, machine, ONCE.exports, 'smallest', '', {});
    const builds = {};
    // The dialog makes every file on the one player (EXP-044), so its files are
    // recorded once; the compact and stream writers stay as builds only, as the
    // reference code the tests still reach.
    filesOf(song, machine, BY_FORM, 'smallest', 'smallest ', files);
    for (const form of FORMS) {
      builds[form + ' .tap'] = tapBuild(cut, machine, form);
      builds[form + ' .asm'] = gameBuild(cut, machine, form).game;
    }
    mixedFiles(cut, machine, A.core.projectFileName(song, 'Song').replace(/\.[^.]*$/, ''), files, builds);
    out.exports = { files, builds };
  }
  if (!parts.includes('full')) return out;
  const games = {};
  for (const form of ['compact', 'stream']) {
    const g = gameBuild(cut, machine, form).built;
    if (g) games[form] = g;
  }
  const full = out.full = { z80: {} };
  const wav = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['wav'], own: true }), { untitled: 'Song' });
  full.wav = wav.files.length ? fileOf(Buffer.from(wav.files[0].bytes)) : { refused: String(wav.errors.map((e) => e.error).join('; ')) };
  for (const form of Object.keys(games)) {
    const g = games[form];
    const m = z80.createMachine({ model: Z80_MODEL[machine] });
    m.load(g.address, g.bin);
    const run = z80.playFrames(m, { start: g.address, play: g.address + 3, frames: heard.frames.length });
    const t = run.calls.map((c) => c.tstates).sort((a, b) => a - b);
    const h = crypto.createHash('sha256');
    run.frames.forEach((r) => h.update(Uint8Array.from(r)));
    full.z80[form] = { frames: run.frames.length, slowestT: run.longest, typicalT: t[t.length >> 1], sha: h.digest('hex') };
  }
  return out;
}

// The project files: every shipped song saved and opened again, and the
// older layouts' saved files the tests keep. [[name, file text]].
function projectFiles(songs) {
  const A = app();
  const out = songs.map(([id, song]) => ['shipped ' + id, A.core.writeProject(song).text]);
  const fixtures = path.join(ROOT, 'tests', 'fixtures', 'own-sounds');
  for (const name of ['saved-before.json', 'saved-before-twins.json']) {
    const list = JSON.parse(fs.readFileSync(path.join(fixtures, name), 'utf8'));
    list.forEach((x, i) => out.push([`${name.replace(/\.json$/, '')} ${i + 1} (layout ${x.file.version})`, JSON.stringify(x.file)]));
  }
  // The golden songs (tests/golden/fixtures) as the reader of layouts 1 and
  // 2 read them, saved in the one layout (tests/fixtures/golden-projects.json;
  // the two layouts read the same song, so one file each).
  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'golden-projects.json'), 'utf8'));
  golden.forEach((x) => out.push([`golden ${x.name} (layout ${x.file.version}, as layouts ${x.readAs.join(' and ')} read it)`, JSON.stringify(x.file)]));
  return out;
}

// One project file opened and played on each machine: { layout, ZX128, PENTAGON }.
function playProject(text) {
  const A = app();
  const r = A.core.readProject(text);
  if (!r.ok) return { refused: r.error };
  const out = { layout: JSON.parse(text).version };
  for (const machine of MACHINES) out[machine] = framesOf(A.core.sequenceSong(A.ui.exportModel.songFor(r.song, machine))).sha;
  return out;
}

function readBaseline() {
  return fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : null;
}

// Every difference between two records, as "where: was -> now".
function differences(was, now, where, out) {
  const list = out || [];
  const at = where || '';
  if (was && now && typeof was === 'object' && typeof now === 'object') {
    const keys = Array.from(new Set(Object.keys(was).concat(Object.keys(now))));
    for (const k of keys) {
      if (k === 'sha' && k in was && k in now) {
        if (was.sha !== now.sha) list.push(`${at || 'sha'}: the bytes moved (hash ${was.sha.slice(0, 12)} -> ${now.sha.slice(0, 12)})`);
        continue;
      }
      if (!(k in was)) list.push(`${at ? at + ' ' : ''}${k}: new (${JSON.stringify(now[k])})`);
      else if (!(k in now)) list.push(`${at ? at + ' ' : ''}${k}: gone (was ${JSON.stringify(was[k])})`);
      else differences(was[k], now[k], at ? at + ' ' + k : k, list);
    }
    return list;
  }
  const hash = /^[0-9a-f]{64}$/;
  if (was !== now && hash.test(was) && hash.test(now)) {
    list.push(`${at}: the register frames moved (hash ${was.slice(0, 12)} -> ${now.slice(0, 12)})`);
  } else if (was !== now) {
    const grew = typeof was === 'number' && typeof now === 'number' ? (now > was ? ` (grew by ${now - was})` : ` (shrank by ${was - now})`) : '';
    list.push(`${at}: ${JSON.stringify(was)} -> ${JSON.stringify(now)}${grew}`);
  }
  return list;
}

function record() {
  const began = Date.now();
  const songs = shippedSongs();
  const out = { about: 'The foundation guard baseline (tests/helpers/foundation-guard.js). Re-record only for a deliberate change, in a commit of its own.', songs: {}, projects: {} };
  for (const [id, song] of songs) {
    out.songs[id] = {};
    for (const machine of MACHINES) out.songs[id][machine] = measure(song, machine, ['quick', 'exports', 'full']);
  }
  for (const [name, text] of projectFiles(songs)) out.projects[name] = playProject(text);
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  fs.writeFileSync(BASELINE, JSON.stringify(out, null, 1) + '\n');
  console.log(`Recorded ${songs.length} songs on ${MACHINES.length} machines and ${Object.keys(out.projects).length} project files in ${((Date.now() - began) / 1000).toFixed(1)} s: ${path.relative(ROOT, BASELINE)}`);
}

module.exports = { MACHINES, QUICK_SONGS, shippedSongs, measure, projectFiles, playProject, framesOf, readBaseline, differences, BASELINE };

if (require.main === module) {
  if (process.argv[2] !== 'record') {
    console.log('usage: node tests/helpers/foundation-guard.js record');
    process.exit(2);
  }
  record();
}
