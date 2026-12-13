// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034, EDT-027. The palette's workings without the page: a library sound or a kit's drum as a
// palette sound, which part a sound is usual for, chosen notes given a sound with a chord going together
// as one undo step, what the choice plays in, and the notes a preview plays.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/ui/store.js',
  'src/ui/strings-en.js', 'src/ui/strings-write-en.js'].forEach((f) => load(f));
const App = load('src/ui/start-model.js');
load('src/ui/strings-sound-palette-en.js');
load('src/ui/sound-palette-model.js');
const core = App.core;
const ui = App.ui;
const SP = ui.soundPaletteModel;
const lib = App.presets.library.sounds;

function song() {
  const s = core.createSong({ rows: 32 });
  s.speed = 6;
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 4, note: 72 }, { row: 4, length: 4, note: 74 }],
    chords: [57, 60, 64].map((note) => ({ row: 0, length: 8, note })).concat([{ row: 8, length: 8, note: 55 }]),
    drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }]
  };
  return s;
}
function storeOf(s) {
  const store = ui.createStore({ song: s });
  return store;
}

describe('palette sounds from the library and the kit', () => {
  it('a library sound becomes a tone palette sound with its own copy', () => {
    const e = SP.fromLibrary(lib.flute);
    expect(e.kind).toBe('tone');
    expect(e.id).toBe('flute');
    expect(e.sound).toEqual(lib.flute.sound);
    expect(e.sound === lib.flute.sound).toBe(false);
  });
  it('a kit drum becomes a drum palette sound, named by kit and drum', () => {
    const s = song();
    const drums = SP.kitDrums(s);
    expect(drums.length).toBeGreaterThan(2);
    expect(drums.every((d) => d.kind === 'drum' && d.id.indexOf('drum:') === 0 && d.drum.frames.length > 0)).toBe(true);
    s.palette = undefined;
    drums.forEach((d) => core.paletteAdd(s, d));
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('says which part a sound is usual for, and its badge', () => {
    const s = song();
    const flute = SP.fromLibrary(lib.flute);
    s.partSounds = { tune: { id: 'flute', name: 'Flute', sound: lib.flute.sound } };
    expect(SP.usualFor(s, flute)).toBe('tune');
    expect(SP.usualFor(s, SP.fromLibrary(lib.violin))).toBe('');
    expect(SP.badgeOf(SP.fromLibrary(lib.violin))).toBe('buzz');
    expect(SP.badgeOf(SP.kitDrums(s)[0])).toBe('hiss');
    expect(SP.badgeOf({ kind: 'instrument', sample: 0 })).toBe('');
  });
});

describe('giving chosen notes a sound', () => {
  it('a chord goes together: choosing one of its notes takes all the notes of its step', () => {
    const s = song();
    const all = SP.withChords(s.patterns[0].parts, [{ part: 'chords', index: 1 }]);
    expect(all.map((c) => c.index).sort()).toEqual([0, 1, 2]);
  });
  it('splits what a sound fits from what it does not', () => {
    const s = song();
    const tone = core.paletteAdd(s, SP.fromLibrary(lib.flute));
    const fit = SP.fitting(s, 0, [{ part: 'tune', index: 0 }, { part: 'drums', index: 0 }], tone);
    expect(fit.fits.length).toBe(1);
    expect(fit.all.length).toBe(2);
  });
  it('previews the notes from the first, each in the sound, with the rows they take', () => {
    const s = song();
    const tone = core.paletteAdd(s, SP.fromLibrary(lib.flute));
    const p = SP.previewOf(s, 0, [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }], tone);
    expect(p.parts.tune.map((n) => [n.row, n.length, n.note, n.sound])).toEqual([[0, 4, 72, 'flute'], [4, 4, 74, 'flute']]);
    expect(p.rows).toBe(8);
    expect(p.hits.length).toBe(0);
  });
  it('reads what the choice plays in: none, one sound, or mixed', () => {
    const s = song();
    const id = core.paletteAdd(s, SP.fromLibrary(lib.flute));
    const picks = [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }];
    expect(SP.soundOfPicks(s, 0, picks)).toEqual({ none: true });
    core.setNoteSound(s, 0, [picks[0]], id);
    expect(SP.soundOfPicks(s, 0, picks)).toEqual({ mixed: true });
    core.setNoteSound(s, 0, [picks[1]], id);
    expect(SP.soundOfPicks(s, 0, picks)).toEqual({ id: id });
  });
  it('names the part\'s sound and a note\'s own', () => {
    const s = song();
    const id = core.paletteAdd(s, SP.fromLibrary(lib.violin));
    core.setNoteSound(s, 0, [{ part: 'tune', index: 0 }], id);
    expect(SP.ownName(s, s.patterns[0].parts.tune[0])).toBe('Violin');
    expect(SP.ownName(s, s.patterns[0].parts.tune[1])).toBe('');
    expect(SP.partSoundName(s, 'tune')).toBe(core.partSoundOf(s, 'tune').name);
    expect(SP.partSoundName(s, 'drums')).toBe(core.kitOf(s).name);
  });
  it('give() is one undo step and says what it did', () => {
    const s = song();
    const id = core.paletteAdd(s, SP.fromLibrary(lib.flute));
    const store = storeOf(s);
    if (!store) return;
    const r = SP.give(store, 0, [{ part: 'tune', index: 0 }], id);
    expect(r.changed).toBe(1);
    expect(r.notice).toContain('Flute');
    expect(store.canUndo()).toBe(true);
    store.undo();
    expect(store.state.song.patterns[0].parts.tune[0].sound).toBe(undefined);
  });
});
