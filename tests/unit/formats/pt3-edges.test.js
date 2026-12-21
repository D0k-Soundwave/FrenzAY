// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001, EDT-005. Spec: docs/specs/pt3-spec.md. PT3 import and export
// beyond the main PT3 test: a file assembled by hand from the specification
// (so the reader is not only checked against our own writer), exact bytes
// from the writer, the six real songs, round trips, and damaged files.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { rng } = require('../../helpers/frames.js');
const { fixture } = require('../../helpers/golden-songs.js');
const App = load('src/formats/pt3.js');
const { isPT3, importPT3, exportPT3, parsePT3, writePT3 } = App.formats;
const { createSong, validateSong, pt3Compatibility, sequenceSong, renderRegisterFrames } = App.core;

const frame = (o) => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0, ...o });
const asLists = (frames) => frames.map((f) => Array.from(f));

// Assembles a PT3 file byte by byte from the layout in the specification
// (sections 2 to 5). It shares no code with the app.
function assemble(o) {
  const out = new Array(0xc9).fill(0x20);
  const text = (s, at) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
  if (o.vortex) text('Vortex Tracker II 1.0 module: ', 0);
  else { text('ProTracker 3.', 0); text(o.version === undefined ? '6' : String(o.version), 0x0d); text(' compilation of ', 0x0e); }
  text((o.title || '').padEnd(32), 0x1e);
  text(' by ', 0x3e);
  text((o.author || '').padEnd(32), 0x42);
  out[0x62] = 0x20;
  out[0x63] = o.table === undefined ? 1 : o.table;
  out[0x64] = o.speed === undefined ? 3 : o.speed;
  const positions = o.positions || [0];
  out[0x65] = positions.length;
  out[0x66] = o.loop || 0;
  for (let i = 0x67; i < 0xc9; i++) out[i] = 0;
  for (const p of positions) out.push(p * 3);
  out.push(0xff);
  const word = (at, v) => { out[at] = v & 0xff; out[at + 1] = v >> 8; };
  word(0x67, out.length);
  const table = out.length;
  for (let i = 0; i < o.patterns.length * 6; i++) out.push(0);
  o.patterns.forEach((streams, pi) => streams.forEach((bytes, c) => { word(table + pi * 6 + c * 2, out.length); out.push(...bytes); }));
  for (const [n, bytes] of Object.entries(o.samples || {})) { word(0x69 + n * 2, out.length); out.push(...bytes); }
  for (const [n, bytes] of Object.entries(o.ornaments || {})) { word(0xa9 + n * 2, out.length); out.push(...bytes); }
  return Uint8Array.from(out);
}

const PLAIN = [0, 1, 0x01, 0x8f, 0, 0];           // one line: tone on, volume 15, envelope held back
const EMPTY = (rows) => [0xb1, rows, 0xd0, 0x00];  // a channel with nothing in it

describe('recognising a PT3 file', () => {
  it('accepts both signatures and refuses everything else', () => {
    expect(isPT3(assemble({ patterns: [[EMPTY(1), EMPTY(1), EMPTY(1)]] }))).toBe(true);
    expect(isPT3(assemble({ vortex: true, patterns: [[EMPTY(1), EMPTY(1), EMPTY(1)]] }))).toBe(true);
    expect(isPT3(new TextEncoder().encode('ProTracker 3.6'))).toBe(false);        // too short
    expect(isPT3(new Uint8Array(400))).toBe(false);
    expect(isPT3(new TextEncoder().encode('ProTracker 2.' + ' '.repeat(300)))).toBe(false);
    expect(isPT3(null)).toBe(false);
    expect(isPT3('ProTracker 3.' + ' '.repeat(300))).toBe(false);                  // text is not a file
  });
});

describe('reading a file assembled by hand from the specification', () => {
  const channelA = [
    // every stream sets its line spacing first (specification section 17.1)
    0xb1, 0x01,
    // row 0: slide marker, envelope shape 10 period 300 with sample 2, noise 5, ornament 1, volume 12, note 48
    0x01, 0x1a, 0x01, 0x2c, 0x04, 0x25, 0x41, 0xcc, 0x80, /* slide: */ 0x02, 0xfc, 0xff,
    // row 1: each entry now lasts 3 lines; an empty line (rows 1, 2, 3)
    0xb1, 0x03, 0xd0,
    // row 4: speed, two markers with no effect (7, 6), portamento; sample 3; note 2 (rows 4, 5, 6).
    // The parameters are read last marker first (specification section 5).
    0x09, 0x07, 0x06, 0x02, 0xd3, 0x52, /* portamento: */ 0x01, 0xaa, 0xbb, 0x14, 0x00, /* speed: */ 0x05,
    // row 7: back to one line each; envelope off; note off
    0xb1, 0x01, 0xb0, 0xc0,
    // row 8: envelope shape 4 period 16; envelope slide, on/off, ornament position, sample position; no note
    0xb5, 0x00, 0x10, 0x08, 0x05, 0x04, 0x03, 0xd0, /* params: */ 0x02, 0x01, 0x03, 0x02, 0x02, 0x03, 0x00,
    // row 9: ornament 2 with sample 1 (which also switches the envelope off); note 1
    0xf2, 0x02, 0x51,
    // row 10: envelope off with sample 3; no note
    0x10, 0x06, 0xd0,
    0x00,
  ];
  const file = assemble({
    title: 'Hand made', author: 'Nobody', speed: 4, positions: [0, 0], loop: 1,
    patterns: [[channelA, EMPTY(11), [0xb1, 11, 0xaf, 0x00]]],
    samples: {
      1: [1, 2, 0xfa, 0x4d, 0xfe, 0xff, 0x0b, 0xb7, 0x02, 0x01],
      2: PLAIN,
      3: [0, 1, 0x81, 0x8f, 0, 0],
    },
    ornaments: { 0: [0, 1, 0], 1: [1, 3, 0, 0xfc, 7], 2: [0, 1, 12] },
  });
  const r = importPT3(file);

  it('reads the header', () => {
    expect(r.ok).toBe(true);
    expect(r.song).toMatchObject({ title: 'Hand made', author: 'Nobody', speed: 4, positions: [0, 0], loopPosition: 1 });
    expect(r.report).toMatchObject({ savedBy: 'Pro Tracker 3.6', version: 6, noteTable: 1, noteTableSet: 'both',
      patterns: 1, samples: 3, ornaments: 2, misalignedChannels: 0, warnings: [] });
    expect(validateSong(r.song, { firstNotes: false }).ok).toBe(true);
  });

  it('reads every pattern command and every effect', () => {
    // Each cell names its instrument by its id in the song's one sounds list (FMT-033); read here by
    // place, as the exports write it (core.instrumentsByPlace).
    expect(App.core.namesInstrumentById(r.song, App.core.positionCells(r.song.patterns[0])[0][0])).toBe(true);
    const [a, b, c] = App.core.positionCells(App.core.instrumentsByPlace(r.song).patterns[0]);
    expect(r.song.patterns[0].rows).toBe(11);
    expect(a).toEqual([
      { envelope: { shape: 10, period: 300 }, sample: 1, noise: 5, ornament: 1, volume: 12, note: 72,
        effects: [{ type: 'slide', delay: 2, step: -4 }] },
      null, null, null,
      { sample: 2, note: 26, effects: [{ type: 'portamento', delay: 1, step: 20 }, { type: 'speed', frames: 5 }] },
      null, null,
      { envelope: 'off', note: 'off' },
      { envelope: { shape: 4, period: 16 }, effects: [{ type: 'samplePosition', line: 2 }, { type: 'ornamentPosition', step: 1 },
        { type: 'onOff', on: 3, off: 2 }, { type: 'envelopeSlide', delay: 2, step: 3 }] },
      { ornament: 2, sample: 0, envelope: 'off', note: 25 },
      { envelope: 'off', sample: 2 },
    ]);
    expect(b).toEqual(Array(11).fill(null));
    expect(c).toEqual([{ note: 119, sample: 0 }, ...Array(10).fill(null)]);
  });

  it('reads every bit of a sample line', () => {
    // Read as the editors hold it (an imported instrument is held as lanes, FMT-032).
    expect(App.core.instrumentForm.editable(r.song.samples[0])).toEqual({ name: '', loop: 1, frames: [
      { tone: true, noise: true, env: true, volume: 13, pitch: -2, noiseOffset: -3, volumeSlide: 1, pitchAccumulates: true },
      { tone: false, noise: false, env: false, volume: 7, pitch: 258, noiseOffset: 0, volumeSlide: 0, envOffset: 5, offsetAccumulates: true },
    ] });
    expect(App.core.instrumentForm.editable(r.song.samples[1])).toEqual({ name: '', loop: 0, frames: [frame({})] });
    expect(App.core.instrumentForm.tableLines(r.song.samples[2]).frames[0].volumeSlide).toBe(-1);
  });

  it('reads ornaments as signed semitones, and keeps ornament 0 empty', () => {
    expect(r.song.ornaments).toEqual([
      { name: '', loop: 0, steps: [0] },
      { name: '', loop: 1, steps: [0, -4, 7] },
      { name: '', loop: 0, steps: [12] },
    ]);
  });

  it('maps notes by name: PT3 note n is note 24 + n, and the song keeps table 1', () => {
    const t = r.song.tuning;
    expect(t.kind).toBe('table');
    expect(t.firstNote).toBe(24);
    expect(t.periods.slice(0, 12)).toEqual([0xef8, 0xe10, 0xd60, 0xc80, 0xbd8, 0xb28, 0xa88, 0x9f0, 0x960, 0x8e0, 0x858, 0x7e0]);
    expect(t.periods[12]).toBe(0xef8 >> 1);
    expect(t.periods[95]).toBe(0x7e0 >> 7);
    expect([t.periods[23], t.periods[46]]).toEqual([1021, 266]);   // the two entries that are not the octave below halved
    expect(t.source).toEqual({ format: 'pt3', table: 1, version: 6 });
    // Row 0 plays PT3 note 48 with ornament step 0: table entry 48.
    expect((renderRegisterFrames(r.song)[0][0] | (renderRegisterFrames(r.song)[0][1] << 8))).toBe(t.periods[48]);
  });

  it('the song plays', () => {
    const q = sequenceSong(r.song);
    // Speed 4 for rows 0 to 3 (16 frames), then 5 from row 4 (7 rows, 35 frames).
    expect(q.rows[4].frame).toBe(16);
    expect(q.rows[11].frame).toBe(16 + 35);
  });
});

