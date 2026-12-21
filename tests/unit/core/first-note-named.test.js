// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-033, EDT-011. A column's first note always names its sound: the song
// check refuses a column whose first note names none; an edit that would leave one without it writes
// the instrument it played into that cell (a cut of the first named note, a paste that names none,
// a typed note); Delete on a first note's instrument number chooses nothing; the PT3 reader names the
// first sample in a channel that never names one. Every song keeps its frames.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/formats/pt3.js');
const core = App.core;
const { named, withoutInstruments } = require('../../helpers/instrument-ids.js');
const tracker = App.ui.tracker;

const clone = (x) => JSON.parse(JSON.stringify(x));
const lists = (s, p) => core.positionCells(s.patterns[p]);
const frames = (song) => core.renderRegisterFrames(song).map((f) => Array.from(f).join(','));

// A song of two instruments (ids 0 and 1) with a plain note line on channel 0.
function song2() {
  const s = core.createSong({ rows: 16, target: { machine: 'ZX128' } });
  s.samples.push(clone(s.samples[0]));
  s.samples[1].name = 'second';
  core.setPlaysOnce(s, true);
  return s;
}
const edit = (song, change) => core.keepFirstSounds(song, () => {
  const view = core.gridView(song, 0, {});
  const out = change(view);
  view.commit();
  return out;
});

describe('the song check and a column\'s first note', () => {
  it('refuses a column whose first note names no sound, saying where', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60 };
    const r = core.validateSong(s);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toBe('patterns[0] row 0: the first note of the column 0:0 names no sound');
  });
  it('takes the first note naming its instrument, its own sound or a drum\'s turn, or a cell before it that names one', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60, sample: 1 };
    lists(s, 0)[1][2] = { sample: 1 };
    lists(s, 0)[1][3] = { note: 62 };
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('asks only what is played: a later note, and another column, are each their own', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60, sample: 0 };
    lists(s, 0)[0][4] = { note: 62 };
    expect(core.validateSong(s).ok).toBe(true);
    lists(s, 0)[2][4] = { note: 62 };
    const r = core.validateSong(s);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toBe('patterns[0] row 4: the first note of the column 2:0 names no sound');
  });
  it('a note carried to the next pattern by the order is named once, not again', () => {
    const s = song2();
    s.patterns.push(clone(s.patterns[0]));
    s.positions = [0, 1];
    lists(s, 0)[0][0] = { note: 60, sample: 1 };
    lists(s, 1)[0][0] = { note: 62 };
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('an extra column is a column of its own, and is asked the same', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60, sample: 0 };
    s.extraColumns = { '1A': 1, '1B': 0, '1C': 0 };
    s.patterns[0].extra = { '1A': [Array(16).fill(null)], '1B': [], '1C': [] };
    s.patterns[0].extra['1A'][0][3] = { note: 64 };
    const r = core.validateSong(s);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toBe('patterns[0] row 3: the first note of the column 0:1 names no sound');
    s.patterns[0].extra['1A'][0][3] = { note: 64, sample: 1 };
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('a song with no instrument has nothing to name', () => {
    const s = withoutInstruments(song2());
    lists(s, 0)[0][0] = { note: 60 };
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('a pattern the order never plays is not asked', () => {
    const s = song2();
    s.patterns.push(clone(s.patterns[0]));
    lists(s, 1)[0][0] = { note: 62 };
    expect(core.unnamedFirstNotes(s)).toEqual([]);
  });
});

describe('an edit keeps a column\'s first note naming its sound', () => {
  it('cutting the first named note names the next note with what it played, so the same sound plays on', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60, sample: 1 };
    lists(s, 0)[0][4] = { note: 64 };
    const rest = (song) => frames(song).slice(4 * 3);
    // The notes from row 4 on: the sound row 4 plays is the second instrument before and after.
    const before = core.soundsPlayed(s);
    expect(before['null|0|0:0|4'].sample).toBe(1);
    edit(s, (v) => tracker.clearBlock(v, { row: 0, channel: 0 }, { row: 0, channel: 0 }));
    expect(lists(s, 0)[0][0]).toBe(null);
    expect(lists(s, 0)[0][4]).toEqual({ note: 64, sample: 1 });
    expect(core.validateSong(s).ok).toBe(true);
    expect(rest(s).length > 0).toBe(true);
  });
  it('the sound played from row 4 is the same frame for frame after the cut', () => {
    const a = song2();
    lists(a, 0)[0][0] = { note: 60, sample: 1 };
    lists(a, 0)[0][4] = { note: 64 };
    const alone = clone(a);
    lists(alone, 0)[0][0] = null;
    lists(alone, 0)[0][4] = { note: 64, sample: 1 };
    edit(a, (v) => tracker.clearBlock(v, { row: 0, channel: 0 }, { row: 0, channel: 0 }));
    expect(frames(a)).toEqual(frames(alone));
  });
  it('a paste that names no instrument into a column with none before it names the first instrument', () => {
    const s = song2();
    const block = { rows: 2, channels: [[{ note: 64 }, null]] };
    edit(s, (v) => tracker.pasteBlock(v, block, { row: 0, channel: 1 }, { samples: 2, ornaments: 1, song: s }));
    expect(lists(s, 0)[1][0]).toEqual(Object.assign({ note: 64 }, named(App, s, 0)));
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('a note typed first in a column with no instrument chosen names the first instrument', () => {
    const s = song2();
    edit(s, (v) => tracker.editCell(v, 2, 3, { note: 60 }));
    expect(lists(s, 0)[2][3]).toEqual(Object.assign({ note: 60 }, named(App, s, 0)));
  });
  it('an edit that leaves every column named writes nothing', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60, sample: 1 };
    const was = JSON.stringify(s);
    edit(s, (v) => tracker.editCell(v, 0, 2, { note: 62 }));
    lists(s, 0)[0][2] = null;
    expect(JSON.stringify(s)).toBe(was);
  });
  it('the notes it writes are on both machines the same frames as the song with those notes naming the first instrument by hand', () => {
    ['ZX128', 'PENTAGON'].forEach((m) => {
      const s = core.createSong({ rows: 16, target: { machine: m } });
      core.setPlaysOnce(s, true);
      lists(s, 0)[0][0] = { note: 60 };
      lists(s, 0)[1][2] = { note: 64, volume: 12 };
      const by = JSON.parse(JSON.stringify(s));
      const first = core.instrumentIdAt(by, 0);
      lists(by, 0)[0][0] = Object.assign({ note: 60 }, named(App, by, first));
      lists(by, 0)[1][2] = Object.assign({ note: 64, volume: 12 }, named(App, by, first));
      const was = frames(by);
      expect(frames(s)).not.toEqual(was);   // a column holds no sound until a cell names one
      expect(core.nameFirstNotes(s).length).toBe(2);
      expect(frames(s)).toEqual(was);
      expect(core.validateSong(s).ok).toBe(true);
    });
  });
});

