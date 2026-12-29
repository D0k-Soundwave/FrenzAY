// SPDX-License-Identifier: GPL-3.0-or-later
// The names guard (NFR-011, NOT-004, EDT-028, EDT-009, BGN-006, BGN-007, SND-007):
// every name, shape, spelling and guess the copies of the chord and key rules
// give today, recorded once into tests/golden/names/names.json, so that each
// move of those copies into one shared engine can prove nothing seen changes.
//
// It records what the app does TODAY, faults included. A chord the score
// cannot name is recorded as a throw (kind 'THROW', the message left out as
// the wording differs between Node versions); a rule that two screens apply
// differently is recorded twice, once for each screen. Nothing here judges.
//
// Where a copy is private to its file (a table or a small function inside a
// file's own closure), the guard reads it from the file's own text: the table
// literal or the function body is cut out and evaluated, so the guard sees the
// copy the file really holds. When a later move takes such a copy out of its
// file, the move repoints that one pull in `tables` or `pulled` below (same
// group name, same rows) and the recorded answers stay as they are.
//
// To re-record (only for a deliberate change to what the app names, in a
// commit of its own with the reason in its message):
//
//   node tests/helpers/names-guard.js record
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const BASELINE = path.join(ROOT, 'tests', 'golden', 'names', 'names.json');

let App = null;
function app() {
  if (App) return App;
  const { loadApp } = require('../../scripts/app-loader.js');
  App = loadApp(['formats', 'export', 'musicxml', 'midi', 'mod', 'conversion', 'notation', 'chords', 'chordSets', 'start', 'sounds', 'sfx',
    'lesson', 'lessons', 'backingPick', 'beats', 'write', 'pro', 'analysis', 'convert', 'tabcheck']);
  require('../../scripts/app-loader.js').runFile('src/conversion/copy-song.js');
  return App;
}

// ---------------------------------------------------------------- helpers

const SHARP = '\u266f';
const FLAT = '\u266d';
const KINDS = ['major', 'minor', 'seventh', 'majorSeventh', 'minorSeventh', 'suspendedSecond', 'suspendedFourth', 'diminished',
  'augmented', 'sixth', 'minorSixth', 'ninth', 'addNinth', 'power', 'minorNinth'];

function allKeys() {
  const out = [];
  ['major', 'minor'].forEach((mode) => { for (let f = -7; f <= 7; f++) out.push({ fifths: f, mode }); });
  return out;
}
const keyId = (k) => (k ? k.fifths + k.mode[0] : 'none');

// One value as text: undefined, NaN and the like are written out, never dropped.
function show(v) {
  return JSON.stringify(v, (k, x) => {
    if (x === undefined) return '<undefined>';
    if (typeof x === 'number' && !Number.isFinite(x)) return '<' + String(x) + '>';
    if (Object.is(x, -0)) return '<-0>';
    if (typeof x === 'function') return '<function>';
    return x;
  });
}
// What a call answers, or that it threw (the kind of error only).
function ans(fn) {
  try { return show(fn()); } catch (e) { return 'THROW ' + (e && e.name); }
}

// A table or small function pulled from a file's own text.
function source(file) { return fs.readFileSync(path.join(ROOT, file), 'utf8'); }
function pullTable(file, name) {
  const re = new RegExp('var ' + name + ' = (?:Object\\.freeze\\()?([\\[{][\\s\\S]*?[\\]}])\\)?;');
  const m = re.exec(source(file));
  if (!m) throw new Error('names guard: no table ' + name + ' in ' + file);
  return vm.runInNewContext('(' + m[1] + ')', { SHARP, FLAT });
}
function pullFunction(file, name, scope) {
  const text = source(file);
  const start = text.indexOf('  function ' + name + '(');
  if (start < 0) throw new Error('names guard: no function ' + name + ' in ' + file);
  const end = text.indexOf('\n  }\n', start);
  const body = text.slice(start, end + 4);
  const names = Object.keys(scope);
  return new Function(...names, body + '\nreturn ' + name + ';')(...names.map((n) => scope[n]));
}

