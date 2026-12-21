// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-029, FMT-033. Memory holds every instrument in the stored shape
// (core.instrumentForm.toStored: its form's lanes and the label naming its editor),
// imported and made in the app alike, and the project file holds it so, at layout 23:
// one stored form, in the file as in memory, never converted on save or load.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
global.DOMParser = require('../../helpers/xml.js').DOMParser;
const G = require('../../helpers/plan-guard.js');

const App = G.app();
load('src/formats/midi.js');
load('src/conversion/midi-song.js');
load('src/formats/musicxml.js');
const core = App.core;
const F = App.formats;
const IF = core.instrumentForm;
const ROOT = path.resolve(__dirname, '..', '..', '..');

const allStored = (song) => song.samples.every((s) => IF.isStored(s));
const notStored = (song) => song.samples.map((s, i) => (IF.isStored(s) ? -1 : i)).filter((i) => i >= 0);

describe('every instrument the app makes is held as stored', () => {
  it('a new song: its first instrument', () => {
    const song = core.createSong();
    expect(notStored(song)).toEqual([]);
    expect(song.samples[0].labels).toEqual({ editor: 'table' });
    expect(core.validateSong(song).ok).toBe(true);
  });
  it('a new song on the Pentagon and with two chips', () => {
    for (const o of [{ target: { machine: 'PENTAGON' } }, { chips: 2 }]) expect(allStored(core.createSong(o))).toBe(true);
  });
  for (const [id, song] of G.songs()) {
    it(id + ': every instrument held as stored, and it passes the song check', () => {
      expect(notStored(song)).toEqual([]);
      expect(core.validateSong(song).errors.slice(0, 3)).toEqual([]);
    });
  }
  it('an instrument already stored is stored again as it is, never twice (toStored, storeInstruments)', () => {
    const song = core.createSong();
    const once = song.samples[0];
    expect(IF.toStored(once)).toEqual(once);
    expect(IF.toStored(once)).not.toBe(once);
    const again = JSON.parse(JSON.stringify(song));
    core.storeInstruments(again);
    expect(again.samples).toEqual(song.samples);
  });
  it('an instrument added to a song (the studio\'s New, From notes, paste) is held as stored', () => {
    const song = core.createSong();
    const table = IF.fromStored(song.samples[0]);
    const id = core.instrumentAdd(song, table);
    const added = core.instrumentEntryOf ? song.samples[song.samples.length - 1] : null;
    expect(id).toBeGreaterThan(-1);
    expect(IF.isStored(added)).toBe(true);
    expect(IF.fromStored(added).frames).toEqual(table.frames);
    expect(core.validateSong(song).ok).toBe(true);
  });
});

describe('every instrument an import brings is held as stored', () => {
  const dir = path.join(ROOT, 'tests', 'golden', 'pt3');
  const pt3 = fs.readdirSync(dir).filter((f) => f.endsWith('.pt3')).sort()[0];
  it('PT3', () => {
    const r = F.importPT3(fs.readFileSync(path.join(dir, pt3)));
    expect(r.ok).toBe(true);
    expect(notStored(r.song)).toEqual([]);
  });
  it('MusicXML', () => {
    const score = path.join(ROOT, 'tests', 'golden', 'musicxml', 'voice-piano-drums.musicxml');
    const r = F.importMusicXML(new Uint8Array(fs.readFileSync(score)), { machine: 'ZX128' });
    expect(r.ok).toBe(true);
    expect(notStored(r.song)).toEqual([]);
  });
});

