// SPDX-License-Identifier: GPL-3.0-or-later
// The parts' sounds in the song's one sounds list (FMT-033, layout 20;
// docs/04-file-formats.md, "The song's sounds list"): a part's sound is a
// sound of the list (song.palette.sounds) with an id of the song's own that
// never changes, the part its label; choosing another sound for the part
// swaps it in place, so a cell naming the id follows; the palette does not
// show it; the project file holds the list only. Every song plays frame for
// frame as it did with the part's sound kept apart, on the 128K and the
// Pentagon.
// REQ: FMT-033, FMT-032, ENG-010, ENG-011.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const SF = core.soundForm;
const clone = (x) => JSON.parse(JSON.stringify(x));

const PLAIN = { volume: 'FEDCBA98|7', fade: 2 };
const SOFT = { volume: 'A987|6', fade: 1 };
const MACHINES = ['ZX128', 'PENTAGON'];
const at = (settings) => SF.store(settings, 1773400);
// The list's sounds beside the instruments' own: a song made in the app lists its instrument first,
// as #1, so a part's sound takes the next id (D0k, 21 December 2026).
const { soundsBesideInstruments: beside } = require('../../helpers/instrument-ids.js');

// A song in parts whose Tune and Bass sounds are kept apart, as a song
// built by hand keeps them (song.partSounds).
function apart(machine) {
  const s = core.createSong({ rows: 16, target: { machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  s.partSounds = {
    tune: { id: 'lib-tune', name: 'Tune sound', sound: SF.store(PLAIN, s.target.clock), thicken: true },
    bass: { id: 'made', name: 'Bass sound', sound: SF.store(SOFT, s.target.clock), chord: 'major' },
  };
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 4, note: 60 }, { row: 8, length: 4, note: 64 }],
    bass: [{ row: 0, length: 8, note: 36 }],
  };
  return s;
}
// The same song with its parts' sounds in the list, as the app keeps them.
function listed(machine) {
  const s = apart(machine);
  core.setPartSounds(s, core.partSoundsOf(s));
  return s;
}
const frames = (s) => JSON.stringify(core.sequenceSong(s).chips);

describe('a part\'s sound is a sound of the song\'s list, with an id of its own', () => {
  it('is held in the list with its part as a label and where it came from, and read as the part\'s sound', () => {
    const s = listed('ZX128');
    expect(s.partSounds).toBe(undefined);
    const tune = core.partSoundEntry(s, 'tune');
    expect(tune.id).toBe('#2');
    expect(tune.part).toBe('tune');
    expect(tune.from).toBe('lib-tune');
    expect(tune.kind).toBe('tone');
    expect(tune.thicken).toBe(true);
    expect(core.partSoundEntry(s, 'bass').id).toBe('#3');
    expect(core.partSoundsOf(s)).toEqual(apart('ZX128').partSounds);
    expect(core.partSoundOf(s, 'tune').sound).toEqual(PLAIN);
    expect(core.validateSong(s).errors).toEqual([]);
  });

  it('plays frame for frame as the song with its sounds kept apart, on both machines', () => {
    for (const m of MACHINES) expect(frames(listed(m))).toBe(frames(apart(m)));
  });

  it('is not shown in the palette and does not go in a set-up', () => {
    const s = listed('ZX128');
    core.paletteAdd(s, { id: 'pal', name: 'pal', kind: 'tone', sound: SOFT });
    expect(core.paletteOf(s).map((e) => e.id)).toEqual(['pal']);
    expect(core.paletteRemove(s, '#2')).toBe('none');
    const file = JSON.parse(core.paletteFile.write(s, 'x').text);
    expect(file.sounds.map((e) => e.id)).toEqual(['pal']);
    const lone = listed('ZX128');
    expect(core.hasOwnSounds(lone)).toBe(false);
  });

  it('a sound given to the palette under an id a part\'s sound holds takes an id of its own', () => {
    const s = listed('ZX128');
    const id = core.paletteAdd(s, { id: '#2', name: 'other', kind: 'tone', sound: SOFT });
    expect(id).toBe('#4');
    expect(core.partSoundEntry(s, 'tune').from).toBe('lib-tune');
    expect(core.validateSong(s).errors).toEqual([]);
  });
});