// ---------------------------------------------------------------- groups

// Every table a copy keeps, as the file keeps it.
const TABLES = [
  ['src/ui/tracker-basics.js', ['NOTE_NAMES']],
  ['src/ui/roll-model.js', ['SHARPS', 'FLATS']],
  ['src/ui/sfx-model.js', ['NAMES']],
  ['src/ui/pro-roll.js', ['NAMES']],
  ['src/ui/sound-wav-model.js', ['NAMES']],
  ['src/ui/export-model.js', ['NOTE_WORDS']],
  ['src/ui/help/units.js', ['NOTE_LETTERS']],
  ['src/formats/pt3.js', ['NOTE_NAMES']],
  ['src/formats/mod.js', ['NAMES']],
  ['src/notation/tab.js', ['LETTERS', 'CHORD_KINDS']],
  ['src/notation/text-tab.js', ['LETTERS', 'FLAT']],
  ['src/notation/pitch.js', ['LETTERS', 'SHARP_ORDER', 'FLAT_ORDER', 'SHARPS', 'FLATS']],
  ['src/formats/musicxml.js', ['SHARPS', 'FLATS']],
  ['src/core/parts.js', ['MAJOR', 'MINOR']],
  ['src/core/transpose.js', ['MAJOR']],
  ['src/notation/harmony.js', ['SHAPES', 'MAJOR_SCALE']],
  ['src/conversion/copy-song.js', ['SCALE_MAJOR', 'SCALE_MINOR']],
  ['src/ui/simple-model.js', ['MAJOR', 'MINOR']],
  ['src/notation/render.js', ['MAJORS', 'MINORS']],
  ['src/ui/chord-model.js', ['PADS', 'FEEL', 'SUFFIX']],
  ['src/ui/backing-model.js', ['KINDS', 'FIT_ORDER']],
  ['src/ui/arp-model.js', ['CHORDS', 'INTERVALS']],
  ['src/ui/sounds-model.js', ['CHORDS']],
  ['src/presets/chord-sets.js', ['KINDS']],
  ['src/notation/tab-chords.js', ['POWER_SHAPE']],
  ['src/ui/start-model.js', ['PC', 'FIFTHS', 'CHORD_ENDS']]
];

function groupTables() {
  const out = [];
  TABLES.forEach(([file, names]) => names.forEach((n) => out.push(file + ' ' + n + ' = ' + show(pullTable(file, n)))));
  // The song model's own: the qualities, the kinds and every kind's notes.
  const core = app().core;
  out.push('core.CHORD_QUALITIES = ' + show(core.CHORD_QUALITIES));
  out.push('core.CHORD_KINDS = ' + show(core.CHORD_KINDS));
  KINDS.concat(['unknown', '', undefined, null, 'minor7']).forEach((q) => out.push('core.chordShape(' + show(q) + ') = ' + ans(() => core.chordShape(q))));
  out.push('ui.SCORE_KEYS = ' + show(app().ui.SCORE_KEYS));
  ['major', 'minor'].forEach((m) => out.push('keyChoices(' + m + ') = ' + show(app().ui.rollModel.keyChoices(m))));
  return out;
}

