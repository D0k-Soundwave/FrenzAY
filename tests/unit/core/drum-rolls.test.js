// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-003, VCH-010, EDT-020. Drum rolls inside a step (the drum menu's
// Roll row, menus and help text drum.roll): a hit may play 2, 3 or 4
// quick hits inside its one step, evenly spaced in frames. The song keeps
// the roll and a project file round-trips it; the planner is given every
// hit of it, so playback, WAV, stems and every export built from the
// planner's frames play it (rule 6).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/fixes.js');
const core = App.core;

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 16 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  return s;
}

describe('a drum hit may hold a roll (the song model)', () => {
  it('the roll counts are 2, 3 and 4 hits, as the help text says (no roll of 6)', () => {
    expect(core.ROLL_HITS).toEqual([2, 3, 4]);
  });

  it('a hit with a roll is a well-formed song; any other count or kind is refused', () => {
    const ok = (roll) => core.validateSong(songWith({ drums: [{ row: 0, drum: 'snare', roll: roll }] })).ok;
    [2, 3, 4].forEach((n) => expect(ok(n)).toBe(true));
    [0, 1, 5, 6, 7, 8, 2.5, '2', null, true].forEach((n) => expect(ok(n)).toBe(false));
  });

  it('a project file keeps the roll exactly, and a song with a roll is layout 7', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare', roll: 3, level: 3 }, { row: 7, drum: 'hat', roll: 4 }] });
    const written = core.writeProject(s);
    expect(JSON.parse(written.text).version).toBe(core.PROJECT_VERSION);
    const again = core.readProject(written.text);
    expect(again.ok).toBe(true);
    expect(again.song.patterns[0].parts.drums).toEqual(s.patterns[0].parts.drums);
    // Written again, the same bytes.
    expect(core.writeProject(again.song).text).toBe(written.text);
  });

  it('a song with no roll keeps its earlier layout', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }] });
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    expect(core.hasRolls(s)).toBe(false);
    s.patterns[0].parts.drums[0].roll = 2;
    expect(core.hasRolls(s)).toBe(true);
  });
});

describe('a roll\'s frames inside its step (evenly spaced)', () => {
  it('k-th hit at floor(k x frames / hits) from the step\'s start', () => {
    expect(core.rollFrames(6, 2)).toEqual([0, 3]);
    expect(core.rollFrames(6, 3)).toEqual([0, 2, 4]);
    expect(core.rollFrames(6, 4)).toEqual([0, 1, 3, 4]);
    expect(core.rollFrames(12, 4)).toEqual([0, 3, 6, 9]);
    expect(core.rollFrames(5, 2)).toEqual([0, 2]);
  });

  it('a step shorter than the roll plays one hit a frame, never two on one frame', () => {
    expect(core.rollFrames(3, 4)).toEqual([0, 1, 2]);
    expect(core.rollFrames(1, 4)).toEqual([0]);
  });
});

