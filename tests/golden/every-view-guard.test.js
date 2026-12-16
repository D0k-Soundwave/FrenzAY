// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, VCH-010, ENG-016. Every display edits every song, build
// job 1 (docs/design/every-view.md section 10): the planner says where each
// sound came from, and nothing it plays moves. For every block with parts
// of every test song and starter (the demo, the examples, the starter
// tunes, the Start songs with their tune and empty, the Pro lesson song,
// the real PT3 files), the planner's whole answer (frames, lanes, voices,
// the report, the ends) at the song's pace and at its plain speed is the one
// recorded before `sources` was added (tests/helpers/plan-guard.js). The
// frames played, the project files and every export are held by the
// foundation guard (foundation-guard.test.js and foundation-guard-full.test.js);
// for these songs too, job 2 adds their frames and project files (below).
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const G = require('../helpers/plan-guard.js');

const baseline = G.readBaseline();
if (!baseline) throw new Error('no baseline: run node tests/helpers/plan-guard.js record');
const songs = G.songs();

describe('every view, job 1: the planner plays exactly as before it named its sources', () => {
  it('the same songs as the baseline', () => {
    expect(songs.map((s) => s[0])).toEqual(Object.keys(baseline.songs));
  });
  for (const [id, song] of songs) {
    it(id + ': every block with parts plans the same', () => {
      expect(G.measure(song)).toEqual(baseline.songs[id]);
    });
  }
  it('the planner gives a source for every channel of every frame', () => {
    const A = G.app();
    const song = songs[0][1];
    const i = song.patterns.findIndex((p) => A.core.hasPartNotes(p));
    const r = A.allocator.plan(A.core.blockPlan(song, i, A.core.songPace(song)));
    expect(r.sources.length).toBe(r.frames.length);
    r.sources.forEach((s) => expect(s.length).toBe(3));
  });
});

// Build job 2: part notes learn every field a cell holds. A song holding
// none of them plays the same frames and saves the same project file as
// recorded before (tests/golden/every-view/played.json); every export of
// its blocks with parts is made from those frames.
const played = G.readPlayed();
if (!played) throw new Error('no baseline: run node tests/helpers/plan-guard.js played');
describe('every view, job 2: songs holding no new field play and save exactly as before', () => {
  it('the same songs as the baseline', () => {
    expect(songs.map((s) => s[0])).toEqual(Object.keys(played.songs));
  });
  for (const [id, song] of songs) {
    it(id + ': the same frames and the same project file', () => {
      expect(G.played(song)).toEqual(played.songs[id]);
    });
  }
});