// A note's name from every function that names one, for every note the song
// can hold and past its ends (0 to 127), in every style and spelling.
function groupNoteNames() {
  const A = app();
  const out = [];
  const notes = []; for (let n = 0; n <= 127; n++) notes.push(n);
  notes.push(-1, -13, 128, 200);
  const line = (label, fn) => out.push(label + ': ' + notes.map((n) => ans(() => fn(n))).join(' '));
  ['tracker', 'music'].forEach((style) => {
    A.ui.tracker.setDisplay({ noteNames: style });
    line('tracker noteName ' + style, (n) => A.ui.tracker.noteName(n));
  });
  A.ui.tracker.setDisplay({ noteNames: 'tracker' });
  line('tracker noteName, a note end', (n) => A.ui.tracker.noteName(A.core.noteEndFor ? A.core.noteEndFor(n) : n));
  ['none', -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].forEach((f) => {
    const key = f === 'none' ? undefined : { fifths: f, mode: 'major' };
    line('roll noteName key ' + f, (n) => A.ui.rollModel.noteName(n, key));
  });
  line('sfx noteName', (n) => A.ui.sfxModel.noteName(n));
  line('sfx noteName, a half note', (n) => A.ui.sfxModel.noteName(n + 0.5));
  line('pro roll name', (n) => A.ui.proRollName(n));
  const wav = A.ui.soundWavModel;
  if (wav) { line('wav noteName pro', (n) => wav.noteName(n, true)); line('wav noteName simple', (n) => wav.noteName(n, false)); }
  const noteWord = pullFunction('src/ui/export-model.js', 'noteWord', { NOTE_WORDS: pullTable('src/ui/export-model.js', 'NOTE_WORDS') });
  line('export noteWord', (n) => noteWord(n));
  const units = A.ui.help && A.ui.help.units;
  const hzName = units && units.noteName ? units.noteName : null;
  if (hzName) {
    const hz = []; for (let n = 0; n <= 127; n++) { hz.push(440 * Math.pow(2, (n - 69) / 12)); hz.push(440 * Math.pow(2, (n - 69 + 0.4) / 12)); }
    out.push('help units noteName(hz): ' + hz.map((h) => ans(() => hzName(h))).join(' '));
  } else {
    const f = pullFunction('src/ui/help/units.js', 'noteName', {
      NOTE_LETTERS: pullTable('src/ui/help/units.js', 'NOTE_LETTERS'),
      needPositive: (v) => v
    });
    const hz = []; for (let n = 0; n <= 127; n++) { hz.push(440 * Math.pow(2, (n - 69) / 12)); hz.push(440 * Math.pow(2, (n - 69 + 0.4) / 12)); }
    out.push('help units noteName(hz): ' + hz.map((h) => ans(() => f(h))).join(' '));
  }
  // The spelling of a pitch by the key signature (score, tab chord names).
  allKeys().forEach((k) => {
    const row = [];
    for (let n = 0; n <= 127; n++) row.push(ans(() => { const s = A.notation.spellPitch(n, k.fifths, k.mode); return s.name + ':' + s.step + s.alter + ':' + s.octave; }));
    out.push('spellPitch key ' + keyId(k) + ': ' + row.join(' '));
  });
  [-9, -8, 8, 9, 0.4, undefined].forEach((f) => out.push('spellPitch 61 fifths ' + show(f) + ': ' + ans(() => A.notation.spellPitch(61, f, 'major').name)));
  for (let f = -9; f <= 9; f++) out.push('keyAlters ' + f + ': ' + ans(() => A.notation.keyAlters(f)));
  return out;
}

