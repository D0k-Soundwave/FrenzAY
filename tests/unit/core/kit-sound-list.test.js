// SPDX-License-Identifier: GPL-3.0-or-later
// The kits' drums in the song's one sounds list (FMT-033, layout 21;
// docs/04-file-formats.md, "The song's kits"): song.kits is the song's kits,
// each { id, name }, the Drums part's kit with `part: 'drums'` and the
// drums Change kit shows first (`main`); a kit's drums are sounds of the
// list (song.palette.sounds) with the kit's id as their `kit` label. The
// Drums part's drums keep the ids hits and cells name them by (kick,
// snare, ...), which never change; choosing another kit swaps them in
// place, so a cell naming one plays the new kit's drum. A Pro kit's drums
// are the instruments it names, each with an id of the song's own. The
// palette does not show them; the project file holds the list only. Every
// song plays frame for frame as it did with the kit kept apart, on the
// 128K and the Pentagon; the nearest drum still plays a drum a kit lacks.
// REQ: FMT-033, FMT-032, ENG-010, ENG-011.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const SF = core.soundForm;
const clone = (x) => JSON.parse(JSON.stringify(x));
const MACHINES = ['ZX128', 'PENTAGON'];

// A song in parts whose kit is kept apart, as a song built by hand keeps
// it (song.partSounds.drums). The Synthwave kit has no low tom, so the
// hit naming one plays the nearest drum the kit has.
function apart(machine, kitId) {
  const s = core.createSong({ rows: 16, target: { machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  s.partSounds = { drums: core.kitCopy(App.presets.kits[kitId || 'synthwaveKit'], s.target.clock) };
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 4, note: 60 }],
    drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'hat' }, { row: 12, drum: 'lowTom' }],
  };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The same song with its kit in the list, as the app keeps it.
function listed(machine, kitId) {
  const s = apart(machine, kitId);
  core.setPartSounds(s, core.partSoundsOf(s));
  return s;
}
const frames = (s) => JSON.stringify(core.sequenceSong(heldSong(s)).chips);
const kitEntries = (s) => s.palette.sounds.filter((e) => e.kit !== undefined);
// The list's sounds beside the instruments' own (every song made in the app lists its instruments).
const { soundsBesideInstruments: beside } = require('../../helpers/instrument-ids.js');
// The kit's drum `k` of the list, by its place among the kit's drums.
const drumAt = (s, k) => s.palette.sounds.indexOf(kitEntries(s)[k]);

describe('the kit\'s drums are sounds of the song\'s list', () => {
  it('are held in the list with the kit\'s id as a label, the kit a row of song.kits, and read as the kit', () => {
    const s = listed('ZX128');
    expect(s.partSounds).toBe(undefined);
    const kit = App.presets.kits.synthwaveKit;
    expect(s.kits).toEqual([{ id: 'synthwaveKit', name: kit.name, part: 'drums', main: kit.main }]);
    const drums = kitEntries(s);
    expect(drums.map((e) => e.id)).toEqual(kit.drums.map((d) => d.id));
    const copy = apart('ZX128').partSounds.drums;
    drums.forEach((e, i) => {
      expect(e).toEqual({ id: copy.kit.drums[i].id, name: copy.kit.drums[i].name, kind: 'drum', kit: 'synthwaveKit', drum: { role: copy.kit.drums[i].role, sound: copy.kit.drums[i].sound } });
    });
    expect(core.partSoundsOf(s).drums).toEqual(copy);
    expect(core.kitOf(s)).toEqual(core.kitOf(apart('ZX128')));
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  });

  it('plays frame for frame as the song with its kit kept apart, on both machines, the missing drum as the nearest', () => {
    for (const m of MACHINES) {
      for (const k of ['synthwaveKit', 'rockKit', 'lofiKit']) expect(frames(listed(m, k)), m + ' ' + k).toBe(frames(apart(m, k)));
    }
    expect(core.resolveDrum(core.kitOf(listed('ZX128')), 'lowTom')).not.toBe('lowTom');
  });

  it('a cell\'s drum\'s turn names a kit drum by its id and plays it as before', () => {
    const s = listed('ZX128');
    const was = apart('ZX128');
    for (const id of ['kick', 'snare', 'lowTom']) expect(core.cellHitOf(s, { id })).toEqual(core.cellHitOf(was, { id }));
    expect(core.songSoundOf(s, 'kick')).toEqual({ drum: 'kick' });
  });

  it('are not shown in the palette and do not go in a set-up', () => {
    const s = listed('ZX128');
    core.paletteAdd(s, { id: 'pal', name: 'pal', kind: 'drum', drum: { role: 'kick', frames: [{ level: 15, hz: 100, noise: null }] } });
    expect(core.paletteOf(s).map((e) => e.id)).toEqual(['pal']);
    expect(core.paletteRemove(s, 'kick')).toBe('none');
    const file = JSON.parse(core.paletteFile.write(s, 'x').text);
    expect(file.sounds.map((e) => e.id)).toEqual(['pal']);
    expect(core.hasOwnSounds(listed('ZX128'))).toBe(false);
  });
});

