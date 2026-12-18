// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-025, UIX-024, EXP-014. The Timeline layout's workings without a page
// (docs/design/pro-grid.md section 9; boards desktop-58, tablet-37, tablet-38): the song left to
// right in bars; the chip's channels and the virtual channel as tracks in chip or As heard order;
// blocks as clips (a block played several times in a row is one clip, pulled to repeat); a
// clip moved along the song; the loop as a bar over the ruler whose ends snap to bars; position
// as bar.beat; the chosen block's notes for the piano roll with the virtual channel's notes and
// where each lands; the "3 at once" room strip, a mark a row.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/core/virtual.js');
load('src/ui/song-model.js');
load('src/ui/timeline-model.js');
const core = App.core;
const m = App.ui.timelineModel;

const held = (note) => ({ note: note, sample: 0, volume: 15 });
// Blocks of 32 rows (2 bars of 4 beats of 4 rows), named, in `order` (A is pattern 0).
function songOf(order) {
  const s = core.createSong({ rows: 32 });
  const names = ['Intro', 'Verse', 'Chorus'];
  const count = Math.max.apply(null, order.split('').map((c) => c.charCodeAt(0) - 65)) + 1;
  for (let i = 1; i < count; i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
  s.patterns.forEach((p, i) => { p.name = names[i]; });
  s.positions = order.split('').map((c) => c.charCodeAt(0) - 65);
  return s;
}
const order = (s) => s.positions.map((p) => String.fromCharCode(65 + p)).join('');

describe('timeline: bars and beats', () => {
  it('a bar is the time signature\'s beats of rows-per-beat rows', () => {
    const s = songOf('AB');
    expect(m.perBar(s)).toBe(16);
    s.rowsPerBeat = 2; s.timeSignature = { beats: 3, unit: 4 };
    expect(m.perBar(s)).toBe(6);
  });
  it('position as bar.beat counts from the start of the song', () => {
    const s = songOf('ABC');
    expect(m.barBeat(s, 0, 0)).toEqual({ bar: 1, beat: 1 });
    expect(m.barBeat(s, 0, 4)).toEqual({ bar: 1, beat: 2 });
    expect(m.barBeat(s, 1, 0)).toEqual({ bar: 3, beat: 1 });
    expect(m.barBeat(s, 2, 31)).toEqual({ bar: 6, beat: 4 });
    expect(m.barText(s, 1, 12)).toBe('3.4');
  });
  it('a row of the whole song names its block and row; past the end is held to the last row', () => {
    const s = songOf('AB');
    expect(m.placeAt(s, 0)).toEqual({ position: 0, row: 0 });
    expect(m.placeAt(s, 40)).toEqual({ position: 1, row: 8 });
    expect(m.placeAt(s, 999)).toEqual({ position: 1, row: 31 });
    expect(m.totalRows(s)).toBe(64);
    expect(m.rowsBefore(s, 1)).toBe(32);
  });
});

describe('timeline: tracks', () => {
  it('the chip\'s channels in chip order, then the virtual channel, each with its grid column', () => {
    const s = songOf('A');
    const t = m.tracks(s, 'chip');
    expect(t.map((x) => x.letter)).toEqual(['A', 'B', 'C', 'D']);
    expect(t.map((x) => x.grid)).toEqual([0, 1, 2, 3]);
    expect(t[3].virtual).toBe(true);
  });
  it('As heard puts them left, centre, right from the spread; the virtual channel stays last', () => {
    const s = songOf('A');
    expect(m.tracks(s, 'heard').map((x) => x.letter)).toEqual(['A', 'C', 'B', 'D']);
    s.target.stereo = 'ABC';
    expect(m.tracks(s, 'heard').map((x) => x.letter)).toEqual(['A', 'B', 'C', 'D']);
  });
  it('an extra column moves the grid columns of the channels after it', () => {
    const s = songOf('A');
    core.addColumn(s, 0);
    expect(m.tracks(s, 'chip').map((x) => x.grid)).toEqual([0, 2, 3, 4]);
    expect(m.trackOfGrid(s, 1)).toBe(0);
    expect(m.trackOfGrid(s, 4)).toBe(-1);
  });
});

describe('timeline: clips', () => {
  it('one clip a block: a pattern played several times in a row is one clip that repeats', () => {
    const s = songOf('ABBC');
    const c = m.clips(s);
    expect(c.map((x) => x.name)).toEqual(['Intro', 'Verse', 'Chorus']);
    expect(c.map((x) => [x.start, x.count, x.from, x.rows])).toEqual([[0, 1, 0, 32], [1, 2, 32, 64], [3, 1, 96, 32]]);
  });
  it('each clip says which tracks have notes in it, the virtual channel too', () => {
    const s = songOf('AB');
    s.patterns[0].channels['1B'][0] = held(60);
    core.ensureVirtualList(s.patterns[1])[4] = held(64);
    const c = m.clips(s);
    expect(c[0].notes).toEqual([false, true, false]);
    expect(c[0].virtual).toBe(false);
    expect(c[1].virtual).toBe(true);
  });
  it('a clip dragged along the song moves its block, the loop staying with its block', () => {
    const s = songOf('ABC');
    s.loopPosition = 1;
    expect(m.moveClip(s, 0, 2)).toBe(true);
    expect(order(s)).toBe('BCA');
    expect(s.loopPosition).toBe(0);
    expect(core.validateSong(s).ok).toBe(true);
    expect(m.moveClip(s, 1, 1)).toBe(false);
  });
  it('the block a drop lands on: the clip under the place, or the last', () => {
    const s = songOf('ABC');
    expect(m.clipAtRow(s, 0)).toBe(0);
    expect(m.clipAtRow(s, 40)).toBe(1);
    expect(m.clipAtRow(s, 5000)).toBe(2);
  });
  it('a clip\'s edge pulled out repeats it; pulled back in, it plays fewer times, never none', () => {
    const s = songOf('AB');
    expect(m.repeatClip(s, 0, 3)).toBe(true);
    expect(order(s)).toBe('AAAB');
    expect(m.repeatClip(s, 0, 2)).toBe(true);
    expect(order(s)).toBe('AAB');
    expect(m.repeatClip(s, 0, 0)).toBe(false);
    expect(order(s)).toBe('AAB');
  });
});

describe('timeline: the loop bar', () => {
  it('spans the song\'s loop in whole-song rows', () => {
    const s = songOf('ABC');
    expect(m.loopSpan(s)).toEqual({ from: 0, to: 96 });
    s.loopPosition = 1; s.loopEnd = { position: 1, row: 16 };
    expect(m.loopSpan(s)).toEqual({ from: 32, to: 48 });
  });
  it('its ends dragged snap to the nearest bar and set the loop start and end', () => {
    const s = songOf('ABC');
    expect(m.snapToBar(s, 23)).toBe(16);
    expect(m.snapToBar(s, 25)).toBe(32);
    expect(m.setLoopFrom(s, 37).ok).toBe(true);
    expect(core.loopOf(s).start).toEqual({ position: 1, row: 0 });
    expect(m.setLoopTo(s, 81).ok).toBe(true);
    expect(core.loopOf(s).end).toEqual({ position: 2, row: 16 });
    expect(m.loopSpan(s)).toEqual({ from: 32, to: 80 });
  });
  it('an end dragged before the start is refused, with the core\'s reason', () => {
    const s = songOf('ABC');
    m.setLoopFrom(s, 48);
    const r = m.setLoopTo(s, 40);
    expect(r.ok).toBe(false);
    expect(r.why).toBe('end-before-start');
    expect(m.loopSpan(s)).toEqual({ from: 48, to: 96 });
  });
  it('an end dragged to the song\'s end keeps the loop at the song\'s end', () => {
    const s = songOf('AB');
    expect(m.setLoopTo(s, 64).ok).toBe(true);
    expect(s.loopEnd).toBe(undefined);
  });
});

describe('timeline: the piano roll and the room strip', () => {
  // A on every row from 0, C from 0; B free until row 8 where it starts; D notes on rows 2 and 12.
  function roomSong() {
    const s = songOf('A');
    const p = s.patterns[0];
    p.channels['1A'][0] = held(33);
    p.channels['1C'][0] = held(45);
    p.channels['1B'][8] = held(60); p.channels['1B'][10] = { note: 'off' };
    const d = core.ensureVirtualList(p);
    d[2] = held(64);
    d[4] = { note: 'off' };
    d[12] = held(67);
    return s;
  }
  it('the chosen track\'s notes held to the next note or stop, with the virtual notes and where each lands', () => {
    const s = roomSong();
    const room = core.virtualRoom(s, 0);
    const notes = m.rollNotes(s, 0, 1, room);
    const own = notes.filter((n) => !n.virtual);
    expect(own).toEqual([{ row: 8, length: 2, note: 60, virtual: false, lands: null }]);
    const d = notes.filter((n) => n.virtual);
    expect(d.map((n) => [n.row, n.length, n.note, n.lands])).toEqual([[2, 2, 64, 'B'], [12, 20, 67, 'B']]);
  });
  it('the virtual track\'s roll shows its own notes as virtual', () => {
    const s = roomSong();
    const notes = m.rollNotes(s, 0, -1, core.virtualRoom(s, 0));
    expect(notes.every((n) => n.virtual)).toBe(true);
    expect(notes.length).toBe(2);
  });
  it('the room strip: how many of the chip\'s three sound on each row, full where all three do', () => {
    const s = roomSong();
    const strip = m.roomStrip(s, core.virtualRoom(s, 0));
    expect(strip.length).toBe(32);
    expect(strip[0]).toEqual({ used: 2, full: false });
    expect(strip[2]).toEqual({ used: 3, full: true });
    expect(strip[5]).toEqual({ used: 2, full: false });
    expect(strip[9]).toEqual({ used: 3, full: true });
    expect(strip[12].full).toBe(true);
  });
  it('the pitch range drawn is C2 to C6 as the Pro roll, two rows past any note beyond it', () => {
    expect(m.pitchRange([{ note: 60 }, { note: 64 }])).toEqual({ low: 36, high: 84 });
    expect(m.pitchRange([])).toEqual({ low: 36, high: 84 });
    expect(m.pitchRange([{ note: 30 }, { note: 90 }])).toEqual({ low: 28, high: 92 });
    expect(m.pitchRange([{ note: 1 }, { note: 127 }])).toEqual({ low: 0, high: 127 });
  });

});