// The key's home note, spelling, scale and list, for every key the song can
// hold, the two lists and the keys just outside them.
function groupKeys() {
  const A = app();
  const out = [];
  const c = A.core;
  const keys = allKeys().concat([{ fifths: -8, mode: 'major' }, { fifths: 8, mode: 'minor' }, { fifths: 0, mode: 'dorian' }, undefined, null]);
  keys.forEach((k) => {
    const id = keyId(k);
    out.push('simple keyName ' + id + ': ' + ans(() => A.ui.simpleModel.keyName(k)));
    out.push('render keySpec ' + id + ': ' + ans(() => A.notation.keySpec(k)));
    out.push('core homeOf ' + id + ': ' + ans(() => c.homeOf(k)));
    out.push('core scaleOf ' + id + ': ' + ans(() => c.scaleOf(k)));
    out.push('core scaleNotes ' + id + ': ' + ans(() => c.scaleNotes(k)));
    out.push('core keyWithMode ' + id + ': ' + ['major', 'minor'].map((m) => ans(() => c.keyWithMode(k, m))).join(' '));
    const row = [];
    for (let n = 0; n <= 127; n++) row.push(ans(() => (c.inKey(n, k) ? 1 : 0)) + ',' + ans(() => c.nearestInKey(n, k)));
    out.push('core inKey,nearestInKey notes 0..127 ' + id + ': ' + row.join(' '));
  });
  // The three parsers read every valid text and some that are not.
  const sm = A.ui.startModel;
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const signs = ['', '#', 'b', '##', 'bb', 'x'];
  const texts = [];
  letters.forEach((l) => signs.forEach((s) => { texts.push(l + s); texts.push(l + s + 'm'); }));
  texts.push('', 'm', 'H', 'a', 'Am7', 'cm', 'C ', ' C');
  out.push('startModel parseKey: ' + texts.map((t) => show(t) + '=' + ans(() => sm.parseKey(t))).join(' '));
  const chordTexts = [];
  const ends = ['', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'dim', 'aug', '6', 'm6', '9', 'add9', '5', 'm9', 'M7', 'min', 'x'];
  letters.forEach((l) => ['', '#', 'b'].forEach((s) => ends.forEach((e) => chordTexts.push(l + s + e))));
  chordTexts.push('', 'm', '7', 'maj7', 'H', 'Cmaj', 'Cm7b5');
  out.push('startModel parseChord: ' + chordTexts.map((t) => show(t) + '=' + ans(() => sm.parseChord(t))).join(' '));
  const noteTexts = [];
  letters.forEach((l) => ['', '#', 'b', '##'].forEach((s) => { for (let o = -1; o <= 9; o++) noteTexts.push(l + s + o); }));
  noteTexts.push('', 'C', '4', 'C10', 'H4', 'c4', 'C-4');
  out.push('startModel parseNote: ' + noteTexts.map((t) => show(t) + '=' + ans(() => sm.parseNote(t))).join(' '));
  // A text tab's string names: the letter, a sharp or flat, either case.
  const tabNames = [];
  letters.concat(letters.map((l) => l.toLowerCase())).forEach((l) => ['', '#', 'b'].forEach((s) => tabNames.push(l + s)));
  out.push('readTextTab string names: ' + tabNames.map((n) => show(n) + '=' + ans(() => {
    const r = A.notation.readTextTab([n + '|-----0-----|', 'D|-----------|', 'A|-----------|', 'E|-----------|'].join('\n'));
    return r.ok ? [r.strings, r.tuning] : r.ok;
  })).join(' '));
  return out;
}

// The voiced notes of a chord: the shape on a root in the middle of the range.
function voiced(root, quality) {
  const shape = app().core.chordShape(quality) || app().core.chordShape('major');
  return shape.map((i) => 60 + root + i);
}

// One line a key and root: every kind's name in the order of KINDS.
function groupChordNames() {
  const A = app();
  const out = [];
  const roll = pullFunction('src/ui/roll.js', 'chordName', { mod12: (n) => ((n % 12) + 12) % 12, ui: A.ui });
  const tabName = A.notation.chordName;
  allKeys().forEach((k) => {
    const song = { key: k };
    for (let root = 0; root < 12; root++) {
      const id = keyId(k) + ' root ' + root + ': ';
      out.push('pads nameOf ' + id + KINDS.map((q) => ans(() => A.ui.chordModel.nameOf({ root, quality: q }, k))).join(' '));
      out.push('selector name ' + id + KINDS.map((q, i) => ans(() => A.ui.backingModel.kindsOn(song, root)[i].name)).join(' '));
      out.push('selector notes ' + id + KINDS.map((q, i) => ans(() => A.ui.backingModel.kindsOn(song, root)[i].notes)).join(' '));
      out.push('selector fits ' + id + KINDS.map((q, i) => ans(() => A.ui.backingModel.kindsOn(song, root)[i].fits)).join(' '));
      out.push('score name ' + id + KINDS.map((q) => ans(() => {
        const s = { positions: [0], patterns: [{ rows: 16, chords: [{ bar: 0, root, quality: q }] }], rowsPerBeat: 4, timeSignature: { beats: 4 } };
        return A.notation.chordSymbols(s, { rowsPerBar: 16, key: k, measures: 0, staves: [] }, { guess: false }).map((c) => c.name);
      })).join(' '));
      // From notes: the score's namer (root position and each turning), the Write panel's.
      out.push('tab chordName ' + id + KINDS.map((q) => {
        const notes = voiced(root, q);
        const turns = [];
        for (let t = 0; t < notes.length; t++) turns.push(ans(() => tabName(notes.slice(t).concat(notes.slice(0, t).map((n) => n + 12)), k)));
        return turns.join('/');
      }).join(' '));
      out.push('write panel chordName ' + id + KINDS.map((q) => {
        const notes = voiced(root, q);
        const turns = [];
        for (let t = 0; t < notes.length; t++) turns.push(ans(() => roll(notes.slice(t).concat(notes.slice(0, t).map((n) => n + 12)), k)));
        return turns.join('/');
      }).join(' '));
    }
  });
  // No key, and the Write panel on notes that are no chord.
  for (let root = 0; root < 12; root++) {
    out.push('tab chordName no key root ' + root + ': ' + KINDS.map((q) => ans(() => tabName(voiced(root, q), undefined))).join(' '));
    out.push('write panel chordName no key root ' + root + ': ' + KINDS.map((q) => ans(() => roll(voiced(root, q), undefined))).join(' '));
  }
  [[60], [60, 61], [60, 62], [60, 66], [60, 61, 62], []].forEach((n) => {
    out.push('tab chordName ' + show(n) + ': ' + ans(() => tabName(n, { fifths: 0, mode: 'major' })));
    out.push('write panel chordName ' + show(n) + ': ' + ans(() => roll(n, { fifths: 0, mode: 'major' })));
  });
  return out;
}

