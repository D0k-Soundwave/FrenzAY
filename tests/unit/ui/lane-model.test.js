// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-009, VCH-010. The Pro lane view's workings (board desktop-06-arrange; four-parts.md 3 and 4;
// planner-rules.md 2 and 4): what the planner makes of each position of the song, the free space left
// for the fourth part, and the ways to make room with their switches.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/lane-model.js');
const core = App.core;
const lanes = App.ui.laneModel;

function songWith(blocks, o) {
  const s = core.createSong({ rows: 16 });
  s.speed = 6;
  s.patterns = blocks.map((parts) => Object.assign(core.createSong({ rows: 16 }).patterns[0], { parts }));
  s.positions = blocks.map((_, i) => i);
  s.loopPosition = 0;
  if (o && o.ways) s.planner = { ways: o.ways };
  // Written with the earlier part defaults and Rock kit (whose snare holds
  // the hiss into the next step): kept, as a song saved before the re-voice keeps them.
  const was = App.presets.earlierPartSounds;
  s.partSounds = { drums: was.drums.kit };
  ['tune', 'chords', 'bass'].forEach((p) => { s.partSounds[p] = { id: was[p].id, name: was[p].name, sound: JSON.parse(JSON.stringify(was[p].sound)) }; });
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const band = () => ({
  tune: [{ row: 0, length: 16, note: 76 }],
  bass: [{ row: 0, length: 16, note: 45 }],
  chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
  drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
});

describe('the lane view: what the planner makes of each position', () => {
  it('one entry for each position, with the pattern, whether it is a block of parts, and the frames', () => {
    const list = lanes.positions(songWith([band(), band()]));
    expect(list.length).toBe(2);
    expect(list[0].pattern).toBe(0);
    expect(list[0].parts).toBe(true);
    expect(list[0].frames).toBe(16 * 6);
  });

  it('for each part, whether it plays in the position and how much of it is heard', () => {
    const e = lanes.positions(songWith([band()]))[0];
    expect(e.part.tune.notes).toBe(1);
    expect(e.part.tune.heard).toBe(1);
    expect(e.part.drums.notes).toBe(2);
    // The Chords give way to the drums, so some of their frames are not heard on their own channel.
    expect(e.part.chords.heard).toBeGreaterThan(0);
    expect(e.part.chords.heard).toBeLessThanOrEqual(1);
  });

  it('free space for the fourth part: frames where a channel stands unused, from the planner', () => {
    const e = lanes.positions(songWith([{ tune: [{ row: 0, length: 4, note: 76 }] }]))[0];
    expect(e.free).toBeGreaterThan(0.5);
    const full = lanes.positions(songWith([{
      tune: [{ row: 0, length: 16, note: 76 }], bass: [{ row: 0, length: 16, note: 45 }], chords: [{ row: 0, length: 16, note: 60 }],
    }]))[0];
    expect(full.free).toBe(0);
  });

  it('a block of cells has no parts to plan: it is listed as such', () => {
    const s = songWith([band()]);
    delete s.patterns[0].parts;
    const e = lanes.positions(s)[0];
    expect(e.parts).toBe(false);
    expect(e.free).toBe(null);
  });

  it('the totals: how much of the written fourth part is placed across the song', () => {
    const t = lanes.totals(songWith([band(), band()]));
    expect(t.positions).toBe(2);
    expect(t.placed).toBeGreaterThan(0);
    expect(t.placed).toBeLessThanOrEqual(1);
    expect(t.notes).toBeGreaterThan(0);
  });
});

describe('the ways to make room', () => {
  it('every planner way, in the planner\'s order, with the free ways (planner-rules.md 2) apart from the ones kept off (section 4)', () => {
    const list = lanes.ways(songWith([band()]));
    expect(list.map((w) => w.id)).toEqual(core.PLANNER_WAYS.map((w) => w.id));
    expect(list.filter((w) => w.group === 'free').length).toBe(7);
    // Nine until the clean buzz share (10 December 2026) made ten.
    // 11 since the counter line's way (10 December 2026); it was 10.
    expect(list.filter((w) => w.group === 'kept-off').length).toBe(11);
    expect(list.find((w) => w.id === 'sharedChordNotes').on).toBe(true);
    expect(list.find((w) => w.id === 'hissOnBass').on).toBe(false);
  });

  it('switching a way keeps only what differs from its default', () => {
    const s = songWith([band()]);
    lanes.setWay(s, 'hissOnBass', true);
    expect(s.planner.ways).toEqual({ hissOnBass: true });
    lanes.setWay(s, 'sharedChordNotes', false);
    expect(s.planner.ways).toEqual({ hissOnBass: true, sharedChordNotes: false });
    lanes.setWay(s, 'hissOnBass', false);
    lanes.setWay(s, 'sharedChordNotes', true);
    expect(s.planner).toBe(undefined);
    expect(core.validateSong(s).ok).not.toBe(false);
  });

  it('switching a way changes what the planner makes: hiss on the Bass lets a hit go unheard', () => {
    const s = songWith([{ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }]);
    expect(lanes.positions(s)[0].silenced).toBe(0);
    lanes.setWay(s, 'hissOnBass', true);
    expect(lanes.positions(s)[0].silenced).toBe(1);
  });

  it('the order of the parts is the planner\'s own: Tune, Bass and Drums first, the Chords fitted around them', () => {
    expect(lanes.ORDER).toEqual(['tune', 'bass', 'drums', 'chords']);
  });
});

describe('the lane view: rows as the board draws them (channel letters, activity, dropped notes, sections)', () => {
  it('each part has the channel letter the board shows: A Tune, B Bass, C Drums, D Chords (virtual)', () => {
    expect(lanes.LETTERS).toEqual({ tune: 'A', bass: 'B', drums: 'C', chords: 'D' });
  });

  it('each part of a position has a small activity graph: ACTIVITY bars, 0 to 1, from where its notes start', () => {
    const e = lanes.positions(songWith([{ tune: [{ row: 0, length: 4, note: 76 }, { row: 8, length: 2, note: 77 }, { row: 10, length: 2, note: 79 }] }]))[0];
    expect(e.part.tune.activity.length).toBe(lanes.ACTIVITY);
    expect(Math.max.apply(null, e.part.tune.activity)).toBe(1);
    expect(Math.min.apply(null, e.part.tune.activity)).toBe(0);
    expect(e.part.bass.activity.every((v) => v === 0)).toBe(true);
  });

  it('dropped notes: chord notes and drum hits the planner does not play at all, counted for the song', () => {
    const s = songWith([{ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }], { ways: { hissOnBass: true } });
    const e = lanes.positions(s)[0];
    expect(e.dropped).toBe(1);
    const t = lanes.totals(s);
    expect(t.dropped).toBe(1);
    expect(t.all).toBe(2);
    expect(t.droppedAt).toEqual([0]);
    expect(lanes.totals(songWith([band()])).dropped).toBe(0);
  });

  it('the sections row: each section over its positions, the positions between them left open', () => {
    const s = songWith([band(), band(), band(), band()]);
    s.sections = [{ name: 'Verse', from: 1, to: 2 }];
    expect(lanes.sectionRow(s)).toEqual([{ from: 0, to: 0, name: null }, { from: 1, to: 2, name: 'Verse' }, { from: 3, to: 3, name: null }]);
    s.sections = [];
    expect(lanes.sectionRow(s)).toEqual([{ from: 0, to: 3, name: null }]);
  });

  it('the sections row falls back to the blocks names over their positions; a section of its own wins', () => {
    const s = songWith([band(), band(), band(), band(), band()]);
    s.patterns[0].name = 'Intro';
    s.patterns[1].name = 'Theme';
    s.patterns[2].name = 'Theme up';
    s.positions = [0, 1, 1, 2, 3];
    s.patterns[3].name = '';
    expect(lanes.sectionRow(s)).toEqual([
      { from: 0, to: 0, name: 'Intro' }, { from: 1, to: 2, name: 'Theme' }, { from: 3, to: 3, name: 'Theme up' }, { from: 4, to: 4, name: null },
    ]);
    s.sections = [{ name: 'Verse', from: 1, to: 2 }];
    expect(lanes.sectionRow(s)).toEqual([
      { from: 0, to: 0, name: 'Intro' }, { from: 1, to: 2, name: 'Verse' }, { from: 3, to: 3, name: 'Theme up' }, { from: 4, to: 4, name: null },
    ]);
  });

  it('Add section: a section from the position to the end of its block, named the next free number', () => {
    const s = songWith([band(), band()]);
    expect(lanes.addSection(s, 1, 'Section 1')).toBe(true);
    expect(s.sections).toEqual([{ name: 'Section 1', from: 1, to: 1 }]);
    expect(lanes.addSection(s, 1, 'Again')).toBe(false);
    expect(core.validateSong(s).ok).not.toBe(false);
  });

  it('Make unique copy: a position that shares its pattern with another gets a pattern of its own', () => {
    const s = songWith([band()]);
    s.positions = [0, 0];
    expect(lanes.makeUnique(s, 1)).toBe(true);
    expect(s.positions).toEqual([0, 1]);
    expect(s.patterns.length).toBe(2);
    expect(s.patterns[1].parts).toEqual(s.patterns[0].parts);
    expect(lanes.makeUnique(s, 1)).toBe(false);
  });
});