describe('versions, signatures and note tables', () => {
  const tiny = (o) => assemble({ patterns: [[EMPTY(1), EMPTY(1), EMPTY(1)]], samples: { 1: PLAIN }, ...o });

  it('a Vortex Tracker file is treated as version 6', () => {
    const r = importPT3(tiny({ vortex: true }));
    expect(r.report).toMatchObject({ savedBy: 'Vortex Tracker II', version: 6 });
    expect(r.song.meta.createdWith).toBe('Vortex Tracker II');
  });

  it('each note table is the measured one for the file\'s version, with nothing to report', () => {
    // A-4 (entry 45) and G-4 (entry 43) from the specification, section 18.1.
    const cases = [
      { table: 0, version: 3, set: 'old', a4: 230, g4: 259, name: 'PT3 note table 0 (Pro Tracker, older set)' },
      { table: 0, version: 6, set: 'new', a4: 231, g4: 259, name: 'PT3 note table 0 (Pro Tracker, newer set)' },
      { table: 1, version: 3, set: 'both', a4: 284, g4: 318, name: 'PT3 note table 1 (Sound Tracker)' },
      { table: 1, version: 6, set: 'both', a4: 284, g4: 318, name: 'PT3 note table 1 (Sound Tracker)' },
      { table: 2, version: 3, set: 'old', a4: 252, g4: 283, name: 'PT3 note table 2 (ASM / PSC, older set)' },
      { table: 2, version: 6, set: 'new', a4: 249, g4: 279, name: 'PT3 note table 2 (ASM / PSC, newer set)' },
      { table: 3, version: 3, set: 'old', a4: 245, g4: 275, name: 'PT3 note table 3 (Real, older set)' },
      { table: 3, version: 6, set: 'new', a4: 245, g4: 274, name: 'PT3 note table 3 (Real, newer set)' },
    ];
    for (const c of cases) {
      const r = importPT3(tiny({ table: c.table, version: c.version }));
      const label = `table ${c.table} version ${c.version}`;
      expect(r.report.noteTableSet, label).toBe(c.set);
      expect(r.report.warnings.filter((w) => w.includes('note table')), label).toEqual([]);
      expect([r.song.tuning.periods[45], r.song.tuning.periods[43]], label).toEqual([c.a4, c.g4]);
      expect(r.song.tuning.name, label).toBe(c.name);
      expect(r.song.tuning.source, label).toEqual({ format: 'pt3', table: c.table, version: c.version });
      expect(r.song.tuning.periods.length).toBe(96);
    }
  });

  it('the newer note tables start at version 3.4 (where the specification puts the change)', () => {
    expect(importPT3(tiny({ table: 2, version: 3 })).report.noteTableSet).toBe('old');
    expect(importPT3(tiny({ table: 2, version: 4 })).report.noteTableSet).toBe('new');
    expect(importPT3(tiny({ table: 2, vortex: true })).report.noteTableSet).toBe('new');
  });

  it('a file saved before 3.5 keeps the older volume table, with nothing to report', () => {
    for (const version of [3, 4]) {
      const r = importPT3(tiny({ version }));
      expect(r.report.version).toBe(version);
      expect(r.report.volumeTableSet).toBe('old');
      expect(r.report.warnings).toEqual([]);
      expect(r.song.volumeTable.name).toBe('PT3 volume table, older (before 3.5)');
      expect(r.song.volumeTable.source).toEqual({ format: 'pt3', version });
      expect(r.song.volumeTable.levels[2]).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2]);   // specification 18.2
      expect(validateSong(r.song, { firstNotes: false }).ok).toBe(true);
    }
    for (const o of [{ version: 5 }, { version: 6 }, { version: 7 }, { vortex: true }]) {
      const r = importPT3(tiny(o));
      expect(r.report.volumeTableSet).toBe('new');
      expect(r.song.volumeTable).toBe(undefined);
      expect(r.report.warnings).toEqual([]);
    }
  });

  it('a song with the older volume table plays by it', () => {
    // Channel volume 2, a sample line of volume 4: the older table gives 0, the newer 1.
    const stream = [0xb1, 0x01, 0xc2, 0x50, 0x00];
    const sample = { 1: [0, 1, 0x01, 0x84, 0, 0] };
    const play = (version) => renderRegisterFrames(parsePT3(assemble({ version, speed: 1, patterns: [[stream, EMPTY(1), EMPTY(1)]], samples: sample })))[0][8];
    expect([play(4), play(5), play(6)]).toEqual([0, 1, 1]);
  });

  it('writing such a song says nothing about volume, because the file keeps its version and so its table', () => {
    const old = parsePT3(tiny({ version: 4 }));
    const r = exportPT3(old);
    expect(r.ok).toBe(true);
    expect(r.bytes[0x0d]).toBe(0x34);                               // written with its own version (specification 16.1)
    expect(r.warnings).toEqual([]);
    expect(parsePT3(r.bytes).volumeTable).toEqual(old.volumeTable);
    expect(exportPT3(parsePT3(tiny({ version: 5 }))).warnings).toEqual([]);
  });

  it('what the header cannot hold is said as sentences and as ids', () => {
    const s = createSong({ title: 'A title that is far too long for PT3 to hold', author: 'Zoë' });
    const r = exportPT3(s);
    expect(r.notes.filter((x) => !x.id.startsWith('tuning'))).toEqual([
      { id: 'title-long', values: { max: 32 } },
      { id: 'plain-letters', values: {} },
    ]);
    expect(r.notes.length).toBe(r.warnings.length);
    const ym = load('src/formats/ym.js').formats.exportYM([[0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]], { title: 'Zoë' });
    expect(ym.notes).toEqual([{ id: 'plain-letters', values: {} }]);
  });

  it('only a song whose volume table the written version does not have is told so', () => {
    // The older table, but retuned to the app's tuning: written as 3.6, which has the newer table.
    const retuned = parsePT3(tiny({ version: 4 }));
    delete retuned.tuning;
    const r = exportPT3(retuned);
    expect(r.bytes[0x0d]).toBe(0x36);
    expect(r.warnings).toEqual(['This song uses the older PT3 volume table, and the file is written as version 3.6, which uses the newer one. ' +
      'Quiet sounds may be one step louder or softer.']);
    expect(r.notes).toEqual([{ id: 'volume-older', values: { v: 6 } }]);
    expect(parsePT3(r.bytes).volumeTable).toBe(undefined);
    // The other way round: a 3.4 song whose older table was taken away keeps its version, which means the older table.
    const stripped = parsePT3(tiny({ version: 4 }));
    delete stripped.volumeTable;
    const q = exportPT3(stripped);
    expect(q.bytes[0x0d]).toBe(0x34);
    expect(q.warnings).toEqual(['This song uses the app\'s own volume rule, and a PT3 file of version 3.4 always uses the older PT3 table. ' +
      'Quiet sounds may be one step louder or softer.']);
    expect(q.notes).toEqual([{ id: 'volume-own', values: { v: 4 } }]);
    // A table that is neither of PT3's two is told so in its own words.
    const odd = createSong();
    odd.volumeTable = { name: 'Flat', levels: Array.from({ length: 16 }, (_, cv) => Array(16).fill(cv)) };
    expect(exportPT3(odd).warnings.filter((w) => w.includes('volume'))).toEqual(['This song uses a volume table of its own, ' +
      'and a PT3 file of version 3.6 always uses the newer PT3 table. Quiet sounds may be one step louder or softer.']);
    expect(exportPT3(odd).notes.filter((x) => x.id.startsWith('volume'))).toEqual([{ id: 'volume-other', values: { v: 6, set: 'newer' } }]);
    // A table that happens to be the newer PT3 table, written as 3.6: the same thing, nothing to say.
    const same = createSong();
    same.volumeTable = { name: 'The rule, spelt out', levels: Array.from({ length: 16 }, (_, cv) => Array.from({ length: 16 }, (_, lv) => Math.round(cv * lv / 15))) };
    expect(exportPT3(same).warnings).toEqual([]);
    // Row 0 (channel volume 0) cannot be asked for in a PT3 file, so it does not count.
    same.volumeTable.levels[0][5] = 3;
    expect(exportPT3(same).warnings).toEqual([]);
  });

  it('from version 7 a tone slide with delay 0 moves every frame, so it is read as delay 1', () => {
    const stream = [0x01, 0x50, 0x00, 0x05, 0x00, 0x00];      // slide marker, note 0, params: delay 0, step 5
    const v6 = importPT3(assemble({ version: 6, patterns: [[stream, EMPTY(1), EMPTY(1)]], samples: { 1: PLAIN } }));
    const v7 = importPT3(assemble({ version: 7, patterns: [[stream, EMPTY(1), EMPTY(1)]], samples: { 1: PLAIN } }));
    expect(v6.song.patterns[0].channels['1A'][0].effects).toEqual([{ type: 'slide', delay: 0, step: 5 }]);
    expect(v7.song.patterns[0].channels['1A'][0].effects).toEqual([{ type: 'slide', delay: 1, step: 5 }]);
  });

  it('a bad table number, no positions, or a pattern table outside the file is refused', () => {
    expect(importPT3(tiny({ table: 9 })).ok).toBe(false);
    const noPositions = tiny({});
    noPositions[0xc9] = 0xff;
    expect(importPT3(noPositions).ok).toBe(false);
    const badTable = tiny({});
    badTable[0x67] = 0xff; badTable[0x68] = 0xff;
    expect(importPT3(badTable).ok).toBe(false);
  });

  it('small faults are repaired and reported, not refused', () => {
    const r = importPT3(tiny({ speed: 0, loop: 5 }));
    expect(r.ok).toBe(true);
    expect(r.song.speed).toBe(1);
    expect(r.song.loopPosition).toBe(0);
    expect(r.report.warnings.length).toBe(2);
    const loopy = importPT3(tiny({ samples: { 1: [7, 1, 0x01, 0x8f, 0, 0] }, ornaments: { 1: [9, 2, 0, 3] }, patterns: [[[0xb1, 0x01, 0x41, 0x50, 0x00], EMPTY(1), EMPTY(1)]] }));
    expect(App.core.instrumentForm.tableLines(loopy.song.samples[0]).loop).toBe(0);
    expect(loopy.song.ornaments[1].loop).toBe(1);
    expect(loopy.report.warnings.length).toBe(2);
  });

  it('each sentence of the report also comes as an id and its values, so the interface words it from its own table', () => {
    const r = importPT3(tiny({ speed: 0, loop: 5 }));
    expect(r.report.notes).toEqual([
      { id: 'loop-past-end', values: { n: 5 } },
      { id: 'speed-zero', values: {} },
    ]);
    const loopy = importPT3(tiny({ samples: { 1: [7, 1, 0x01, 0x8f, 0, 0] }, ornaments: { 1: [9, 2, 0, 3] }, patterns: [[[0xb1, 0x01, 0x41, 0x50, 0x00], EMPTY(1), EMPTY(1)]] }));
    expect(loopy.report.notes).toEqual([
      { id: 'sample-loop', values: { n: 1 } },
      { id: 'ornament-loop', values: { n: 1 } },
    ]);
    // One note for every sentence, in the same order, always.
    for (const x of [r, loopy]) expect(x.report.notes.length).toBe(x.report.warnings.length);
    expect(importPT3(tiny({})).report.notes).toEqual([]);
  });
});

