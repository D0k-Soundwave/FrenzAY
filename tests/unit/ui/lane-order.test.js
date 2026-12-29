// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-009, VCH-010. The Arrange stage's workings for the part order, the ways per part and mute and
// solo per part (board desktop-06-arrange; four-parts.md 4; planner-rules.md 6): the song keeps the
// order (one undo step a move), each part's switches, and the screen keeps who is muted or soloed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/lane-model.js');
const core = App.core;
const lanes = App.ui.laneModel;

function songWith(blocks, planner) {
  const s = core.createSong({ rows: 16 });
  s.speed = 6;
  s.patterns = blocks.map((parts) => Object.assign(core.createSong({ rows: 16 }).patterns[0], { parts }));
  s.positions = blocks.map((_, i) => i);
  s.loopPosition = 0;
  if (planner) s.planner = planner;
  return s;
}
const band = () => ({
  tune: [{ row: 0, length: 16, note: 76 }],
  bass: [{ row: 0, length: 16, note: 45 }],
  chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
  drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
});

describe('the part order', () => {
  it('a song without one has the default, Tune, Bass, Drums, Chords; letters A to D follow the order', () => {
    const s = songWith([band()]);
    expect(lanes.orderOf(s)).toEqual(['tune', 'bass', 'drums', 'chords']);
    expect(lanes.lettersOf(s)).toEqual({ tune: 'A', bass: 'B', drums: 'C', chords: 'D' });
    expect(lanes.fourthOf(s)).toBe('chords');
  });

  it('moving a part keeps the order in the song only while it differs from the default', () => {
    const s = songWith([band()]);
    expect(lanes.movePart(s, 'chords', 2)).toBe(true);
    expect(s.planner).toEqual({ order: ['tune', 'bass', 'chords', 'drums'] });
    expect(lanes.lettersOf(s)).toEqual({ tune: 'A', bass: 'B', chords: 'C', drums: 'D' });
    expect(lanes.fourthOf(s)).toBe('drums');
    expect(core.validateSong(s).ok).toBe(true);
    expect(lanes.movePart(s, 'chords', 2)).toBe(false);
    expect(lanes.movePart(s, 'piano', 0)).toBe(false);
    expect(lanes.movePart(s, 'tune', 4)).toBe(false);
    expect(lanes.movePart(s, 'chords', 3)).toBe(true);
    expect(s.planner).toBe(undefined);
  });

  it('the totals and the free space are for the fourth part in the song\'s order', () => {
    const s = songWith([band()], { order: ['tune', 'bass', 'chords', 'drums'] });
    const t = lanes.totals(s);
    expect(t.part).toBe('drums');
    expect(t.notes).toBe(2);
    expect(lanes.totals(songWith([band()])).part).toBe('chords');
  });
});

describe('ways per part', () => {
  it('the ways listed for a part are the ones that act on it, as the song switches them', () => {
    const s = songWith([band()], { ways: { drumsAttackOnly: false } });
    const drums = lanes.partWays(s, 'drums');
    expect(drums.map((w) => w.id)).toEqual(['drumsAttackOnly', 'hissOnBass', 'drumsOnBass']);
    expect(drums[0].on).toBe(false);
    // The counter line's way joined the Tune's on 10 December 2026 (it was ['chordCarriesOn']).
    expect(lanes.partWays(s, 'tune').map((w) => w.id)).toEqual(['chordCarriesOn', 'counterInGaps']);
    expect(lanes.partWays(s, 'chords').map((w) => w.id)).toEqual(['sharedChordNotes', 'doubledNotes', 'chordCarriesOn']);
  });

  it('switching a way for a part keeps only what differs from the song\'s own switch', () => {
    const s = songWith([band()]);
    expect(lanes.setPartWay(s, 'drums', 'drumsAttackOnly', false)).toBe(true);
    expect(s.planner).toEqual({ partWays: { drums: { drumsAttackOnly: false } } });
    expect(lanes.partWays(s, 'drums')[0].on).toBe(false);
    expect(lanes.setPartWay(s, 'tune', 'drumsAttackOnly', false)).toBe(false);
    expect(core.validateSong(s).ok).toBe(true);
    lanes.setPartWay(s, 'drums', 'drumsAttackOnly', true);
    expect(s.planner).toBe(undefined);
    // Against a song-wide switch: the part's own is kept where it differs from it.
    const w = songWith([band()], { ways: { drumsAttackOnly: false } });
    lanes.setPartWay(w, 'drums', 'drumsAttackOnly', true);
    expect(w.planner).toEqual({ ways: { drumsAttackOnly: false }, partWays: { drums: { drumsAttackOnly: true } } });
    lanes.setPartWay(w, 'drums', 'drumsAttackOnly', false);
    expect(w.planner).toEqual({ ways: { drumsAttackOnly: false } });
  });

  it('a song-wide switch keeps the order and the part switches the song has', () => {
    const s = songWith([band()], { order: ['tune', 'bass', 'chords', 'drums'], partWays: { drums: { drumsAttackOnly: false } } });
    lanes.setWay(s, 'hissOnBass', true);
    expect(s.planner).toEqual({ order: ['tune', 'bass', 'chords', 'drums'], partWays: { drums: { drumsAttackOnly: false } }, ways: { hissOnBass: true } });
    lanes.setWay(s, 'hissOnBass', false);
    expect(s.planner.ways).toBe(undefined);
  });
});