// What a chord is: its notes in every place that voices one, and the key's pads.
function groupShapes() {
  const A = app();
  const out = [];
  const cm = A.ui.chordModel;
  allKeys().concat([undefined]).forEach((k) => {
    out.push('pads padsFor ' + keyId(k) + ': ' + ans(() => cm.padsFor(k)));
    for (let root = 0; root < 12; root++) {
      out.push('pads feelOf ' + keyId(k) + ' root ' + root + ': ' + KINDS.map((q) => ans(() => cm.feelOf({ root, quality: q }, k))).join(' '));
    }
    const song = { key: k };
    out.push('selector moodChords ' + keyId(k) + ': ' + ans(() => A.ui.backingModel.moodChords(song)));
    for (let root = 0; root < 12; root++) {
      out.push('selector fitsMood ' + keyId(k) + ' root ' + root + ': ' + KINDS.map((q) => ans(() => A.ui.backingModel.fitsMood(song, { root, quality: q }))).join(' '));
      out.push('selector allInKey ' + keyId(k) + ' root ' + root + ': ' + KINDS.map((q) => ans(() => A.ui.backingModel.allInKey(song, { root, quality: q }))).join(' '));
    }
    out.push('selector roots ' + keyId(k) + ': ' + ans(() => A.ui.backingModel.roots(song)));
  });
  for (let root = 0; root < 12; root++) {
    out.push('chords notesOf root ' + root + ': ' + KINDS.concat(['unknown']).map((q) => ans(() => cm.notesOf({ root, quality: q }))).join(' '));
    out.push('bass bassRoot root ' + root + ': ' + KINDS.map((q) => ans(() => cm.bassRoot({ root, quality: q }))).join(' '));
    out.push('suffixOf ' + root + ': ' + KINDS.concat(['unknown']).map((q) => ans(() => cm.suffixOf(q))).join(' '));
  }
  // The score's and the tab's own shape lists.
  out.push('tab chordShape: ' + KINDS.concat(['unknown']).map((q) => ans(() => A.notation.chordShape && A.notation.chordShape(q))).join(' '));
  out.push('tab chordShapes: ' + ans(() => A.notation.chordShapes));
  out.push('tab CHORD_SHAPES_MAX: ' + ans(() => A.notation.CHORD_SHAPES_MAX));
  out.push('tab POWER_SHAPE: ' + ans(() => A.notation.POWER_SHAPE));
  // The Pro Chords stage and the Sounds stage shaping.
  const arp = A.ui.arpModel;
  out.push('arp CHORDS: ' + ans(() => arp.CHORDS));
  out.push('arp DIRECTIONS: ' + ans(() => arp.DIRECTIONS));
  arp.CHORDS.forEach((c) => {
    arp.DIRECTIONS.forEach((d) => {
      if (d === 'random') {
        let seed = 7;
        const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        out.push('arp fromChord ' + c.id + ' ' + d + ': ' + ans(() => arp.fromChord(c.id, d, rng)));
      } else {
        out.push('arp fromChord ' + c.id + ' ' + d + ': ' + ans(() => arp.fromChord(c.id, d)));
      }
    });
  });
  out.push('arp fromChord unknown: ' + ans(() => arp.fromChord('nothing', 'up')));
  [['major', [0, 4, 7]], ['minor', [0, 3, 7]], ['octave', [0, 12]], ['x', [0, 5]]].forEach(([id, steps]) => {
    out.push('sounds chordOf ' + id + ': ' + ans(() => A.ui.soundsModel.chordOf({ arp: { steps } })));
  });
  out.push('sounds chordOf off: ' + ans(() => A.ui.soundsModel.chordOf({})));
  // Chord sets in every key and mode.
  const sets = A.presets.chordSets;
  const list = (sets.sets || []).concat(sets.more || []);
  allKeys().forEach((k) => {
    out.push('chordsOf all sets ' + keyId(k) + ': ' + ans(() => list.map((s) => cm.chordsOf(s, k))));
  });
  out.push('chord sets: ' + ans(() => list));
  out.push('Fill for me lists: ' + ans(() => ({ bass: sets.bass, chords: sets.chords })));
  // The lesson checks' chord facts and the MIDI import's seventh test.
  const lc = A.ui.lessonChecks;
  out.push('lessonChecks SEVENTHS: ' + ans(() => lc.SEVENTHS));
  ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii', 'bIII', 'bVI', 'bVII', 'i', 'iv', 'v', 'x', ''].forEach((t) => {
    out.push('lessonChecks degreeOf ' + show(t) + ': ' + ans(() => lc.degreeOf(t)) + ' any ' + ans(() => lc.degreeOf(t, true)));
  });
  const sevenths = pullFunction('src/conversion/midi-song.js', 'isSeventhChord', {
    core: A.core, SEVENTHS: ['seventh', 'majorSeventh', 'minorSeventh']
  });
  const row = [];
  for (let root = 0; root < 12; root++) {
    KINDS.forEach((q) => {
      const base = A.core.chordShape(q).map((i) => 48 + root + i);
      row.push(ans(() => sevenths(base.map((n) => ({ note: n })))));
      if (base.length === 3) row.push(ans(() => sevenths(base.concat([base[0] + 12]).map((n) => ({ note: n })))));
    });
  }
  out.push('midi isSeventhChord: ' + row.join(' '));
  return out;
}

