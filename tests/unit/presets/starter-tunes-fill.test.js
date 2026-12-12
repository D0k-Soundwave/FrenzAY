// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-007, BGN-013, BGN-022. A starter tune's Bass and Chords notes are
// Fill for me's notes (the design side's ruling of 8 December 2026 on the
// lessons, step 6 "the bass follows the chord"): each keeps its written
// pitch and time, so the tune sounds exactly as before, every frame on the
// 128K and the Pentagon; a chord changed in a bar then rewrites that bar's
// Bass and Chords by the song's Fill for me ways, and no other bar.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const { appFrames } = require('../../helpers/golden-songs.js');
const S = App.ui.startModel;
const CM = App.ui.chordModel;
const sets = App.presets.chordSets;
const T = App.presets.starterTunes;
const all = T.list.concat(T.awaiting, T.awaiting3, T.awaiting4);
const MACHINES = ['ZX128', 'PENTAGON'];

// Every register of every frame the app plays for each tune, as built
// before the notes carried Fill for me's mark (b-work f6519fe7, measured
// 8 December 2026 with appFrames on each machine's copy of the song): the
// frame count and an FNV-1a hash of registers 0 to 13 of every frame.
// Rock band as rewritten (d-work e8930dc1, measured there 8 December 2026
// the same way; was ['4608:92660529', '4500:86c72640'] for the tune before
// the rewrite). Whole-note hiss (D0k, 8 December 2026) had moved Rock
// band, Sci-fi and Spooky to ['4608:0d67fee1', '4500:373402e2'],
// ['6144:35030e9d', '6000:04fb044c'] and ['7680:b1b86b31', '7500:5d62effb'];
// with no harsh hiss their leads have no hiss to cut, so the merged songs
// measure as below (merge of 8 December 2026, this test).
const BEFORE = {
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['6912:466531af', '6744:cc57dbe4'])
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was ['6912:611b3f32', '6744:e8fcb394'])
  reggaeSka: ['6912:a5381bcc', '6744:959a3046'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['3840:9388a86f', '3744:3c5b6af8'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['3840:b4b51f4d', '3744:0dc4d975'])
  // Metal's lead the Overdriven guitar with its buzz, two octaves down (D0k, 10 December 2026) (was ['11100:60136c47', '10841:fff0f577'])
  // Section crash rings alone on the first beat (D0k, 10 December 2026) (was ['11100:3924a017', '10841:ea3f9a47'])
  metal: ['11100:d79b4588', '10841:4d9778d3'],
  // Using the scene's features (D0k, 9 December 2026; was ['3840:998c7e66', '3744:ab9580ff'])
  gameLoop: ['3840:8604014a', '3744:38d76495'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['5376:6be8d12a', '5244:20bd2bb1'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['5376:a23a8406', '5244:e06e2cf8'])
  // Withdrawn, D0k, 10 December 2026 (was synthwave: ['13952:d9c0092c', '13632:14fa30dd'])
  fourChordPop: ['4800:2447da0f', '4692:3ebf9e12'],
  // Using the scene's features (D0k, 9 December 2026; was ['4608:9845dff4', '4500:5a1df2b9']; its loop now played twice, the glide into its first note coming from the loop's last)
  demoTune: ['6144:6f0d43af', '6000:39ae11f4'],
  // Its Tune and Bass the nearest sound with no hiss, 8 December 2026 (was ['4608:bce72361', '4500:50a6bcee'])
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was ['4608:95515ab3', '4500:059222ea'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['4608:a6466c19', '4500:591ab205'])
  // Section crash rings alone on the first beat (D0k, 10 December 2026) (was ['12750:2e924c25', '12444:5494d26e'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: rockBand: ['12750:61c63be1', '12444:fa6ee1ae'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['6144:5a9e9013', '6000:4be22213'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: littleOrchestra: ['6144:222cc332', '6000:1e742bf2'],
  // Its kit's drums re-voiced so no hiss swells up or stays loud, 8 December 2026 (was ['2880:ede3ad51', '2808:a695798b'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: folkTune: ['2880:826ac811', '2808:520b8c93'],
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: lullaby: ['5760:db7bc1b0', '5628:adf02436'],
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['4608:ebc260cb', '4500:85af5878'])
  // Withdrawn, D0k, 10 December 2026 (was darkwave: ['12192:5e48045d', '11904:690e31a6'])
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['6144:e613144d', '6000:895394b6'])
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was ['6144:082e5e56', '6000:c9addc4c'])
  sciFi: ['6144:f7876a73', '6000:8443d90d'],
  // Its kit's drums re-voiced so no hiss swells up or stays loud, 8 December 2026 (was ['4608:5d5f4275', '4500:6c7394d5'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['4608:95292f71', '4500:b8be39bd'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['16008:718adca9', '15640:4cc763f0'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['16008:1baa1c40', '15640:d9d01292'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: trance: ['16008:ad8490cf', '15640:11306827'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['3072:31ce137e', '3000:762aa004'])
  // Using the scene's features (D0k, 9 December 2026; was ['3072:2dd91eb6', '3000:ed30b7c8'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['3072:030d2616', '3000:00714949'])
  drumAndBass: ['10488:4a7b447b', '10260:460ad2b8'],
  // Its kit's drums re-voiced so no hiss swells up or stays loud, 8 December 2026 (was ['4608:8d36b1dc', '4500:3905f435'])
  // Its Chords and Bass the nearest sound with no hiss, 8 December 2026 (was ['4608:ff9ff740', '4500:3e082ecd'])
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was ['4608:5a9ce2cd', '4500:6f2f3dae'])
  italoDisco: ['4608:66b79fcd', '4500:185f97ea'],
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: baroque: ['6144:1c747d42', '6000:0c71e9c3'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['7680:129bc7b9', '7500:7d705585'])
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was ['7680:a4b086eb', '7500:90a56e43'])
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was ['7680:418de6bc', '7500:4a272ffd'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: spooky: ['15300:f558de2a', '14960:4ff3d3c3'],
  // Its Tune and Bass the nearest sound with no hiss, 8 December 2026 (was ['5376:162de238', '5244:5f06265a'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: fanfare: ['5376:9b2b9a85', '5244:21b2f934'],
  // Its Bass the nearest sound with no hiss, 8 December 2026 (was ['5376:f480472a', '5244:87d90d41'])
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: funk: ['5376:79194a7f', '5244:4730591b'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['6336:05e7de26', '6192:570f3f6f'])
  blues: ['6336:8275d0eb', '6192:c7d48f09'],
  // Its Tune the nearest sound with no hiss, 8 December 2026 (was ['7488:43f8c38f', '7308:84139bc9'])
  lofiBeats: ['7488:8c24b175', '7308:4d080165']
};
function hash(frames) {
  let h = 0x811c9dc5;
  frames.forEach((f) => { for (let r = 0; r < 14; r++) { h ^= f[r] & 255; h = Math.imul(h, 0x01000193) >>> 0; } });
  return frames.length + ':' + h.toString(16).padStart(8, '0');
}
const copy = (v) => JSON.parse(JSON.stringify(v));
const steps = (song) => App.ui.rollModel.stepsPerBar(song);
const inBar = (song, n, bar) => n.row >= bar * steps(song) && n.row < (bar + 1) * steps(song);
const mod12 = (n) => ((n % 12) + 12) % 12;
const line = (list, id) => list.filter((x) => x.id === id)[0];

