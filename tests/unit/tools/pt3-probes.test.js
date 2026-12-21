// SPDX-License-Identifier: GPL-3.0-or-later
// The probe songs that measure a PT3 player's note and volume tables, and
// the readers that turn a recording back into a table. What they report goes
// into the specification, so they are tested: played through the app, whose
// tables are known, each probe must read back as exactly those tables.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const { PROBES, noteProbe, volumeProbe, readNoteProbe, readVolumeProbe, FRAMES_PER_NOTE } = require('../../../scripts/pt3-probes.js');
const { tablesReport } = require('../../../scripts/read-pt3-probes.js');
load('src/formats/psg.js');
const App = load('src/formats/pt3.js');
const { formats, core } = App;

const base = require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/tones.song.json', 'utf8')));
const firstPass = (q) => (q.loop.carried ? q.frames.slice(0, q.loopFrame) : q.frames);
const play = (bytes) => firstPass(core.sequenceSong(formats.parsePT3(bytes)));
const copy = (frames) => frames.map((f) => Uint8Array.from(f));

describe('the probe files', () => {
  it('are the seven note tables and two volume tables asked for, and three at the versions where the tables may change', () => {
    expect(PROBES.map((p) => `${p.name} ${p.kind} t${p.table} 3.${p.version}`)).toEqual([
      'notes-t0-old notes t0 3.3', 'notes-t2-old notes t2 3.3', 'notes-t3-old notes t3 3.3',
      'notes-t0-new notes t0 3.6', 'notes-t1 notes t1 3.6', 'notes-t2-new notes t2 3.6', 'notes-t3-new notes t3 3.6',
      'volume-old volume t1 3.4', 'volume-new volume t1 3.6',
      'notes-t1-old notes t1 3.3', 'notes-t0-v34 notes t0 3.4', 'volume-v35 volume t1 3.5',
    ]);
  });

  it.each(PROBES)('$name carries its table number and version in the header and reads as a valid song', (p) => {
    const bytes = p.kind === 'notes' ? noteProbe(formats, base, p.table, p.version) : volumeProbe(formats, base, p.version);
    expect(String.fromCharCode(...bytes.slice(0, 14))).toBe('ProTracker 3.' + p.version);
    expect(bytes[0x63]).toBe(p.table);
    const r = formats.importPT3(bytes);
    expect(r.ok).toBe(true);
    expect(r.report).toMatchObject({ version: p.version, noteTable: p.table, unsetSpacing: 0, misalignedChannels: 0, loopDiffers: false });
    expect(core.validateSong(r.song).ok).toBe(true);
  });
});

describe('the note probe', () => {
  const bytes = noteProbe(formats, base, 1, 6);
  const song = formats.parsePT3(bytes);

  it('asks for all 96 notes once, lowest first, on channel A, with nothing that could move the pitch', () => {
    const cells = song.positions.flatMap((p) => song.patterns[p].channels['1A']);
    expect(cells.map((c) => c.note)).toEqual(Array.from({ length: 96 }, (_, n) => 24 + n));
    expect(cells.every((c) => !c.effects && c.ornament === undefined && c.envelope === undefined)).toBe(true);
    expect(core.instrumentForm.tableLines(song.samples[0]).frames).toEqual([{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }]);
    expect(song.ornaments).toEqual([{ name: '', loop: 0, steps: [0] }]);
    for (const p of song.positions) {
      expect(song.patterns[p].channels['1B'].every((c) => c === null)).toBe(true);
      expect(song.patterns[p].channels['1C'].every((c) => c === null)).toBe(true);
    }
    expect(song.speed).toBe(FRAMES_PER_NOTE);
  });

  it('played by the app, reads back as exactly the app\'s note table 1', () => {
    const frames = play(bytes);
    expect(frames.length).toBe(96 * FRAMES_PER_NOTE);
    const r = readNoteProbe(frames);
    expect(r.problems).toEqual([]);
    expect(r.periods).toEqual(base.tuning.periods);
  });

  it('reads back the table the song was played in, whatever it is', () => {
    // The same probe with every period changed: the reading follows the player, not the file.
    const other = formats.parsePT3(bytes);
    other.tuning.periods = other.tuning.periods.map((v, i) => v + 96 - i);
    const r = readNoteProbe(firstPass(core.sequenceSong(heldSong(other))));
    expect(r.problems).toEqual([]);
    expect(r.periods).toEqual(other.tuning.periods);
  });

  it('reads a recording written the way a reference player writes it (marks at the start of frames)', () => {
    const frames = play(bytes);
    const body = [];
    const last = new Array(13).fill(-1);
    for (const f of frames) {
      body.push(0xff);
      for (let r = 0; r < 13; r++) if (f[r] !== last[r]) { body.push(r, f[r]); last[r] = f[r]; }
    }
    const file = Uint8Array.from([0x50, 0x53, 0x47, 0x1a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...body]);
    expect(readNoteProbe(formats.readPSG(file)).periods).toEqual(base.tuning.periods);
  });

  it('says so when the recording is short, a note is not steady, the volume is wrong or the table does not fall', () => {
    const frames = play(bytes);
    const short = readNoteProbe(frames.slice(0, 100));
    expect(short.problems[0]).toContain('100 frames; 384 are needed');
    expect(short.periods.slice(0, 25)).toEqual(base.tuning.periods.slice(0, 25));
    expect(short.periods[25]).toBe(null);

    const wobble = copy(frames);
    wobble[4 * 10 + 2][0] ^= 1;
    expect(readNoteProbe(wobble).problems.some((t) => t.includes('Note 10') && t.includes('not steady'))).toBe(true);

    const quiet = copy(frames);
    quiet[4 * 20][8] = 9;
    expect(readNoteProbe(quiet).problems.some((t) => t.includes('Note 20') && t.includes('volume'))).toBe(true);

    const shifted = copy(frames.slice(4));                 // a recording that starts one note late
    expect(readNoteProbe(shifted).problems.length).toBeGreaterThan(0);

    const rising = copy(frames);
    for (let i = 4 * 50; i < 4 * 51; i++) { rising[i][0] = 0xff; rising[i][1] = 0x0f; }
    expect(readNoteProbe(rising).problems.some((t) => t.includes('Note 50 has a longer period'))).toBe(true);
  });
});