// Fill for me's bass and chord notes, one digest a key, bass line and chord
// part, over every root and kind (the notes themselves are a long list).
// The key matters only through the scale (a minor key holds the notes of its
// relative major), so the fifteen major keys and two minor ones are taken for
// each bass line, and each chord part is taken in four keys with the first
// bass line.
function groupFill() {
  const A = app();
  const crypto = require('node:crypto');
  const out = [];
  const sets = A.presets.chordSets;
  const cm = A.ui.chordModel;
  const keys = allKeys().filter((k) => k.mode === 'major').concat([{ fifths: 0, mode: 'minor' }, { fifths: -3, mode: 'minor' }]);
  const one = (k, b, c) => {
    const h = crypto.createHash('sha1');
    let chords = 0;
    const roots = []; KINDS.forEach((q) => { for (let root = 0; root < 12; root++) roots.push({ root, quality: q }); });
    for (let i = 0; i < roots.length; i += 4) {
      const s = JSON.parse(JSON.stringify(A.ui.newSong()));
      s.key = k;
      s.fill = { bass: b.id, chords: c.id };
      const p = s.patterns[0];
      p.rows = 64;
      p.parts = {};
      p.chords = roots.slice(i, i + 4).map((r, bar) => ({ bar, root: r.root, quality: r.quality }));
      h.update(ans(() => { const res = cm.fill(s, 0, sets); return { res, bass: p.parts.bass, chords: p.parts.chords }; }));
      chords += p.chords.length;
    }
    return 'fill ' + keyId(k) + ' bass ' + b.id + ' chords ' + c.id + ' (' + chords + ' chords): ' + h.digest('hex');
  };
  keys.forEach((k) => sets.bass.forEach((b) => out.push(one(k, b, sets.chords[0]))));
  sets.chords.slice(1).forEach((c) => [keys[7], keys[3], keys[15], keys[16]].forEach((k) => out.push(one(k, sets.bass[0], c))));
  return out;
}