describe('the engine plays every hit of a roll (rule 6)', () => {
  const rows = (frames) => frames.map((f) => Array.from(f));

  it('the planner is given a roll as quick hits after the written hits, each naming its hit', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare', roll: 3, level: 3 }, { row: 8, drum: 'hat', roll: 4 }] });
    const hits = core.blockPlan(s, 0, 6).parts.drums.hits;
    const n = core.HIT_LOUDNESS[2];
    expect(hits).toEqual([
      { drum: 'kick', on: 0, loudness: n },
      { drum: 'snare', on: 24 },
      { drum: 'hat', on: 48, loudness: n },
      { drum: 'snare', on: 26, rollOf: 1 },
      { drum: 'snare', on: 28, rollOf: 1 },
      { drum: 'hat', on: 49, loudness: n, rollOf: 2 },
      { drum: 'hat', on: 51, loudness: n, rollOf: 2 },
      { drum: 'hat', on: 52, loudness: n, rollOf: 2 },
    ]);
  });

  it('each quick hit starts the drum again: the frames from a quick hit are the frames from the hit', () => {
    const rolled = songWith({ drums: [{ row: 0, drum: 'snare', roll: 2 }] }, { speed: 12 });
    const one = songWith({ drums: [{ row: 0, drum: 'snare' }] }, { speed: 12 });
    const r = rows(core.sequenceSong(rolled).frames);
    const o = rows(core.sequenceSong(one).frames);
    // Played as the planner plans it, frame for frame.
    expect(r).toEqual(rows(App.allocator.plan(core.blockPlan(rolled, 0, 12)).frames));
    // The same as one hit up to the second, then the hit again from its start.
    expect(r.slice(0, 6)).toEqual(o.slice(0, 6));
    expect(r.slice(6, 12)).toEqual(o.slice(0, 6));
    expect(r.slice(6, 12)).not.toEqual(o.slice(6, 12));
  });

  it('the planner counts the quick hits: each is in its report, heard, naming its hit', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'snare', roll: 4 }] }, { speed: 8 });
    const r = App.allocator.plan(core.blockPlan(s, 0, 8));
    expect(r.report.hits.length).toBe(4);
    expect(r.report.hits.map((h) => h.on)).toEqual([0, 2, 4, 6]);
    expect(r.report.hits.slice(1).map((h) => h.rollOf)).toEqual([0, 0, 0]);
    r.report.hits.forEach((h) => expect(h.heard).toBeGreaterThan(0));
  });

  it('a quick hit naming no hit is refused by the planner', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'snare', roll: 2 }] });
    const input = core.blockPlan(s, 0, 6);
    input.parts.drums.hits[1].rollOf = 5;
    expect(() => App.allocator.plan(input)).toThrow();
  });

  it('a Pentagon song spaces its roll through the step as the Pentagon plays it', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'snare', roll: 3 }] }, { speed: 6 });
    s.target.machine = 'PENTAGON';
    const pace = core.songPace(s);
    const starts = core.rowStarts(s, 0, pace);
    const hits = core.blockPlan(s, 0, pace).parts.drums.hits;
    expect(hits.map((h) => h.on)).toEqual(core.rollFrames(starts[1] - starts[0], 3).map((f) => starts[0] + f));
  });

  it('clash fixes move a rolled hit with its quick hits, and never move a quick hit alone', () => {
    const s = songWith({
      tune: [{ row: 0, length: 16, note: 72 }],
      chords: [{ row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }],
      bass: [{ row: 0, length: 16, note: 40 }],
      drums: [{ row: 0, drum: 'kick' }, { row: 1, drum: 'hat', roll: 2 }, { row: 2, drum: 'snare', roll: 3 }, { row: 3, drum: 'hat', roll: 4 }],
    });
    const found = App.allocator.clashFixes(s, {});
    found.fixes.filter((f) => f.part === 'drums').forEach((f) => expect(f.index).toBeLessThan(4));
    const input = App.allocator.fixedBlockPlan(s, 0, 6, {});
    const hits = input.parts.drums.hits;
    // Every quick hit lies inside its written hit's step, after it.
    hits.forEach((h) => {
      if (h.rollOf === undefined) return;
      const own = hits[h.rollOf];
      expect(h.on).toBeGreaterThan(own.on);
      expect(h.on).toBeLessThan(own.on + 6);
    });
  });
});

describe('the layout a song is written in: the lowest that holds everything in it (D0k, 7 December 2026)', () => {
  const sevenths = (s) => { s.patterns[0].chords = [{ bar: 0, root: 7, quality: 'seventh' }]; return s; };
  it('seventh chords are layout 6, rolls are layout 7, and a song with both is layout 7', () => {
    // 8 until the Echo settings and a block's own planner switches made 9 (10 December 2026).
    // 10 since the counter line (10 December 2026); it was 9.
    // 11 since the ways a song sound holds (one-shot-buzz spec 8.2, 13 December 2026); it was 10.
    // 13 since a part note holds cells (UIX-026, 16 December 2026); it was 12.
    // 14 since a tracker cell may name a song sound (18 December 2026); it was 13.
    expect(core.PROJECT_VERSION).toBe(22);
    expect(JSON.parse(core.writeProject(sevenths(songWith({ drums: [{ row: 0, drum: 'kick' }] }))).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(songWith({ drums: [{ row: 0, drum: 'kick', roll: 2 }] })).text).version).toBe(core.PROJECT_VERSION);
    const both = sevenths(songWith({ drums: [{ row: 0, drum: 'kick', roll: 4 }] }));
    expect(JSON.parse(core.writeProject(both).text).version).toBe(core.PROJECT_VERSION);
    const w = core.writeProject(both);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].chords).toEqual([{ bar: 0, root: 7, quality: 'seventh' }]);
    expect(back.song.patterns[0].parts.drums).toEqual([{ row: 0, drum: 'kick', roll: 4 }]);
  });
  it('a song of sevenths written in layout 6 opens as before; a file newer than 14 is refused as newer (15; 14 until layout 14, 18 December 2026; 13 until layout 13, 16 December 2026)', () => {
    // (newer than 8 until 10 December 2026, when this read 9 for the newer file; then newer than 9,
    // with 10 for the newer file, until the counter line's layout 10 the same day; 11 for the newer file
    // until layout 11, 13 December 2026)
    const w = core.writeProject(sevenths(songWith({ drums: [{ row: 0, drum: 'kick' }] })));
    const file = JSON.parse(w.text);
    expect(file.version).toBe(core.PROJECT_VERSION);
    expect(core.readProject(w.text).ok).toBe(true);
    file.version = core.PROJECT_VERSION + 1;
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.version).toBe(core.PROJECT_VERSION + 1);
  });
});
