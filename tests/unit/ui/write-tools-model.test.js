// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-010, BGN-011, BGN-019, EDT-010, EDT-011, EDT-009, BGN-005. The
// Write tools' workings (Simple slice 7, board desktop-25): tap tempo and
// the nearest tempo the Spectrum can play, tidy timing, move up and down
// (a note or an octave; in the key with scale lock), box selection, the
// span a selection plays, and the notes a recording writes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/write-tools-model.js');
const core = App.core;
const tools = App.ui.writeTools;

const A_MINOR = { fifths: 0, mode: 'minor' };

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 32 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  if (opts.key) s.key = opts.key;
  if (opts.lock) s.scaleLock = true;
  return s;
}

describe('tap tempo (EDT-010)', () => {
  it('needs four taps before it says anything', () => {
    expect(tools.tapTempo([0])).toBe(null);
    expect(tools.tapTempo([0, 480, 960])).toBe(null);
    expect(tools.tapTempo([0, 480, 960, 1440])).toEqual({ bpm: 125 });
  });

  it('works from the mean gap of the last taps, so a slip early on is forgotten', () => {
    // A stumble, then eight even taps at 500 ms (120 bpm): only the last eight count.
    const times = [0, 100, 700];
    for (let i = 1; i <= 8; i++) times.push(700 + 500 * i);
    expect(tools.tapTempo(times)).toEqual({ bpm: 120 });
  });

  it('a gap of more than two seconds starts the taps again', () => {
    expect(tools.TAP_RESET_MS).toBe(2000);
    expect(tools.tapsAfter([0, 480, 960], 960 + 2001)).toEqual([2961]);
    expect(tools.tapsAfter([0, 480, 960], 960 + 2000)).toEqual([0, 480, 960, 2960]);
  });
});

describe('the nearest tempo the Spectrum can play (EDT-010)', () => {
  it('speed 6 on a 128K is 125 bpm, and 127 taps to 125', () => {
    const s = songWith({});
    expect(tools.nearestTempo(s, 127)).toEqual({ speed: 6, bpm: 125 });
  });

  it('picks the speed whose tempo is nearest, and says the real figure', () => {
    const s = songWith({});
    const r = tools.nearestTempo(s, 140);
    expect(r.speed).toBe(5);
    expect(r.bpm).toBe(Math.round(core.rateOf(s) * 60 / (5 * 4)));
  });

  it('counts the song\'s own rows in a beat, and stays inside what PT3 can hold', () => {
    const s = songWith({});
    s.rowsPerBeat = 2;
    expect(tools.nearestTempo(s, 250).speed).toBe(6);
    expect(tools.nearestTempo(s, 1).speed).toBe(255);
    expect(tools.nearestTempo(s, 100000).speed).toBe(1);
  });
});

describe('tidy timing (EDT-011)', () => {
  const grids = (rpb) => { const s = songWith({}); s.rowsPerBeat = rpb; return s; };

  it('the grid is a beat, half a beat or a quarter, never less than a step', () => {
    expect(tools.gridSteps(grids(4), 'beat')).toBe(4);
    expect(tools.gridSteps(grids(4), 'half')).toBe(2);
    expect(tools.gridSteps(grids(4), 'quarter')).toBe(1);
    expect(tools.gridSteps(grids(2), 'quarter')).toBe(1);
    expect(tools.gridSteps(grids(8), 'quarter')).toBe(2);
  });

  it('fully puts each note on the nearest grid line, halves going later', () => {
    const s = songWith({ tune: [
      { row: 3, length: 2, note: 60 }, { row: 5, length: 1, note: 62 }, { row: 6, length: 2, note: 64 }, { row: 8, length: 1, note: 65 }
    ] });
    const picks = [0, 1, 2, 3].map((index) => ({ part: 'tune', index }));
    const r = tools.tidy(s, 0, picks, { grid: 'beat', amount: 'full' });
    expect(r.changes.map((c) => c.row)).toEqual([4, 4, 8, 8]);
    expect(r.moved).toBe(3);
    // The song itself is not changed: the caller makes the one undo step.
    expect(s.patterns[0].parts.tune[0].row).toBe(3);
  });

  it('half-way keeps some of the player\'s own feel', () => {
    const s = songWith({ tune: [{ row: 3, length: 2, note: 60 }, { row: 5, length: 1, note: 62 }, { row: 6, length: 2, note: 64 }] });
    const picks = [0, 1, 2].map((index) => ({ part: 'tune', index }));
    const r = tools.tidy(s, 0, picks, { grid: 'beat', amount: 'half' });
    expect(r.changes.map((c) => c.row)).toEqual([4, 5, 7]);
  });

  it('never moves a note out of the block, and shortens one that would hang over the end', () => {
    const s = songWith({ tune: [{ row: 31, length: 1, note: 60 }, { row: 30, length: 2, note: 62 }] }, { rows: 32 });
    const r = tools.tidy(s, 0, [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }], { grid: 'beat', amount: 'full' });
    r.changes.forEach((c) => {
      expect(c.row + c.length).toBeLessThanOrEqual(32);
      expect(c.row).toBeGreaterThanOrEqual(0);
    });
  });

  it('notes already on the grid are not counted as moved', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 60 }, { row: 4, length: 2, note: 62 }] });
    const r = tools.tidy(s, 0, [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }], { grid: 'beat', amount: 'full' });
    expect(r.moved).toBe(0);
  });
});