// The score's chord guess: on every chord's own notes in every key, on notes
// that are no triad, with and without the Bass, with and without the bar
// before; and on the 295 bars of the shipped songs, with the chord track
// taken away, in the three listenings the measuring tool makes.
function groupGuesses() {
  const A = app();
  const out = [];
  const guess = A.notation.guessChord;
  const weightsOf = (root, q) => { const w = new Array(12).fill(0); A.core.chordShape(q).forEach((i) => { w[(root + i) % 12] += 1; }); return w; };
  const before = [null, { root: 0, quality: 'major' }, { root: 9, quality: 'minor' }];
  [-6, -1, 0, 5].forEach((f) => {
    const k = { fifths: f, mode: 'major' };
    KINDS.forEach((q) => {
      const row = [];
      for (let root = 0; root < 12; root++) {
        const w = weightsOf(root, q);
        before.forEach((b) => {
          row.push(ans(() => guess(w, null, k, b)));
          const low = new Array(12).fill(0); low[root] = 3;
          row.push(ans(() => guess(w, low, k, b)));
          const lowFifth = new Array(12).fill(0); lowFifth[(root + 7) % 12] = 3;
          row.push(ans(() => guess(w, lowFifth, k, b)));
        });
      }
      out.push('guessChord key ' + f + ' ' + q + ': ' + row.join(' '));
    });
  });
  out.push('guessChord empty: ' + ans(() => guess(new Array(12).fill(0), null, { fifths: 0, mode: 'major' }, null)));
  out.push('guessChord spread: ' + ans(() => guess(new Array(12).fill(1), null, { fifths: 0, mode: 'major' }, null)));
  // The shipped songs.
  const defs = [A.presets.songs.demo].concat(A.presets.songs.examples);
  const LISTENINGS = { all: null, 'no chords part': ['tune', 'bass', 'drums'], 'tune alone': ['tune', 'drums'] };
  Object.keys(LISTENINGS).forEach((name) => {
    const keep = LISTENINGS[name];
    let bars = 0;
    defs.forEach((def) => {
      const song = A.ui.startModel.buildSong(def);
      const truth = A.notation.chordSymbols(song, A.notation.buildScore(song, {}), { guess: false });
      song.patterns.forEach((p) => {
        p.chords = [];
        if (keep) Object.keys(p.parts || {}).forEach((kk) => { if (keep.indexOf(kk) === -1) p.parts[kk] = []; });
        if (keep) Object.keys(p.channels || {}).forEach((a) => { p.channels[a] = p.channels[a].map(() => null); });
      });
      const score = A.notation.buildScore(song, {});
      const guessed = A.notation.chordSymbols(song, score, {});
      const seen = {};
      truth.forEach((c) => { if (!seen[c.measure] && c.row === 0) { seen[c.measure] = true; bars++; } });
      out.push('listening ' + name + ' ' + def.id + ': truth ' + show(truth.map((c) => c.measure + ':' + c.row + ':' + c.name)) + ' guessed ' + show(guessed.map((c) => c.measure + ':' + c.row + ':' + c.name)));
    });
    out.push('listening ' + name + ' bars in truth: ' + bars);
  });
  return out;
}

