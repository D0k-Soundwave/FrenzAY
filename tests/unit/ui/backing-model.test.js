// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-027, EDT-028, BGN-007, VCH-010, NFR-007. The backing chords in
// Simple view (boards desktop-147, 148, 159, 160): the kinds of chord the
// engine can play and how each is voiced, the full chord selector's data
// (mood chords first, every root, every kind with its plain words), the
// chord row's times in seconds, and putting the chords on another channel
// (the part there swaps to the channel the chords left; nothing lost, no note
// changed, one undo step).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/channel-model.js');
const App = load('src/ui/backing-model.js');
load('src/allocator/planner.js');
const core = App.core;
const ui = App.ui;
const backing = ui.backingModel;
const chords = ui.chordModel;

const Am = { fifths: 0, mode: 'minor' };
const C = { fifths: 0, mode: 'major' };

function songWith(key) {
  const s = core.createSong({ rows: 32 });
  s.speed = 6;
  s.key = key || Am;
  s.patterns[0].chords = [{ bar: 0, root: 9, quality: 'minor' }, { bar: 1, root: 5, quality: 'major' }];
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 4, note: 69 }, { row: 8, length: 4, note: 72 }],
    chords: [57, 60, 64].map((n) => ({ row: 0, length: 8, note: n })),
    bass: [{ row: 0, length: 8, note: 33 }, { row: 16, length: 8, note: 29 }]
  };
  return s;
}
const clone = (v) => JSON.parse(JSON.stringify(v));

describe('every chord kind the engine can play (EDT-028)', () => {
  it('there are fifteen, the five before them first and unchanged', () => {
    expect(core.CHORD_QUALITIES).toEqual(['major', 'minor', 'seventh', 'majorSeventh', 'minorSeventh']);
    expect(core.CHORD_KINDS.length).toBe(15);
    expect(core.CHORD_KINDS.slice(0, 5)).toEqual(core.CHORD_QUALITIES);
    expect(Object.isFrozen(core.CHORD_KINDS)).toBe(true);
    expect(backing.KINDS.slice().sort()).toEqual(core.CHORD_KINDS.slice().sort());
  });
  it('each has two to four notes, rising from its root, so one channel can turn through them', () => {
    core.CHORD_KINDS.forEach((q) => {
      const shape = core.chordShape(q);
      expect(shape.length >= 2 && shape.length <= 4, q).toBe(true);
      expect(shape[0], q).toBe(0);
      expect(shape.slice().sort((a, b) => a - b), q).toEqual(shape);
    });
  });
  it('the shapes are the usual ones', () => {
    const shapes = {};
    core.CHORD_KINDS.forEach((q) => { shapes[q] = core.chordShape(q); });
    expect(shapes.suspendedSecond).toEqual([0, 2, 7]);
    expect(shapes.suspendedFourth).toEqual([0, 5, 7]);
    expect(shapes.diminished).toEqual([0, 3, 6]);
    expect(shapes.augmented).toEqual([0, 4, 8]);
    expect(shapes.sixth).toEqual([0, 4, 7, 9]);
    expect(shapes.minorSixth).toEqual([0, 3, 7, 9]);
    expect(shapes.ninth).toEqual([0, 4, 10, 14]);
    expect(shapes.addNinth).toEqual([0, 4, 7, 14]);
    expect(shapes.power).toEqual([0, 7]);
    expect(shapes.minorNinth).toEqual([0, 3, 10, 14]);
  });
  it('a song may hold any of them, and is written in layout 6 or later', () => {
    core.CHORD_KINDS.forEach((q) => {
      const s = songWith(C);
      s.patterns[0].chords = [{ bar: 0, root: 0, quality: q }];
      expect(core.validateSong(s).errors, q).toEqual([]);
    });
    const s = songWith(C);
    s.patterns[0].chords = [{ bar: 0, root: 0, quality: 'wobbly' }];
    expect(core.validateSong(s).errors.length).toBeGreaterThan(0);
  });
  it('their names end as chords are named', () => {
    const ends = {};
    core.CHORD_KINDS.forEach((q) => { ends[q] = chords.nameOf({ root: 0, quality: q }, C); });
    expect(ends).toEqual({
      major: 'C', minor: 'Cm', seventh: 'C7', majorSeventh: 'Cmaj7', minorSeventh: 'Cm7', suspendedSecond: 'Csus2',
      suspendedFourth: 'Csus4', diminished: 'Cdim', augmented: 'Caug', sixth: 'C6', minorSixth: 'Cm6', ninth: 'C9',
      addNinth: 'Cadd9', power: 'C5', minorNinth: 'Cm9'
    });
  });
  it('each can be heard: its notes are in the roll\'s range on every root', () => {
    core.CHORD_KINDS.forEach((q) => {
      for (let r = 0; r < 12; r++) {
        const notes = chords.notesOf({ root: r, quality: q });
        expect(notes.length, q).toBe(core.chordShape(q).length);
        notes.forEach((n) => expect(n >= 21 && n <= 119, q + r).toBe(true));
      }
    });
  });
});

