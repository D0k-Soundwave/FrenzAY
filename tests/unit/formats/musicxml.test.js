// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-010; roadmap M4.10 (MusicXML import and export, the engine side).
// Our own MusicXML reader and writer: a score (.musicxml, or .mxl, a zip
// archive) read into a song of four parts as MIDI import makes them (Tune,
// Chords, Bass, Drums, by instrument or staff; range fitting, balance and
// a report), and a song written as one part per staff with its tempo, key,
// time signature and notes. Round trips: a score read, written and read
// again is the same song; a song written and read back has the same notes.
// The browser reads the XML with DOMParser; here a small XML reader stands
// in for it (tests/helpers/xml.js).
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { describe, it, expect, load } = require('../../helpers/harness.js');
global.DOMParser = require('../../helpers/xml.js').DOMParser;
load('src/allocator/planner.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/engine/render.js');
load('src/optimise/balance.js');
load('src/conversion/index.js');
load('src/conversion/midi-song.js');
load('src/ui/strings.js');
load('src/ui/strings-write-en.js');
load('src/ui/strings-midi-en.js');
load('src/ui/strings-musicxml-en.js');
load('src/formats/zip.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/start-model.js');
const App = load('src/formats/musicxml.js');
const F = App.formats;
const core = App.core;

const GOLDEN = path.join(__dirname, '..', '..', 'golden', 'musicxml');
const fixture = (name) => new Uint8Array(fs.readFileSync(path.join(GOLDEN, name)));
const utf8 = (s) => new TextEncoder().encode(s);

// Each part's notes on one line of steps, the song played once through in
// block order: tune, chords and bass as "step:length:note", drums as
// "step:drum:level".
function line(song) {
  const out = { tune: [], chords: [], bass: [], drums: [] };
  let at = 0;
  song.positions.forEach((pi) => {
    const p = song.patterns[pi];
    ['tune', 'chords', 'bass'].forEach((k) => ((p.parts || {})[k] || []).forEach((n) => out[k].push((at + n.row) + ':' + n.length + ':' + n.note)));
    ((p.parts || {}).drums || []).forEach((h) => out.drums.push((at + h.row) + ':' + h.drum + ':' + (h.level || 2)));
    at += p.rows;
  });
  Object.keys(out).forEach((k) => out[k].sort());
  return out;
}
// The speed at each step where it changes.
// Where the tempo changes, and its frames a step: a tempo played true
// alternates two speeds (EDT-020), so its average is what is kept.
function speeds(song) {
  const out = [];
  let at = 0;
  let pace = core.songPace(song);
  song.positions.forEach((pi) => {
    const b = core.blockPace(song, pi, pace);
    b.means.forEach((x, row) => { if (!out.length || out[out.length - 1][1] !== x) out.push([at + row, x]); });
    pace = b.end;
    at += song.patterns[pi].rows;
  });
  return out;
}
const ids = (r) => r.report.notes.map((n) => n.id);