// A chord of the key's pads that is not the bar's own chord.
function otherChord(song, bar) {
  const now = CM.chordAt(song.patterns[0], bar);
  return CM.padsFor(song.key).filter((c) => !CM.same(c, now) && mod12(c.root - now.root) !== 0)[0];
}
// A chord picked for a bar, as the chord track does it: the chord set, then
// the bar's notes Fill for me wrote written again (chord-track.js).
function pickChord(song, pi, bar, chord) {
  const changed = CM.setChord(song.patterns[pi], bar, chord) ? [bar] : [];
  const found = CM.filledBars(song, pi, changed);
  if (found.length) CM.update(song, pi, found, sets);
  return found;
}

describe('the starter tunes\' Fill for me ways', () => {
  it('every tune names its Bass line and Chord part; a tune for a style starter uses the starter\'s', () => {
    all.forEach((def) => {
      expect(!!def.fill && !!line(sets.bass, def.fill.bass), def.id + ' bass').toBe(true);
      expect(!!def.fill && !!line(sets.chords, def.fill.chords), def.id + ' chords').toBe(true);
      const starter = sets.starters[def.id];
      if (starter) expect([def.fill.bass, def.fill.chords], def.id).toEqual([starter.bass, starter.chords]);
    });
  });
});

all.forEach((def) => {
  describe(def.id + ': Bass and Chords as Fill for me\'s notes', () => {
    it('the song takes the tune\'s Fill for me ways; every Bass and Chords note carries the mark, the Tune and the Drums none', () => {
      const song = S.buildStarterTune(def);
      expect(song.fill).toEqual({ bass: def.fill.bass, chords: def.fill.chords });
      song.patterns.forEach((p) => {
        ['bass', 'chords'].forEach((part) => {
          expect(p.parts[part].length > 0, def.id + ' ' + p.name + ' ' + part).toBe(true);
          expect(p.parts[part].every((n) => n.fill === true), def.id + ' ' + p.name + ' ' + part).toBe(true);
        });
        expect(p.parts.tune.every((n) => n.fill === undefined)).toBe(true);
        expect(p.parts.drums.every((n) => n.fill === undefined)).toBe(true);
      });
    });
    it('sounds exactly as before: every frame on the 128K and the Pentagon', () => {
      const song = S.buildStarterTune(def);
      expect(MACHINES.map((m) => hash(appFrames(App.ui.exportModel.songFor(song, m))))).toEqual(BEFORE[def.id]);
    });
    it('a chord changed in bar 3 rewrites bar 3\'s Bass and Chords by the fill ways; no other bar changes', () => {
      const song = S.buildStarterTune(def);
      const was = copy(song);
      const chord = otherChord(song, 2);
      expect(pickChord(song, 0, 2, chord)).toEqual([2]);
      const p = song.patterns[0];
      const size = steps(song);
      // The Bass: the bass line's notes, from the new chord's root.
      const bass = p.parts.bass.filter((n) => inBar(song, n, 2));
      const way = line(sets.bass, def.fill.bass);
      const marks = size === 12 && way.waltz ? way.waltz : way.steps;
      const want = [];
      for (let i = 0; i < size; i++) if ((marks.charAt(size === 12 && way.waltz ? i : i % marks.length)) !== '.') want.push(2 * size + i);
      expect(bass.map((n) => n.row), def.id).toEqual(want);
      const root = CM.bassRoot(chord);
      const first = marks.indexOf('R');
      expect(bass.filter((n) => n.row === 2 * size + first)[0].note, def.id).toBe(root);
      // Root, third, fifth, sixth or octave above the root (chord-model.js barNotes).
      const fits = [0, 3, 4, 7, 8, 9, 12];
      bass.forEach((n) => { expect(fits.indexOf(n.note - root) !== -1, def.id + ' bass ' + n.note).toBe(true); });
      expect(bass.every((n) => n.fill === true)).toBe(true);
      // The Chords: only the new chord's notes.
      const chords = p.parts.chords.filter((n) => inBar(song, n, 2));
      const notes = CM.notesOf(chord);
      chords.forEach((n) => { expect(notes.indexOf(n.note) !== -1, def.id + ' chord note ' + n.note).toBe(true); });
      expect(chords.every((n) => n.fill === true)).toBe(true);
      // Every other bar, and every other block, as it was.
      ['tune', 'chords', 'bass', 'drums'].forEach((part) => {
        const other = (s) => (s.patterns[0].parts[part] || []).filter((n) => !inBar(song, n, 2));
        expect(other(song), def.id + ' ' + part).toEqual(other(was));
      });
      expect(p.parts.tune).toEqual(was.patterns[0].parts.tune);
      expect(song.patterns.slice(1)).toEqual(was.patterns.slice(1));
    });
    it('a note changed by hand is its own: a chord change leaves it', () => {
      const song = S.buildStarterTune(def);
      const size = steps(song);
      const mine = song.patterns[0].parts.bass.filter((n) => inBar(song, n, 2))[0];
      delete mine.fill;
      const kept = copy(mine);
      pickChord(song, 0, 2, otherChord(song, 2));
      expect(song.patterns[0].parts.bass.filter((n) => n.row === kept.row && n.note === kept.note && n.fill === undefined).length, def.id + ' row ' + kept.row + ' of ' + size).toBe(1);
    });
  });
});