describe('writing a PT3', () => {
  const song = () => {
    const s = createSong({ title: 'Writer', author: 'Me', rows: 8, speed: 5 });
    s.samples = [{ name: '', loop: 0, frames: [frame({})] },
      { name: '', loop: 1, frames: [frame({ noise: true, env: true, volume: 13, pitch: -2, noiseOffset: -3, volumeSlide: 1, pitchAccumulates: true }),
        frame({ tone: false, volume: 7, pitch: 258, envOffset: 5, offsetAccumulates: true })] }];
    s.ornaments.push({ name: '', loop: 1, steps: [0, -4, 7] });
    s.positions = [0, 0];
    s.loopPosition = 1;
    const [a, b] = App.core.positionCells(s.patterns[0]);
    a[0] = { note: 60, sample: 0, volume: 15 };
    a[4] = { note: 'off' };
    b[2] = { note: 72, sample: 1, ornament: 1, noise: 5, envelope: { shape: 10, period: 300 },
      effects: [{ type: 'slide', delay: 2, step: -4 }, { type: 'portamento', delay: 1, step: 20 }] };
    b[3] = { envelope: 'off', effects: [{ type: 'speed', frames: 3 }] };
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  };
  const bytes = writePT3(song());
  const word = (at) => bytes[at] | (bytes[at + 1] << 8);
  const ascii = (at, n) => String.fromCharCode(...bytes.slice(at, at + n));

  it('writes the header exactly as the specification lays it out', () => {
    expect(ascii(0, 13)).toBe('ProTracker 3.');
    expect(ascii(0x0d, 1)).toBe('6');
    expect(ascii(0x0e, 16)).toBe(' compilation of ');
    expect(ascii(0x1e, 32)).toBe('Writer'.padEnd(32));
    expect(ascii(0x3e, 4)).toBe(' by ');
    expect(ascii(0x42, 32)).toBe('Me'.padEnd(32));
    expect(bytes[0x62]).toBe(0x20);
    expect([bytes[0x63], bytes[0x64], bytes[0x65], bytes[0x66]]).toEqual([1, 5, 2, 1]);   // table, speed, positions, loop
    expect(Array.from(bytes.slice(0xc9, 0xcc))).toEqual([0, 0, 0xff]);                    // pattern 0 twice, then the end mark
    expect(word(0x67)).toBe(0xcc);                                                        // the pattern table follows
  });

  it('writes each channel as the bytes the specification gives for it', () => {
    const table = word(0x67);
    const stream = (c, n) => Array.from(bytes.slice(word(table + c * 2), word(table + c * 2) + n));
    // The song is in the app's tuning, so its notes are written 2 semitones
    // higher (spec section 16.1): note 60 becomes PT3 note 38, not 36.
    // A: lasts 4 lines (always first), sample 1, volume 15, note 38; note off (also 4 lines); end
    expect(stream(0, 7)).toEqual([0xb1, 0x04, 0xd1, 0xcf, 0x76, 0xc0, 0x00]);
    // B: an empty entry for rows 0 and 1; then row 2; then row 3 lasting to the end
    expect(stream(1, 29)).toEqual([
      0xb1, 0x02, 0xd0,
      // the markers last effect first, the parameters first effect first (section 10)
      0x02, 0x01, 0xbb, 0x01, 0x2c, 0xd2, 0x41, 0x25, 0xb1, 0x01, 0x82, /* slide */ 0x02, 0xfc, 0xff, /* portamento */ 0x01, 0, 0, 0x14, 0x00,
      0x09, 0xb0, 0xb1, 0x05, 0xd0, /* speed */ 0x03,
      0x00,
    ]);
    // C: nothing for all 8 rows
    expect(stream(2, 4)).toEqual([0xb1, 0x08, 0xd0, 0x00]);
  });

  it('writes samples and ornaments exactly, numbered from 1 and from 0', () => {
    const s1 = word(0x69 + 2), s2 = word(0x69 + 4);
    expect(word(0x69)).toBe(0);                                                           // PT3 sample 0 is not used
    expect(Array.from(bytes.slice(s1, s1 + 6))).toEqual([0, 1, 0x01, 0x8f, 0, 0]);
    expect(Array.from(bytes.slice(s2, s2 + 10))).toEqual([1, 2, 0xfa, 0x4d, 0xfe, 0xff, 0x0b, 0xb7, 0x02, 0x01]);
    const o0 = word(0xa9), o1 = word(0xa9 + 2);
    expect(Array.from(bytes.slice(o0, o0 + 3))).toEqual([0, 1, 0]);
    expect(Array.from(bytes.slice(o1, o1 + 5))).toEqual([1, 3, 0, 0xfc, 7]);
    expect(word(0xa9 + 4)).toBe(0);
  });

  it('what it writes reads back as the same patterns (notes 2 semitones higher), samples and ornaments', () => {
    const s = song();
    // Read with its instruments named by place (the song names them by id in its one list, FMT-033).
    const back = App.core.instrumentsByPlace(parsePT3(bytes));
    // The same patterns, with every note moved up by the shift the export chose.
    for (const ch of App.core.positionCells(s.patterns[0])) for (const cell of ch) if (cell && typeof cell.note === 'number') cell.note += 2;
    expect(back.patterns).toEqual(s.patterns);
    expect(back.ornaments).toEqual(s.ornaments);
    expect(App.core.instrumentForm.tableLines(back.samples[1]).frames[0]).toEqual({ tone: true, noise: true, env: true, volume: 13, pitch: -2, noiseOffset: -3, volumeSlide: 1, pitchAccumulates: true });
    expect([back.title, back.author, back.speed, back.positions, back.loopPosition]).toEqual(['Writer', 'Me', 5, [0, 0], 1]);
  });

  it('a song in the app\'s tuning is written in the nearest known table, with its notes moved to match, and says so', () => {
    const r = exportPT3(song());
    expect(r.ok).toBe(true);
    expect(r.tuning).toMatchObject({ table: 1, shift: 2, notes: 2 });
    expect(r.bytes[0x63]).toBe(1);
    // Worked out here, independently, from the table in the specification:
    // the song uses notes 60 and 72; written 2 higher they take table 1's
    // entries for PT3 notes 38 and 50.
    const table1 = [0xef8, 0xe10, 0xd60, 0xc80, 0xbd8, 0xb28, 0xa88, 0x9f0, 0x960, 0x8e0, 0x858, 0x7e0];
    const entry = (n) => table1[n % 12] >> Math.floor(n / 12);
    const appPeriod = (midi) => Math.round(1773400 / (16 * 440 * Math.pow(2, (midi - 69) / 12)));
    const cents = [[60, 38], [72, 50]].map(([midi, n]) => Math.abs(1200 * Math.log2(entry(n) / appPeriod(midi))));
    expect(r.tuning.largestCents).toBeCloseTo(Math.max(...cents), 9);
    expect(r.tuning.averageCents).toBeCloseTo((cents[0] + cents[1]) / 2, 9);
    expect(r.tuning.largestCents).toBeLessThan(25);                // a quarter of a semitone
    expect(r.warnings).toEqual([`Notes are written 2 semitones higher and the file names note table 1, so that it sounds the same in other players. Largest difference in pitch: ${Math.round(Math.max(...cents))} cents.`]);
    // The same sentence as an id and values, for the interface's own wording (help text Q.2).
    expect(r.notes).toEqual([{ id: 'tuning', values: { n: 2, way: 'higher', t: 1, c: Math.round(Math.max(...cents)) } }]);
    // A song that came from a PT3 keeps its table and its notes, and needs no report.
    const again = exportPT3(parsePT3(bytes));
    expect(again.warnings).toEqual([]);
    expect(again.tuning).toBe(null);
  });

  it('no other shift is closer, and without the shift the song would be two semitones out', () => {
    // The rule must really pick the nearest: check every shift by hand for one note.
    const table1 = [0xef8, 0xe10, 0xd60, 0xc80, 0xbd8, 0xb28, 0xa88, 0x9f0, 0x960, 0x8e0, 0x858, 0x7e0];
    const entry = (n) => table1[n % 12] >> Math.floor(n / 12);
    const app = Math.round(1773400 / (16 * 440));                  // A4, period 252
    const distance = (shift) => Math.abs(1200 * Math.log2(entry(45 + shift) / app));
    const best = [-12, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      .reduce((a, b) => (distance(b) < distance(a) ? b : a));
    expect(best).toBe(2);
    expect(distance(0)).toBeGreaterThan(190);                      // the old rule: about two semitones low
    const s = createSong({ rows: 2 });
    s.patterns[0].channels['1A'][0] = { note: 69, sample: 0 };
    expect(exportPT3(s).tuning).toMatchObject({ table: 1, shift: 2 });
    expect(exportPT3(s).tuning.largestCents).toBeCloseTo(distance(2), 9);
  });

  it('a song with no notes needs no shift and no report', () => {
    const r = exportPT3(createSong());
    expect(r.tuning).toBe(null);
    expect(r.warnings).toEqual([]);
  });

  // The rule worked out here, independently (D0k, 8 December 2026,
  // replacing specification 16.1's average): over the tables and every
  // shift from -12 to +12 that keeps every note within C-1 to B-8, the
  // smallest largest distance in cents; on a tie the smaller average, then
  // the smaller shift. A song in the app's own volume rule (these) is
  // written in the newer set only, as 3.6: 3.3 would also mean the older
  // volume table.
  const nearestThatFits = (notes) => {
    const appPeriod = (midi) => Math.round(1773400 / (16 * 440 * Math.pow(2, (midi - 69) / 12)));
    let best = null;
    let fitting = 0;
    for (const table of [0, 1, 2, 3]) {
      const periods = App.formats.PT3_NOTE_TABLES[table === 1 ? '1' : table + '-new'];
      for (let shift = -12; shift <= 12; shift++) {
        if (notes.some((n) => n + shift < 24 || n + shift > 119)) continue;
        fitting += 1;
        const cents = notes.map((n) => Math.abs(1200 * Math.log2(periods[n + shift - 24] / appPeriod(n))));
        const average = cents.reduce((a, b) => a + b, 0) / cents.length;
        const largest = Math.max(...cents);
        const better = best === null || largest < best.largest - 1e-9 || (Math.abs(largest - best.largest) <= 1e-9 &&
          (average < best.average - 1e-9 || (Math.abs(average - best.average) <= 1e-9 && Math.abs(shift) < Math.abs(best.shift))));
        if (better) best = { table, shift, average, largest };
      }
    }
    return { best, fitting };
  };
  const songOf = (notes) => {
    const s = createSong({ rows: notes.length });
    notes.forEach((note, row) => { s.patterns[0].channels['1A'][row] = row === 0 ? { note, sample: 0 } : { note }; });
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  };

  it('a table and shift that would push a note outside C-1 to B-8 is not considered: the nearest that fits is used', () => {
    // B-8, the top, with seven notes from the middle: 2 above B-8 does not exist.
    const notes = [119, 60, 62, 64, 65, 67, 69, 71];
    const r = exportPT3(songOf(notes));
    expect(r.ok).toBe(true);
    const want = nearestThatFits(notes).best;
    expect(want.shift <= 0).toBe(true);
    expect(r.tuning.version).toBe(6);
    expect(r.tuning).toMatchObject({ table: want.table, shift: want.shift, notes: 8 });
    expect(r.tuning.averageCents).toBeCloseTo(want.average, 9);
    expect(r.tuning.largestCents).toBeCloseTo(want.largest, 9);
    expect(r.bytes[0x63]).toBe(want.table);
    const written = parsePT3(r.bytes).patterns[0].channels['1A'].map((c) => c.note);
    expect(written).toEqual(notes.map((n) => n + want.shift));
    expect(written.every((n) => n >= 24 && n <= 119)).toBe(true);
  });

  it('the bottom note is treated the same way, and a song that fills the whole range is written unmoved', () => {
    const low = [24, 60, 62, 64, 65, 67, 69, 71];
    const r = exportPT3(songOf(low));
    const want = nearestThatFits(low).best;
    expect(want.shift >= 0).toBe(true);
    expect(r.tuning).toMatchObject({ table: want.table, shift: want.shift });
    const both = [24, 119, 60, 62];
    expect(nearestThatFits(both).fitting).toBe(4);                 // only "not moved" fits, in each of the four tables
    const b = exportPT3(songOf(both));
    expect(b.ok).toBe(true);
    expect(b.tuning.shift).toBe(0);
    expect(b.tuning.table).toBe(nearestThatFits(both).best.table);
  });

  it('200 songs of random notes: every one is written, with the table and shift worked out independently, and no note out of range', () => {
    const random = rng(1616);
    for (let i = 0; i < 200; i++) {
      const count = 1 + Math.floor(random() * 8);
      const notes = [...new Set(Array.from({ length: count }, () => 24 + Math.floor(random() * 96)))];
      const r = exportPT3(songOf(notes));
      expect(r.ok, notes.join(',')).toBe(true);
      const want = nearestThatFits(notes).best;
      expect([r.tuning.table, r.tuning.shift], notes.join(',')).toEqual([want.table, want.shift]);
      for (const cell of parsePT3(r.bytes).patterns[0].channels['1A']) {
        if (cell) expect(cell.note >= 24 && cell.note <= 119).toBe(true);
      }
    }
  });

  it('the rule chooses among the four tables a file of this version can name', () => {
    // The same top note with one middle note: now a different table, moved
    // the other way, is nearer on average, and the song can be written.
    const s = createSong({ rows: 2 });
    s.patterns[0].channels['1A'][0] = { note: 119, sample: 0 };
    s.patterns[0].channels['1A'][1] = { note: 60 };
    const r = exportPT3(s);
    expect(r.ok).toBe(true);
    expect(r.tuning).toMatchObject({ table: 3, shift: -1 });
    expect(r.bytes[0x63]).toBe(3);
    // Checked by hand for the middle note against every table and shift:
    // nothing is nearer to the app's C4 (period 424) than what was chosen
    // allows on average. Table 3, newer set, one lower: B-3 is 436.
    expect(parsePT3(r.bytes).tuning.periods[35]).toBe(436);
    expect(parsePT3(r.bytes).patterns[0].channels['1A'][1].note).toBe(59);
  });

  describe('which version the file carries (specification 16.1, version 1.7)', () => {
    // Three notes on channel A with a channel volume of 2, so both the note
    // table and the volume table of the version matter to what is heard.
    const stream = [0xb1, 0x01, 0xc2, 0x50 + 43, 0x50 + 23, 0x50 + 86, 0x00];
    const file = (o) => assemble({ speed: 2, patterns: [[stream, EMPTY(3), EMPTY(3)]], samples: { 1: [0, 1, 0x01, 0x84, 0, 0] }, ...o });
    const notVolume = (warnings) => warnings.filter((w) => !w.includes('volume'));

    for (const version of [3, 4, 5, 6, 7]) {
      for (const table of [0, 1, 2, 3]) {
        it(`a song imported from a 3.${version} file in table ${table} is written as 3.${version}, table ${table}, and plays exactly as before`, () => {
          const song = parsePT3(file({ version, table }));
          const r = exportPT3(song);
          expect(r.ok).toBe(true);
          expect(String.fromCharCode(...r.bytes.slice(0, 14))).toBe('ProTracker 3.' + version);
          expect(r.bytes[0x63]).toBe(table);
          expect(r.tuning).toBe(null);                              // nothing was moved
          expect(r.warnings).toEqual([]);                           // nothing to report, about pitch or volume
          const back = parsePT3(r.bytes);
          expect(back.tuning).toEqual(song.tuning);
          expect(back.volumeTable).toEqual(song.volumeTable);
          expect(back.patterns).toEqual(song.patterns);
          expect(asLists(renderRegisterFrames(heldSong(back)))).toEqual(asLists(renderRegisterFrames(heldSong(song))));
        });
      }
    }

    it('the older set of a table really is kept: G-4 in table 3 is 275 before 3.4 and 274 after', () => {
      const period = (bytes) => parsePT3(bytes).tuning.periods[43];
      expect(period(exportPT3(parsePT3(file({ version: 3, table: 3 }))).bytes)).toBe(275);
      expect(period(exportPT3(parsePT3(file({ version: 6, table: 3 }))).bytes)).toBe(274);
    });

    it('a song made in the app is written as 3.6', () => {
      const s = createSong({ rows: 2 });
      s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
      expect(String.fromCharCode(...writePT3(heldSong(s)).slice(0, 14))).toBe('ProTracker 3.6');
      expect(String.fromCharCode(...writePT3(createSong()).slice(0, 14))).toBe('ProTracker 3.6');
    });

    it('a Vortex Tracker file, which carries no version, is written as 3.6', () => {
      const r = exportPT3(parsePT3(file({ vortex: true, table: 2 })));
      expect(String.fromCharCode(...r.bytes.slice(0, 14))).toBe('ProTracker 3.6');
      expect(r.bytes[0x63]).toBe(2);
      expect(r.tuning).toBe(null);
    });

    it('an imported song that has been retuned is written in the nearest table of either set; still in the older volume table, the older set may be chosen, as 3.3', () => {
      // (D0k, 8 December 2026: all four tables in both sets; before, always 3.6.)
      // Back to the app's own tuning.
      const app = parsePT3(file({ version: 3, table: 2 }));
      delete app.tuning;
      const a = exportPT3(app);
      expect(String.fromCharCode(...a.bytes.slice(0, 13))).toBe('ProTracker 3.');
      expect(String.fromCharCode(a.bytes[13])).toBe(String(a.tuning.version));
      expect(typeof a.tuning.table).toBe('number');
      // One entry of its table changed: no longer the file's table, but its
      // older set is still the nearest: written as 3.3, table 3, unmoved.
      const edited = parsePT3(file({ version: 3, table: 3 }));
      edited.tuning.periods[43] = 276;
      const e = exportPT3(edited);
      expect(String.fromCharCode(...e.bytes.slice(0, 14))).toBe('ProTracker 3.3');
      expect(e.tuning).toMatchObject({ table: 3, shift: 0, version: 3 });
      expect(notVolume(e.warnings).length).toBe(1);
      expect(notVolume(e.warnings)[0]).toMatch(/^The file names note table 3 and the notes are written as they are\. PT3 players use that table's tuning\. Largest difference in pitch: \d+ cents?\.$/);
    });

    it('a version in the song that is not a single digit is not written: 3.6 is', () => {
      const s = parsePT3(file({ version: 5, table: 1 }));
      s.tuning.source.version = 12;
      expect(String.fromCharCode(...exportPT3(s).bytes.slice(0, 14))).toBe('ProTracker 3.6');
    });
  });

  it('keeps the note table number a song was imported with', () => {
    const imported = parsePT3(assemble({ table: 2, patterns: [[EMPTY(1), EMPTY(1), EMPTY(1)]], samples: { 1: PLAIN } }));
    expect(writePT3(heldSong(imported))[0x63]).toBe(2);
  });

  it('shortens long titles, replaces other alphabets with "?", and says so', () => {
    const s = createSong({ title: 'A title that is far too long to fit in a PT3 header', author: 'Émilie' });
    const r = exportPT3(s);
    expect(String.fromCharCode(...r.bytes.slice(0x1e, 0x3e))).toBe('A title that is far too long to ');
    expect(String.fromCharCode(...r.bytes.slice(0x42, 0x48))).toBe('?milie');
    expect(r.warnings.some((w) => w.includes('32'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('"?"'))).toBe(true);
  });

  // EXP-012 as narrowed on 25 November 2026: a song PT3 cannot play
  // exactly is refused with its reasons (as ids, for the interface's
  // wording); one it can play exactly is written, by the fitter where its
  // cells alone do not fit (tests/unit/formats/pt3-fit.test.js).
  it('refuses a song PT3 cannot play exactly, with the reasons, and writePT3 throws', () => {
    const next = createSong({ target: { machine: 'NEXT' } });
    expect(pt3Compatibility(next).compatible).toBe(false);
    const r = exportPT3(next);
    expect(r.ok).toBe(false);
    expect(r.reasons).toEqual([{ id: 'limit.chips', values: { n: 3 } }]);
    expect(r.bytes).toBe(undefined);
    expect(() => writePT3(heldSong(next))).toThrow('PT3');
    const wild = createSong({ rows: 2 });
    wild.patterns[0].channels['1A'][0] = { note: 60, effects: [{ type: 'slide', delay: 300, step: 1 }] };
    expect(exportPT3(wild).ok).toBe(false);
    expect(exportPT3(null).ok).toBe(false);
  });

  it('a song whose cells would come to more than 65,535 bytes is written by the fitter when it plays exactly', () => {
    const s = createSong();
    const full = () => ({ rows: 100, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => Array.from({ length: 100 }, (_, r) => (r === 0 ? { note: 60, sample: 0, volume: 15, noise: 3 } : { note: 60, volume: 15, noise: 3 })))) });
    s.patterns = Array.from({ length: 85 }, full);
    // Each stream written in full (bars: false, the writer as before).
    const r = exportPT3(s, { bars: false });
    expect(r.ok).toBe(true);
    expect(r.report.path).toBe('fitted');
    expect(r.bytes.length <= 65535).toBe(true);
    // With bar sharing (EXP-008) the 255 identical streams are stored once,
    // so the song's own cells fit; read back, only the tone periods differ
    // from the song (PT3's own tuning).
    const shared = exportPT3(s);
    expect(shared.ok).toBe(true);
    expect(shared.report.path).toBe('cells');
    expect(shared.bytes.length <= 65535).toBe(true);
    const a = renderRegisterFrames(heldSong(s));
    const b = renderRegisterFrames(parsePT3(shared.bytes));
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) for (let k = 6; k < 14; k++) if (b[i][k] !== a[i][k]) throw new Error(`frame ${i} register ${k}`);
  });
});