describe('choosing another kit swaps the drums in place (sound-ids.md section 2)', () => {
  it('keeps each drum\'s id, so a cell naming one plays the new kit\'s drum', () => {
    const s = listed('ZX128');
    App.ui.drumModel.useKit(s, 'rockKit');
    expect(s.partSounds).toBe(undefined);
    expect(s.kits.map((k) => [k.id, k.part])).toEqual([['rockKit', 'drums']]);
    expect(kitEntries(s).map((e) => e.id)).toEqual(App.presets.kits.rockKit.drums.map((d) => d.id));
    expect(kitEntries(s).every((e) => e.kit === 'rockKit')).toBe(true);
    const rock = listed('ZX128', 'rockKit');
    expect(core.cellHitOf(s, { id: 'kick' })).toEqual(core.cellHitOf(rock, { id: 'kick' }));
    expect(core.cellHitOf(s, { id: 'lowTom' })).toEqual(core.cellHitOf(rock, { id: 'lowTom' }));
    expect(frames(s)).toBe(frames(rock));
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  });

  it('keeps the palette\'s own sounds where they are', () => {
    const s = listed('ZX128');
    core.paletteAdd(s, { id: 'pal', name: 'pal', kind: 'tone', sound: { volume: 'FED|C', fade: 1 } });
    App.ui.drumModel.useKit(s, 'rockKit');
    expect(core.paletteOf(s).map((e) => e.id)).toEqual(['pal']);
    expect(beside(s).filter((e) => e.kit === undefined).map((e) => e.id)).toEqual(['pal']);
  });

  it('a song built by hand is written into the list at its first change', () => {
    const s = apart('ZX128');
    s.partSounds.tune = { id: 'lib-tune', name: 'Tune', sound: SF.store({ volume: 'FED|C', fade: 1 }, s.target.clock) };
    App.ui.drumModel.useKit(s, 'chipKit');
    expect(Object.keys(s.partSounds)).toEqual(['tune']);
    expect(core.kitOf(s).id).toBe('chipKit');
  });

  it('taken away: the kit and its drums go from the song', () => {
    const s = listed('ZX128');
    core.setPartSound(s, 'drums', undefined);
    expect(s.kits).toEqual([]);
    expect(beside(s)).toEqual([]);
  });

  it('a kit named by its id in a song built by hand is held as that kit\'s copy', () => {
    const named = apart('PENTAGON');
    named.partSounds = { drums: 'chipKit' };
    const want = frames(named);
    core.setPartSounds(named, core.partSoundsOf(named));
    expect(named.partSounds).toBe(undefined);
    expect(named.kits.map((k) => k.id)).toEqual(['chipKit']);
    expect(frames(named)).toBe(want);
  });
});