describe('choosing another sound for the part swaps it in place (sound-ids.md section 2)', () => {
  it('keeps its id, so a cell naming it plays the new sound', () => {
    const s = listed('ZX128');
    expect(core.cellSoundOf(s, { id: '#2' }, 60).sound).toEqual(PLAIN);
    const id = core.setPartSound(s, 'tune', { id: 'lib-other', name: 'Other', sound: at(SOFT) });
    expect(id).toBe('#2');
    expect(core.partSoundEntry(s, 'tune').from).toBe('lib-other');
    expect(core.cellSoundOf(s, { id: '#2' }, 60).sound).toEqual(SOFT);
    expect(beside(s).length).toBe(2);
    expect(s.palette.sounds.length).toBe(3);
  });

  it('the Sounds stage\'s choice writes the list and keeps the id', () => {
    const s = listed('ZX128');
    App.ui.soundsModel.useSound(s, 'tune', { id: 'lib-other', name: 'Other', sound: SOFT });
    expect(core.partSoundEntry(s, 'tune').id).toBe('#2');
    expect(core.partSoundOf(s, 'tune').id).toBe('lib-other');
    expect(s.partSounds).toBe(undefined);
  });

  it('a song built by hand is written into the list at its first change, its other parts kept', () => {
    const s = apart('ZX128');
    core.setPartSound(s, 'bass', { id: 'lib-other', name: 'Other', sound: at(SOFT) });
    expect(Object.keys(s.partSounds)).toEqual(['tune']);
    expect(core.partSoundEntry(s, 'bass').id).toBe('#2');
    expect(core.partSoundsOf(s).tune.id).toBe('lib-tune');
  });

  it('taken away: it goes from the list, or stays out of the palette while a note names it', () => {
    const s = listed('ZX128');
    core.setPartSound(s, 'bass', undefined);
    expect(core.partSoundEntry(s, 'bass')).toBe(null);
    expect(beside(s).map((e) => e.id)).toEqual(['#2']);
    s.patterns[0].parts.bass[0].sound = '#2';
    core.setPartSound(s, 'tune', undefined);
    expect(beside(s)).toEqual([Object.assign({ id: '#2', name: 'Tune sound', kind: 'tone', from: 'lib-tune', sound: beside(s)[0].sound, thicken: true, out: true })]);
  });
});

describe('the song check', () => {
  it('refuses two sounds for one part, a part\'s sound kept twice, and a part\'s sound that is not a tone or names no source', () => {
    const two = listed('ZX128');
    beside(two)[1].part = 'tune';
    expect(core.validateSong(two).errors.join()).toContain('the tune has one sound');
    const twice = listed('ZX128');
    twice.partSounds = { tune: apart('ZX128').partSounds.tune };
    expect(core.validateSong(twice).errors.join()).toContain('kept twice');
    const drum = listed('ZX128');
    beside(drum)[0].kind = 'instrument';
    beside(drum)[0].sample = 0;
    expect(core.validateSong(drum).ok).toBe(false);
    const nosource = listed('ZX128');
    delete beside(nosource)[0].from;
    expect(core.validateSong(nosource).errors.join()).toContain('.from');
    const nopart = listed('ZX128');
    beside(nopart)[0].part = 'drums';
    expect(core.validateSong(nopart).errors.join()).toContain('there is no such part');
    const label = listed('ZX128');
    delete beside(label)[0].part;
    expect(core.validateSong(label).errors.join()).toContain('only a part\'s sound has from');
  });
});

describe('the project file (layout 23; 20 brought it) holds the parts\' sounds in the list only', () => {
  it('a song built by hand is saved with them in the list, opens, and plays the same frames on both machines', () => {
    for (const m of MACHINES) {
      const s = apart(m);
      const was = JSON.stringify(s);
      const w = core.writeProject(s);
      expect(w.ok).toBe(true);
      const file = JSON.parse(w.text);
      expect(file.version).toBe(23);
      expect(file.song.partSounds === undefined || Object.keys(file.song.partSounds).every((k) => k === 'drums')).toBe(true);
      expect(file.song.palette.sounds.filter((e) => e.part).map((e) => [e.id, e.part])).toEqual([['#2', 'tune'], ['#3', 'bass']]);
      // The song in memory is not changed by saving it.
      expect(JSON.stringify(s)).toBe(was);
      const back = core.readProject(w.text);
      expect(back.ok).toBe(true);
      expect(frames(back.song)).toBe(frames(apart(m)));
      expect(core.writeProject(back.song).text).toBe(w.text);
    }
  });

  it('a file keeping a part\'s sound apart is turned away', () => {
    const w = core.writeProject(listed('ZX128'));
    const file = JSON.parse(w.text);
    file.song.partSounds = Object.assign({}, file.song.partSounds || {}, { chords: clone(apart('ZX128').partSounds.bass) });
    const back = core.readProject(JSON.stringify(file));
    expect(back.ok).toBe(false);
    expect(back.error).toContain('partSounds.chords');
  });
});

describe('the machine changed: the parts\' sounds in the list are written again at its clock', () => {
  it('plays the frames the song built on that machine plays', () => {
    const s = listed('ZX128');
    s.target = core.createSong({ target: { machine: 'PENTAGON' } }).target;
    SF.songAtClock(s);
    expect(core.validateSong(s).errors).toEqual([]);
    expect(frames(s)).toBe(frames(listed('PENTAGON')));
  });
});
