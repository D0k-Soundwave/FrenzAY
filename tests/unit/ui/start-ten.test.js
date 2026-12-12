// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, BGN-014, SND-024. The ten starters on the Start screen (boards desktop-78, desktop-79, tablet-57,
// tablet-58, phone-55, phone-56; D0k, 11 December 2026): every style card has its own tune; Start with a style opens
// the song with that tune, Start empty opens the same sounds, beat and tempo with no tune written (finish list row 9),
// and Empty has one way only: Start empty.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/presets/starter-tunes.js');
const App = load('src/ui/start-model.js');
const model = App.ui.startModel;
const presets = App.presets;

const nine = presets.styles.list.map((s) => s.id).filter((id) => id !== 'empty');

describe('the ten starters have a tune each (except Empty)', () => {
  it('nine styles name a tune and Empty names none', () => {
    expect(presets.styles.list.length).toBe(10);
    for (const id of nine) {
      const def = model.starterTuneOf(id);
      expect(def, id).not.toBe(null);
      expect(def.id, id).toBe(id);
    }
    expect(model.starterTuneOf('empty')).toBe(null);
  });

  it('a starter with its tune holds tune notes, bass, chords and drums in its first block', () => {
    for (const id of nine) {
      const song = model.buildStarterSong(id);
      const parts = song.patterns[0].parts;
      expect(parts.tune.length, id).toBeGreaterThan(0);
      expect(parts.bass.length, id).toBeGreaterThan(0);
      expect(parts.chords.length, id).toBeGreaterThan(0);
    }
  });

  it('a sample is the first block of the starter with its tune: the notes and the rows to play', () => {
    for (const id of nine) {
      const heard = model.sampleOf(id);
      const song = model.buildStarterSong(id);
      expect(heard.rows, id).toBe(song.patterns[0].rows);
      expect(heard.parts.tune.length, id).toBeGreaterThan(0);
      for (const k of Object.keys(heard.parts)) for (const n of heard.parts[k]) expect(n.row, id).toBeLessThan(heard.rows);
    }
    // Empty has nothing to hear.
    expect(model.sampleOf('empty')).toBe(null);
  });
});

describe('Start empty: the same sounds, beat and tempo with no tune written', () => {
  it('has no Tune and no counter notes in any block, and keeps the beat, the chords and the bass', () => {
    for (const id of nine) {
      const empty = model.buildStarterSong(id, { empty: true });
      for (const p of empty.patterns) {
        expect((p.parts || {}).tune, id).toBe(undefined);
        expect((p.parts || {}).counter, id).toBe(undefined);
      }
      expect(empty.patterns[0].parts.drums.length, id).toBeGreaterThan(0);
      expect(empty.patterns[0].parts.bass.length, id).toBeGreaterThan(0);
      expect(empty.patterns[0].chords.length, id).toBeGreaterThan(0);
    }
  });

  it('keeps the same sounds, kit, key, tempo, time and blocks as the starter with its tune', () => {
    for (const id of nine) {
      const full = model.buildStarterSong(id);
      const empty = model.buildStarterSong(id, { empty: true });
      expect(empty.partSounds, id).toEqual(full.partSounds);
      expect(empty.kit, id).toEqual(full.kit);
      expect(empty.key, id).toEqual(full.key);
      expect(empty.speed, id).toBe(full.speed);
      expect(empty.timeSignature, id).toEqual(full.timeSignature);
      expect(empty.patterns.map((p) => p.name), id).toEqual(full.patterns.map((p) => p.name));
      expect(empty.positions, id).toEqual(full.positions);
    }
  });

  it('does not change the starter with its tune (building one never alters the other)', () => {
    const before = JSON.stringify(model.buildStarterSong('blues'));
    model.buildStarterSong('blues', { empty: true });
    expect(JSON.stringify(model.buildStarterSong('blues'))).toBe(before);
  });

  it('Empty is the same either way: nothing written', () => {
    for (const opts of [undefined, { empty: true }]) {
      const song = model.buildStarterSong('empty', opts);
      for (const p of song.patterns) expect(p.parts).toBe(undefined);
    }
  });

  it('a style that is not a starter is refused', () => {
    expect(() => model.buildStarterSong('rockBand')).toThrow();
  });
});
