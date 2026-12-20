// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-030, FMT-029. Chip and channel is the one native address: the
// project file names every channel by its chip, counted from 1, and its
// letter (1A, 1B, 1C, 2A ...): the cells (pattern.channels), the extra
// columns (pattern.extra, song.extraColumns) and every song setting that
// names a channel (song.planner.channels). The virtual part is v1. The song
// accessors (core.songChips) are the one place that knows the addresses and
// list a song's in order. A project file in the old form (any layout before
// the address form) is turned away with a plain message, never a throw.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/core/project.js');
load('src/core/columns.js');
load('src/core/virtual.js');
load('src/formats/pt3.js');
load('src/ui/strings-en.js');
const core = App.core;
const S = core.songChips;
const ROOT = path.join(__dirname, '..', '..', '..');

const songOf = (chips) => core.createSong({ rows: 4, speed: 6, target: { machine: 'ZX128', chips } });
const fileOf = (song) => JSON.parse(core.writeProject(song).text);
const roundTrip = (song) => core.readProject(core.writeProject(song).text);

describe('the song accessors know every address', () => {
  it('a one-chip song has 1A, 1B and 1C, in order', () => {
    expect(S.addresses(songOf(1))).toEqual(['1A', '1B', '1C']);
  });
  it('a two-chip song addresses 2A to 2C after 1A to 1C', () => {
    expect(S.addresses(songOf(2))).toEqual(['1A', '1B', '1C', '2A', '2B', '2C']);
  });
  it('turns a position into its address and back', () => {
    [[0, '1A'], [1, '1B'], [2, '1C'], [3, '2A'], [5, '2C'], [8, '3C']].forEach(([n, a]) => {
      expect(S.addressOf(n)).toBe(a);
      expect(S.indexOfAddress(a)).toBe(n);
    });
  });
  it('the virtual part is v1, which is no chip channel', () => {
    expect(S.VIRTUAL).toBe('v1');
    expect(S.isAddress('v1')).toBe(false);
  });
  it('refuses what is not an address, never guesses', () => {
    ['0A', '1D', 'A1', '1a', '', 3, null, 'v1'].forEach((a) => {
      expect(S.isAddress(a)).toBe(false);
      expect(() => S.indexOfAddress(a)).toThrow(RangeError);
    });
  });
});

describe('the project file names every channel by its address', () => {
  it('a one-chip song stores its cells under 1A, 1B and 1C', () => {
    const song = songOf(1);
    song.patterns[0].channels['1B'][2] = { note: 60, sample: 0 };
    const file = fileOf(song);
    expect(file.version).toBe(core.PROJECT_VERSION);
    file.song.patterns.forEach((p) => {
      expect(Array.isArray(p.channels)).toBe(false);
      expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C']);
    });
    expect(file.song.patterns[0].channels['1B'][2]).toEqual({ note: 60, sample: 0 });
  });
  it('a two-chip song stores 2A to 2C', () => {
    const song = songOf(2);
    song.patterns[0].channels['2B'][0] = { note: 62, sample: 0 };
    const file = fileOf(song);
    expect(Object.keys(file.song.patterns[0].channels)).toEqual(['1A', '1B', '1C', '2A', '2B', '2C']);
    expect(file.song.patterns[0].channels['2B'][0]).toEqual({ note: 62, sample: 0 });
  });
  it('extra columns are stored under the channel they belong to', () => {
    const song = songOf(1);
    core.addColumn(song, 2);
    core.ensureColumnList(song, song.patterns[0], 2, 1)[1] = { note: 64, sample: 0 };
    const file = fileOf(song);
    expect(file.song.extraColumns).toEqual({ '1A': 0, '1B': 0, '1C': 1 });
    expect(Object.keys(file.song.patterns[0].extra)).toEqual(['1A', '1B', '1C']);
    expect(file.song.patterns[0].extra['1C'][0][1]).toEqual({ note: 64, sample: 0 });
  });
  it('the virtual part is stored as v1 beside the chip channels', () => {
    const song = songOf(1);
    core.ensureVirtualList(song.patterns[0])[0] = { note: 67, sample: 0 };
    const p = fileOf(song).song.patterns[0];
    expect(p.virtual).toBe(undefined);
    expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C', 'v1']);
    expect(p.channels.v1[0]).toEqual({ note: 67, sample: 0 });
  });
  it('the planner names the channel each of its A, B and C plays on by address', () => {
    const song = songOf(1);
    song.planner = { channels: ['1C', '1A', '1B'] };
    expect(fileOf(song).song.planner.channels).toEqual(['1C', '1A', '1B']);
  });
  it('no flat channel list is stored anywhere in the file', () => {
    const song = songOf(2);
    core.addColumn(song, 4);
    core.ensureVirtualList(song.patterns[0]);
    song.planner = { channels: ['1B', '1C', '1A'] };
    const file = fileOf(song);
    const walk = (v, at) => {
      if (Array.isArray(v)) { v.forEach((x, i) => walk(x, at + '[' + i + ']')); return; }
      if (!v || typeof v !== 'object') return;
      Object.keys(v).forEach((k) => {
        if (at === 'song.planner' && k === 'channels') v[k].forEach((a) => expect(S.isAddress(a)).toBe(true));
        else if (k === 'channels' || k === 'extra' || k === 'extraColumns') expect([at + '.' + k, Array.isArray(v[k])]).toEqual([at + '.' + k, false]);
        walk(v[k], at + '.' + k);
      });
    };
    walk(file.song, 'song');
  });
});

