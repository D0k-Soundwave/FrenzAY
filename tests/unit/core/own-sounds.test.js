// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, FMT-016, BGN-013. A song holds what it uses (D0k, 5
// December 2026; saving.md, "nothing is lost"): a song always saves its own
// copy of every sound and kit its parts use, the part defaults and the
// default kit included, so a later change to a default or a kit never
// changes a song saved before. A project file saved before this rule, which
// names a default or a kit without a copy, is given the earlier default or
// kit by the reader, from a small set kept only for that and not shown in
// the library, so it sounds as it did: proved with project files saved from
// the build before (tests/fixtures/own-sounds/saved-before.json, each with
// the sha-256 of the registers that build played, frame by frame). The part
// defaults and the default kit are re-voiced with the chip library, and new
// songs start on the re-voiced kits. When the library's near twins were
// removed (D0k, 6 December 2026), songs saved with a removed sound or a kit
// drum made from one keep their copies and play as before
// (tests/fixtures/own-sounds/saved-before-twins.json).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js'].forEach((f) => load(f));
const App = load('src/ui/start-model.js');
const core = App.core;
const presets = App.presets;
const lib = presets.library.sounds;
const sm = App.ui.soundsModel;
const dm = App.ui.drumModel;
const copy = (v) => JSON.parse(JSON.stringify(v));
// A kit's drums as a song stores them (layout 18): { id, name, role, sound }, its sound the written lane form.
const storedOf = (drums) => drums.map((d) => ({ id: d.id, name: d.name, role: d.role, sound: d.sound }));
const BEFORE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'fixtures', 'own-sounds', 'saved-before.json'), 'utf8'));
const BEFORE_TWINS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'fixtures', 'own-sounds', 'saved-before-twins.json'), 'utf8'));

const hashOf = (frames) => crypto.createHash('sha256')
  .update(frames.map((r) => r.slice(0, 14).map((v) => (v & 255).toString(16).padStart(2, '0')).join('')).join(',')).digest('hex');
const framesOf = (song) => core.sequenceSong(song).frames;
const roundTrip = (song) => {
  const w = core.writeProject(song);
  expect(w.ok, w.error).toBe(true);
  const r = core.readProject(w.text);
  expect(r.ok, r.error).toBe(true);
  return { file: JSON.parse(w.text), song: r.song };
};
// A song made in the app with a note in each melodic part and a kick, its
// sounds the defaults (no copy held, as a song made before this rule).
function plainSong() {
  const song = App.ui.newSong('simple');
  song.patterns[0].parts = {
    tune: [{ row: 0, length: 8, note: 72 }],
    chords: [{ row: 0, length: 16, note: 60 }],
    bass: [{ row: 0, length: 4, note: 36 }],
    drums: [{ row: 0, drum: 'kick' }, { row: 8, drum: 'snare' }]
  };
  return song;
}

describe('the part defaults and the default kit, re-voiced with the chip library', () => {
  it('the Tune, Chords and Bass start on Steady lead, Clipped slow pad and Quick fading bass, as the library has them', () => {
    const want = { tune: 'leadPlain3', chords: 'padPlain3', bass: 'bassToneHiss4' };
    Object.keys(want).forEach((p) => {
      const own = presets.partSounds[p];
      const e = lib[want[p]];
      expect(own.id, p).toBe(e.id);
      expect(own.name, p).toBe(e.name);
      expect(own.sound, p).toEqual(e.sound);
    });
  });
  it('a new song starts on the re-voiced Rock kit', () => {
    expect(presets.partSounds.drums.kit).toBe('rockKit');
    expect(core.kitOf(App.ui.newSong('simple')).id).toBe('rockKit');
    expect(presets.KITS[0]).toBe('rockKit');
  });
  it('the earlier defaults are kept, apart from the library, for the songs saved before: Flute, Electric piano, Bass guitar and the earlier Rock kit', () => {
    const e = presets.earlierPartSounds;
    expect([e.tune.id, e.chords.id, e.bass.id, e.drums.kit]).toEqual(['flute', 'electricPiano', 'bassPicked', 'rock']);
    expect(e.tune.sound).toEqual({ volume: '69BC|C', fade: 2, vibrato: { cents: 12, hz: 5, from: 14 }, noise: { period: 1, frames: [0] } });
    expect(e.chords.sound).toEqual({ volume: 'FDCBA9988776|6', fade: 3, vibrato: { cents: 6, hz: 4, from: 6 } });
    expect(e.bass.sound).toEqual({ volume: 'FEEDDCCB|B', fade: 2, noise: { period: 6, frames: [0] } });
    expect(presets.KITS.indexOf('rock')).toBe(-1);
  });
});

