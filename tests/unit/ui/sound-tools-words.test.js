// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-029, SND-030, NFR-007, NFR-008. The words of Make a sound from these and Save this sound as a
// WAV (help text BW.1 and BW.3), the group that loads them with the two boxes on first use, and the
// menu rows that open them (words at start-up, the rest loaded on demand).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, existsSync } = require('node:fs');

const App = load('src/app.js');
const ui = load('src/ui/strings-en.js').ui;
load('src/ui/strings-write-en.js');

describe('the menu rows are worded at start-up', () => {
  it('both rows, with their three dots', () => {
    expect(ui.t('fromnotes.menu')).toBe('Make a sound from these…');
    expect(ui.t('soundwav.menu')).toBe('Save as a WAV…');
  });
  it('the boxes\' own words are not in the start-up table', () => {
    ['src/ui/strings-en.js', 'src/ui/strings-write-en.js'].forEach((f) => {
      const text = readFileSync(f, 'utf8');
      expect(text.indexOf("'fromnotes.title'"), f).toBe(-1);
      expect(text.indexOf("'soundwav.title'"), f).toBe(-1);
    });
  });
});

describe('the soundTools group', () => {
  const group = App.files.onDemand.soundTools;
  it('brings the words before the boxes, the writer for WAV and the style sheet', () => {
    expect(group).toContain('src/ui/strings-sound-tools-en.js');
    expect(group.indexOf('src/ui/strings-sound-tools-en.js')).toBeLessThan(group.indexOf('src/ui/from-notes.js'));
    expect(group.indexOf('src/formats/wav.js')).toBeLessThan(group.indexOf('src/ui/sound-wav-model.js'));
    expect(group).toContain('src/ui/sound-tools.css');
    group.forEach((f) => expect(existsSync(f), f).toBe(true));
  });
  it('is opened after the features group, as the sequencer needs them', () => {
    expect(readFileSync('src/ui/interact.js', 'utf8')).toContain("App.load('features').then(function () { return App.load('soundTools'); })");
  });
});