describe('a project file saved and loaded back is unchanged', () => {
  const cases = {
    'a one-chip song': () => { const s = songOf(1); s.patterns[0].channels['1A'][0] = { note: 48, sample: 0, volume: 12 }; return s; },
    'a two-chip song': () => { const s = songOf(2); s.patterns[0].channels['2C'][3] = { note: 50, sample: 0 }; return s; },
    'a song with extra columns': () => {
      const s = songOf(2);
      core.addColumn(s, 0); core.addColumn(s, 0); core.addColumn(s, 4);
      core.ensureColumnList(s, s.patterns[0], 4, 1)[2] = { note: 55, sample: 0 };
      return s;
    },
    'a song with a virtual part': () => { const s = songOf(1); core.ensureVirtualList(s.patterns[0])[1] = { note: 70, sample: 0 }; return s; },
    'a song whose planner moves its channels': () => { const s = songOf(1); s.planner = { channels: ['1B', '1C', '1A'] }; return s; }
  };
  Object.keys(cases).forEach((name) => {
    it(name, () => {
      const song = cases[name]();
      const before = JSON.parse(JSON.stringify(song));
      const back = roundTrip(song);
      expect(back.ok).toBe(true);
      expect(back.song).toEqual(before);
      // Saving did not change the song in memory.
      expect(song).toEqual(before);
      // And the file written again from what was read is the same file.
      expect(core.writeProject(back.song).text).toBe(core.writeProject(song).text);
    });
  });
  it('a song with other songs (subsongs) keeps every song\'s blocks', () => {
    const song = songOf(1);
    const n = core.addSubsong(song, { title: 'Two', rows: 4 });
    const other = core.subsongOf(song, n);
    other.patterns[0].channels['1C'][1] = { note: 52, sample: 0 };
    core.setSubsong(song, n, other);
    const file = fileOf(song);
    expect(Object.keys(file.song.subsongs[0].patterns[0].channels)).toEqual(['1A', '1B', '1C']);
    const back = roundTrip(song);
    expect(back.ok).toBe(true);
    expect(back.song).toEqual(JSON.parse(JSON.stringify(song)));
  });
});