describe('the project file at layout 23 holds every instrument as stored, as in memory', () => {
  it('is written at layout 23', () => {
    expect(core.PROJECT_VERSION).toBe(23);
    const song = core.createSong({ title: 'Stored' });
    const file = JSON.parse(core.writeProject(song).text);
    expect(file.version).toBe(23);
    expect(file.song.samples.every((s) => IF.isStored(s))).toBe(true);
    expect(file.song.samples[0].frames).toBe(undefined);
  });
  it('reads back as the song in memory, field for field, with nothing converted', () => {
    for (const [, song] of G.songs().slice(0, 4)) {
      const back = core.readProject(core.writeProject(song).text);
      expect(back.ok).toBe(true);
      expect(JSON.stringify(back.song.samples)).toBe(JSON.stringify(core.savedSong(song).samples));
      expect(allStored(back.song)).toBe(true);
    }
  });
  it('a layout 22 file is from a test version and is turned away, never converted', () => {
    const file = JSON.parse(core.writeProject(core.createSong()).text);
    file.version = 22;
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.beforeRelease).toBe(true);
    expect(r.version).toBe(22);
  });
});

// The song check reads a stored instrument's own fields as it reads them in the editors'
// shape: its envelope, its library details, its range and its meta, beside its lanes.
describe('the song check reads every field of a stored instrument, not its lanes alone', () => {
  const bad = [
    ['envelope', { shape: 0, followsNote: true }], ['envelope', { shape: 8 }], ['envelope', { shape: 8, followsNote: false, period: 65536 }],
    ['envelope', { shape: 8, followsNote: true, extra: 1 }], ['envelope', 'on'],
    ['family', 3], ['liteId', false], ['usesBuzz', 'yes'], ['usesNoise', 1], ['fixedPitch', null],
    ['range', { low: 60, high: 40 }], ['range', { low: 40 }], ['range', 'low'],
    ['meta', 'text'], ['name', 7]
  ];
  for (const [field, value] of bad) {
    it(field + ' ' + JSON.stringify(value) + ' is refused on a stored instrument', () => {
      const song = core.createSong();
      expect(IF.isStored(song.samples[0])).toBe(true);
      song.samples[0][field] = value;
      const r = core.validateSong(song);
      expect(r.ok).toBe(false);
      expect(r.errors.some((e) => e.indexOf('samples[0].' + field) !== -1), r.errors.join('; ')).toBe(true);
    });
  }
  it('the same fields, valid, pass on a stored instrument', () => {
    const song = core.createSong();
    Object.assign(song.samples[0], { envelope: { shape: 10, followsNote: false, period: 300 }, family: 'bass', liteId: 'b1',
      usesBuzz: true, usesNoise: false, fixedPitch: false, range: { low: 36, high: 72 }, meta: { by: 'test' } });
    expect(core.validateSong(song).errors).toEqual([]);
  });
});

// The lane editor leaves out a lane that is one held default step, the volume lane too
// (a held 15), so a lane sound may have no volume lane; stored, it leaves it out as well.
describe('a lane sound with no volume lane is held as stored', () => {
  const laneSound = () => ({ name: 'No volume lane', lanes: { pitch: { steps: [0, 2, 4], loop: 0 }, switches: { steps: [{ tone: true }, { tone: true, noise: true }], loop: 1 } } });
  const songOf = (sample) => {
    const song = core.createSong({ rows: 8, speed: 2 });
    song.samples.push(sample);
    core.positionCells(song.patterns[0])[0][0] = { note: 48, sample: 1, volume: 15 };
    return song;
  };
  it('stores, passes the song check and reads back as the lane editor made it', () => {
    const stored = IF.toStored(laneSound());
    expect(stored.lanes.volume).toBe(undefined);
    expect(IF.storedErrors(stored)).toEqual([]);
    expect(IF.fromStored(stored).lanes).toEqual(laneSound().lanes);
    expect(core.validateSong(songOf(stored)).errors).toEqual([]);
  });
  it('plays every frame as the same sound with its held 15 written out, and gives the lane sound\'s own table lines', () => {
    const written = laneSound();
    written.lanes.volume = { steps: [{ volume: 15 }], hold: true };
    const after = songOf(IF.toStored(laneSound()));
    const frames = (s) => core.sequenceSong(s).frames.map((f) => Array.from(f));
    expect(frames(after)).toEqual(frames(songOf(IF.toStored(written))));
    expect(IF.linesOf(after.samples[1])).toEqual(core.lanesToTable(laneSound().lanes));
  });
});