describe('move up and move down (EDT-009)', () => {
  it('moves each note one semitone, an octave with the unit', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 60 }, { row: 2, length: 2, note: 64 }] });
    const picks = [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }];
    expect(tools.moveNotes(s, 0, picks, 1, 'note').changes.map((c) => c.note)).toEqual([61, 65]);
    expect(tools.moveNotes(s, 0, picks, -1, 'octave').changes.map((c) => c.note)).toEqual([48, 52]);
  });

  it('with scale lock one step is the next note of the key', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 69 }, { row: 2, length: 2, note: 71 }] }, { key: A_MINOR, lock: true });
    const picks = [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }];
    // A4 to B4, B4 to C5: the key's notes, not every semitone.
    expect(tools.moveNotes(s, 0, picks, 1, 'note').changes.map((c) => c.note)).toEqual([71, 72]);
    expect(tools.moveNotes(s, 0, picks, -1, 'note').changes.map((c) => c.note)).toEqual([67, 69]);
  });

  it('a note that would leave the range stays, and is counted', () => {
    const top = core.NOTE_MAX;
    const s = songWith({ tune: [{ row: 0, length: 2, note: top }, { row: 2, length: 2, note: 60 }] });
    const r = tools.moveNotes(s, 0, [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }], 1, 'note');
    expect(r.outOfRange).toBe(1);
    expect(r.changes.map((c) => c.note)).toEqual([top, 61]);
    expect(r.moved).toBe(1);
  });

  it('the highest and lowest note the chip can play here, for the help card', () => {
    const s = songWith({});
    expect(tools.range(s)).toEqual({ min: core.noteRange(s).min, max: core.noteRange(s).max });
  });
});

describe('box selection (BGN-006)', () => {
  const s = songWith({
    tune: [{ row: 0, length: 4, note: 72 }, { row: 8, length: 2, note: 60 }],
    bass: [{ row: 2, length: 2, note: 48 }]
  });

  it('chooses the notes the box touches, in the parts that are shown', () => {
    const all = tools.notesInBox(s, 0, {}, { row0: 0, row1: 3, note0: 70, note1: 74 });
    expect(all).toEqual([{ part: 'tune', index: 0 }]);
    const wide = tools.notesInBox(s, 0, {}, { row0: 0, row1: 31, note0: 40, note1: 80 });
    expect(wide.length).toBe(3);
    const hiddenBass = tools.notesInBox(s, 0, { bass: true }, { row0: 0, row1: 31, note0: 40, note1: 80 });
    expect(hiddenBass.map((p) => p.part)).toEqual(['tune', 'tune']);
  });

  it('a box drawn backwards chooses the same notes, and a note touched at its end counts', () => {
    const a = tools.notesInBox(s, 0, {}, { row0: 3, row1: 0, note0: 74, note1: 70 });
    expect(a).toEqual([{ part: 'tune', index: 0 }]);
  });

  it('the span a selection plays runs from its first step to the end of its last note', () => {
    const picks = [{ part: 'tune', index: 1 }, { part: 'bass', index: 0 }];
    expect(tools.spanOf(s, 0, picks)).toEqual({ fromRow: 2, toRow: 9 });
    expect(tools.spanOf(s, 0, [])).toBe(null);
  });

  it('what to say about the selection: how many notes, and which part when all are one', () => {
    expect(tools.describeSelection(s, 0, [{ part: 'tune', index: 0 }, { part: 'tune', index: 1 }])).toEqual({ count: 2, part: 'tune' });
    expect(tools.describeSelection(s, 0, [{ part: 'tune', index: 0 }, { part: 'bass', index: 0 }])).toEqual({ count: 2, part: null });
  });
});