describe('PT3 import reads its channels into 1A to 1C', () => {
  it('an imported PT3 saves its three channels as 1A, 1B and 1C', () => {
    const dir = path.join(ROOT, 'tests', 'fixtures', 'pt3');
    const name = fs.readdirSync(dir).filter((f) => /\.pt3$/i.test(f)).sort()[0];
    const read = App.formats.importPT3(new Uint8Array(fs.readFileSync(path.join(dir, name))));
    expect(read.ok).toBe(true);
    const file = fileOf(read.song);
    file.song.patterns.forEach((p) => expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C']));
    const back = core.readProject(JSON.stringify(file));
    expect(back.ok).toBe(true);
    expect(back.song.patterns).toEqual(JSON.parse(JSON.stringify(read.song.patterns)));
  });
});

describe('a project file in the old form is turned away with a plain message', () => {
  // A song as the test versions held it: each block's cells a list by position.
  const listed = JSON.parse(JSON.stringify(songOf(1)));
  listed.patterns.forEach((p) => { p.channels = S.positionCells(p); });
  const OLD = { mark: core.PROJECT_MARK, version: 14, savedWith: '', song: listed };
  it('a file of an earlier layout, channels by position, is refused without a throw', () => {
    let r;
    expect(() => { r = core.readProject(JSON.stringify(OLD)); }).not.toThrow();
    expect(r.ok).toBe(false);
    expect(r.beforeRelease).toBe(true);
    expect(r.wording).toBe('open.before-release');
    expect(r.notProject).toBe(undefined);
  });
  it('every earlier layout is refused the same way', () => {
    for (let version = 1; version < core.PROJECT_VERSION; version++) {
      const r = core.readProject(JSON.stringify(Object.assign({}, OLD, { version })));
      expect([version, r.ok, r.wording]).toEqual([version, false, 'open.before-release']);
    }
  });
  it('a file that says it is the address form but holds channels by position is damaged, not read', () => {
    const r = core.readProject(JSON.stringify(Object.assign({}, OLD, { version: core.PROJECT_VERSION })));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('damaged');
  });
  it('a file naming a channel the song does not have is damaged', () => {
    const file = fileOf(songOf(1));
    file.song.patterns[0].channels['2A'] = file.song.patterns[0].channels['1A'];
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('damaged');
  });
  it('the message is in the string table, in both views', () => {
    expect(App.ui.hasString('open.before-release')).toBe(true);
    ['pro', 'simple'].forEach((view) => expect(App.ui.t('open.before-release', { file: 'x' }, view)).not.toContain('['));
  });
});

// The song in memory (FMT-030, part 2): the extra columns are held by
// address, as the file holds them, so no step lies between the two.
const silent = (frames, regs) => frames.every((f) => regs.every((r) => (f[r] & 15) === 0));
const sounds = (frames, r) => frames.some((f) => (f[r] & 15) > 0);

describe('the song in memory names its extra columns by address', () => {
  it('a column added to 1C is counted under 1C, every channel listed in order', () => {
    const song = songOf(1);
    core.addColumn(song, 2);
    expect(song.extraColumns).toEqual({ '1A': 0, '1B': 0, '1C': 1 });
    expect(Object.keys(song.extraColumns)).toEqual(['1A', '1B', '1C']);
    core.ensureColumnList(song, song.patterns[0], 2, 1)[1] = { note: 64, sample: 0 };
    expect(Object.keys(song.patterns[0].extra)).toEqual(['1A', '1B', '1C']);
    expect(song.patterns[0].extra['1C'][0][1]).toEqual({ note: 64, sample: 0 });
    expect(core.validateSong(song, { firstNotes: false }).ok).toBe(true);
  });
  it('a two-chip song counts a column on 2B under 2B', () => {
    const song = songOf(2);
    core.addColumn(song, 4);
    expect(song.extraColumns).toEqual({ '1A': 0, '1B': 0, '1C': 0, '2A': 0, '2B': 1, '2C': 0 });
    expect(core.extraCount(song, 4)).toBe(1);
    expect(core.extraCount(song, 3)).toBe(0);
  });
  it('the file holds the extra columns exactly as memory does', () => {
    const song = songOf(2);
    core.addColumn(song, 0); core.addColumn(song, 5);
    core.ensureColumnList(song, song.patterns[0], 5, 1)[0] = { note: 57, sample: 0 };
    const file = fileOf(song);
    expect(file.song.extraColumns).toEqual(song.extraColumns);
    expect(JSON.stringify(file.song.patterns[0].extra)).toBe(JSON.stringify(song.patterns[0].extra));
  });
  it('taking the last column away leaves no extra columns', () => {
    const song = songOf(1);
    core.addColumn(song, 1);
    core.ensureColumnList(song, song.patterns[0], 1, 1)[0] = { note: 60, sample: 0 };
    expect(core.removeColumn(song, 1, 1)).toBe(true);
    expect(song.extraColumns).toBe(undefined);
    expect(song.patterns[0].extra).toBe(undefined);
  });
  it('an extra column on 2B plays on the second chip', () => {
    const song = songOf(2);
    core.addColumn(song, 4);
    core.ensureColumnList(song, song.patterns[0], 4, 1)[0] = { note: 60, sample: 0 };
    const seq = core.sequenceSong(song);
    expect(silent(S.framesOf(seq, 0), [8, 9, 10])).toBe(true);
    expect(sounds(S.framesOf(seq, 1), 9)).toBe(true);
  });
});

describe('a two-chip song plays each address on its own chip', () => {
  it('cells at 2A to 2C play on the second chip, and 1A to 1C stay silent', () => {
    const file = fileOf(songOf(2));
    ['2A', '2B', '2C'].forEach((a, i) => { file.song.patterns[0].channels[a][0] = { note: 60 + i * 4, sample: 0 }; });
    const read = core.readProject(JSON.stringify(file));
    expect(read.ok).toBe(true);
    const seq = core.sequenceSong(read.song);
    expect(silent(S.framesOf(seq, 0), [8, 9, 10])).toBe(true);
    [8, 9, 10].forEach((r) => expect([r, sounds(S.framesOf(seq, 1), r)]).toEqual([r, true]));
  });
});

describe('the song check names the address', () => {
  it('refuses extra columns naming a channel the song lacks, by its name', () => {
    const song = songOf(1);
    song.extraColumns = { '1A': 0, '1B': 0, '1C': 0, '2A': 1 };
    const check = core.validateSong(song);
    expect(check.ok).toBe(false);
    expect(check.errors.join(' ')).toContain('2A');
  });
  it('refuses extra columns missing a channel the song has, by its name', () => {
    const song = songOf(2);
    song.extraColumns = { '1A': 1, '1B': 0, '1C': 0, '2A': 0, '2B': 0 };
    const check = core.validateSong(song);
    expect(check.ok).toBe(false);
    expect(check.errors.join(' ')).toContain('2C');
  });
  it('refuses extra columns held as a list by position', () => {
    const song = songOf(1);
    song.extraColumns = [1, 0, 0];
    const check = core.validateSong(song);
    expect(check.ok).toBe(false);
    expect(check.errors.join(' ')).toContain('extraColumns');
  });
  it('refuses a pattern\'s extra lists under a bad address, by its name', () => {
    const song = songOf(1);
    core.addColumn(song, 0);
    song.patterns[0].extra = { '1A': [], '1B': [], '1C': [], '4C': [] };
    const check = core.validateSong(song);
    expect(check.ok).toBe(false);
    expect(check.errors.join(' ')).toContain('4C');
  });
  it('a damaged cell is named by its address, not its position', () => {
    const song = songOf(2);
    song.patterns[0].channels['2B'][1] = { note: 'high' };
    const check = core.validateSong(song);
    expect(check.ok).toBe(false);
    expect(check.errors[0]).toContain('patterns[0].channels.2B[1]');
    expect(check.errors.join(' ')).not.toContain('channels[4]');
  });
  it('a damaged extra-column cell is named by its address', () => {
    const song = songOf(1);
    core.addColumn(song, 2);
    core.ensureColumnList(song, song.patterns[0], 2, 1)[3] = { note: 'high' };
    expect(core.validateSong(song).errors[0]).toContain('patterns[0].extra.1C[0][3]');
  });
  it('a damaged virtual-part cell is named v1', () => {
    const song = songOf(1);
    core.ensureVirtualList(song.patterns[0])[2] = { note: 'high' };
    expect(core.validateSong(song).errors[0]).toContain('patterns[0].channels.v1[2]');
  });
  it('a damaged file\'s message names the address', () => {
    const file = fileOf(songOf(2));
    file.song.patterns[0].channels['2C'][0] = { note: 'high' };
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('channels.2C[0]');
  });
});

describe('the cells are read by address, and by position only through the one live view', () => {
  it('cellsAt gives the rows at a chip channel\'s address', () => {
    const song = songOf(2);
    const p = song.patterns[0];
    p.channels['2B'][1] = { note: 40 };
    expect(S.cellsAt(p, '2B')[1]).toEqual({ note: 40 });
    expect(S.cellsAt(p, '1A')).toBe(p.channels['1A']);
  });
  it('v1 is the virtual part, and none until it has notes', () => {
    const song = songOf(1);
    const p = song.patterns[0];
    expect(S.cellsAt(p, 'v1')).toBe(null);
    core.ensureVirtualList(p)[2] = { note: 50 };
    expect(S.cellsAt(p, 'v1')[2]).toEqual({ note: 50 });
    S.setCellsAt(p, 'v1', null);
    expect(S.cellsAt(p, 'v1')).toBe(null);
  });
  it('setCellsAt puts a new list at an address', () => {
    const song = songOf(2);
    const p = song.patterns[0];
    const rows = [{ note: 30 }, null, null, null];
    S.setCellsAt(p, '2C', rows);
    expect(S.cellsAt(p, '2C')).toBe(rows);
    expect(S.positionCells(p)[5]).toBe(rows);
  });
  it('a name that is no address is refused, never guessed', () => {
    const p = songOf(1).patterns[0];
    expect(() => S.cellsAt(p, '1D')).toThrow();
    expect(() => S.cellsAt(p, 3)).toThrow();
  });
  it('positionCells lists the chip channels in order, v1 left out', () => {
    const song = songOf(2);
    const p = song.patterns[0];
    core.ensureVirtualList(p)[0] = { note: 50 };
    const view = S.positionCells(p);
    expect(view.length).toBe(6);
    S.cellAddresses(p).forEach((a, n) => expect(view[n]).toBe(S.cellsAt(p, a)));
    expect(core.positionCells).toBe(S.positionCells);
  });
  it('an edit through positionCells lands in the song', () => {
    const song = songOf(2);
    const p = song.patterns[0];
    S.positionCells(p)[3][2] = { note: 45, sample: 0 };
    S.positionCells(p)[0][0] = { note: 33 };
    expect(S.cellsAt(p, '2A')[2]).toEqual({ note: 45, sample: 0 });
    expect(S.cellsAt(p, '1A')[0]).toEqual({ note: 33 });
    expect(core.validateSong(song, { firstNotes: false }).ok).toBe(true);
  });
  it('putting a list at a position of the view changes nothing in the song', () => {
    const song = songOf(1);
    const p = song.patterns[0];
    const was = S.cellsAt(p, '1B');
    const view = S.positionCells(p);
    view[1] = [null, null, null, null];
    view.push([]);
    expect(S.cellsAt(p, '1B')).toBe(was);
    expect(S.positionCells(p).length).toBe(3);
  });
  it('cellsFrom makes the held form from lists by position', () => {
    const lists = [[null], [{ note: 1 }], [null]];
    const p = { rows: 1, channels: S.cellsFrom(lists) };
    expect(S.cellsAt(p, '1B')).toBe(lists[1]);
    expect(S.positionCells(p)).toEqual(lists);
  });
  it('an edit through positionCells plays like the same edit by address', () => {
    const a = songOf(2), b = songOf(2);
    S.positionCells(a.patterns[0])[4][0] = { note: 48, sample: 0, volume: 15 };
    S.cellsAt(b.patterns[0], '2B')[0] = { note: 48, sample: 0, volume: 15 };
    expect(JSON.stringify(core.sequenceSong(a).chips)).toBe(JSON.stringify(core.sequenceSong(b).chips));
  });
});

// FMT-030, part 2c: the song in memory holds its cells by address, exactly
// as the file does, so saving and opening turn nothing.
load('src/ui/pattern-ops.js');
describe('the song in memory holds its cells by address, as the file does', () => {
  it('a new block\'s cells are a map of the song\'s addresses, no list and no virtual field', () => {
    const p = songOf(2).patterns[0];
    expect(Array.isArray(p.channels)).toBe(false);
    expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C', '2A', '2B', '2C']);
    expect('virtual' in p).toBe(false);
  });
  it('the virtual part is held at v1 in the cells, after the chip channels', () => {
    const p = songOf(1).patterns[0];
    core.ensureVirtualList(p)[1] = { note: 70, sample: 0 };
    expect(Object.keys(p.channels)).toEqual(['1A', '1B', '1C', 'v1']);
    expect(S.cellAddresses(p)).toEqual(['1A', '1B', '1C']);
    core.tidyVirtual(p);
    expect(p.channels.v1[1]).toEqual({ note: 70, sample: 0 });
    p.channels.v1[1] = null;
    core.tidyVirtual(p);
    expect('v1' in p.channels).toBe(false);
  });
  it('the planner\'s channel order is held by address', () => {
    const song = songOf(1);
    expect(core.validateSong(Object.assign({}, song, { planner: { channels: ['1C', '1A', '1B'] } })).ok).toBe(true);
    const bad = core.validateSong(Object.assign({}, song, { planner: { channels: [2, 0, 1] } }));
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]).toContain('planner.channels');
  });
  const cases = {
    'a one-chip song': () => { const s = songOf(1); s.patterns[0].channels['1A'][0] = { note: 48, sample: 0, volume: 12 }; return s; },
    'a two-chip song': () => { const s = songOf(2); s.patterns[0].channels['2C'][3] = { note: 50, sample: 0 }; return s; },
    'a song with a virtual part': () => { const s = songOf(1); core.ensureVirtualList(s.patterns[0])[1] = { note: 70, sample: 0 }; return s; },
    'a song whose planner moves its channels': () => { const s = songOf(1); s.planner = { channels: ['1B', '1C', '1A'] }; return s; }
  };
  Object.keys(cases).forEach((name) => {
    it(name + ': the file holds the song exactly as memory does, and reads back unchanged', () => {
      const song = cases[name]();
      const text = core.writeProject(song).text;
      expect(JSON.stringify(JSON.parse(text).song)).toBe(JSON.stringify(song));
      const back = core.readProject(text);
      expect(back.ok).toBe(true);
      expect(JSON.stringify(back.song)).toBe(JSON.stringify(song));
      expect(core.writeProject(back.song).text).toBe(text);
    });
  });
  it('a block holding its virtual part anywhere but channels.v1 is refused', () => {
    const song = songOf(1);
    song.patterns[0].virtual = [null, null, null, null];
    const check = core.validateSong(song);
    expect(check.ok).toBe(false);
    expect(check.errors[0]).toContain('patterns[0].virtual');
  });
  it('cells held as a list by position are refused, the channel named', () => {
    const song = songOf(1);
    song.patterns[0].channels = S.positionCells(song.patterns[0]);
    expect(core.validateSong(song).errors[0]).toContain('patterns[0].channels');
    const missing = songOf(2);
    delete missing.patterns[0].channels['2B'];
    expect(core.validateSong(missing).errors[0]).toContain('has no 2B');
  });
  it('a loop cut copies v1 whole, as before', () => {
    const song = core.createSong({ rows: 8, speed: 6, target: { machine: 'ZX128', chips: 1 } });
    core.ensureVirtualList(song.patterns[0])[6] = { note: 70, sample: 0 };
    core.setLoopStart(song, 0, 4);
    const pieces = core.loopPieces(song);
    const cut = pieces.song.patterns.filter((p) => p.rows === 4);
    expect(cut.length).toBe(2);
    cut.forEach((p) => {
      expect(p.channels.v1).toEqual(song.patterns[0].channels.v1);
      expect(p.channels.v1).not.toBe(song.patterns[0].channels.v1);
    });
  });
  it('doubling and halving a block leave v1 alone', () => {
    const song = core.createSong({ rows: 8, speed: 6, target: { machine: 'ZX128', chips: 1 } });
    const v1 = core.ensureVirtualList(song.patterns[0]);
    v1[6] = { note: 70, sample: 0 };
    expect(App.ui.patternOps.double(song, 0)).toBe(true);
    expect(song.patterns[0].rows).toBe(16);
    expect(song.patterns[0].channels['1A'].length).toBe(16);
    expect(song.patterns[0].channels.v1).toBe(v1);
    expect(App.ui.patternOps.halve(song, 0)).toBe(true);
    expect(song.patterns[0].channels.v1).toBe(v1);
  });
});