describe('line spacing (specification section 17.1)', () => {
  const NOTE = (n) => 0x50 + n;
  const file = (o) => assemble({ samples: { 1: PLAIN }, ornaments: { 0: [0, 1, 0] }, ...o });
  const notes = (channel) => channel.map((cell) => (cell ? cell.note : null));

  it('the writer sets the spacing at the very start of every channel of every pattern, even when it is 1', () => {
    const songs = readdirSync('tests/golden/fixtures').filter((f) => f.endsWith('.song.json'))
      .map((f) => JSON.parse(readFileSync(`tests/golden/fixtures/${f}`, 'utf8')));
    const busy = createSong({ rows: 4 });
    busy.patterns.push({ rows: 2, channels: App.core.songChips.cellsFrom([[{ note: 60, sample: 0, effects: [{ type: 'speed', frames: 3 }] }, { note: 62 }], [null, null], [null, { note: 'off' }]]) });
    busy.positions = [0, 1];
    songs.push(busy);
    let streams = 0;
    for (const song of songs) {
      const bytes = writePT3(heldSong(song));
      const word = (at) => bytes[at] | (bytes[at + 1] << 8);
      for (let n = 0; n < song.patterns.length; n++) {
        for (let c = 0; c < 3; c++) {
          const start = word(word(0x67) + n * 6 + c * 2);
          expect(bytes[start], `${song.title} pattern ${n} channel ${c}`).toBe(0xb1);
          expect(bytes[start + 1]).toBeGreaterThanOrEqual(1);
          streams += 1;
        }
      }
    }
    expect(streams).toBe(5 * 3 + 2 * 3);
    // spacing 1 is written too: the first entry of the busy pattern lasts one line
    const bytes = writePT3(heldSong(busy));
    const word = (at) => bytes[at] | (bytes[at + 1] << 8);
    const a = word(word(0x67) + 6);                               // pattern 1, channel A
    expect(Array.from(bytes.slice(a, a + 2))).toEqual([0xb1, 0x01]);
  });

  it('a channel that ends a line before any spacing is set reads nothing more in that pattern, and the report says so', () => {
    // The channel C of the first reference recording: an empty line first, then notes.
    const c = [0xd0, 0xd1, 0xcf, 0xb1, 0x04, NOTE(52), NOTE(55), NOTE(60), 0x00];
    const r = importPT3(file({ patterns: [[EMPTY(13), EMPTY(13), c]] }));
    expect(r.ok).toBe(true);
    expect(r.song.patterns[0].rows).toBe(13);
    expect(r.song.patterns[0].channels['1C']).toEqual(Array(13).fill(null));
    expect(r.report.unsetSpacing).toBe(1);
    expect(r.report.misalignedChannels).toBe(0);
    expect(r.report.warnings.length).toBe(1);
    expect(r.report.warnings[0]).toBe('1 channel ends a line before the file has set a line spacing. ' +
      'Other players stay silent on such a channel until a later pattern sets one, and the app does the same.');
    // With the spacing set first, the same notes are all there.
    const fixed = importPT3(file({ patterns: [[EMPTY(13), EMPTY(13), [0xb1, 0x01, ...c]]] }));
    expect(notes(fixed.song.patterns[0].channels['1C']).filter((n) => n !== null)).toEqual([76, 79, 84]);
    expect(fixed.report).toMatchObject({ unsetSpacing: 0, warnings: [] });
  });

  it('the spacing carries over from one pattern to the next', () => {
    const r = importPT3(file({ positions: [0, 1], patterns: [
      [EMPTY(4), EMPTY(4), [0xb1, 0x02, NOTE(0), NOTE(1), 0x00]],
      [EMPTY(4), EMPTY(4), [NOTE(2), NOTE(3), 0x00]],
    ] }));
    expect(notes(r.song.patterns[0].channels['1C'])).toEqual([24, null, 25, null]);
    expect(notes(r.song.patterns[1].channels['1C'])).toEqual([26, null, 27, null]);
    expect(r.report).toMatchObject({ unsetSpacing: 0, misalignedChannels: 0, loopDiffers: false, warnings: [] });
  });

  it('a spacing set on a line the pattern never reaches is not carried over', () => {
    // Channel C would set a spacing of 1 on its fifth line, but channel A ends the pattern after four.
    const r = importPT3(file({ positions: [0, 1], patterns: [
      [EMPTY(4), EMPTY(4), [0xb1, 0x02, NOTE(0), NOTE(1), 0xb1, 0x01, NOTE(5), 0x00]],
      [EMPTY(4), EMPTY(4), [NOTE(2), NOTE(3), 0x00]],
    ] }));
    expect(notes(r.song.patterns[1].channels['1C'])).toEqual([26, null, 27, null]);
  });

  it('a pattern reached with two different spacings becomes two patterns in the song', () => {
    const relying = [EMPTY(4), EMPTY(4), [NOTE(2), NOTE(3), NOTE(4), NOTE(5), 0x00]];
    const setter = [EMPTY(4), EMPTY(4), [0xb1, 0x02, NOTE(0), NOTE(1), 0x00]];
    const r = importPT3(file({ positions: [1, 0, 1, 1], loop: 2, patterns: [setter, relying] }));
    expect(r.ok).toBe(true);
    expect(r.song.positions).toEqual([1, 0, 2, 2]);
    expect(r.song.patterns.length).toBe(3);
    expect(notes(r.song.patterns[1].channels['1C'])).toEqual([26, null, null, null]);   // nothing set yet: one line, then a long wait
    expect(notes(r.song.patterns[2].channels['1C'])).toEqual([26, null, 27, null]);     // two lines each
    expect(r.report.unsetSpacing).toBe(1);
    expect(r.report.splitPatterns).toBe(1);
    expect(r.report.warnings).toContain('1 pattern plays two ways depending on what came before it, so it is kept as two patterns.');
    expect(r.report.loopDiffers).toBe(false);
    expect(validateSong(r.song, { firstNotes: false }).ok).toBe(true);
    // Two such patterns: the plural.
    const two = importPT3(file({ positions: [1, 2, 0, 1, 2], loop: 3, patterns: [setter, relying, relying] }));
    expect(two.report.splitPatterns).toBe(2);
    expect(two.report.warnings).toContain('2 patterns play two ways depending on what came before them, so each is kept as two patterns.');
    expect(two.report.warnings.some((w) => w.startsWith('2 channels end a line before'))).toBe(true);
    // The three that have the design's own wording (help text Q.1), with their counts.
    expect(two.report.notes.filter((x) => x.id === 'unset-spacing')).toEqual([{ id: 'unset-spacing', values: { n: 2 } }]);
    expect(two.report.notes.filter((x) => x.id === 'split-pattern')).toEqual([{ id: 'split-pattern', values: { n: 2 } }]);
  });

  it('says so when the loop would bring a different spacing than the first time round', () => {
    const relying = [EMPTY(4), EMPTY(4), [NOTE(2), NOTE(3), 0x00]];
    const setter = [EMPTY(4), EMPTY(4), [0xb1, 0x02, NOTE(0), NOTE(1), 0x00]];
    const r = importPT3(file({ positions: [1, 0], patterns: [setter, relying] }));
    expect(r.report.loopDiffers).toBe(true);
    expect(r.report.notes.filter((x) => x.id === 'loop-differs')).toEqual([{ id: 'loop-differs', values: {} }]);
    expect(r.report.warnings).toContain('A channel carries a different line spacing into the loop than it had the first time, ' +
      'so other players change the song after it loops. The app keeps the first way.');
    // The same order with the loop after the first position: nothing to report.
    const fine = importPT3(file({ positions: [0, 1], loop: 1, patterns: [setter, relying] }));
    expect(fine.report).toMatchObject({ loopDiffers: false, warnings: [] });
  });

  it('none of the six real songs relies on a spacing it has not set', () => {
    for (const f of readdirSync('tests/golden/pt3').filter((x) => x.endsWith('.pt3'))) {
      const r = importPT3(readFileSync(`tests/golden/pt3/${f}`));
      expect(r.report.unsetSpacing, f).toBe(0);
      expect(r.report.loopDiffers, f).toBe(false);
    }
  });
});

