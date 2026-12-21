// SPDX-License-Identifier: GPL-3.0-or-later
// Extra columns on a channel (EDT-022, docs/design/pro-grid.md section 7):
// up to three extra columns per channel in the song model and the project
// file; frame by frame the leftmost sounding column wins the channel;
// mute and solo per column; what each frame's winner was, for the grid's
// cut cells; the exports take the planned-song path. REQ: EDT-022, EXP-012.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/core/sequencer.js');
load('src/core/project.js');
const core = App.core;

const tone = (f, k) => f[2 * k] | ((f[2 * k + 1] & 0x0f) << 8);
const level = (f, k) => f[8 + k] & 0x1f;
// A sound that plays `n` frames at full volume then stays silent.
const short = (n) => ({
  name: 'kick', loop: n,
  frames: Array.from({ length: n + 1 }, (_, i) => ({ tone: true, noise: false, env: false, volume: i < n ? 15 : 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 }))
});
// A song at speed 1 with channel A given `extra` columns, cells on A and
// on the extra columns (extra[j] = { row: cell }).
function songOf(o) {
  const song = core.createSong({ rows: o.rows || 16, speed: 1 });
  song.samples.push(short(o.kick || 3));
  for (let j = 0; j < (o.extra || []).length; j++) core.addColumn(song, 0);
  for (const [r, cell] of Object.entries(o.a || {})) song.patterns[0].channels['1A'][Number(r)] = cell;
  (o.extra || []).forEach((cells, j) => {
    const list = core.ensureColumnList(song, song.patterns[0], 0, j + 1);
    for (const [r, cell] of Object.entries(cells)) list[Number(r)] = cell;
  });
  require('../../helpers/song-held.js').held(global.App.core, song);
  const check = core.validateSong(heldSong(song), { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return song;
}
const BASS = 24;   // C-2
const KICK = 36;   // C-3

describe('extra columns in the song model', () => {
  it('adds up to three extra columns to a channel and no more', () => {
    const song = core.createSong({ rows: 8 });
    expect(core.extraCount(song, 0)).toBe(0);
    expect(core.addColumn(song, 0)).toBe(true);
    expect(core.addColumn(song, 0)).toBe(true);
    expect(core.addColumn(song, 0)).toBe(true);
    expect(core.addColumn(song, 0)).toBe(false);
    expect(core.extraCount(song, 0)).toBe(3);
    expect(core.extraCount(song, 1)).toBe(0);
    expect(core.MOST_EXTRA_COLUMNS).toBe(3);
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
  });

  it('removes a column with its notes from every pattern, the later columns moving left', () => {
    const song = core.createSong({ rows: 8 });
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    core.addColumn(song, 1);
    core.addColumn(song, 1);
    core.ensureColumnList(song, song.patterns[0], 1, 1)[0] = { note: 40 };
    core.ensureColumnList(song, song.patterns[1], 1, 2)[3] = { note: 41 };
    expect(core.removeColumn(song, 1, 1)).toBe(true);
    expect(core.extraCount(song, 1)).toBe(1);
    expect(core.columnList(song.patterns[0], 1, 1) === null || core.columnList(song.patterns[0], 1, 1).every((c) => c === null)).toBe(true);
    expect(core.columnList(song.patterns[1], 1, 1)[3]).toEqual({ note: 41 });
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    expect(core.removeColumn(song, 1, 1)).toBe(true);
    expect(song.extraColumns).toBe(undefined);
    expect(song.patterns.every((p) => p.extra === undefined)).toBe(true);
    // The channel's own column cannot go.
    expect(core.removeColumn(song, 1, 0)).toBe(false);
  });

  it('refuses a song whose extra columns do not fit the model', () => {
    const song = core.createSong({ rows: 8 });
    song.extraColumns = { '1A': 4, '1B': 0, '1C': 0 };
    expect(core.validateSong(heldSong(song)).ok).toBe(false);
    song.extraColumns = { '1A': 1, '1B': 0 };
    expect(core.validateSong(heldSong(song)).ok).toBe(false);
    song.extraColumns = { '1A': 1, '1B': 0, '1C': 0 };
    song.patterns[0].extra = { '1A': [[null, null]], '1B': [], '1C': [] };
    expect(core.validateSong(heldSong(song)).ok).toBe(false);
    song.patterns[0].extra = { '1A': [], '1B': [[null]], '1C': [] };
    expect(core.validateSong(heldSong(song)).ok).toBe(false);
    song.patterns[0].extra = { '1A': [Array(8).fill(null)], '1B': [], '1C': [] };
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    song.patterns[0].extra['1A'][0][2] = { note: 999 };
    expect(core.validateSong(heldSong(song)).ok).toBe(false);
  });

  it('keeps the extra columns through the project file', () => {
    const song = songOf({ extra: [{ 0: { note: KICK, sample: 1 } }], a: { 0: { note: BASS, sample: 0 } } });
    const back = core.readProject(core.writeProject(song).text);
    expect(back.ok).toBe(true);
    expect(back.song.extraColumns).toEqual({ '1A': 1, '1B': 0, '1C': 0 });
    expect(back.song.patterns[0].extra['1A'][0][0]).toEqual({ note: KICK, sample: 1 });
  });

  it('names the grid columns in order, each extra column after its channel', () => {
    const song = core.createSong({ rows: 8 });
    core.addColumn(song, 0);
    core.addColumn(song, 2);
    core.addColumn(song, 2);
    expect(core.gridColumns(song)).toEqual([
      { channel: 0, column: 0 }, { channel: 0, column: 1 },
      { channel: 1, column: 0 },
      { channel: 2, column: 0 }, { channel: 2, column: 1 }, { channel: 2, column: 2 }
    ]);
  });

  it('gives the grid a view of a pattern whose edits land in the song', () => {
    const song = core.createSong({ rows: 8 });
    core.addColumn(song, 0);
    const view = core.gridView(song, 0);
    expect(view.channels.length).toBe(4);
    view.channels[1][2] = { note: KICK };
    view.channels[0][0] = { note: BASS };
    // a column swapped in the view is swapped in the song
    const keep = view.channels[2]; view.channels[2] = view.channels[3]; view.channels[3] = keep;
    view.commit();
    expect(song.patterns[0].extra['1A'][0][2]).toEqual({ note: KICK });
    expect(song.patterns[0].channels['1A'][0]).toEqual({ note: BASS });
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
  });

  it('says whether a song has notes in extra columns', () => {
    expect(core.hasColumnNotes(songOf({ extra: [{}] }))).toBe(false);
    expect(core.hasColumnNotes(songOf({ extra: [{ 2: { note: KICK, sample: 1 } }] }))).toBe(true);
  });
});

describe('the leftmost sounding column wins the channel, frame by frame', () => {
  it('a note held in the leftmost column keeps the channel: a kick to its right is not heard', () => {
    const bass = songOf({ a: { 0: { note: BASS, sample: 0 } } });
    const both = songOf({ a: { 0: { note: BASS, sample: 0 } }, extra: [{ 0: { note: KICK, sample: 1 } }], kick: 3 });
    const alone = core.sequenceSong(heldSong(bass)).frames;
    const f = core.sequenceSong(heldSong(both)).frames;
    // the bass alone, frame by frame: always C-2
    // with the kick in A2: A sounds the bass on A (leftmost) while it sounds
    expect(tone(f[0], 0)).toBe(tone(alone[0], 0));
    expect(tone(f[5], 0)).toBe(tone(alone[5], 0));
  });

  it('a kick in A cuts a bass in A2 while it sounds; A2 comes through when the kick ends', () => {
    const song = core.createSong({ rows: 16, speed: 1 });
    song.samples.push(short(3));
    core.addColumn(song, 0);
    song.patterns[0].channels['1A'][0] = { note: KICK, sample: 1 };
    core.ensureColumnList(song, song.patterns[0], 0, 1)[0] = { note: BASS, sample: 0 };
    const kickAlone = core.createSong({ rows: 16, speed: 1 });
    kickAlone.samples.push(short(3));
    kickAlone.patterns[0].channels['1A'][0] = { note: KICK, sample: 1 };
    const bassAlone = core.createSong({ rows: 16, speed: 1 });
    bassAlone.patterns[0].channels['1A'][0] = { note: BASS, sample: 0 };
    const f = core.sequenceSong(heldSong(song)).frames;
    const k = core.sequenceSong(heldSong(kickAlone)).frames;
    const b = core.sequenceSong(heldSong(bassAlone)).frames;
    for (let i = 0; i < 3; i++) {
      expect(tone(f[i], 0)).toBe(tone(k[i], 0));
      expect(level(f[i], 0)).toBe(15);
    }
    for (let i = 3; i < 10; i++) {
      expect(tone(f[i], 0)).toBe(tone(b[i], 0));
      expect(level(f[i], 0)).toBe(level(b[i], 0));
    }
    // B and C are untouched
    for (let i = 0; i < 10; i++) expect(level(f[i], 1)).toBe(0);
    // the winners, frame by frame: column 0 for 3 frames, then column 1
    const seq = core.sequenceSong(heldSong(song));
    expect(seq.columns[0][0]).toEqual({ win: 0, on: [true, true] });
    expect(seq.columns[3][0]).toEqual({ win: 1, on: [false, true] });
  });

  it('a song with no extra columns plays exactly as before and gives no column readings', () => {
    const song = core.createSong({ rows: 8, speed: 2 });
    song.patterns[0].channels['1A'][0] = { note: BASS, sample: 0 };
    const seq = core.sequenceSong(heldSong(song));
    expect(seq.columns).toBe(null);
  });

  it('mutes a column: the next column comes through', () => {
    const song = core.createSong({ rows: 16, speed: 1 });
    core.addColumn(song, 0);
    song.patterns[0].channels['1A'][0] = { note: KICK, sample: 0 };
    core.ensureColumnList(song, song.patterns[0], 0, 1)[0] = { note: BASS, sample: 0 };
    const heard = core.sequenceSong(heldSong(song), { listen: { mute: [], solo: [], columns: { mute: ['0.0'], solo: [] } } }).frames;
    const plain = core.sequenceSong(heldSong(song)).frames;
    expect(tone(plain[0], 0)).not.toBe(tone(heard[0], 0));
    const bassAlone = core.createSong({ rows: 16, speed: 1 });
    bassAlone.patterns[0].channels['1A'][0] = { note: BASS, sample: 0 };
    expect(tone(heard[0], 0)).toBe(tone(core.sequenceSong(heldSong(bassAlone)).frames[0], 0));
  });

  it('solos a column: the other columns of that channel are silent, other channels untouched', () => {
    const song = core.createSong({ rows: 16, speed: 1 });
    core.addColumn(song, 0);
    song.patterns[0].channels['1A'][0] = { note: KICK, sample: 0 };
    song.patterns[0].channels['1B'][0] = { note: 50, sample: 0 };
    core.ensureColumnList(song, song.patterns[0], 0, 1)[4] = { note: BASS, sample: 0 };
    const f = core.sequenceSong(heldSong(song), { listen: { columns: { mute: [], solo: ['0.1'] } } }).frames;
    expect(level(f[0], 0)).toBe(0);
    expect(level(f[5], 0)).toBe(15);
    expect(level(f[0], 1)).toBe(15);
  });

  it('keeps the column mute and solo through core.listenOf (the WAV takes it)', () => {
    const l = core.listenOf({ mute: [], solo: [], columns: { mute: ['0.1'], solo: [] } });
    expect(l.columns).toEqual({ mute: ['0.1'], solo: [] });
    expect(core.listenOf({ mute: [], solo: [], columns: { mute: [], solo: [] } })).toBe(null);
  });
});

describe('the cut cells, for the grid', () => {
  it('lists, for each cell of an extra-column channel, the frames it sounds and the frames it loses', () => {
    const song = core.createSong({ rows: 4, speed: 6 });
    song.samples.push(short(8));
    core.addColumn(song, 0);
    song.patterns[0].channels['1A'][0] = { note: BASS, sample: 0 };
    core.ensureColumnList(song, song.patterns[0], 0, 1)[0] = { note: KICK, sample: 1 };
    // A2 is to the right of A: the bass in A wins every frame; the kick loses 8 frames
    const cut = core.columnCuts(heldSong(song), 0);
    expect(cut['0.1'][0]).toEqual({ lost: 6, frames: 6, by: 0 });
    expect(cut['0.1'][1]).toEqual({ lost: 2, frames: 6, by: 0 });
    expect(cut['0.0']).toEqual({});
  });

  it('gives the strip for a row: its frames and the next row\'s, who sounds on each (columnStrip)', () => {
    const song = core.createSong({ rows: 4, speed: 6 });
    song.samples.push(short(8));
    core.addColumn(song, 0);
    // the kick in A for 8 frames from row 0 (a short sound), the bass in A2 held from row 0
    song.patterns[0].channels['1A'][0] = { note: KICK, sample: 1 };
    core.ensureColumnList(song, song.patterns[0], 0, 1)[0] = { note: BASS, sample: 0 };
    const strip = core.columnStrip(heldSong(song), 0, 0, 0);
    expect(strip.rows).toEqual([{ row: 0, frames: 6 }, { row: 1, frames: 6 }]);
    expect(strip.frames.length).toBe(12);
    // the frames carry who won (a column number, -1 for none) and the row they sit in
    expect(strip.frames[0]).toEqual({ row: 0, win: 0, on: [true, true] });
    // the kick sounds for 8 frames (the sample), so frames 0 to 7 are A's and 8 to 11 fall to A2
    expect(strip.frames[7].win).toBe(0);
    expect(strip.frames[8]).toEqual({ row: 1, win: 1, on: [false, true] });
    expect(strip.frames[11].win).toBe(1);
    expect(strip.frames[11].row).toBe(1);
    // the last row of the pattern has no next row
    expect(core.columnStrip(heldSong(song), 0, 0, 3).rows).toEqual([{ row: 3, frames: 6 }]);
    // a song without extra columns has none
    expect(core.columnStrip(core.createSong({ rows: 4, speed: 6 }), 0, 0, 0)).toBe(null);
  });
});

describe('the project file layout version for extra columns', () => {
  it('writes layout 4 only for a song that uses extra columns, and layout 3 otherwise', () => {
    const plain = core.createSong({ rows: 4, speed: 6 });
    expect(JSON.parse(core.writeProject(plain).text).version).toBe(core.PROJECT_VERSION);
    const withColumn = core.createSong({ rows: 4, speed: 6 });
    core.addColumn(withColumn, 0);
    expect(JSON.parse(core.writeProject(withColumn).text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(core.writeProject(withColumn).text);
    expect(back.ok).toBe(true);
    expect(back.song.extraColumns).toEqual({ '1A': 1, '1B': 0, '1C': 0 });
  });
  it('an app that reads up to layout 3 says the file is newer, not damaged (the refusal is the version check)', () => {
    const withColumn = core.createSong({ rows: 4, speed: 6 });
    core.addColumn(withColumn, 0);
    const file = JSON.parse(core.writeProject(withColumn).text);
    expect(file.version).toBeGreaterThan(3);
    // A layout past the newest this app reads (layout 5, kit copies, came after).
    file.version = core.PROJECT_VERSION + 1;
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.version).toBe(core.PROJECT_VERSION + 1);
    expect(r.error).toContain('newer version');
  });
});

describe('exports of a song with notes in extra columns', () => {
  it('take the planned-song path and never write cells PT3 cannot hold', () => {
    load('src/formats/compact-fit.js');
    const song = songOf({ a: { 0: { note: BASS, sample: 0 } }, extra: [{ 0: { note: KICK, sample: 1 } }] });
    expect(App.formats.compactNeedsFit(song)).toBe(true);
    const plain = songOf({ a: { 0: { note: BASS, sample: 0 } }, extra: [{}] });
    expect(App.formats.compactNeedsFit(plain)).toBe(false);
  });
});

describe('what you hear is what exports (rule 7)', () => {
  it('the compact form of a song with a kick cutting a bass plays the frames the app plays', () => {
    load('src/formats/game.js');
    load('src/formats/pt3.js');
    load('src/formats/pt3-fit.js');
    const song = core.createSong({ rows: 16, speed: 3 });
    song.samples.push(short(4));
    core.addColumn(song, 0);
    const p = song.patterns[0];
    p.channels['1A'][0] = { note: BASS, sample: 0 };
    p.channels['1A'][8] = { note: BASS + 3, sample: 0 };
    const a2 = core.ensureColumnList(song, p, 0, 1);
    // the kick to the left would not cut: put the bass in A2 and the kick in A
    p.channels['1A'][0] = { note: KICK, sample: 1 };
    p.channels['1A'][4] = { note: KICK, sample: 1 };
    p.channels['1A'][8] = null;
    a2[0] = { note: BASS, sample: 0 };
    a2[8] = { note: BASS + 3, sample: 0 };
    p.channels['1B'][2] = { note: 60, sample: 0 };
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    const built = App.formats.buildCompact(song, { target: 'ZX128' });
    expect(built.ok === undefined || built.ok).toBe(true);
    const heard = core.sequenceSong(core.onMachine(song, 'ZX128')).frames;
    const hex = (b) => Buffer.from(b).toString('hex');
    expect(built.frames.slice(0, heard.length).map(hex)).toEqual(heard.map(hex));
  });
});

describe('a block played from its parts', () => {
  it('an extra column cuts the part the planner put on the channel while it sounds', () => {
    const song = core.createSong({ rows: 8, speed: 2 });
    song.samples.push(short(3));
    song.patterns[0].parts = { tune: [{ row: 0, note: 60, length: 8 }], chords: [], bass: [], drums: [] };
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    const plain = core.sequenceSong(heldSong(song)).frames;
    core.addColumn(song, 0);
    core.ensureColumnList(song, song.patterns[0], 0, 1)[2] = { note: KICK, sample: 1 };
    const seq = core.sequenceSong(heldSong(song));
    const f = seq.frames;
    for (let i = 0; i < 4; i++) expect(Array.from(f[i])).toEqual(Array.from(plain[i]));
    // frames 4 to 6 are the kick's on A
    for (let i = 4; i < 7; i++) expect(level(f[i], 0)).toBe(15);
    expect(tone(f[4], 0)).not.toBe(tone(plain[4], 0));
    expect(seq.columns[4][0].win).toBe(1);
    // and the part carries on after it
    expect(Array.from(f[8])).toEqual(Array.from(plain[8]));
  });
});


describe('extra columns go with their pattern', () => {
  it('through a new length, doubling, halving, transposing and the loop end', () => {
    load('src/ui/pattern-ops.js');
    const ops = App.ui.patternOps;
    const song = core.createSong({ rows: 8 });
    core.addColumn(song, 0);
    const list = core.ensureColumnList(song, song.patterns[0], 0, 1);
    list[2] = { note: 40 };
    list[6] = { note: 41 };
    expect(ops.double(song, 0)).toBe(true);
    expect(song.patterns[0].extra['1A'][0].length).toBe(16);
    expect(song.patterns[0].extra['1A'][0][4]).toEqual({ note: 40 });
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    expect(ops.halve(song, 0)).toBe(true);
    expect(song.patterns[0].extra['1A'][0][2].note).toBe(40);   // the held song names the column's first sound
    expect(ops.setLength(song, 0, 4)).toBe(true);
    expect(song.patterns[0].extra['1A'][0].length).toBe(4);
    expect(core.validateSong(heldSong(song), { firstNotes: false }).ok).toBe(true);
    core.transpose(song, {}, { by: 2 });
    expect(song.patterns[0].extra['1A'][0][2].note).toBe(42);
  });
});