describe('Delete on a first note\'s instrument number', () => {
  it('chooses nothing and names the words to say; a later note, or another key, is left alone', () => {
    const s = song2();
    lists(s, 0)[0][0] = { note: 60, sample: 1 };
    lists(s, 0)[0][4] = { note: 62, sample: 0 };
    const del = { sample: null };
    expect(tracker.firstSoundKept(s, 0, 0, lists(s, 0)[0][0], del)).toBe('tracker.first-sound-kept');
    expect(tracker.firstSoundKept(s, 0, 4, lists(s, 0)[0][4], del)).toBe(null);
    expect(tracker.firstSoundKept(s, 0, 0, lists(s, 0)[0][0], { sample: 0 })).toBe(null);
    expect(tracker.firstSoundKept(s, 0, 0, lists(s, 0)[0][0], { volume: null })).toBe(null);
  });
});

describe('the PT3 reader names a channel\'s first sample', () => {
  it('a song of every test file has each column\'s first note named', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = path.join(__dirname, '..', '..', 'golden', 'pt3');
    const files = fs.readdirSync(dir).filter((n) => n.endsWith('.pt3'));
    expect(files.length > 0).toBe(true);
    files.forEach((n) => {
      const r = App.formats.importPT3(fs.readFileSync(path.join(dir, n)));
      expect(r.ok).toBe(true);
      expect(core.unnamedFirstNotes(r.song)).toEqual([]);
    });
  });
});
