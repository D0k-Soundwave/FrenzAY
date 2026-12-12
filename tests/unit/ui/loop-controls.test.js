// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014, EDT-001. Spec: docs/design/import-export.md section 11 point
// 1. Where the user sets the loop: in Simple, on the Song stage's block
// edges (the loop starts at a block, ends after a block) and on the roll's
// ruler inside a block; in Pro, on the order list and the grid's row
// numbers (ui.loopPlaces). A change that would put the end before the start
// is refused with the reason; moving and removing blocks keeps the loop end
// with its block.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/song-model.js');
const m = App.ui.songModel;
const { createSong, validateSong, loopOf } = App.core;

// Blocks A, B, C (patterns 0, 1, 2) of 16 rows, in the order given.
function songOf(order) {
  const s = createSong({ rows: 16 });
  for (let i = 1; i < 3; i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
  s.patterns.forEach((p, i) => { p.name = 'ABC'[i]; });
  s.positions = order.split('').map((c) => c.charCodeAt(0) - 65);
  s.loopPosition = 0;
  return s;
}

describe('Simple: the loop on the Song stage block edges', () => {
  it('the loop ends after the last block until the user moves it', () => {
    const s = songOf('ABC');
    expect(m.loopEndsAfter(s)).toBe(2);
    expect(m.setLoopEndsAfter(s, 1)).toBe(true);
    expect(m.loopEndsAfter(s)).toBe(1);
    expect(loopOf(s).end).toEqual({ position: 1, row: 16 });
    expect(validateSong(s).ok).toBe(true);
    // Back at the last block: the end is the song's end again.
    expect(m.setLoopEndsAfter(s, 2)).toBe(true);
    expect(s.loopEnd).toBe(undefined);
  });

  it('refuses an end before the start and a start after the end, with the reason', () => {
    const s = songOf('ABC');
    m.setRepeatsFrom(s, 1);
    expect(m.loopRefusal(s, 'end', 0)).toBe('end-before-start');
    expect(m.setLoopEndsAfter(s, 0)).toBe(false);
    expect(m.loopEndsAfter(s)).toBe(2);
    m.setLoopEndsAfter(s, 1);
    expect(m.loopRefusal(s, 'start', 2)).toBe('end-before-start');
    expect(m.setRepeatsFrom(s, 2)).toBe(false);
    expect(s.loopPosition).toBe(1);
    expect(m.loopRefusal(s, 'start', 0)).toBe(null);
    expect(m.loopRefusal(s, 'end', 1)).toBe(null);
  });

  it('the loop end goes with its block when blocks move, and to the song end when its block goes', () => {
    const s = songOf('ABC');
    m.setLoopEndsAfter(s, 1);
    m.move(s, 1, 0);
    // B A C: the loop starts at A (now second) and B (first) would end before it: the end goes to the song's end.
    expect(validateSong(s).ok).toBe(true);
    const t = songOf('ABC');
    m.setLoopEndsAfter(t, 1);
    m.move(t, 2, 0);
    // C A B: the end stays after B, now the last block, which is the song's end.
    expect(loopOf(t).end.position).toBe(2);
    const u = songOf('ABC');
    m.setLoopEndsAfter(u, 1);
    m.move(u, 0, 2);
    // B C A: the loop starts at A (last) and ends after B (first): refused order, end to the song's end.
    expect(validateSong(u).ok).toBe(true);
    const v = songOf('ABCA');
    m.setLoopEndsAfter(v, 2);
    m.remove(v, 2);
    expect(v.loopEnd).toBe(undefined);
    expect(validateSong(v).ok).toBe(true);
  });
});

describe('inside a block: the roll ruler (Simple) and the grid row numbers and order list (Pro)', () => {
  it('a loop start and end on a row of the block', () => {
    load('src/ui/loop-places.js');
    const p = App.ui.loopPlaces;
    const s = songOf('ABC');
    expect(p.startAt(s, 1, 4)).toEqual({ ok: true });
    expect(p.endAfter(s, 2, 7)).toEqual({ ok: true });
    expect(loopOf(s)).toEqual({ start: { position: 1, row: 4 }, end: { position: 2, row: 8 }, atSongEnd: false });
    expect(p.marks(s, 1)).toEqual({ start: 4, end: null });
    expect(p.marks(s, 2)).toEqual({ start: null, end: 7 });
    expect(p.marks(s, 0)).toEqual({ start: null, end: null });
    // The order list: a position's start and its end.
    expect(p.endAfter(s, 1, null)).toEqual({ ok: true });
    expect(loopOf(s).end).toEqual({ position: 1, row: 16 });
    expect(p.endAfter(s, 1, 2)).toEqual({ ok: false, why: 'end-before-start' });
    expect(p.startAt(s, 2, 0)).toEqual({ ok: false, why: 'end-before-start' });
    expect(p.reason('end-before-start')).toBe(App.ui.t('loop.end-before-start'));
  });
});