// A Simple song of two blocks of four bars of 4/4 in D minor, every part
// playing, with a tempo change in the second block.
function simpleSong() {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: 64, speed: 6, title: 'Round <trip> & back' });
  song.author = 'A. Writer';
  song.key = { fifths: -1, mode: 'minor' };
  const block = () => ({ rows: 64, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(64).fill(null))), parts: { tune: [], chords: [], bass: [], drums: [] } });
  song.patterns = [block(), block()];
  song.positions = [0, 1];
  const [a, b] = song.patterns;
  // The Tune: a dotted quarter, an eighth, a note held over the bar line,
  // a sixteenth; then in the second block notes of 3, 5 and 7 steps.
  a.parts.tune.push({ row: 0, length: 6, note: 74 }, { row: 6, length: 2, note: 76 }, { row: 12, length: 8, note: 77 }, { row: 20, length: 1, note: 70 });
  b.parts.tune.push({ row: 0, length: 3, note: 69 }, { row: 3, length: 5, note: 73 }, { row: 8, length: 7, note: 74 });
  // The Chords: held chords of three notes, and one of two.
  [[0, [62, 65, 69]], [16, [58, 62, 65]], [32, [57, 61, 64]], [48, [62, 65]]].forEach(([row, notes]) => notes.forEach((note) => a.parts.chords.push({ row, length: 16, note })));
  b.parts.chords.push({ row: 0, length: 32, note: 62 }, { row: 0, length: 32, note: 65 }, { row: 0, length: 32, note: 69 });
  // The Bass: quarter notes.
  for (let r = 0; r < 64; r += 4) a.parts.bass.push({ row: r, length: 4, note: r % 8 ? 45 : 38 });
  b.parts.bass.push({ row: 0, length: 16, note: 38 }, { row: 16, length: 2, note: 41 });
  // The Drums, with soft and strong hits and two at once.
  a.parts.drums.push({ row: 0, drum: 'kick' }, { row: 0, drum: 'crash', level: 3 }, { row: 4, drum: 'hat', level: 1 }, { row: 8, drum: 'snare' }, { row: 12, drum: 'openHat' });
  b.parts.drums.push({ row: 0, drum: 'kick' }, { row: 8, drum: 'clap' }, { row: 10, drum: 'rim' }, { row: 12, drum: 'lowTom' }, { row: 14, drum: 'highTom' }, { row: 15, drum: 'ride' });
  // A tempo change at the second block's step 16: 5 frames a step.
  b.channels['1A'][16] = { effects: [{ type: 'speed', frames: 5 }] };
  expect(core.validateSong(song).errors).toEqual([]);
  return song;
}