// The key Copy a song names: on a song built from each of the 24 scales in
// several ways, and on every shipped song.
function groupKeyDetect() {
  const A = app();
  const out = [];
  const keyOf = A.conversion.copySongSteps.keyOf;
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const MINOR = [0, 2, 3, 5, 7, 8, 10];
  const song = (parts, positions) => ({ patterns: [{ rows: 64, parts }], positions: positions || [0] });
  for (let home = 0; home < 12; home++) {
    [['major', MAJOR], ['minor', MINOR]].forEach(([mode, scale]) => {
      const tune = scale.map((d, i) => ({ row: i * 4, length: 4, note: 60 + ((home + d) % 12) }));
      const row = [];
      row.push(ans(() => keyOf(song({ tune }))));
      // The Bass on the home note, on the fifth, on the third.
      [0, 7, 4].forEach((d) => row.push(ans(() => keyOf(song({ tune, bass: [{ row: 0, length: 8, note: 36 + ((home + d) % 12) }] })))));
      // The scale's notes held longer on the home, then on the fifth.
      row.push(ans(() => keyOf(song({ tune: tune.map((n, i) => (i === 0 ? { ...n, length: 12 } : n)) }))));
      row.push(ans(() => keyOf(song({ tune: tune.map((n, i) => (i === 4 ? { ...n, length: 12 } : n)) }))));
      // The relative key's home held in the Bass.
      row.push(ans(() => keyOf(song({ tune, bass: [{ row: 0, length: 2, note: 36 + home }, { row: 8, length: 30, note: 36 + ((home + (mode === 'major' ? 9 : 3)) % 12) }] }))));
      out.push('copy keyOf ' + mode + ' home ' + home + ': ' + row.join(' '));
    });
  }
  out.push('copy keyOf no notes: ' + ans(() => keyOf(song({}))));
  out.push('copy keyOf chromatic: ' + ans(() => keyOf(song({ tune: Array.from({ length: 12 }, (_, i) => ({ row: i, length: 1, note: 60 + i })) }))));
  const defs = [A.presets.songs.demo].concat(A.presets.songs.examples);
  defs.forEach((def) => out.push('copy keyOf song ' + def.id + ': ' + ans(() => keyOf(A.ui.startModel.buildSong(def)))));
  ['list', 'awaiting', 'awaiting3', 'awaiting4'].forEach((k) => ((A.presets.starterTunes || {})[k] || []).forEach((d) => {
    out.push('copy keyOf starter ' + d.id + ': ' + ans(() => keyOf(A.ui.startModel.buildStarterTune(d))));
  }));
  out.push('copy keyWords: ' + ans(() => allKeys().map((k) => A.ui.simpleModel.keyName(k))));
  return out;
}

const GROUPS = {
  tables: groupTables,
  noteNames: groupNoteNames,
  keys: groupKeys,
  chordNames: groupChordNames,
  shapes: groupShapes,
  fill: groupFill,
  guesses: groupGuesses,
  keyDetect: groupKeyDetect
};

// The whole record: group name -> list of lines.
function measure() {
  const out = {};
  Object.keys(GROUPS).forEach((g) => { out[g] = GROUPS[g](); });
  return out;
}

// The file as written: one line to a record line, plain ASCII (the signs are
// written as escapes), so a change shows as a line in a diff.
function toText(rec) {
  const esc = (s) => JSON.stringify(s).replace(/[\u0080-\uffff]/g, (c) => '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4));
  const groups = Object.keys(rec).map((g) => esc(g) + ': [\n' + rec[g].map((l) => '  ' + esc(l)).join(',\n') + '\n]');
  return '{\n' + groups.join(',\n') + '\n}\n';
}

function read() {
  if (!fs.existsSync(BASELINE)) return null;
  return JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
}

if (require.main === module) {
  if (process.argv[2] === 'record') {
    fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
    const rec = measure();
    fs.writeFileSync(BASELINE, toText(rec));
    Object.keys(rec).forEach((g) => console.log(g + ': ' + rec[g].length + ' lines'));
    console.log('wrote ' + path.relative(ROOT, BASELINE) + ' (' + fs.statSync(BASELINE).size + ' bytes)');
  } else {
    console.log('node tests/helpers/names-guard.js record');
  }
}

module.exports = { measure, read, toText, BASELINE, GROUPS, KINDS, allKeys };