describe('the full chord selector\'s data (board desktop-159)', () => {
  it('lists the mood chords first, with their feel words: Am home, C bright, Dm sad, E pull, F lift, G tension', () => {
    const sel = backing.selector(songWith(Am), { root: 5, quality: 'major' });
    expect(sel.mood.map((c) => c.name + ' ' + c.feel).sort()).toEqual(['Am home', 'C bright', 'Dm sad', 'E pull', 'F lift', 'G tension']);
  });
  it('lists the twelve roots from C, and marks those in the key', () => {
    const sel = backing.selector(songWith(Am), { root: 5, quality: 'major' });
    expect(sel.roots.map((r) => r.name)).toEqual(['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']);
    expect(sel.roots.filter((r) => r.inKey).map((r) => r.name)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  });
  it('lists every kind on the chosen root in the board\'s order, each with words and its notes', () => {
    const sel = backing.selector(songWith(Am), { root: 5, quality: 'major' });
    expect(sel.kinds.map((k) => k.name)).toEqual(['F', 'Fm', 'F7', 'Fmaj7', 'Fm7', 'Fsus2', 'Fsus4', 'Fdim', 'Faug', 'F6', 'Fm6', 'F9', 'Fadd9', 'F5', 'Fm9']);
    sel.kinds.forEach((k) => { expect(k.words.length > 4, k.name).toBe(true); expect(k.words.indexOf('backing.')).toBe(-1); });
    expect(sel.kinds[0].words).toBe('Major, bright, open');
    expect(sel.kinds[0].notes).toEqual(['F', 'A', 'C']);
    expect(sel.kinds[0].fits).toBe(true);
    expect(sel.kinds[1].fits).toBe(false);
  });
  it('lists the mood chords home first, then by how well they fit: Am, Dm, F, G, C, E in A minor', () => {
    const sel = backing.selector(songWith(Am), { root: 5, quality: 'major' });
    expect(sel.mood.map((c) => c.name)).toEqual(['Am', 'Dm', 'F', 'G', 'C', 'E']);
    const major = backing.selector(songWith({ fifths: 0, mode: 'major' }), { root: 0, quality: 'major' });
    expect(major.mood[0].name).toBe('C');
    expect(major.mood.map((c) => c.name).sort()).toEqual(['Am', 'C', 'Dm', 'Em', 'F', 'G']);
  });
  it('dots every kind whose notes all sit in the song\'s key', () => {
    const sel = backing.selector(songWith(Am), { root: 5, quality: 'major' });
    expect(sel.kinds.filter((k) => k.fits).map((k) => k.name)).toEqual(['F', 'Fmaj7', 'Fsus2', 'F6', 'Fadd9', 'F5']);
    const onA = backing.kindsOn(songWith(Am), 9);
    expect(onA.filter((k) => k.fits).map((k) => k.name)).toEqual(['Am', 'Am7', 'Asus2', 'Asus4', 'A5', 'Am9']);
  });
  it('every kind has plain words, and none says bar', () => {
    core.CHORD_KINDS.forEach((q) => {
      expect(ui.hasString('backing.kind.' + q), q).toBe(true);
      expect(/bar/i.test(backing.kindWords(q)), q).toBe(false);
    });
  });
  it('the line under the selector names the chord\'s notes', () => {
    expect(backing.notesLine(songWith(Am), { root: 5, quality: 'major' })).toBe('F notes F, A, C');
  });
  it('the Simple words never use the word bar', () => {
    const s = songWith(Am);
    expect(/\bbars?\b/i.test(backing.moodText(s))).toBe(false);
    expect(backing.moodText(s)).toBe('Sad, A minor');
  });
});

describe('the row in seconds (board desktop-148)', () => {
  it('a chord\'s slot runs from its start to its end in seconds', () => {
    const s = songWith(Am);
    const a = backing.slotTimes(s, 0, 0, 0);
    const b = backing.slotTimes(s, 0, 1, 0);
    expect(a.from).toBe(0);
    expect(Math.abs(a.to - b.from) < 1e-9).toBe(true);
    expect(a.text).toMatch(/^0:00\.0 to 0:0\d\.\d - \d\.\d s$/);
    expect(a.length).toBeGreaterThan(0);
  });
  it('a split slot\'s halves meet in the middle', () => {
    const s = songWith(Am);
    chords.split(s.patterns[0], 0);
    const first = backing.slotTimes(s, 0, 0, 0);
    const second = backing.slotTimes(s, 0, 0, 1);
    expect(Math.abs(first.to - second.from) < 1e-9).toBe(true);
    expect(second.to).toBeGreaterThan(first.to);
  });
  it('seconds are written minutes:seconds.tenths', () => {
    expect(backing.secondsText(0)).toBe('0:00.0');
    expect(backing.secondsText(1.94)).toBe('0:01.9');
    expect(backing.secondsText(61.26)).toBe('1:01.3');
  });
});

describe('the chords on any channel (EDT-028, board desktop-160)', () => {
  it('the song as planned has the Tune on A, the Chords on B and the Bass on C', () => {
    const s = songWith(Am);
    expect(backing.partsOn(s, 0).map((l) => l.join('+'))).toEqual(['tune', 'chords', 'bass']);
  });
  it('lists A, B and C, each saying what would move', () => {
    const s = songWith(Am);
    const c = backing.channelChoices(s, 0);
    expect(c.map((x) => x.here)).toEqual([false, true, false]);
    expect(c[0].words).toBe('Tune is here. It would move to B, Right.');
    expect(c[1].words).toBe('chords are here now. Nothing else is here.');
    expect(c[2].words).toBe('Bass is here. It would move to B, Right.');
  });
  it('choosing A swaps the channels: the Chords to A, the Tune to B, the Bass stays', () => {
    const s = songWith(Am);
    const r = backing.moveChords(s, 0, 0);
    expect(r.from).toBe(1);
    expect(r.to).toBe(0);
    expect(r.moved).toEqual([{ part: 'tune', from: 0, to: 1 }]);
    expect(s.planner.channels).toEqual(['1B', '1A', '1C']);
    expect(backing.partsOn(s, 0).map((l) => l.join('+'))).toEqual(['chords', 'tune', 'bass']);
    expect(backing.reportText(s, r)).toBe('Chords now play on A, Left. Tune moved to B, Right to make room. Nothing was lost, and no note changed.');
  });
  it('changes no note, chord or sound: only the song\'s channel order', () => {
    const s = songWith(Am);
    const before = clone(s);
    backing.moveChords(s, 0, 2);
    const after = clone(s);
    delete after.planner;
    expect(after).toEqual(before);
  });
  it('plays every note it played, on the swapped channels (registers and lanes)', () => {
    const s = songWith(Am);
    const was = core.blockPlan(s, 0, s.speed);
    const one = App.allocator.plan(was);
    backing.moveChords(s, 0, 0);
    const input = core.blockPlan(s, 0, s.speed);
    expect(input.channels).toEqual([1, 0, 2]);
    const two = App.allocator.plan(input);
    expect(two.frames.length).toBe(one.frames.length);
    for (let f = 0; f < one.frames.length; f++) {
      const a = one.frames[f], b = two.frames[f];
      expect([b[0], b[1], b[2], b[3], b[4], b[5]]).toEqual([a[2], a[3], a[0], a[1], a[4], a[5]]);
      expect([b[8], b[9], b[10]]).toEqual([a[9], a[8], a[10]]);
      const tone = (r, c) => (r[7] >> c) & 1;
      expect([tone(b, 0), tone(b, 1), tone(b, 2)]).toEqual([tone(a, 1), tone(a, 0), tone(a, 2)]);
      expect(b[6]).toBe(a[6]);
      expect([b[11], b[12], b[13]]).toEqual([a[11], a[12], a[13]]);
      expect(two.lanes[f]).toEqual([one.lanes[f][1], one.lanes[f][0], one.lanes[f][2]]);
    }
  });
  it('moving back puts the song as it was, with no channel order left in it', () => {
    const s = songWith(Am);
    const before = clone(s);
    backing.moveChords(s, 0, 0);
    backing.moveChords(s, 0, 1);
    expect(s).toEqual(before);
  });
  it('choosing the channel the chords are on does nothing', () => {
    const s = songWith(Am);
    const before = clone(s);
    expect(backing.moveChords(s, 0, 1)).toBe(null);
    expect(s).toEqual(before);
  });
  it('a song with no choice plans exactly as it did (no channels in its input)', () => {
    const s = songWith(Am);
    expect(core.blockPlan(s, 0, s.speed).channels).toBe(undefined);
  });
  it('a song with a channel order is saved by address and opens with it; one without has none (FMT-030)', () => {
    const s = songWith(Am);
    expect(JSON.parse(core.writeProject(s).text).song.planner).toBe(undefined);
    backing.moveChords(s, 0, 0);
    expect(core.validateSong(s).errors).toEqual([]);
    const file = JSON.parse(core.writeProject(s).text);
    expect(file.version).toBe(core.PROJECT_VERSION);
    file.song.planner.channels.forEach((a) => expect(core.songChips.isAddress(a)).toBe(true));
    expect(core.readProject(JSON.stringify(file)).song.planner.channels).toEqual(s.planner.channels);
  });
  it('a channel order that is not the three channels is refused', () => {
    const s = songWith(Am);
    s.planner = { channels: ['1A', '1A', '1C'] };
    expect(core.validateSong(s).errors.length).toBeGreaterThan(0);
    expect(() => App.allocator.plan({ machine: 'spectrum128', length: 4, parts: {}, channels: [0, 1] })).toThrow();
  });
});