describe('MusicXML: reading a score into four parts (NOT-010)', () => {
  it('a voice, a piano on two staves and a drum set: the Tune, the Chords and the Bass by staff, the Drums by instrument', () => {
    const r = F.importMusicXML(fixture('voice-piano-drums.musicxml'));
    expect(r.ok).toBe(true);
    expect(core.validateSong(r.song).errors).toEqual([]);
    expect(r.report.parts).toEqual({
      tune: [{ name: 'Voice', staff: null }],
      chords: [{ name: 'Piano', staff: 1 }],
      bass: [{ name: 'Piano', staff: 2 }],
      drums: [{ name: 'Drum Set', staff: null }]
    });
    expect(r.song.title).toBe('Test waltz & drums');
    expect(r.song.author).toBe('Test writer');
    expect(r.song.key).toEqual({ fifths: 1, mode: 'major' });
    expect(r.song.timeSignature).toEqual({ beats: 3, unit: 4 });
    expect(r.song.rowsPerBeat).toBe(4);
    // A step is a sixteenth: 12 a bar of 3/4, blocks of four bars.
    expect(r.song.patterns[0].rows).toBe(48);
    const l = line(r.song);
    // The grace note left out; the tie joined over the bar line.
    expect(l.tune).toEqual(['0:4:74', '16:4:66', '4:2:71', '6:2:69', '8:8:67'].sort());
    expect(l.chords).toEqual(['0:12:67', '0:12:71', '0:12:74', '12:12:62', '12:12:66', '12:12:69'].sort());
    expect(l.bass).toEqual(['0:4:43', '4:4:50', '8:4:50', '12:4:38', '16:4:45', '20:4:45'].sort());
    // Instruments' General MIDI keys; a note with none, by where it is written;
    // the dynamics as a hit's level.
    expect(l.drums).toEqual(['0:kick:2', '4:hat:1', '8:snare:2', '12:kick:2', '16:hat:2', '20:snare:3'].sort());
    // 100 quarter notes a minute, played true on the 128K (EDT-020): 7.5
    // frames a step, 7 and 8 in turn [C: 50.02 x 60 / 400 = 7.503].
    expect(r.report.notes[0]).toEqual({ id: 'tempo', group: 'in', values: { bpm: 100, file: 100, speed: 7 } });
    expect(r.song.bpm).toBe(100);
    expect(App.core.tempoSpeeds(r.song, 100)).toEqual([7, 8]);
    expect(ids(r)).toContain('grace');
    expect(ids(r)).toContain('repeats');
  });

  it('plays: the planner fits the parts on the chip', () => {
    const r = F.importMusicXML(fixture('voice-piano-drums.musicxml'));
    const seq = core.sequenceSong(r.song);
    // 100 a minute played true: 7 and 8 frames a step in turn [C: 48 x 7.5 = 360].
    expect(seq.frames.length).toBe(48 * 7.5);
    const heard = new Set();
    seq.lanes.forEach((L) => (L || []).forEach((x) => { if (x) x.split('+').forEach((p) => heard.add(p)); }));
    expect(['tune', 'chords', 'bass', 'drums'].every((p) => heard.has(p))).toBe(true);
  });

  it('the same score packed as .mxl, deflated, reads the same', () => {
    const text = fixture('voice-piano-drums.musicxml');
    const container = utf8('<?xml version="1.0"?><container><rootfiles><rootfile full-path="music/score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>');
    const mxl = zipDeflated([['META-INF/container.xml', container], ['music/score.xml', text]]);
    expect(F.isMusicXML(mxl)).toBe(true);
    const a = F.importMusicXML(text);
    const b = F.importMusicXML(mxl);
    expect(b.ok).toBe(true);
    expect(line(b.song)).toEqual(line(a.song));
  });

  it('a transposing part is read at the pitch heard; a part named Bass is the Bass; a Tune named is the Tune when alone', () => {
    const score = (parts) => '<?xml version="1.0"?><score-partwise version="4.0"><part-list>' +
      parts.map((p, i) => '<score-part id="P' + i + '"><part-name>' + p.name + '</part-name></score-part>').join('') + '</part-list>' +
      parts.map((p, i) => '<part id="P' + i + '"><measure number="1"><attributes><divisions>1</divisions>' + (p.transpose || '') +
        '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' + p.notes + '</measure></part>').join('') + '</score-partwise>';
    const n = (step, oct) => '<note><pitch><step>' + step + '</step><octave>' + oct + '</octave></pitch><duration>1</duration></note>';
    // A clarinet in B flat sounds a tone under what is written.
    const r = F.importMusicXML(utf8(score([
      { name: 'Clarinet in Bb', transpose: '<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>', notes: n('D', 5) + n('E', 5) + n('F', 5) + n('G', 5) },
      { name: 'Electric Bass', notes: n('C', 4) + n('C', 4) + n('G', 4) + n('C', 4) }
    ])));
    expect(r.ok).toBe(true);
    expect(line(r.song).tune).toEqual(['0:4:72', '4:4:74', '8:4:75', '12:4:77'].sort());
    expect(r.report.parts.bass).toEqual([{ name: 'Electric Bass', staff: null }]);
    const alone = F.importMusicXML(utf8(score([{ name: 'chords', notes: '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration></note>' }])));
    expect(line(alone.song).chords).toEqual(['0:16:60', '0:16:64']);
  });

  it('a pickup bar: rests are added before it so the bar lines fall where the score has them, and it is said', () => {
    const n = (step, oct, dur) => '<note><pitch><step>' + step + '</step><octave>' + oct + '</octave></pitch><duration>' + dur + '</duration></note>';
    const score = (first) => '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">' +
      first + '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' +
      '<direction><sound tempo="120"/></direction>' + n('G', 4, 1) + n('A', 4, 2) + '</measure>' +
      '<measure number="1">' + n('C', 5, 8) + '</measure>' +
      '<measure number="2"><direction><sound tempo="60"/></direction>' + n('D', 5, 4) + n('E', 5, 4) + '</measure></part></score-partwise>';
    // Marked as a pickup, or only shorter than its bar: the same.
    ['<measure number="0" implicit="yes">', '<measure number="1">'].forEach((first) => {
      const r = F.importMusicXML(utf8(score(first)));
      expect(r.ok, first).toBe(true);
      // Two divisions a quarter: an eighth is 2 steps. The pickup's 6 steps
      // end on the first bar line, at step 16: 10 steps of rest before them [C].
      expect(line(r.song).tune, first).toEqual(['10:2:67', '12:4:69', '16:16:72', '32:8:74', '40:8:76'].sort());
      // The first tempo stays at the start; the second moves with its bar.
      // 120 and 60 played true: 6.25 and 12.5 frames a step [C: 50.02 x 60 / 480, / 240].
      expect(speeds(r.song), first).toEqual([[0, 6.25], [32, 12.5]]);
      expect(r.report.notes.find((x) => x.id === 'pickup'), first).toEqual({ id: 'pickup', group: 'changed', values: { n: 6 } });
    });
    // A first bar that is full is no pickup.
    const full = F.importMusicXML(fixture('voice-piano-drums.musicxml'));
    expect(ids(full)).not.toContain('pickup');
  });

  it('refuses what is not a score it reads, saying which', () => {
    expect(F.importMusicXML(utf8('hello')).id).toBe('musicxml.refuse.not-musicxml');
    expect(F.importMusicXML(utf8('<?xml version="1.0"?><score-partwise><part-list></score-partwise>')).id).toBe('musicxml.refuse.broken');
    expect(F.importMusicXML(utf8('<score-timewise version="4.0"><measure number="1"/></score-timewise>')).id).toBe('musicxml.refuse.timewise');
    expect(F.importMusicXML(utf8('<score-partwise version="4.0"><part-list/><part id="P1"><measure number="1"/></part></score-partwise>')).id).toBe('musicxml.refuse.no-notes');
    const mxl = F.exportMusicXML(simpleSong(), { packed: true }).bytes;
    const broken = mxl.slice();
    broken[200] ^= 0xFF;
    expect(F.importMusicXML(broken).id).toBe('musicxml.refuse.mxl-broken');
    expect(F.importMusicXML(F.writeZip([{ name: 'readme.txt', bytes: utf8('no score') }])).id).toBe('musicxml.refuse.mxl-broken');
  });

  it('a UTF-16 score with a byte order mark reads as the UTF-8 one', () => {
    const text = fs.readFileSync(path.join(GOLDEN, 'voice-piano-drums.musicxml'), 'utf8').replace('encoding="UTF-8"', 'encoding="UTF-16"');
    const le = Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(text, 'utf16le')]);
    const r = F.importMusicXML(new Uint8Array(le));
    expect(r.ok).toBe(true);
    expect(line(r.song)).toEqual(line(F.importMusicXML(fixture('voice-piano-drums.musicxml')).song));
  });
});