describe('a song holds its own copy of every sound and kit it uses', () => {
  it('choosing a part\'s default sound keeps a copy of it; choosing the default kit keeps a copy of it', () => {
    const song = App.ui.newSong('simple');
    sm.useSound(song, 'tune', lib.leadPlain3);
    // Held as its written lane form at the song's clock, its settings as labels (FMT-032).
    expect(core.partSoundsOf(song).tune).toEqual({ id: 'leadPlain3', name: lib.leadPlain3.name, sound: core.soundForm.store(lib.leadPlain3.sound, song.target.clock) });
    expect(core.soundForm.settingsOf(core.partSoundsOf(song).tune.sound)).toEqual(lib.leadPlain3.sound);
    expect(core.partSoundsOf(song).tune.sound === lib.leadPlain3.sound).toBe(false);
    dm.useKit(song, 'rockKit');
    expect(core.partSoundsOf(song).drums.id).toBe('rockKit');
    expect(core.partSoundsOf(song).drums.kit.drums).toEqual(storedOf(presets.kits.rockKit.drums));
    expect(core.kitOf(song).id).toBe('rockKit');
    dm.useKit(song, 'chipKit');
    expect(core.kitOf(song).id).toBe('chipKit');
    expect(core.kitOf(song).drums).toEqual(presets.kits.chipKit.drums);
  });
  it('every starter and every song the app ships holds a copy of its three sounds and its kit', () => {
    const songs = presets.styles.list.map((s) => App.ui.startModel.buildStarter(s.id))
      .concat([presets.songs.demo, presets.songs.lesson].concat(presets.songs.examples).map((d) => App.ui.startModel.buildSong(d)));
    songs.forEach((song) => {
      ['tune', 'chords', 'bass'].forEach((p) => expect(!!(core.partSoundsOf(song)[p] && core.partSoundsOf(song)[p].sound), song.title + ' ' + p).toBe(true));
      expect(!!(core.partSoundsOf(song).drums && core.partSoundsOf(song).drums.kit), song.title + ' kit').toBe(true);
    });
  });
  it('saving a song that uses the defaults writes a copy of each sound and the kit its parts use, and it plays the same', () => {
    const song = plainSong();
    const before = framesOf(song);
    const { file, song: back } = roundTrip(song);
    ['tune', 'chords', 'bass'].forEach((p) => expect(core.partSoundsOf(file.song)[p], p).toEqual({ id: presets.partSounds[p].id, name: presets.partSounds[p].name, sound: core.soundForm.write(presets.partSounds[p].form) }));
    expect(core.partSoundsOf(file.song).drums.id).toBe('rockKit');
    expect(core.partSoundsOf(file.song).drums.kit.drums).toEqual(storedOf(presets.kits.rockKit.drums));
    expect(hashOf(framesOf(back))).toBe(hashOf(before));
    // The song being saved is not changed.
    expect(song.partSounds).toBe(undefined);
  });
  it('a part the song does not use holds nothing: a song with only a Tune saves only the Tune\'s sound', () => {
    const song = App.ui.newSong('simple');
    song.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }] };
    const { file } = roundTrip(song);
    expect(Object.keys(core.partSoundsOf(file.song))).toEqual(['tune']);
    const empty = roundTrip(App.ui.newSong('simple')).file;
    expect(empty.song.partSounds).toBe(undefined);
  });
  it('a saved song keeps its sounds and its kit when the defaults and the kits change later', () => {
    const { song: back } = roundTrip(plainSong());
    const want = hashOf(framesOf(back));
    const was = { ps: presets.partSounds, kit: presets.kits.rockKit };
    try {
      presets.partSounds = copy(was.ps);
      ['tune', 'chords', 'bass'].forEach((p) => { presets.partSounds[p].sound = { volume: '3', fade: 1 }; });
      presets.kits.rockKit = copy(was.kit);
      // Every drum of the kit made again at level 1, stored as the kits' drums are (the one sound form at the 128K's clock).
      presets.kits.rockKit.drums = presets.kits.rockKit.drums.map((d) => core.soundForm.drumView(core.soundForm.kitDrum(d.id, d.name, d.role,
        d.frames.map((f) => Object.assign({}, f, { level: 1 })), core.machines.chipClock('ZX128'))));
      const again = core.readProject(core.writeProject(back).text).song;
      expect(hashOf(framesOf(again))).toBe(want);
      // While a song with no copies follows the change.
      expect(hashOf(framesOf(plainSong())) === want).toBe(false);
    } finally {
      presets.partSounds = was.ps;
      presets.kits.rockKit = was.kit;
    }
  });
  it('a file holding a kit copy is layout 5, which an app from before kit copies refuses as newer; a damaged kit copy is named', () => {
    const { file } = roundTrip(plainSong());
    expect(file.version).toBe(core.PROJECT_VERSION);
    // This app reads up to layout 8 (seventh chords 6, drum rolls 7, 7 December 2026; the scene features of SND-028 8, 9 December 2026);
    // a song with none of them stays layout 5. (Layout 9: the Echo settings and a block's own planner switches, 10 December 2026; 8 until then.)
    // 10 since the counter line (10 December 2026); it was 9. 11 since the ways a song sound holds
    // (one-shot-buzz spec 8.2, 13 December 2026); it was 10.
    // 13 since a part note holds cells (UIX-026, 16 December 2026); it was 12.
    // 14 since a tracker cell may name a song sound (18 December 2026); it was 13.
    expect(core.PROJECT_VERSION).toBe(21);
    const bad = copy(file);
    // A level past 15 on the drum's first frame (its written volume lane, layout 18).
    // The kit's drums are held in the song's sounds list (FMT-033, layout 21).
    const at = bad.song.palette.sounds.findIndex((e) => e.kit !== undefined);
    const kick = bad.song.palette.sounds[at].drum.sound;
    kick.lanes.volume = 'G' + kick.lanes.volume.slice(1);
    const r = core.readProject(JSON.stringify(bad));
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.indexOf('palette.sounds[' + at + '].drum.sound') === 0)).toBe(true);
    const none = copy(file);
    none.song.palette.sounds = none.song.palette.sounds.filter((e) => e.kit === undefined);
    expect(core.readProject(JSON.stringify(none)).ok).toBe(false);
  });
});

