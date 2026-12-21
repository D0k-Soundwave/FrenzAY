// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001. Spec: docs/specs/pt3-spec.md, section 18. The note tables and
// volume tables a PT3 player supplies. They were measured and written into
// the specification; the app's copy must be that, value for value. The
// tables are read here from the specification's own text, so a slip in
// either place shows.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const { PROBES, noteProbe, readNoteProbe, volumeProbe, readVolumeProbe } = require('../../../scripts/pt3-probes.js');
const App = load('src/formats/pt3.js');
const { formats, core } = App;

// The tables of section 18, in the order they appear: seven note tables
// (8 rows of 12) and two volume tables (15 rows of 16).
const spec = readFileSync('docs/specs/pt3-spec.md', 'utf8');
// Section 18 only: it runs to the next section's heading, or to the end.
const from = spec.indexOf('## 18.');
const next = spec.indexOf('\n## ', from + 1);
const section = spec.slice(from, next < 0 ? spec.length : next);
const inSpec = section.split(/\n\*\*/).slice(1)
  .map((block) => ({
    title: block.slice(0, block.indexOf('**')),
    rows: block.split('\n').filter((l) => /^\| \d+ \|/.test(l)).map((l) => l.split('|').slice(2, -1).map((c) => Number(c.trim()))),
  }))
  .filter((t) => t.rows.length > 0);
const specTable = (pattern) => {
  const found = inSpec.filter((t) => pattern.test(t.title));
  if (found.length !== 1) throw new Error(`${pattern}: ${found.length} tables in the specification`);
  return found[0].rows;
};
const NOTE_TABLES = [
  { key: '0-old', number: 0, version: 3, set: 'old', title: /^Table 0.*older/ },
  { key: '0-new', number: 0, version: 6, set: 'new', title: /^Table 0.*newer/ },
  { key: '1', number: 1, version: 6, set: 'both', title: /^Table 1/ },
  { key: '2-old', number: 2, version: 3, set: 'old', title: /^Table 2.*older/ },
  { key: '2-new', number: 2, version: 6, set: 'new', title: /^Table 2.*newer/ },
  { key: '3-old', number: 3, version: 3, set: 'old', title: /^Table 3.*older/ },
  { key: '3-new', number: 3, version: 6, set: 'new', title: /^Table 3.*newer/ },
];

describe('the specification\'s tables', () => {
  it('are nine: seven note tables of 8 x 12 and two volume tables of 15 x 16', () => {
    expect(inSpec.length).toBe(9);
    for (const t of NOTE_TABLES) {
      const rows = specTable(t.title);
      expect(rows.length).toBe(8);
      expect(rows.every((r) => r.length === 12 && r.every((v) => Number.isInteger(v) && v >= 1 && v <= 4095))).toBe(true);
    }
    for (const title of [/^Older table/, /^Newer table/]) {
      const rows = specTable(title);
      expect(rows.length).toBe(15);
      expect(rows.every((r) => r.length === 16 && r.every((v) => Number.isInteger(v) && v >= 0 && v <= 15))).toBe(true);
    }
  });
});

