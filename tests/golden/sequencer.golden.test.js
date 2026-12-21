// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-008. Each fixture song (JSON) must render to exactly the recorded register stream (.psg).
// Fixtures: tests/golden/fixtures/<name>.song.json + <name>.psg (see README there).
//
// The recordings hold one pass of the song: the reference player stops
// converting at the end of the song. So the comparison is with the song
// played once, from its first frame to the frame before it loops. What
// carries over the loop point is not covered by a recording; it is tested
// in tests/unit/core/sequencer.test.js against the specification.
'use strict';
const { describe, it, expect, load, needsRecorded } = require('../helpers/harness.js');
const { readdirSync, readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const dir = 'tests/golden/fixtures';
const songs = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.song.json')) : [];

describe('golden register streams', () => {
  if (songs.length === 0) it.todo('add fixture songs in M0.4');
  for (const f of songs) {
    it(f, async () => {
      const { sequenceSong } = load('src/core/sequencer.js').core;
      const { readPSG } = load('src/formats/psg.js').formats;
      const song = require('../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(join(dir, f), 'utf8')));
      // The expected stream is recorded from a reference player (see the README
      // in the fixtures folder). Until it exists this test cannot run.
      const expected = readPSG(readFileSync(needsRecorded(dir + '/' + f.replace('.song.json', '.psg'))));
      const played = sequenceSong(song);
      const actual = played.loop.carried ? played.frames.slice(0, played.loopFrame) : played.frames;
      expect(expected.length).toBeGreaterThan(0);
      expect(actual.length).toBe(expected.length);
      for (let i = 0; i < expected.length; i++) {
        for (let r = 0; r < 13; r++) expect(actual[i][r], `frame ${i} reg ${r}`).toBe(expected[i][r]);
        // The envelope shape: written on the same frames, with the same value.
        expect(actual[i][13], `frame ${i} reg 13`).toBe(expected[i][13]);
      }
    });
  }
});