describe('mute and solo per part (a setting of the screen)', () => {
  it('nothing muted is nothing to listen through; each button turns over one part', () => {
    const none = lanes.NO_PART_LISTENING;
    expect(core.listenOf(none)).toBe(null);
    const m = lanes.toggleListen(none, 'mute', 'drums');
    expect(m.mute).toEqual(['drums']);
    expect(none.mute).toEqual([]);
    expect(lanes.toggleListen(m, 'mute', 'drums').mute).toEqual([]);
    const so = lanes.toggleListen(m, 'solo', 'tune');
    expect(so.solo).toEqual(['tune']);
    expect(lanes.toggleListen(so, 'giveRoom').giveRoom).toBe(true);
  });

  it('who is heard: solo first, then mute', () => {
    let l = lanes.toggleListen(lanes.NO_PART_LISTENING, 'solo', 'bass');
    expect(lanes.heard(l, 'bass')).toBe(true);
    expect(lanes.heard(l, 'tune')).toBe(false);
    l = lanes.toggleListen(l, 'mute', 'bass');
    expect(lanes.heard(l, 'bass')).toBe(false);
    expect(lanes.heard(lanes.NO_PART_LISTENING, 'drums')).toBe(true);
  });
});

describe('the words of the order, ways per part, and mute and solo (help text W.22)', () => {
  load('src/ui/strings-lanes-en.js');
  const fs = require('node:fs');
  const path = require('node:path');
  const t = App.ui.t;
  const ROOT = path.join(__dirname, '..', '..', '..');
  const registry = () => { load('src/ui/help/registry-data.js'); return App.ui.help.ENTRIES; };

  it('the stand-ins are kept as written, without the placeholder prefix, with the two changed sentences', () => {
    expect(t('lane.order-note.pro')).toBe('The first three parts each keep a voice; the fourth fits around them and gives way. Drag to change the order.');
    expect(t('lane.ways-none', { part: 'Tune' })).toBe('No way to make room works on the Tune.');
    expect(t('lane.mute')).toBe('M');
    expect(t('lane.solo')).toBe('S');
    expect(t('lane.give-room')).toBe('Give its room to others');
    expect(t('lane.mute.title', { part: 'Bass' })).toBe('Mute Bass');
    expect(t('lane.solo.title', { part: 'Bass' })).toBe('Solo Bass');
    expect(t('lane.order-up', { part: 'Drums' })).toBe('Move Drums up');
    expect(t('lane.order-down', { part: 'Drums' })).toBe('Move Drums down');
    expect(t('lane.ways-for', { part: 'Drums' })).toBe('Ways to make room · Drums');
    expect(t('lane.notes.part', { n: 3, part: 'Tune' })).toBe('3 Tune notes written');
    // The clean buzz share's words (10 December 2026).
    expect(t('lane.way.cleanBuzzShare')).toBe('Buzz voice, shared cleanly');
    expect(t('lane.way.cleanBuzzShare-help')).toBe('The chords\' note sounds under the bass\'s buzz only where it fits exactly; elsewhere the buzz plays alone.');
    // The counter line's way (help text BX.5): Arrange shows its words, not its id.
    expect(t('lane.way.counterInGaps')).toBe('Counter line in gaps');
    expect(t('lane.way.counterInGaps-help')).toBe('The counter line plays where a voice is free for a note\'s whole length, without hiss or buzz. Off: it is not heard.');
    const table = fs.readFileSync(path.join(ROOT, 'src/ui/strings-lanes-en.js'), 'utf8');
    for (const id of ['order-note.pro', 'order-up', 'order-down', 'mute', 'solo', 'mute.title', 'solo.title', 'give-room', 'ways-for', 'ways-none', 'notes.part']) {
      expect(table.indexOf("'placeholder.lane." + id + "'")).toBe(-1);
    }
  });

  it('M, S, Give its room and the part name have hover rows of their own; the borrowed mixer and arrange ids are gone', () => {
    const e = registry();
    expect(e['lane.mute'].what).toBe('Mute this part while you listen. Exports always play every part.');
    expect(e['lane.solo'].what).toBe('Hear only this part (and any others on solo). Exports always play every part.');
    expect(e['lane.give-room'].what).toBe('While a part is muted, let the other parts use its room. Off: everything else sounds exactly as it will export.');
    expect(e['lane.name'].what).toBe('Choose this part: its ways to make room show on the right, and Write edits it.');
    const view = fs.readFileSync(path.join(ROOT, 'src/ui/lanes.js'), 'utf8');
    expect(view.indexOf("'mixer.' + kind")).toBe(-1);
    expect(view.indexOf("'data-help': 'lane.' + kind")).not.toBe(-1);
    expect(view.indexOf("'data-help': 'lane.give-room'")).not.toBe(-1);
    expect(view.indexOf("'data-help': 'lane.name'")).not.toBe(-1);
  });
});