describe('formats, conversion, optimise, the allocator and notation take cells by address (FMT-030, part 3)', () => {
  // Code only: comments and quoted text blanked, so prose naming the view does not count.
  const codeOf = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1').replace(/'(?:\\.|[^'\\\n])*'/g, "''");
  const filesIn = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? filesIn(p) : (d.name.endsWith('.js') ? [p] : []);
  });
  it('none of them reads cells through positionCells or builds them through cellsFrom', () => {
    const found = [];
    ['formats', 'conversion', 'optimise', 'allocator', 'notation'].forEach((folder) => {
      filesIn(path.join(ROOT, 'src', folder)).forEach((file) => {
        if (/\b(positionCells|cellsFrom)\b/.test(codeOf(fs.readFileSync(file, 'utf8')))) found.push(path.relative(ROOT, file));
      });
    });
    expect(found).toEqual([]);
  });
  it('a two-chip song\'s stems keep each chip\'s channels in place: 2B\'s note only in chip 2\'s b stem', () => {
    load('src/formats/stems.js');
    const song = songOf(2);
    song.patterns[0].channels['2B'][0] = { note: 64, sample: 0 };
    const split = App.formats.stemFrames(core.sequenceSong(song), 'channel');
    expect(split.ok).toBe(true);
    expect(split.stems.map((s) => s.id)).toEqual(['chip1-a', 'chip1-b', 'chip1-c', 'chip2-a', 'chip2-b', 'chip2-c']);
    split.stems.forEach((s) => {
      const heard = s.chips.map((frames) => [8, 9, 10].filter((r) => sounds(frames, r)));
      expect([s.id, heard]).toEqual([s.id, s.id === 'chip2-b' ? [[], [9]] : [[], []]]);
    });
  });
});