describe('recording (BGN-010, BGN-019)', () => {
  const base = { rows: 32, snap: 1, keep: false, scaleLock: false, key: A_MINOR };

  it('one bar of count-in, a click on each beat', () => {
    const s = songWith({});
    expect(tools.countIn(s)).toEqual({ beats: 4, beatMs: tools.beatMs(s) });
    s.timeSignature = { beats: 3, unit: 4 };
    expect(tools.countIn(s).beats).toBe(3);
    // 125 bpm is 480 ms a beat.
    expect(Math.round(tools.beatMs(songWith({})))).toBe(480);
  });

  it('a step is speed frames long at the song\'s real frame rate', () => {
    const s = songWith({});
    expect(tools.stepMs(s)).toBeCloseTo(6 / core.rateOf(s) * 1000, 6);
  });

  it('with tidy timing on, starts and lengths land on the Snap grid', () => {
    const r = tools.fromPlayed([{ note: 60, on: 3.2, off: 6.1 }, { note: 62, on: 9.6, off: 10.2 }], Object.assign({}, base, { snap: 4 }));
    // On 3.2 -> 4; off 6.1 -> 8 (the end snapped too), so 4 steps; the short one grows to a whole grid.
    expect(r).toEqual([{ row: 4, length: 4, note: 60 }, { row: 8, length: 4, note: 62 }]);
  });

  it('with Keep my timing the notes keep the step they were played at', () => {
    const r = tools.fromPlayed([{ note: 60, on: 3.2, off: 6.1 }, { note: 62, on: 9.6, off: 10.2 }], Object.assign({}, base, { snap: 4, keep: true }));
    expect(r).toEqual([{ row: 3, length: 3, note: 60 }, { row: 10, length: 1, note: 62 }]);
  });

  it('a note still held when recording ends lasts to the end of the block', () => {
    const r = tools.fromPlayed([{ note: 60, on: 28, off: null }], base);
    expect(r).toEqual([{ row: 28, length: 4, note: 60 }]);
  });

  it('nothing goes past the block, and a note after its end is dropped', () => {
    const r = tools.fromPlayed([{ note: 60, on: 30.4, off: 40 }, { note: 62, on: 33, off: 34 }], base);
    expect(r).toEqual([{ row: 30, length: 2, note: 60 }]);
  });

  it('with scale lock each note snaps to the nearest note of the key, lower on a tie', () => {
    const r = tools.fromPlayed([{ note: 70, on: 0, off: 2 }, { note: 61, on: 2, off: 4 }], Object.assign({}, base, { scaleLock: true }));
    // A minor: A# is between A and B (tie: A, the lower); C# is between C and D (tie: C).
    expect(r.map((n) => n.note)).toEqual([69, 60]);
  });

  it('Replace clears the part\'s notes where the recording ran; Add keeps them', () => {
    const existing = [{ row: 0, length: 2, note: 60 }, { row: 12, length: 2, note: 62 }, { row: 20, length: 2, note: 64 }];
    const recorded = [{ row: 1, length: 2, note: 67 }];
    const span = { from: 0, to: 15 };
    expect(tools.mergeRecorded(existing, recorded, 'replace', span)).toEqual([{ row: 20, length: 2, note: 64 }, { row: 1, length: 2, note: 67 }]);
    expect(tools.mergeRecorded(existing, recorded, 'add', span)).toEqual(existing.concat(recorded));
  });

  it('keys play the notes of the computer keyboard rows, Shift an octave up', () => {
    expect(tools.noteForKey('z', 4, false)).toBe(60);
    expect(tools.noteForKey('z', 4, true)).toBe(72);
    expect(tools.noteForKey('q', 4, false)).toBe(72);
    expect(tools.noteForKey('1', 4, false)).toBe(null);
  });
});

// The tempo box is live (D0k, 15 December 2026): while the song plays the top bar shows the tempo at the place
// playing, changing where the song changes tempo; stopped, the tempo at the cursor.
describe('the place the tempo box shows (the tempo box is live)', () => {
  const song = core.createSong({ rows: 16 });
  song.speed = 8;
  song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = [0, 1];
  tools.setTempo(song, 1, 0, 5);
  it('is the cursor when stopped', () => {
    const state = { song, position: 0, row: 4, playPosition: null, playRow: null };
    expect(tools.tempoPlace(state)).toEqual({ position: 0, row: 4 });
    expect(tools.tempoHere(state)).toBe(tools.tempoAt(song, 0, 4));
  });
  it('is the place playing while the song plays, wherever the cursor is', () => {
    const state = { song, position: 0, row: 0, playPosition: 1, playRow: 3 };
    expect(tools.tempoPlace(state)).toEqual({ position: 1, row: 3 });
    expect(tools.tempoHere(state)).toBe(tools.tempoAt(song, 1, 3));
    expect(tools.tempoHere(state)).not.toBe(tools.tempoHere({ song, position: 0, row: 0, playPosition: null, playRow: null }));
    expect(tools.paceHere(state)).toEqual(tools.paceAt(song, 1, 3));
  });
  it('falls back to the cursor where the place playing is not in the song', () => {
    expect(tools.tempoPlace({ song, position: 1, row: 2, playPosition: 7, playRow: 0 })).toEqual({ position: 1, row: 2 });
  });
});