describe('the volume probe', () => {
  const bytes = volumeProbe(formats, base, 6);
  const frames = play(bytes);

  it('is 240 frames: 15 channel volumes, 16 line volumes each', () => {
    expect(frames.length).toBe(15 * 16);
  });

  it('played by the app, reads back as the app\'s rule for every pair: channel x line / 15, to the nearest', () => {
    const r = readVolumeProbe(frames);
    expect(r.problems).toEqual([]);
    expect(r.table[0]).toBe(null);                         // channel volume 0 cannot be written in a PT3
    let cells = 0;
    for (let cv = 1; cv <= 15; cv++) {
      for (let lv = 0; lv <= 15; lv++) {
        expect(r.table[cv][lv], `channel ${cv}, line ${lv}`).toBe(Math.round(cv * lv / 15));
        cells += 1;
      }
    }
    expect(cells).toBe(240);
  });

  it('each pair is where the frame number says: frame 16 x (channel volume - 1) + line volume', () => {
    const changed = copy(frames);
    changed[16 * (7 - 1) + 9][8] = 14;                     // channel volume 7, line volume 9, on channel A only
    const r = readVolumeProbe(changed);
    expect(r.table[7][9]).toBe(14);
    expect(r.problems).toEqual(['Channel volume 7, line volume 9: channel A gives 14, channel B gives 4.']);
  });

  it('says so when the recording is short or uses the envelope', () => {
    expect(readVolumeProbe(frames.slice(0, 50)).problems[0]).toContain('50 frames; 240 are needed');
    const env = copy(frames);
    env[3][8] |= 16;
    expect(readVolumeProbe(env).problems.some((t) => t.includes('envelope'))).toBe(true);
  });
});

describe('the report of all nine', () => {
  // Stand-ins for recordings: what the app itself plays for each probe.
  const recordings = {};
  for (const p of PROBES) {
    const bytes = p.kind === 'notes' ? noteProbe(formats, base, p.table, p.version) : volumeProbe(formats, base, p.version);
    recordings[p.name] = play(bytes);
  }
  const text = tablesReport(recordings, { table1: base.tuning.periods });

  it('prints seven note tables of 96 values and two volume tables of 15 rows', () => {
    for (const p of PROBES) expect(text).toContain(`## ${p.name}`);
    const t1 = text.split('## notes-t1')[1].split('## ')[0];
    expect(t1).toContain('3832 3600 3424 3200 3032 2856 2696 2544 2400 2272 2136 2016');
    expect(t1).toContain('EF8 E10 D60 C80 BD8 B28 A88 9F0 960 8E0 858 7E0');
    expect(t1).toContain('no problems');
    const vol = text.split('## volume-new')[1].split('## ')[0];
    expect(vol).toContain('15 |  0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15');
    expect(vol).toContain(' 1 |  0  0  0  0  0  0  0  0  1  1  1  1  1  1  1  1');
  });

  it('compares the old and new sets, table 1 with the app\'s, and the new volume table with the rule', () => {
    expect(text).toContain('notes-t1 against the app\'s table 1: all 96 the same');
    expect(text).toContain('volume-new against the rule (channel x line / 15, to the nearest): all 240 the same');
    expect(text).toContain('volume-old against volume-new: 50 of 240 differ');
    // The app has the older and the newer set of tables 0, 2 and 3, as measured.
    expect(text).toContain('notes-t0-old against notes-t0-new: 45 of 96 differ');
    expect(text).toContain('notes-t2-old against notes-t2-new: 93 of 96 differ');
    expect(text).toContain('notes-t3-old against notes-t3-new: 1 of 96 differ: entry 43 (G-4) 275 against 274');
    // The three that find where the tables change: the app follows the specification,
    // so 3.4 has the newer notes and 3.5 the newer volume table.
    expect(text).toContain('notes-t1-old against notes-t1: all 96 the same');
    expect(text).toContain('notes-t0-v34 against notes-t0-old: 45 of 96 differ');
    expect(text).toContain('notes-t0-v34 against notes-t0-new: all 96 the same');
    expect(text).toContain('volume-v35 against volume-old: 50 of 240 differ');
    expect(text).toContain('volume-v35 against volume-new: all 240 the same');
  });

  it('names a recording that is missing, and still reports the others', () => {
    const some = { ...recordings };
    delete some['notes-t3-old'];
    const t = tablesReport(some, { table1: base.tuning.periods });
    expect(t).toContain('## notes-t3-old\nNo recording');
    expect(t).toContain('## notes-t3-new');
    expect(t).toContain('notes-t3-old against notes-t3-new: cannot be compared');
  });

  it('counts and lists the entries that differ', () => {
    const odd = { ...recordings, 'notes-t1': copy(recordings['notes-t1']) };
    for (let i = 4 * 23; i < 4 * 24; i++) { odd['notes-t1'][i][0] = 1008 & 0xff; odd['notes-t1'][i][1] = 1008 >> 8; }
    const t = tablesReport(odd, { table1: base.tuning.periods });
    expect(t).toContain('notes-t1 against the app\'s table 1: 1 of 96 differ: entry 23 (B-2) 1008 against 1021');
  });
});