describe('round trips', () => {
  const names = readdirSync('tests/golden/fixtures').filter((f) => f.endsWith('.song.json')).map((f) => f.replace('.song.json', ''));
    // The fixtures are in PT3 note table 1. The same song in the app's own
  // tuning, for the export rule that moves the notes (spec section 16.1).
  const appTuned = (name) => { const s = fixture(name); delete s.tuning; return s; };

  it.each(names)('the fixture song %s is in PT3 tuning: it is written with its notes as they are, and the PT3 plays exactly as the fixture does', (name) => {
    // This is what lets a reference player's recording of the PT3 file be
    // compared with what the app plays for the fixture itself.
    const song = fixture(name);
    const out = exportPT3(song);
    expect(out.ok).toBe(true);
    expect(out.tuning).toBe(null);
    expect(out.bytes[0x63]).toBe(1);                              // names note table 1
    const back = parsePT3(out.bytes);
    // Its instruments named by place, as the fixture names them (the song names them by id, FMT-033).
    expect(App.core.instrumentsByPlace(back).patterns).toEqual(song.patterns);
    expect(back.tuning.periods).toEqual(song.tuning.periods);
    expect(asLists(renderRegisterFrames(heldSong(back)))).toEqual(asLists(renderRegisterFrames(heldSong(song))));
  });

  it.each(names)('the fixture song %s: once it is a PT3 song, out to PT3 and back plays identically', (name) => {
    // The first trip turns the app-tuned song into a PT3-tuned song. For
    // a song whose tuning is a PT3 table the round trip must be exact:
    // every register of every frame (spec section 10).
    const first = importPT3(writePT3(appTuned(name)));
    expect(first.report.misalignedChannels).toBe(0);
    const second = parsePT3(writePT3(first.song));
    expect(second.patterns).toEqual(first.song.patterns);
    expect(second.tuning).toEqual(first.song.tuning);
    expect(asLists(renderRegisterFrames(heldSong(second)))).toEqual(asLists(renderRegisterFrames(first.song)));
  });

  it.each(names)('the fixture song %s: a second trip changes nothing', (name) => {
    const once = writePT3(appTuned(name));
    const twice = writePT3(parsePT3(once));
    expect(Array.from(twice)).toEqual(Array.from(once));
  });

  it.each(names)('the fixture song %s, in the app\'s tuning: after a trip through PT3 only the tone periods differ', (name) => {
    const song = appTuned(name);
    expect(exportPT3(song).tuning).toMatchObject({ table: 1, shift: 2 });
    const a = renderRegisterFrames(heldSong(song));
    const b = renderRegisterFrames(parsePT3(writePT3(heldSong(song))));
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) {
      for (let r = 6; r < 14; r++) expect(b[i][r], `frame ${i} register ${r}`).toBe(a[i][r]);
    }
  });

  it('and the tone periods differ by no more than the export reported', () => {
    // envelope-bass and tones use plain notes with no ornament, slide or
    // pitch offset, so each frame's tone period is one of the song's notes.
    for (const name of ['envelope-bass', 'tones']) {
      const song = appTuned(name);
      const out = exportPT3(song);
      const a = renderRegisterFrames(heldSong(song));
      const b = renderRegisterFrames(parsePT3(out.bytes));
      let largest = 0;
      let compared = 0;
      for (let i = 0; i < a.length; i++) {
        for (let ch = 0; ch < 3; ch++) {
          const pa = a[i][ch * 2] | (a[i][ch * 2 + 1] << 8);
          const pb = b[i][ch * 2] | (b[i][ch * 2 + 1] << 8);
          if (pa === 0 || pb === 0) continue;
          largest = Math.max(largest, Math.abs(1200 * Math.log2(pb / pa)));
          compared += 1;
        }
      }
      expect(compared).toBeGreaterThan(100);
      expect(largest, name).toBeLessThanOrEqual(out.tuning.largestCents + 1e-9);
      expect(largest, name).toBeCloseTo(out.tuning.largestCents, 9);    // and the report is not an overestimate
      expect(largest).toBeLessThan(25);
    }
  });
});