describe('MusicXML: writing a song, and the round trips (NOT-010)', () => {
  it('a song is written as the golden score: one part per staff, its tempo, key, time signature and notes', () => {
    const made = F.writeMusicXML(simpleSong(), { software: 'Test writer 1' });
    const golden = fs.readFileSync(path.join(GOLDEN, 'simple-song.musicxml'), 'utf8');
    expect(made.text).toBe(golden);
    expect(made.notes).toEqual([]);
  });

  it('the golden score is well formed and names the four parts, the key and the tempo', () => {
    const doc = new global.DOMParser().parseFromString(fs.readFileSync(path.join(GOLDEN, 'simple-song.musicxml'), 'utf8'));
    expect(doc.documentElement.nodeName).toBe('score-partwise');
    const text = fs.readFileSync(path.join(GOLDEN, 'simple-song.musicxml'), 'utf8');
    ['<part-name>Tune</part-name>', '<part-name>Chords</part-name>', '<part-name>Bass</part-name>', '<part-name>Drums</part-name>',
      '<fifths>-1</fifths><mode>minor</mode>', '<sound tempo="125.05"/>', '<sound tempo="150.06"/>', '<sign>percussion</sign>'].forEach((s) => expect(text.includes(s), s).toBe(true));
  });

  it('a song written and read back has the same notes, tempo, key and time signature', () => {
    const song = simpleSong();
    const r = F.importMusicXML(F.exportMusicXML(song).bytes);
    expect(r.ok).toBe(true);
    expect(line(r.song)).toEqual(line(song));
    expect(speeds(r.song)).toEqual(speeds(song));
    expect(r.song.key).toEqual(song.key);
    expect(r.song.timeSignature).toEqual(song.timeSignature);
    expect(r.song.title).toBe(song.title);
    expect(r.report.parts.tune).toEqual([{ name: 'Tune', staff: null }]);
    expect(ids(r)).toEqual(['tempo', 'tempo-changes'].concat(ids(r).slice(2).filter((id) => id === 'balanced')));
  });

  it('packed as .mxl it reads back the same; the archive holds the score, its container and its type', () => {
    const song = simpleSong();
    const packed = F.exportMusicXML(song, { packed: true }).bytes;
    const zip = F.readZip(packed);
    expect(zip.ok).toBe(true);
    expect(zip.entries.map((e) => e.name)).toEqual(['mimetype', 'META-INF/container.xml', 'score.musicxml']);
    expect(new TextDecoder().decode(zip.entries[0].bytes)).toBe('application/vnd.recordare.musicxml');
    expect(line(F.importMusicXML(packed).song)).toEqual(line(song));
  });

  it('the fixture read, written and read again is the same song', () => {
    const once = F.importMusicXML(fixture('voice-piano-drums.musicxml')).song;
    const twice = F.importMusicXML(F.exportMusicXML(once).bytes).song;
    expect(line(twice)).toEqual(line(once));
    expect(speeds(twice)).toEqual(speeds(once));
    expect([twice.key, twice.timeSignature, twice.title, twice.author]).toEqual([once.key, once.timeSignature, once.title, once.author]);
  });

  it('a song in 6/8 (two steps a beat) and one in 2/2 (eight) go round with their steps', () => {
    [[6, 8, 2], [2, 2, 8]].forEach(([beats, unit, rpb]) => {
      const bar = beats * rpb;
      const song = core.createSong({ target: { machine: 'ZX128' }, rows: bar * 4, speed: 4 });
      song.timeSignature = { beats, unit };
      song.rowsPerBeat = rpb;
      song.patterns[0].parts = { tune: [{ row: 0, length: 3, note: 67 }, { row: 3, length: 1, note: 69 }, { row: bar - 2, length: 4, note: 71 }], chords: [], bass: [], drums: [{ row: 0, drum: 'kick' }] };
      expect(core.validateSong(song).errors).toEqual([]);
      const r = F.importMusicXML(F.exportMusicXML(song).bytes);
      expect(r.song.timeSignature).toEqual({ beats, unit });
      expect(r.song.rowsPerBeat).toBe(rpb);
      expect(line(r.song)).toEqual(line(song));
      expect(speeds(r.song)).toEqual(speeds(song));
    });
  });

  it('every song we ship, written and read back, keeps every note and hit, its speeds, key and time signature', () => {
    const all = [App.presets.songs.demo].concat(App.presets.songs.examples);
    let notes = 0;
    all.forEach((def) => {
      const song = App.ui.startModel.buildSong(def);
      const r = F.importMusicXML(F.exportMusicXML(song).bytes);
      expect(r.ok, def.id).toBe(true);
      const want = line(song);
      expect(line(r.song), def.id).toEqual(want);
      // The tempo comes back as written; its run of speeds is fitted to the
      // blocks (EDT-020), and the read-back may make its last block whole
      // bars, so the speeds are compared with the song's own block length.
      if (typeof song.bpm === 'number') expect(r.song.bpm, def.id).toBe(song.bpm);
      expect(speeds(Object.assign({}, r.song, { tempoBlocks: core.blockLength(song) })), def.id).toEqual(speeds(song));
      expect([r.song.key, r.song.timeSignature, r.song.rowsPerBeat], def.id).toEqual([song.key, song.timeSignature, song.rowsPerBeat]);
      notes += Object.values(want).reduce((t, l) => t + l.length, 0);
    });
    console.log('NOTE: MusicXML round trip of the ' + all.length + ' songs we ship: ' + notes + ' notes and hits, all kept');
  });

  it('part names and drum names written are the ones the app shows (the string table, the kit drums), and read back by them', () => {
    const song = simpleSong();
    const kit = core.kitOf(song);
    const shown = (id) => kit.drums.find((d) => d.id === id).name;
    const text = F.writeMusicXML(song).text;
    ['Tune', 'Chords', 'Bass', 'Drums'].forEach((name) => expect(text.includes('<part-name>' + name + '</part-name>'), name).toBe(true));
    ['kick', 'snare', 'openHat', 'lowTom'].forEach((id) => expect(text.includes('<score-instrument id="P4-' + id + '"><instrument-name>' + shown(id) + '</instrument-name>'), id).toBe(true));
    // Another language's part names are written, and the score reads back
    // into the same parts by them.
    const english = {};
    ['tune', 'chords', 'bass', 'drums'].forEach((k) => { english['part.' + k] = App.ui.t('part.' + k, null, 'pro'); });
    App.ui.addStrings('en', { 'part.tune': 'Melodie', 'part.chords': 'Akkorde', 'part.bass': 'Grundton', 'part.drums': 'Schlagwerk' });
    try {
      const other = F.writeMusicXML(song).text;
      ['Melodie', 'Akkorde', 'Grundton', 'Schlagwerk'].forEach((name) => expect(other.includes('<part-name>' + name + '</part-name>'), name).toBe(true));
      expect(other.includes('<part-name>Tune</part-name>')).toBe(false);
      const r = F.importMusicXML(utf8(other));
      expect(line(r.song)).toEqual(line(song));
      expect(r.report.parts.tune).toEqual([{ name: 'Melodie', staff: null }]);
      expect(r.report.parts.bass).toEqual([{ name: 'Grundton', staff: null }]);
    } finally {
      App.ui.addStrings('en', english);
    }
  });

  it('clefs by the score rule: the Tune treble, the Drums percussion, any other part bass when its notes sound below middle C for more than half the time they sound', () => {
    const song = simpleSong();
    const [a, b] = song.patterns;
    // The Tune low all through: still treble.
    a.parts.tune = [{ row: 0, length: 16, note: 48 }];
    b.parts.tune = [];
    // The Chords: one long low chord, two short high notes (the mean pitch is high, the time is low).
    a.parts.chords = [{ row: 0, length: 32, note: 50 }, { row: 32, length: 1, note: 84 }, { row: 33, length: 1, note: 86 }];
    b.parts.chords = [];
    // The Bass: one long note above middle C, two short low ones (the mean is low, the time is high).
    a.parts.bass = [{ row: 0, length: 14, note: 67 }, { row: 14, length: 1, note: 36 }, { row: 15, length: 1, note: 36 }];
    b.parts.bass = [];
    const text = F.writeMusicXML(song).text;
    const clefOf = (id) => {
      const part = text.slice(text.indexOf('<part id="' + id + '">'));
      return part.slice(part.indexOf('<clef>'), part.indexOf('</clef>') + 7);
    };
    expect(clefOf('P1')).toBe('<clef><sign>G</sign><line>2</line></clef>');
    expect(clefOf('P2')).toBe('<clef><sign>F</sign><line>4</line></clef>');
    expect(clefOf('P3')).toBe('<clef><sign>G</sign><line>2</line></clef>');
    expect(clefOf('P4')).toBe('<clef><sign>percussion</sign></clef>');
    // The same rule as the score model draws.
    load('src/notation/score.js');
    const sc = App.notation.buildScore(song);
    expect(['tune', 'chords', 'bass', 'drums'].map((id) => sc.staves.find((st) => st.id === id).clef)).toEqual(['treble', 'bass', 'treble', 'percussion']);
  });

  it('a block of cells is written as rests, and said', () => {
    const song = simpleSong();
    song.patterns.push({ rows: 64, channels: App.core.songChips.cellsFrom([[{ note: 60, sample: 0 }].concat(new Array(63).fill(null)), new Array(64).fill(null), new Array(64).fill(null)]) });
    song.positions.push(2);
    const made = F.writeMusicXML(song);
    expect(made.notes).toEqual([{ id: 'cells-as-rests', values: { n: 1 } }]);
    expect(made.text.split('<measure ').length - 1).toBe(12 * 4);
  });
});