describe('a project file saved before keeps its sounds', () => {
  it('three files saved by the build before: each opens with copies of the earlier defaults and kits it named, and plays every register of every frame as that build did', () => {
    expect(BEFORE.length).toBe(3);
    BEFORE.forEach((b) => {
      const r = core.readProject(JSON.stringify(b.file));
      expect(r.ok, r.error).toBe(true);
      const frames = framesOf(r.song);
      expect(frames.length, b.file.song.title).toBe(b.frames);
      expect(hashOf(frames), b.file.song.title).toBe(b.sha256);
    });
  });
  it('a song that named the defaults is given Flute, Electric piano, Bass guitar and the earlier Rock kit; one that named the Chip kit gets its copy', () => {
    const a = core.readProject(JSON.stringify(BEFORE[0].file)).song;
    expect(['tune', 'chords', 'bass'].map((p) => core.partSoundsOf(a)[p].id)).toEqual(['flute', 'electricPiano', 'bassPicked']);
    expect(core.partSoundsOf(a).drums.id).toBe('rock');
    expect(core.partSoundsOf(a).drums.kit.drums).toEqual(storedOf(presets.kits.rock.drums));
    const b = core.readProject(JSON.stringify(BEFORE[1].file)).song;
    expect(core.partSoundsOf(b).drums.id).toBe('chip');
    expect(core.partSoundsOf(b).drums.kit.drums).toEqual(storedOf(presets.kits.chip.drums));
    // What it had its own copy of stays as it was.
    expect(core.partSoundsOf(b).tune).toEqual(core.partSoundsOf(BEFORE[1].file.song).tune);
  });
  it('the same file in its earlier layout is from a test version before release 1, and is refused (FMT-029)', () => {
    const file = copy(BEFORE[1].file);
    file.version = 3;
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.beforeRelease).toBe(true);
  });
});

describe('a project file saved with a sound the library no longer has keeps it', () => {
  it('five files saved by the build before the near twins were removed (the Game loop, Lo-fi beats, Baroque and Spooky starters, and a song on the part defaults): each opens and plays every register of every frame as that build did', () => {
    expect(BEFORE_TWINS.length).toBe(5);
    BEFORE_TWINS.forEach((b) => {
      const r = core.readProject(JSON.stringify(b.file));
      expect(r.ok, r.error).toBe(true);
      const frames = framesOf(r.song);
      expect(frames.length, b.file.song.title).toBe(b.frames);
      expect(hashOf(frames), b.file.song.title).toBe(b.sha256);
    });
  });
  it('each holds a sound the library no longer has, and opens with that sound as it was saved', () => {
    const gone = [];
    BEFORE_TWINS.forEach((b) => {
      const song = core.readProject(JSON.stringify(b.file)).song;
      ['tune', 'chords', 'bass'].forEach((p) => {
        const own = core.partSoundsOf(b.file.song)[p];
        expect(core.partSoundsOf(song)[p], b.file.song.title + ' ' + p).toEqual(own);
        if (!lib[own.id]) gone.push(own.id);
      });
      expect(core.partSoundsOf(song).drums, b.file.song.title).toEqual(core.partSoundsOf(b.file.song).drums);
    });
    expect(gone.sort()).toEqual(['bassBuzz3', 'leadArp5', 'leadPlain10', 'leadToneHiss5', 'padPlain7']);
  });
});
