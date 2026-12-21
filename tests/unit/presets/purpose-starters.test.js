// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-033, UIX-035. Starters by purpose (presets/purpose-starters.js): each sets the song's length, whether it
// loops, a fitting tempo and the profile, and opens with a short tune of its own in the app's existing sounds. The
// game ones sit inside the default game size (6 KB, 15% of a frame): the fits meter's own test.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js', 'src/presets/purpose-starters.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const S = App.ui.startModel;
const core = App.core;
const list = App.presets.purposeStarters.list;

// id: [seconds, loops, profile, tempo, meta.profile]
const EXPECT = {
  gameLevel: [30, true, 'game', 96, 'game-safe'],
  jingle: [5, false, 'game', 144, 'game-safe'],
  loadingScreen: [90, true, 'alone', 128, 'showcase'],
  titleTune: [45, true, 'alone', 96, 'showcase'],
  bossFight: [40, true, 'game', 144, 'game-safe'],
  levelComplete: [6, false, 'game', 120, 'game-safe']
};

describe('starters by purpose: the six', () => {
  it('are the six of the boards, in order', () => {
    expect(list.map((d) => d.id)).toEqual(['gameLevel', 'jingle', 'loadingScreen', 'titleTune', 'bossFight', 'levelComplete']);
  });
  it('have no problem in their data', () => {
    list.forEach((d) => expect(S.tuneProblems(d)).toEqual([]));
  });
});

describe('starters by purpose: each sets length, loop, tempo and profile', () => {
  list.forEach((d) => {
    const [seconds, loops, profile, tempo, meta] = EXPECT[d.id];
    it(d.id + ': ' + seconds + ' s, ' + (loops ? 'loops' : 'plays once') + ', ' + tempo + ' bpm, ' + profile, () => {
      const song = S.buildPurposeSong(d.id);
      const check = core.validateSong(song);
      expect(check.errors || []).toEqual([]);
      const times = core.songTimes(song);
      expect(Math.abs(times.seconds - seconds) <= 0.5).toBe(true);
      expect(d.seconds).toBe(seconds);
      expect(core.playsOnce(song)).toBe(!loops);
      expect(d.loops).toBe(loops);
      expect(song.meta.profile).toBe(meta);
      expect(d.profile).toBe(profile);
      expect(d.tempo).toBe(tempo);
      expect(core.songBpm ? Math.abs(core.songBpm(song) - tempo) < 1 : true).toBe(true);
    });
    it(d.id + ': every part is written, in the existing sounds', () => {
      const song = S.buildPurposeSong(d.id);
      ['tune', 'chords', 'bass', 'drums'].forEach((part) => {
        expect(song.patterns.some((p) => p.parts && p.parts[part] && p.parts[part].length > 0)).toBe(true);
      });
      expect(d.sounds.tune).toBe('leadPlain3');
      expect(d.kit).toBe('chipKit');
    });
    it(d.id + ': can be heard as a sample', () => {
      const heard = S.sampleOf(d.id);
      expect(heard && heard.rows > 0).toBe(true);
    });
  });
});

describe('starters by purpose: the fits meter [M]', () => {
  const rows = [];
  list.forEach((d) => {
    it(d.id + ' builds as a game export and reads as the meter reads it', () => {
      const song = S.buildPurposeSong(d.id);
      const r = App.formats.buildGame(song, { target: song.target.machine, address: 32768 });
      expect(r && r.ok).toBe(true);
      const mem = (r.bytes || r.data.length) + (r.workSize || 0);
      const kb = mem / 1024;
      const share = Math.max(1, Math.round(r.slowest * 100));
      rows.push(d.id + ': ' + kb.toFixed(2) + ' KB, ' + share + '% of a frame');
      if (d.profile === 'game') {
        expect(kb <= 6).toBe(true);
        expect(share <= 15).toBe(true);
      } else expect(kb <= 64).toBe(true);
    });
  });
  it('prints the figures', () => { console.log(rows.join('\n')); });
});