describe('the six real songs', () => {
  const DIR = 'tests/golden/pt3';
  const expected = {
    'moonlight.pt3': { title: 'MOONLIGHT', savedBy: 'Pro Tracker 3.5', table: 1, speed: 5, positions: 14, loop: 4, sha: '07d8dfca70dc2ef1f5b08fc299070c883cdf1d367e2ed896cf64b001bca4b724' },
    'summer.pt3': { title: 'SUMMER', savedBy: 'Pro Tracker 3.5', table: 1, speed: 3, positions: 22, loop: 0, sha: '9fa42610c21c80f4c81498f90eaf4ec88cd25826ca2230790d4a7d380ca5e041' },
    'timeup.pt3': { title: 'TIME UP', savedBy: 'Pro Tracker 3.5', table: 1, speed: 3, positions: 24, loop: 0, sha: '8f1bad883689e3734d0a61aa26db8b353ff7bfde13328f460af6fbb3ee009ab9' },
    'under_the_sun.pt3': { title: 'Under the Sun', savedBy: 'Vortex Tracker II', table: 2, speed: 6, positions: 22, loop: 0, sha: '0f219c063e1df0da74c939bad244e26d7c9f33a4f049dbf7ee5e13eba5ed4464' },
    'enchanted_woods.pt3': { title: 'Enchanted Woods', savedBy: 'Vortex Tracker II', table: 2, speed: 3, positions: 40, loop: 0, sha: 'fa92eb0b354a316e79526c215bbf43dfadb6041279b9270ec43eee4af92104c9' },
    'proper_summer.pt3': { title: 'Proper Summer', savedBy: 'Vortex Tracker II', table: 2, speed: 3, positions: 38, loop: 37, sha: 'a63a355055d3d3c6ddfa14d50da11c2b55bb4132c799a3bbe4cf7a9d506632e3' },
  };
  const files = Object.keys(expected);
  const read = (f) => readFileSync(`${DIR}/${f}`);

  it('are the six files listed with their sources, unchanged', () => {
    expect(readdirSync(DIR).filter((f) => f.endsWith('.pt3')).sort()).toEqual([...files].sort());
    for (const f of files) expect(createHash('sha256').update(read(f)).digest('hex'), f).toBe(expected[f].sha);
  });

  it.each(files)('%s loads with the right title, speed, positions and note table', (f) => {
    const e = expected[f];
    const r = importPT3(read(f));
    expect(r.ok).toBe(true);
    expect(isPT3(read(f))).toBe(true);
    expect(r.song.title).toBe(e.title);
    expect(r.song.speed).toBe(e.speed);
    expect(r.song.positions.length).toBe(e.positions);
    expect(r.song.loopPosition).toBe(e.loop);
    expect(r.report).toMatchObject({ savedBy: e.savedBy, noteTable: e.table, noteTableSet: e.table === 1 ? 'both' : 'new' });
    expect(validateSong(r.song, { firstNotes: false }).ok).toBe(true);
    expect(pt3Compatibility(r.song).compatible).toBe(true);
    // Every note table is known: there is nothing to report.
    expect(r.report.warnings).toEqual([]);
  });

  it.each(files)('%s: every channel of every pattern ends exactly where its pattern does', (f) => {
    // This holds only if every command and every effect was read with the
    // right number of bytes, all the way through the file.
    expect(importPT3(read(f)).report.misalignedChannels).toBe(0);
  });

  it.each(files)('%s plays for as long as its rows and speeds say, with only values the chip has', (f) => {
    const song = parsePT3(read(f));
    const q = sequenceSong(heldSong(song));
    const first = q.loop.carried ? q.loopFrame : q.frames.length;
    // Lower bound: every row lasts at least one frame. Most rows last `speed`.
    const rows = song.positions.reduce((n, p) => n + song.patterns[p].rows, 0);
    expect(first).toBeGreaterThanOrEqual(rows);
    let sounding = 0;
    for (const fr of q.frames) {
      expect(fr[1] <= 15 && fr[3] <= 15 && fr[5] <= 15 && fr[6] <= 31 && fr[7] <= 0x3f).toBe(true);
      expect(fr[8] <= 31 && fr[9] <= 31 && fr[10] <= 31).toBe(true);
      if (fr[8] || fr[9] || fr[10]) sounding += 1;
    }
    expect(sounding).toBeGreaterThan(q.frames.length / 2);
  });

  it.each(files)('%s: written out again and read back, it plays identically', (f) => {
    const song = parsePT3(read(f));
    // Each block whole (bars: false): the same patterns come back.
    const back = parsePT3(exportPT3(song, { bars: false }).bytes);
    expect(back.patterns).toEqual(song.patterns);
    expect(asLists(renderRegisterFrames(heldSong(back)))).toEqual(asLists(renderRegisterFrames(heldSong(song))));
    // With repeated bars stored once (EXP-008): the same frames.
    const barred = parsePT3(writePT3(heldSong(song)));
    expect(asLists(renderRegisterFrames(heldSong(barred)))).toEqual(asLists(renderRegisterFrames(heldSong(song))));
    expect(writePT3(heldSong(song))[0x63]).toBe(expected[f].table);
  });
});