describe('a Pro kit (song.kits) holds its drums in the list too', () => {
  const pro = () => {
    const s = core.createSong({ rows: 16, target: { machine: 'ZX128' } });
    const line = (volume) => ({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    s.samples = [{ name: 'a', loop: 0, frames: [line(15)] }, { name: 'b', loop: 0, frames: [line(9)] }];
    // Both instruments listed, as the app lists every instrument it holds.
    core.listInstruments(s);
    core.setKit(s, { id: 'k', name: 'Kit', drums: [{ name: 'boom', sample: 1 }, { name: 'tss', sample: 0 }] });
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  };
  it('each drum an instrument of the list with an id of the song\'s own and the kit\'s label', () => {
    const s = pro();
    expect(s.kits).toEqual([{ id: 'k', name: 'Kit' }]);
    expect(s.palette.sounds).toEqual([
      { id: '#1', kind: 'instrument', sample: 0, list: true },
      { id: '#2', kind: 'instrument', sample: 1, list: true },
      { id: '#3', name: 'boom', kind: 'instrument', kit: 'k', sample: 1 },
      { id: '#4', name: 'tss', kind: 'instrument', kit: 'k', sample: 0 },
    ]);
    expect(core.kitsOf(s)).toEqual([{ id: 'k', name: 'Kit', drums: [{ name: 'boom', sample: 1 }, { name: 'tss', sample: 0 }] }]);
    expect(core.paletteOf(s)).toEqual([]);
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  });
  it('given again keeps its drums\' ids in order; taken away, goes', () => {
    const s = pro();
    core.setKit(s, { id: 'k', name: 'Kit 2', drums: [{ name: 'tss', sample: 0 }] });
    expect(beside(s)).toEqual([{ id: '#3', name: 'tss', kind: 'instrument', kit: 'k', sample: 0 }]);
    expect(s.kits).toEqual([{ id: 'k', name: 'Kit 2' }]);
    core.removeKit(s, 'k');
    expect(s.kits).toEqual([]);
    expect(beside(s)).toEqual([]);
  });
  it('a drum naming no instrument is refused', () => {
    const s = pro();
    s.palette.sounds[drumAt(s, 0)].sample = 7;
    expect(core.validateSong(heldSong(s)).ok).toBe(false);
  });
});

describe('the song check', () => {
  const refused = (change, words) => {
    const s = listed('ZX128');
    change(s);
    const errors = core.validateSong(heldSong(s)).errors.join(' | ');
    expect(errors, words).toContain(words);
  };
  it('refuses a drum twice, a drum of no kit, a kit row holding drums, a drum name on another sound, the kit kept twice, an empty kit, two kits for the part', () => {
    refused((s) => { kitEntries(s)[1].id = 'kick'; }, 'is used more than once');
    refused((s) => { kitEntries(s)[0].kit = 'nokit'; }, 'there is no kit nokit');
    refused((s) => { s.kits[0].drums = []; }, 'kits[0].drums');
    refused((s) => { delete kitEntries(s)[0].kit; }, 'is a kit drum\'s id');
    refused((s) => { s.partSounds = { drums: core.kitCopy(App.presets.kits.rockKit, s.target.clock) }; }, 'kept twice');
    refused((s) => { s.palette.sounds = s.palette.sounds.filter((e) => e.list === true); }, 'must hold at least one drum');
    refused((s) => { s.kits.push({ id: 'other', name: 'Other', part: 'drums', main: [] }); }, 'one kit');
    refused((s) => { kitEntries(s)[0].kind = 'tone'; }, 'a drum of the Drums part\'s kit');
    refused((s) => { kitEntries(s)[0].colour = 1; }, 'a kit\'s drum has none');
    refused((s) => { s.kits[0].main = ['nothing']; }, 'kits[0].main');
    refused((s) => { kitEntries(s)[0].id = 'thud'; }, 'must be a drum');
  });
  it('a set-up holds no kit\'s drum', () => {
    const s = listed('ZX128');
    const e = clone(kitEntries(s)[0]);
    e.id = 'x';
    const read = core.paletteFile.read(JSON.stringify({ mark: core.paletteFile.MARK, version: 1, name: '', sounds: [e] }));
    expect(read.ok).toBe(false);
  });
});

describe('the project file (layout 23; 21 brought it) holds the kit in the list only', () => {
  it('a song built by hand is saved with its kit in the list, opens, and plays the same frames on both machines', () => {
    for (const m of MACHINES) {
      const s = apart(m);
      const was = JSON.stringify(s);
      const w = core.writeProject(s);
      expect(w.ok).toBe(true);
      const file = JSON.parse(w.text);
      expect(file.version).toBe(23);
      expect(file.song.partSounds).toBe(undefined);
      expect(file.song.kits.map((k) => k.id)).toEqual(['synthwaveKit']);
      // The song in memory is not changed by saving it.
      expect(JSON.stringify(s)).toBe(was);
      expect(!!s.partSounds.drums).toBe(true);
      const back = core.readProject(w.text);
      expect(back.ok).toBe(true);
      expect(frames(back.song)).toBe(frames(apart(m)));
      expect(core.writeProject(back.song).text).toBe(w.text);
    }
  });

  it('a file keeping the kit apart is turned away', () => {
    const w = core.writeProject(listed('ZX128'));
    const file = JSON.parse(w.text);
    file.song.kits = [];
    file.song.palette.sounds = [];
    file.song.partSounds = { drums: apart('ZX128').partSounds.drums };
    const back = core.readProject(JSON.stringify(file));
    expect(back.ok).toBe(false);
    expect(back.error).toContain('partSounds.drums');
  });
});

describe('the machine changed: the kit\'s drums in the list are written again at its clock', () => {
  it('plays the frames the song built on that machine plays', () => {
    const s = listed('ZX128');
    s.target = core.createSong({ target: { machine: 'PENTAGON' } }).target;
    SF.songAtClock(s);
    expect(core.validateSong(heldSong(s)).errors).toEqual([]);
    expect(frames(s)).toBe(frames(listed('PENTAGON')));
  });
});