describe('the words of the two boxes (help text BW.1, BW.3)', () => {
  load('src/ui/strings-sound-tools-en.js');
  const simple = (id, v) => ui.t(id, v || null, 'simple');
  const pro = (id, v) => ui.t(id, v || null, 'pro');
  it('Make a sound from these, Simple and Pro', () => {
    expect(simple('fromnotes.title')).toBe('Make a sound from these');
    expect(simple('fromnotes.sub', { n: 4, part: 'Tune', bar: 2 })).toBe('4 notes from the Tune, bar 2');
    expect(simple('fromnotes.sub.many', { n: 4, part: 'Tune', from: 2, to: 3 })).toBe('4 notes from the Tune, bars 2 to 3');
    expect(pro('fromnotes.sub-pro', { n: 4, ch: 'A', from: '00', to: '0F', frames: 96 })).toBe('4 notes · A · rows 00 to 0F · 96 frames');
    expect(simple('fromnotes.lane.loud')).toBe('Loudness');
    expect(pro('fromnotes.lane.loud')).toBe('Volume');
    expect(simple('fromnotes.same')).toBe('Same on every note');
    expect(simple('fromnotes.follows')).toBe('Follows the note');
    expect(pro('fromnotes.follows-note-pro', { note: 'C-5' })).toBe('Follows the note keeps the pitch as steps from the first note, C-5 = 0. Same on every note keeps the periods as they are.');
    expect(simple('fromnotes.name-value', { part: 'Tune' })).toBe('Tune run');
    expect(simple('fromnotes.keep')).toBe('Keep in My sounds');
    expect(simple('fromnotes.where')).toBe('Joins the sounds of this project. Your notes stay as they are.');
    expect(pro('fromnotes.where-pro', { nn: '08' })).toBe('Becomes instrument 08. The notes stay as they are.');
    expect(simple('fromnotes.make')).toBe('Make');
    expect(simple('fromnotes.round')).toBe('Playing round and round');
  });
  it('Save this sound as a WAV, Simple and Pro', () => {
    expect(simple('soundwav.title')).toBe('Save this sound as a WAV');
    expect(simple('soundwav.sound', { sound: 'Flute', part: 'Tune' })).toBe('Flute · the Tune\'s sound');
    expect(pro('soundwav.sound', { nn: '01', sound: 'Lead square' })).toBe('01 Lead square');
    expect(simple('soundwav.seconds', { n: 2 })).toBe('2 seconds');
    expect(simple('soundwav.seconds.one')).toBe('1 second');
    expect(pro('soundwav.seconds', { s: '2.00', frames: 100 })).toBe('2.00 s · 100 fr');
    expect(simple('soundwav.zx128', { clock: '1.7734' })).toBe('Spectrum 128K');
    expect(pro('soundwav.zx128', { clock: '1.7734' })).toBe('128K · 1.7734 MHz');
    expect(pro('soundwav.pentagon', { clock: '1.75' })).toBe('Pentagon · 1.75 MHz');
    expect(simple('soundwav.file', { name: 'Flute C5.wav', size: 345 })).toBe('One file, Flute C5.wav, about 345 KB');
    expect(pro('soundwav.files-pro', { n: 25, first: 'Lead square C-3.wav', last: 'Lead square C-5.wav', rate: '44,100', size: '8.4' }))
      .toBe('25 files, one a note: Lead square C-3.wav to Lead square C-5.wav · 44,100 Hz · 16-bit · stereo · about 8.4 MB');
    expect(pro('soundwav.files-short', { n: 25, size: '8.4' })).toBe('25 files, one a note · about 8.4 MB');
    expect(pro('soundwav.loop-min')).toBe('Looping sounds, at least');
    expect(pro('soundwav.loop-note')).toBe('A sound that loops never ends by itself: its file is at least this long. A sound that ends sooner is cut at Length.');
  });
  it('the sentences the help text does not give yet are proposed in the build report, not worded by the help text', () => {
    const own = readFileSync('src/ui/strings-sound-tools-en.js', 'utf8');
    const ids = Array.from(own.matchAll(/^\s+'((?:fromnotes\.(?:none|long|full-ornaments|made)|soundwav\.(?:failed|saved)))':/gm), (m) => m[1]);
    expect(ids).toEqual(['fromnotes.none', 'fromnotes.long', 'fromnotes.full-ornaments', 'fromnotes.made',
      'soundwav.failed', 'soundwav.saved']);
  });
});

describe('the menu rows are in the menus that lead to the boxes', () => {
  const has = (file, text) => expect(readFileSync(file, 'utf8').indexOf(text) !== -1, file + ': ' + text).toBe(true);
  it('the notes\' menus: Simple roll, Pro roll and Timeline roll, the tracker cell menu, the block menus', () => {
    ['src/ui/roll.js', 'src/ui/roll-edit.js', 'src/ui/pro-touch.js', 'src/ui/song-stage.js', 'src/ui/timeline.js'].forEach((f) => has(f, "'fromnotes.menu'"));
  });
  it('the sounds\' menus: the library, My sounds and the instruments list', () => {
    // My sounds' menu is an item menu now (its rows name their words by id), as the other two.
    ['src/ui/sounds.js', 'src/ui/frame.js', 'src/ui/my-sounds.js'].forEach((f) => has(f, "'soundwav.menu'"));
  });
});

describe('the notes of a block, for Make a sound from these', () => {
  load('src/ui/song-model.js');
  const core = App.core;
  it('are the first of the Tune, the Bass and the Chords that has notes', () => {
    const song = core.createSong({ rows: 32 });
    expect(ui.songModel.notesForSound(song, 0)).toBe(null);
    song.patterns[0].parts = { bass: [{ row: 0, length: 4, note: 40 }], chords: [{ row: 0, length: 4, note: 52 }] };
    const r = ui.songModel.notesForSound(song, 0);
    expect(r.part).toBe('bass');
    expect(r.items).toEqual([{ note: 40, row: 0, length: 4, level: 15, part: 'bass' }]);
    song.patterns[0].parts.tune = [{ row: 2, length: 2, note: 60, loudness: 9 }];
    expect(ui.songModel.notesForSound(song, 0).items).toEqual([{ note: 60, row: 2, length: 2, level: 9, part: 'tune' }]);
  });
});
