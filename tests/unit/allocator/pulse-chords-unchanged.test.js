// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, EDT-020. A four-note chord struck again and again (a pulse)
// carries its note cycle on across the strikes, so all four notes are heard;
// a chord of three notes starts again from its first note at every strike,
// as before, so no existing song changes. Every shipped song (the demo song,
// the example songs and the starter tunes) has chords of three notes only,
// and plays every frame on the 128K and the Pentagon exactly as it did
// before the four-note rule: each song's frames are pinned by a fingerprint
// taken before that change (7 December 2026).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js'].forEach((f) => load(f));
const App = load('src/presets/starter-tunes.js');
const { onTarget } = require('../../helpers/golden-songs.js');
const core = App.core;
const S = App.ui.startModel;

const songs = [['demo', S.buildSong(App.presets.songs.demo)]]
  .concat(App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
  .concat(App.presets.starterTunes.list.map((d) => ['starter ' + d.id, S.buildStarterTune(d)]));

// FNV-1a over every frame's 14 registers.
function fingerprint(frames) {
  let h = 0x811c9dc5;
  for (const fr of frames) for (let r = 0; r < 14; r++) { h ^= fr[r] & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}

const BEFORE = {
  'demo': { ZX128: 'f11f1919', PENTAGON: '217293af' },
  // Sounds with no harsh hiss, 8 December 2026 (was 103d5fc2 e86f78ea)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 26f33780 41b41dc4)
  'ode-to-joy': { ZX128: '4a04837f', PENTAGON: '62645e7a' },
  // Sounds with no harsh hiss, 8 December 2026 (was 86cf5d21 de8a4599)
  'irish-washerwoman': { ZX128: '7f3e00fd', PENTAGON: '584bfb19' },
  // Sounds with no harsh hiss, 8 December 2026 (was 69ed983f 32e44eda)
  'wiegenlied': { ZX128: '59e5552a', PENTAGON: 'c9ba1e03' },
  // Sounds with no harsh hiss, 8 December 2026 (was 9f2d1f07 15bd2bb7)
  'toccata': { ZX128: 'c7afcef', PENTAGON: 'acca373f' },
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 3c43cf9 e29b1ae5)
  'infernal-galop': { ZX128: 'e904afbd', PENTAGON: 'f14b5e0d' },
  'envelope-dance': { ZX128: 'c114e43d', PENTAGON: 'f05ca7bf' },
  // Whole-note hiss (D0k, 8 December 2026) had moved it to 7f511f8f and
  // e9345d4f; with no harsh hiss its Tune has no hiss to cut, so the merged
  // song measures as below (merge of 8 December 2026, this test).
  // Sounds with no harsh hiss, 8 December 2026 (was 35f8505f 69ce7d63)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 11379e8c f9dad240)
  'neon-drive': { ZX128: '9b72ffeb', PENTAGON: '6392c5ee' },
  'cold-city': { ZX128: '9d2ba5b4', PENTAGON: 'a2a5cd82' },
  // Sounds with no harsh hiss, 8 December 2026 (was cdc64b00 3128bf1b)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 10344b69 3394ffad)
  'deep-space': { ZX128: 'd9289e56', PENTAGON: 'aa5959cd' },
  // Sounds with no harsh hiss, 8 December 2026 (was abe8cab6 1f229613)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 37102cb9 50198726)
  'red-alert': { ZX128: 'a21ea2a1', PENTAGON: '1e23fd6a' },
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 709425ba e2b7b981)
  'press-start': { ZX128: '62cf34ad', PENTAGON: '33d9acbc' },
  // Sounds with no harsh hiss, 8 December 2026 (was d334eae8 d08236bb)
  'level-1': { ZX128: '8aeb56a5', PENTAGON: '79a4fd64' },
  'boss-fight': { ZX128: 'fcdb3d0c', PENTAGON: '9e478d14' },
  // Sounds with no harsh hiss, 8 December 2026 (was 331a590b 3a2e0c88)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was b9710da6 402148d0)
  'starter reggaeSka': { ZX128: '70b88768', PENTAGON: '4ff21bb2' },
  // Sounds with no harsh hiss, 8 December 2026 (was 3ac841f c0f5ab8c)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 4429987d 3490c435)
  // Metal's lead the Overdriven guitar with its buzz, two octaves down (D0k, 10 December 2026) (was 19c9324f 9ea210df)
  // Section crash rings alone on the first beat (D0k, 10 December 2026; accentAlone, the Chords resting for it) (was 9e258993 bb379e7f)
  'starter metal': { ZX128: 'f2ac4158', PENTAGON: 'd9aae093' },
  // Using the scene's features (D0k, 9 December 2026; was c02d9b12 86f0e39f)
  'starter gameLoop': { ZX128: 'e9c8424e', PENTAGON: '2e7e3cd5' },
  // Sounds with no harsh hiss, 8 December 2026 (was 47fa38da eb3132b1)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was b1aef62e e561e364)
  // Withdrawn, D0k, 10 December 2026 (was 'starter synthwave': { ZX128: 'f17cd7ec', PENTAGON: 'b67b1125' })
  'starter fourChordPop': { ZX128: 'b63dec03', PENTAGON: '3569382e' }
};

describe('chord strikes in the shipped songs (pulse chords carry on only with four notes)', () => {
  it('no shipped song has a chord of four notes, so the four-note rule reaches none of them', () => {
    for (const [id, song] of songs) {
      song.patterns.forEach((p, pi) => {
        if (!core.hasPartNotes(p)) return;
        const ch = core.blockPlan(song, pi, song.speed).parts.chords;
        (ch ? ch.chords : []).forEach((c) => expect(c.notes.length, id + ' block ' + pi).toBeLessThan(4));
      });
    }
  });

  it('every shipped song plays every frame as before, on the 128K and the Pentagon', () => {
    expect(songs.map(([id]) => id)).toEqual(Object.keys(BEFORE));
    for (const [id, song] of songs) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        expect(fingerprint(core.sequenceSong(onTarget(song, machine)).frames), id + ' on the ' + machine).toBe(BEFORE[id][machine]);
      }
    }
  });
});