describe('MusicXML: the report has words for every line (NOT-010)', () => {
  it('each id the import or export can give has its placeholder words, with the one-item forms', () => {
    // The import's words are settled (help text W.5): no stand-in prefix.
    const many = ['tempo-changes', 'meter-changes', 'quantised', 'together', 'chord-notes', 'octave', 'drums-left-out', 'merged', 'cut', 'range-down', 'range-up', 'balanced', 'grace', 'cue', 'repeats'];
    many.forEach((id) => {
      expect(App.ui.hasString('musicxml.import.' + id), id).toBe(true);
      expect(App.ui.hasString('musicxml.import.' + id + '.one'), id + '.one').toBe(true);
      expect(App.ui.hasString('placeholder.musicxml.import.' + id), 'placeholder ' + id).toBe(false);
    });
    // The nearest-tempo line is retired: every tempo plays true (EDT-020).
    expect(App.ui.hasString('musicxml.import.tempo-nearest')).toBe(false);
    ['tempo', 'parts', 'staff', 'part.tune', 'part.chords', 'part.bass', 'pickup'].forEach((id) => expect(App.ui.hasString('musicxml.import.' + id), id).toBe(true));
    expect(App.ui.t('musicxml.import.pickup', { n: 4 }, 'pro')).toBe('The score starts with a pickup of 4 steps. Rests are added before it so the bar lines fall where the score has them.');
    expect(App.ui.t('musicxml.import.pickup', { n: 4 }, 'simple')).toBe('The score starts with lead-in notes. A short rest is added before them so the bars line up.');
    ['cells-as-rests', 'cells-as-rests.one'].forEach((id) => expect(App.ui.hasString('musicxml.export.' + id), id).toBe(true));
    ['not-musicxml', 'broken', 'timewise', 'mxl-broken', 'no-notes'].forEach((id) => expect(App.ui.hasString('musicxml.refuse.' + id), id).toBe(true));
  });
});

