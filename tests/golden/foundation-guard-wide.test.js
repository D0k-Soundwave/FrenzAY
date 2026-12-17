// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, EXP-008. The foundation guard, widened (read the header of
// tests/helpers/foundation-guard-wide.js for what is recorded and how to
// re-record it). D0k, 12 December 2026: a ZX Spectrum 128K or Pentagon song
// never changes because the structure for later machines goes in. On the
// 128K and the Pentagon, the register frames the app plays today, and the
// input the planner is given, must be what tests/golden/foundation/wide.json
// recorded (measured 17 December 2026 on today's code) for:
//   - every lesson (10 Simple, 2 Pro): each step's own data and the song it is
//     played on, and the lesson's song after each of its changes;
//   - every beat of the library (128), pasted into a Simple test song the way
//     the drum grid's Use does it;
//   - the 11 golden songs (5 recorded fixtures, 6 PT3 files) and the Simple
//     test songs (tests/helpers/simple-songs.js);
//   - the project files: the older layout's file the first guard does not play,
//     and the file the app writes for every song of this guard (its layout and
//     the frames it plays when opened again, which are the song's own);
//   - every block with parts of the shipped songs, the Start songs, the lesson
//     songs, the golden songs and the Simple test songs: the planner's input
//     (the idempotence reference for building it from cells), held by its
//     hash and by the hash of each part's share.
// Growing, shrinking or moving fails: a deliberate change re-records the
// baseline in a commit of its own, with the reason in its message:
//
//   node tests/helpers/foundation-guard-wide.js record
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const W = require('../helpers/foundation-guard-wide.js');
const G = require('../helpers/foundation-guard.js');

const baseline = W.readBaseline();
if (!baseline) throw new Error('no baseline: run node tests/helpers/foundation-guard-wide.js record');

// Every difference between two records, as one failure naming where.
function same(was, now, what) {
  const moved = G.differences(was, now);
  if (moved.length) throw new Error(`${what}, what moved:\n  ` + moved.join('\n  '));
}

describe('the wide guard: the same lessons, beats, songs and files as recorded', () => {
  it('the same lessons: 10 Simple and 2 Pro', () => {
    expect(W.lessonIds()).toEqual(Object.keys(baseline.lessons));
    expect(W.lessonIds().length).toBe(12);
  });
  it('the same beats: 128', () => {
    expect(W.beatList().map((e) => e.beat.id)).toEqual(Object.keys(baseline.beats));
    expect(W.beatList().length).toBe(128);
  });
  it('the same golden songs (11) and Simple test songs', () => {
    expect(W.goldenSongs().map((s) => s[0])).toEqual(Object.keys(baseline.golden));
    expect(W.goldenSongs().length).toBe(11);
    expect(W.simpleSongs().map((s) => s[0])).toEqual(Object.keys(baseline.simple));
  });
  it('the same project files: the kept older file, and one written for every song', () => {
    const names = W.keptFiles().map((f) => f[0]).concat(W.allSongs().map((s) => 'written ' + s[0]));
    expect(names).toEqual(Object.keys(baseline.files));
  });
  it('the same songs with a planner input', () => {
    const now = W.allSongs().filter(([, song]) => Object.keys(W.measureInputs(song)).length).map((s) => s[0]);
    expect(now).toEqual(Object.keys(baseline.planner));
  });
});

describe('the wide guard: every lesson step and every state of a lesson\'s song plays as recorded', () => {
  for (const id of W.lessonIds()) {
    const was = baseline.lessons[id];
    const now = W.measureLesson(id);
    it(`${id}: its steps are the recorded ones`, () => same(was.steps, now.steps, `lesson ${id} steps`));
    for (const k of Object.keys(was.states)) {
      it(`${id}: the song after ${k} of its changes plays the recorded frames on both machines`, () => same(was.states[k], now.states[k], `lesson ${id} after ${k} changes`));
    }
    it(`${id}: every step is played on a song that exists in the record`, () => {
      for (const n of Object.keys(was.steps)) expect(was.states[was.steps[n].state] !== undefined, `step ${n}`).toBe(true);
    });
  }
});

describe('the wide guard: every library beat pasted into a test song plays as recorded', () => {
  for (const e of W.beatList()) {
    it(`${e.group.name}: ${e.beat.name} on both machines`, () => same(baseline.beats[e.beat.id], W.measureBeat(e.beat), `beat ${e.beat.id}`));
  }
});

describe('the wide guard: the golden songs and the Simple test songs play as recorded', () => {
  for (const [id, song] of W.goldenSongs()) it(`${id} on both machines`, () => same(baseline.golden[id], W.frames(song), id));
  for (const [id, song] of W.simpleSongs()) it(`${id} on both machines`, () => same(baseline.simple[id], W.frames(song), id));
});

describe('the wide guard: project files open and play as recorded', () => {
  for (const [name, text] of W.keptFiles()) it(`${name}: opens and plays the recorded frames`, () => same(baseline.files[name], W.playKept(text), name));
  for (const [id, song] of W.allSongs()) {
    it(`${id}: the file the app writes opens and plays the song's own frames, as recorded`, () => {
      const now = W.measureFile(song);
      same(baseline.files['written ' + id], now, 'written ' + id);
      same(W.frames(song), now.frames, `${id}: the saved song against the song`);
    });
  }
});

describe('the wide guard: the planner is given the recorded input for every block with parts', () => {
  for (const [id, song] of W.allSongs()) {
    if (!baseline.planner[id]) continue;
    it(`${id}: ${Object.keys(baseline.planner[id]).length} block(s), each input as recorded and the same when built again`, () => {
      const now = W.measureInputs(song);
      same(baseline.planner[id], now, `${id}, the planner's input`);
      same(now, W.measureInputs(song), `${id}, built twice`);
    });
  }
});