describe('damaged files', () => {
  const real = readFileSync('tests/golden/pt3/moonlight.pt3');

  it('a file cut short at any point is refused or repaired, never a crash', () => {
    for (let length = 0; length < real.length; length += 37) {
      const r = importPT3(real.slice(0, length));
      expect(typeof r.ok).toBe('boolean');
      if (r.ok) expect(validateSong(r.song, { firstNotes: false }).ok).toBe(true);
      else expect(typeof r.error).toBe('string');
    }
  });

  it('500 files with random bytes changed are each refused or give a valid song', () => {
    const random = rng(2026);
    let opened = 0;
    for (let n = 0; n < 500; n++) {
      const copy = Uint8Array.from(real);
      const changes = 1 + Math.floor(random() * 6);
      for (let k = 0; k < changes; k++) copy[Math.floor(random() * copy.length)] = Math.floor(random() * 256);
      const r = importPT3(copy);
      if (r.ok) {
        opened += 1;
        expect(validateSong(r.song, { firstNotes: false }).ok).toBe(true);
        expect(() => renderRegisterFrames(r.song)).not.toThrow();
      } else {
        expect(typeof r.error).toBe('string');
      }
    }
    expect(opened).toBeGreaterThan(50);     // most small changes still give a playable song
  });

  it('parsePT3 throws for a file that is not a PT3; importPT3 does not', () => {
    expect(() => parsePT3(new Uint8Array(10))).toThrow('not a PT3');
    expect(importPT3(new Uint8Array(10))).toEqual({ ok: false, error: 'The file is not a PT3 song.' });
    expect(importPT3(null).ok).toBe(false);
    expect(importPT3('text').ok).toBe(false);
  });
});