describe('note tables', () => {
  it.each(NOTE_TABLES)('table $key is the specification\'s, value for value', (t) => {
    const want = specTable(t.title).flat();
    expect(formats.PT3_NOTE_TABLES[t.key]).toEqual(want);
    const got = formats.pt3NoteTable(t.number, t.version);
    expect(got.periods).toEqual(want);
    expect(got.set).toBe(t.set);
  });

  it('every table falls, or holds, from each note to the next, and fits the chip\'s 12 bits', () => {
    for (const key of Object.keys(formats.PT3_NOTE_TABLES)) {
      const t = formats.PT3_NOTE_TABLES[key];
      expect(t.length, key).toBe(96);
      for (let i = 1; i < 96; i++) expect(t[i] <= t[i - 1], `${key} entry ${i}`).toBe(true);
      expect(t[0] <= 4095 && t[95] >= 1, key).toBe(true);
    }
    expect(Object.keys(formats.PT3_NOTE_TABLES).sort()).toEqual(['0-new', '0-old', '1', '2-new', '2-old', '3-new', '3-old']);
  });

  it('the older set is used up to version 3.3 and the newer from 3.4; table 1 is one table', () => {
    for (const number of [0, 2, 3]) {
      for (let version = 0; version <= 9; version++) {
        expect(formats.pt3NoteTable(number, version).set, `table ${number} version ${version}`).toBe(version <= 3 ? 'old' : 'new');
      }
    }
    for (let version = 0; version <= 9; version++) {
      expect(formats.pt3NoteTable(1, version).set).toBe('both');
      expect(formats.pt3NoteTable(1, version).periods).toEqual(formats.PT3_NOTE_TABLES['1']);
    }
  });

  it('the older and newer sets differ where the measurements say: 45, 93 and 1 entries', () => {
    const differ = (a, b) => formats.PT3_NOTE_TABLES[a].filter((v, i) => v !== formats.PT3_NOTE_TABLES[b][i]).length;
    expect([differ('0-old', '0-new'), differ('2-old', '2-new'), differ('3-old', '3-new')]).toEqual([45, 93, 1]);
  });

  it('table 1 is its first octave halved, octave by octave, except B-2 and A#-4', () => {
    const t = formats.PT3_NOTE_TABLES['1'];
    const odd = [];
    for (let i = 12; i < 96; i++) if (t[i] !== (t[i - 12] >> 1) && !(i - 12 === 23 || i - 12 === 46)) odd.push(i);
    expect(odd).toEqual([23, 46]);
    expect([t[23], t[46]]).toEqual([1021, 266]);
    // The octaves above the two odd entries carry on from the halved values, not from the odd ones.
    expect([t[35], t[58]]).toEqual([504, 133]);
  });

  it('gives a fresh copy each time, and nothing for a table number that does not exist', () => {
    const a = formats.pt3NoteTable(2, 6);
    a.periods[0] = 1;
    expect(formats.pt3NoteTable(2, 6).periods[0]).toBe(3344);
    expect(formats.pt3NoteTable(4, 6)).toBe(null);
    expect(formats.pt3NoteTable(-1, 6)).toBe(null);
  });

  it.each(PROBES.filter((p) => p.kind === 'notes'))('the probe $name, played by the app, reads back as the specification\'s table', (p) => {
    // The whole chain: header bytes, reader, tuning, sequencer, and the probe reader.
    const base = require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/tones.song.json', 'utf8')));
    const played = core.sequenceSong(formats.parsePT3(noteProbe(formats, base, p.table, p.version)));
    const frames = played.loop.carried ? played.frames.slice(0, played.loopFrame) : played.frames;
    const read = readNoteProbe(frames);
    expect(read.problems).toEqual([]);
    const t = NOTE_TABLES.find((x) => x.number === p.table && (x.set === 'both' || x.set === (p.version <= 3 ? 'old' : 'new')));
    expect(read.periods).toEqual(specTable(t.title).flat());
  });
});

describe('volume tables', () => {
  const older = specTable(/^Older table/);
  const newer = specTable(/^Newer table/);

  it('both are the specification\'s, value for value, with a silent row for channel volume 0', () => {
    expect(formats.PT3_VOLUME_TABLES.old.slice(1)).toEqual(older);
    expect(formats.PT3_VOLUME_TABLES.new.slice(1)).toEqual(newer);
    expect(formats.PT3_VOLUME_TABLES.old[0]).toEqual(new Array(16).fill(0));
    expect(formats.PT3_VOLUME_TABLES.new[0]).toEqual(new Array(16).fill(0));
    expect(formats.PT3_VOLUME_TABLES.old.length).toBe(16);
  });

  it('the newer table is channel volume x line volume / 15 to the nearest, on every pair; the sequencer\'s rule is the same', () => {
    for (let cv = 0; cv <= 15; cv++) {
      for (let lv = 0; lv <= 15; lv++) {
        expect(formats.PT3_VOLUME_TABLES.new[cv][lv], `${cv} x ${lv}`).toBe(Math.round(cv * lv / 15));
        expect(core.scaleVolume(cv, lv)).toBe(formats.PT3_VOLUME_TABLES.new[cv][lv]);
      }
    }
  });

  it('the older table differs from the newer on 50 pairs, never by more than one step, and never at full channel volume', () => {
    let differ = 0;
    for (let cv = 1; cv <= 15; cv++) {
      for (let lv = 0; lv <= 15; lv++) {
        const gap = Math.abs(older[cv - 1][lv] - newer[cv - 1][lv]);
        expect(gap <= 1, `${cv} x ${lv}`).toBe(true);
        if (gap) differ += 1;
      }
    }
    expect(differ).toBe(50);
    expect(older[14]).toEqual(newer[14]);
  });

  it('the older table is used up to version 3.4 and the newer from 3.5', () => {
    for (let version = 0; version <= 9; version++) {
      const t = formats.pt3VolumeTable(version);
      expect(t.set, `version ${version}`).toBe(version <= 4 ? 'old' : 'new');
      expect(t.table).toEqual(formats.PT3_VOLUME_TABLES[t.set]);
    }
    const copy = formats.pt3VolumeTable(4);
    copy.table[5][5] = 99;
    expect(formats.pt3VolumeTable(4).table[5][5]).toBe(1);
  });

  it.each(PROBES.filter((p) => p.kind === 'volume'))('the probe $name, played by the app, reads back as the specification\'s table', (p) => {
    const base = require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/tones.song.json', 'utf8')));
    const played = core.sequenceSong(formats.parsePT3(volumeProbe(formats, base, p.version)));
    const frames = played.loop.carried ? played.frames.slice(0, played.loopFrame) : played.frames;
    const read = readVolumeProbe(frames);
    expect(read.problems).toEqual([]);
    expect(read.table.slice(1)).toEqual(p.version <= 4 ? older : newer);
  });
});
