// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014, EDT-001. Spec: docs/design/import-export.md section 11. The
// song's loop has a start and an end, both on whole rows, set by the user:
// kept in the song and the project file (an older project's end is the
// song's end), refused when the end would come before the start, and
// played the same everywhere: the sequencer plays the song to the loop end
// and goes back to the loop start; what lies after the loop end (the
// outro) comes back apart, for the sound files only; the files that loop
// for ever are made from the song cut at the loop end (core.loopCut),
// which plays every frame the same.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/project.js');
const core = App.core;
const { createSong, validateSong, sequenceSong, loopOf, setLoopStart, setLoopEnd, loopCut, writeProject, readProject } = core;

const plain = { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 };
// Three blocks of 4 rows at speed 2, each row a different note on channel
// A, so every row's frames can be told apart: block b row r plays note
// 48 + 4b + r.
function song3() {
  const s = createSong({ rows: 4, speed: 2 });
  s.samples = [{ name: '', loop: 0, frames: [plain] }];
  s.patterns = [0, 1, 2].map((b) => ({ rows: 4, channels: App.core.songChips.cellsFrom([0, 1, 2].map((c) => [0, 1, 2, 3].map((r) => (c === 0 ? { note: 48 + 4 * b + r, sample: 0 } : null)))) }));
  s.positions = [0, 1, 2];
  s.loopPosition = 0;
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const toneA = (f) => f[0] | (f[1] << 8);
const tonesOf = (frames) => frames.map(toneA);
const same = (a, b) => a.length === b.length && a.every((f, i) => f.every((v, k) => v === b[i][k]));

describe('the loop in the song (EDT-001)', () => {
  it('a new song loops from its start to its end', () => {
    const s = song3();
    expect(validateSong(s).ok).toBe(true);
    expect(loopOf(s)).toEqual({ start: { position: 0, row: 0 }, end: { position: 2, row: 4 }, atSongEnd: true });
  });

  it('an end and a start inside blocks are kept on whole rows', () => {
    const s = song3();
    expect(setLoopStart(s, 1, 2)).toEqual({ ok: true });
    expect(setLoopEnd(s, 2, 1)).toEqual({ ok: true });
    expect(validateSong(s).ok).toBe(true);
    expect(s.loopPosition).toBe(1);
    expect(s.loopRow).toBe(2);
    expect(s.loopEnd).toEqual({ position: 2, row: 1 });
    expect(loopOf(s)).toEqual({ start: { position: 1, row: 2 }, end: { position: 2, row: 1 }, atSongEnd: false });
    // An end on a block's edge is the end of that block.
    expect(setLoopEnd(s, 1, null)).toEqual({ ok: true });
    expect(loopOf(s).end).toEqual({ position: 1, row: 4 });
  });

  it('refuses an end at or before the start, and a start at or after the end, saying why', () => {
    const s = song3();
    setLoopStart(s, 1, 2);
    const before = JSON.stringify(s);
    expect(setLoopEnd(s, 0, null)).toEqual({ ok: false, why: 'end-before-start' });
    expect(setLoopEnd(s, 1, 2)).toEqual({ ok: false, why: 'end-before-start' });
    expect(setLoopEnd(s, 1, 1)).toEqual({ ok: false, why: 'end-before-start' });
    expect(JSON.stringify(s)).toBe(before);
    setLoopEnd(s, 1, 3);
    const kept = JSON.stringify(s);
    expect(setLoopStart(s, 1, 3)).toEqual({ ok: false, why: 'end-before-start' });
    expect(setLoopStart(s, 2, 0)).toEqual({ ok: false, why: 'end-before-start' });
    expect(JSON.stringify(s)).toBe(kept);
    // Places that are not rows of the song are refused too.
    expect(setLoopEnd(s, 3, null).ok).toBe(false);
    expect(setLoopEnd(s, 1, 5).ok).toBe(false);
    expect(setLoopStart(s, 0, 4).ok).toBe(false);
  });

  it('the song check refuses an end before the start and a malformed loop', () => {
    const bad = (change) => { const s = song3(); change(s); return !validateSong(s).ok; };
    expect(bad((s) => { s.loopPosition = 2; s.loopEnd = { position: 1, row: null }; })).toBe(true);
    expect(bad((s) => { s.loopPosition = 1; s.loopRow = 2; s.loopEnd = { position: 1, row: 2 }; })).toBe(true);
    expect(bad((s) => { s.loopRow = -1; })).toBe(true);
    expect(bad((s) => { s.loopRow = 1.5; })).toBe(true);
    expect(bad((s) => { s.loopEnd = { position: 0 }; })).toBe(true);
    expect(bad((s) => { s.loopEnd = { position: 0, row: 0 }; })).toBe(true);
    expect(bad((s) => { s.loopEnd = 'end'; })).toBe(true);
    expect(bad((s) => { s.loopEnd = { position: 0, row: 2 }; })).toBe(false);
    expect(bad((s) => { s.loopEnd = null; })).toBe(false);
  });

  it('a loop place that no longer exists (a block gone) is read at the song end or the block start', () => {
    const s = song3();
    s.loopEnd = { position: 2, row: 3 };
    s.positions = [0, 1];
    expect(loopOf(s).end).toEqual({ position: 1, row: 4 });
    const t = song3();
    t.loopRow = 3;
    t.patterns[0].rows = 2;
    t.patterns[0].channels = App.core.songChips.cellsFrom(App.core.positionCells(t.patterns[0]).map((c) => c.slice(0, 2)));
    expect(loopOf(t).start).toEqual({ position: 0, row: 0 });
  });
});

describe('the project file keeps the loop (import-export.md 11 point 6)', () => {
  it('a loop start and end are saved and read back', () => {
    const s = song3();
    setLoopStart(s, 1, 1);
    setLoopEnd(s, 2, 2);
    const back = readProject(writeProject(s).text);
    expect(back.ok).toBe(true);
    expect(loopOf(back.song)).toEqual({ start: { position: 1, row: 1 }, end: { position: 2, row: 2 }, atSongEnd: false });
  });

  it('an older project with only a loop position gets the loop end at the song end', () => {
    const s = song3();
    s.loopPosition = 1;
    delete s.loopRow;
    delete s.loopEnd;
    const back = readProject(writeProject(s).text);
    expect(back.ok).toBe(true);
    expect(loopOf(back.song)).toEqual({ start: { position: 1, row: 0 }, end: { position: 2, row: 4 }, atSongEnd: true });
  });
});

describe('playing to the loop end and back to the loop start (import-export.md 11 points 2 and 5)', () => {
  it('a song looping at its end plays as before, with no outro', () => {
    const s = song3();
    s.loopPosition = 1;
    const r = sequenceSong(s);
    expect(r.frames.length).toBe(24);
    expect(r.loopFrame).toBe(8);
    expect(r.outro.frames.length).toBe(0);
  });

  it('the loop end inside a block ends the song there; the rest is the outro', () => {
    const s = song3();
    setLoopStart(s, 1, 0);
    setLoopEnd(s, 2, 1);
    const r = sequenceSong(s);
    // Rows 0..3 of block 0, 0..3 of block 1, row 0 of block 2: 9 rows of 2 frames.
    expect(r.frames.length).toBe(18);
    expect(r.loopFrame).toBe(8);
    expect(tonesOf(r.frames.slice(16, 18))).toEqual(tonesOf(sequenceSong(song3()).frames.slice(16, 18)));
    // The outro: rows 1..3 of block 2.
    expect(r.outro.frames.length).toBe(6);
    expect(r.outro.chips.length).toBe(1);
    expect(tonesOf(r.outro.frames)).toEqual(tonesOf(sequenceSong(song3()).frames.slice(18, 24)));
    // The rows name the song's own blocks and rows.
    expect(r.rows[r.rows.length - 1]).toEqual({ frame: 16, position: 2, pattern: 2, row: 0 });
  });

  it('a loop start inside a block goes back to that row', () => {
    const s = song3();
    setLoopStart(s, 0, 2);
    setLoopEnd(s, 1, 2);
    const r = sequenceSong(s);
    expect(r.frames.length).toBe(12);
    expect(r.loopFrame).toBe(4);
    const row = r.rows.find((x) => x.frame === r.loopFrame);
    expect(row).toEqual({ frame: 4, position: 0, pattern: 0, row: 2 });
    // Positions after the split keep their own numbers.
    expect(r.rows.find((x) => x.frame === 8)).toEqual({ frame: 8, position: 1, pattern: 1, row: 0 });
    expect(r.outro.frames.length).toBe(2 * 2 + 8);
  });

  it('start and end inside one block', () => {
    const s = song3();
    setLoopStart(s, 1, 1);
    setLoopEnd(s, 1, 3);
    const r = sequenceSong(s);
    expect(r.frames.length).toBe(8 + 6);
    expect(r.loopFrame).toBe(10);
    expect(tonesOf(r.frames.slice(10))).toEqual(tonesOf(sequenceSong(song3()).frames.slice(10, 14)));
  });
});

describe('the files that loop for ever are cut at the loop end (import-export.md 11 point 4)', () => {
  it('a song looping at its end is given back as it is', () => {
    const s = song3();
    s.loopPosition = 1;
    expect(loopCut(s)).toBe(s);
  });

  for (const [name, start, end] of [
    ['end inside a block', [1, 0], [2, 1]],
    ['end on a block edge', [0, 0], [1, null]],
    ['start inside a block', [0, 2], [2, null]],
    ['start and end inside one block', [1, 1], [1, 3]],
    ['start and end inside different blocks', [0, 3], [2, 2]]
  ]) {
    it(name + ': the cut song loops at its end to a whole block and plays every frame the same', () => {
      const s = song3();
      setLoopStart(s, start[0], start[1]);
      setLoopEnd(s, end[0], end[1]);
      const before = JSON.stringify(s);
      const cut = loopCut(s);
      expect(JSON.stringify(s)).toBe(before);
      expect(validateSong(cut).ok).toBe(true);
      expect(cut.loopRow || 0).toBe(0);
      expect(cut.loopEnd === undefined || cut.loopEnd === null).toBe(true);
      expect(loopOf(cut).atSongEnd).toBe(true);
      const a = sequenceSong(s), b = sequenceSong(cut);
      expect(b.loopFrame).toBe(a.loopFrame);
      expect(same(b.frames, a.frames)).toBe(true);
      expect(b.outro.frames.length).toBe(0);
    });
  }

  it('cuts the event markers and the parts notes with their block', () => {
    const s = song3();
    s.patterns[2].events = [{ row: 0, value: 5 }, { row: 3, value: 6 }];
    s.patterns[2].parts = { tune: [{ row: 0, note: 60, length: 4 }], drums: [{ row: 0, drum: 'kick' }, { row: 2, drum: 'snare' }] };
    setLoopEnd(s, 2, 2);
    const cut = loopCut(s);
    expect(validateSong(cut).ok).toBe(true);
    const last = cut.patterns[cut.positions[cut.positions.length - 1]];
    expect(last.rows).toBe(2);
    expect(last.events).toEqual([{ row: 0, value: 5 }]);
    expect(last.parts.tune).toEqual([{ row: 0, note: 60, length: 2 }]);
    expect(last.parts.drums).toEqual([{ row: 0, drum: 'kick' }]);
  });
});