describe('zip archives, our own (the .mxl container)', () => {
  it('inflate reads what zlib deflates: stored, fixed and dynamic blocks', () => {
    const sizes = [0, 1, 100, 5000, 70000];
    sizes.forEach((n) => {
      const src = Buffer.alloc(n);
      for (let i = 0; i < n; i++) src[i] = ((i * 7 + (i >> 5)) % 251) & (i % 3 ? 255 : 15);
      [0, 1, 9].forEach((level) => expect(Buffer.from(F.inflate(new Uint8Array(zlib.deflateRawSync(src, { level })))).equals(src), n + ' ' + level).toBe(true));
    });
    const text = Buffer.from('a b c '.repeat(300));
    expect(Buffer.from(F.inflate(new Uint8Array(zlib.deflateRawSync(text, { strategy: zlib.constants.Z_FIXED })))).equals(text)).toBe(true);
    expect(F.inflate(new Uint8Array([0x07]))).toBe(null);
  });

  it('CRC-32 gives the check value; an entry stored and read back is the same', () => {
    expect(F.crc32(utf8('123456789'))).toBe(0xCBF43926);
    const entries = [{ name: 'a.txt', bytes: utf8('one') }, { name: 'dir/b.bin', bytes: new Uint8Array([0, 255, 7]) }];
    const r = F.readZip(F.writeZip(entries));
    expect(r.ok).toBe(true);
    expect(r.entries.map((e) => [e.name, Array.from(e.bytes)])).toEqual(entries.map((e) => [e.name, Array.from(e.bytes)]));
    expect(F.readZip(utf8('not a zip at all, not at all')).id).toBe('zip.refuse.not-zip');
  });
});

// A zip archive with deflated entries, made with Node's zlib (a test tool):
// local headers, the central directory and the end record.
function zipDeflated(list) {
  const parts = [];
  const central = [];
  let offset = 0;
  list.forEach(([name, data]) => {
    const packed = zlib.deflateRawSync(Buffer.from(data));
    const crc = F.crc32(data);
    const n = Buffer.from(name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8);
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    parts.push(head, n, packed);
    central.push(c, n);
    offset += 30 + n.length + packed.length;
  });
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat(parts.concat([dir, end])));
}
