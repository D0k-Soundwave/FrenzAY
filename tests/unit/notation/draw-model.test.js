// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, NOT-004, NOT-005; roadmap M4.9 (the drawing). Spec:
// docs/15-notation-and-tab.md sections 1 and 3. What the drawing takes from
// the score model, apart from the page: length codes, the lines notes sit
// on, the measures on each line of the score, steps through the song order
// and back, and the note under a step.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/notation/draw-model.js');
const N = App.notation;
const core = App.core;

describe('length codes and lines for the drawing (NOT-004)', () => {
  it('each value, dotted or not, note or rest', () => {
    expect(['whole', 'half', 'quarter', 'eighth', '16th', '32nd'].map((value) => N.vexDuration({ kind: 'note', value, dots: 0 }))).toEqual(['w', 'h', 'q', '8', '16', '32']);
    expect(N.vexDuration({ kind: 'note', value: 'half', dots: 1 })).toBe('hd');
    expect(N.vexDuration({ kind: 'rest', value: 'eighth', dots: 1 })).toBe('8dr');
  });

  it('notes on their step and octave (the sign is drawn apart); drums with their heads; rests on the middle line', () => {
    const chord = { kind: 'note', notes: [{ step: 'C', alter: 1, octave: 4 }, { step: 'E', alter: 0, octave: 4 }] };
    expect(N.vexKeys(chord, 'treble')).toEqual(['c/4', 'e/4']);
    const drums = { kind: 'note', notes: [{ drum: 'kick', step: 'F', octave: 4, head: null }, { drum: 'hat', step: 'G', octave: 5, head: 'x' }, { drum: 'openHat', step: 'G', octave: 5, head: 'circle-x' }] };
    expect(N.vexKeys(drums, 'percussion')).toEqual(['f/4', 'g/5/X2', 'g/5/X3']);
    expect(N.vexKeys({ kind: 'rest' }, 'treble')).toEqual(['b/4']);
    expect(N.vexKeys({ kind: 'rest' }, 'bass')).toEqual(['d/3']);
  });
});

describe('lines of the score (NOT-005)', () => {
  it('as many measures to a line as fit, the first line less its clef and signatures, never none', () => {
    expect(N.systemsFor(5, 760, { minWidth: 360 })).toEqual([[0, 1], [2, 3], [4]]);
    expect(N.systemsFor(4, 760, { minWidth: 240, firstExtra: 100 })).toEqual([[0, 1], [2, 3]]);
    expect(N.systemsFor(3, 300, { minWidth: 360 })).toEqual([[0], [1], [2]]);
  });
});

describe('steps through the song order, the shared place of a note (NOT-002)', () => {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: 64, speed: 6 });
  song.patterns.push(Object.assign(JSON.parse(JSON.stringify(song.patterns[0])), { rows: 32 }));
  song.patterns[1].channels = App.core.songChips.cellsFrom(App.core.positionCells(song.patterns[1]).map((c) => c.slice(0, 32)));
  song.positions = [0, 1, 0];

  it('a place in the song order is a step from the start, and back', () => {
    expect(N.rowOfSong(song, 0, 5)).toBe(5);
    expect(N.rowOfSong(song, 1, 5)).toBe(69);
    expect(N.rowOfSong(song, 2, 0)).toBe(96);
    expect(N.placeOfRow(song, 69)).toEqual({ position: 1, row: 5 });
    expect(N.placeOfRow(song, 96)).toEqual({ position: 2, row: 0 });
    expect(N.placeOfRow(song, 160)).toBe(null);
    for (let s = 0; s < 160; s += 7) { const p = N.placeOfRow(song, s); expect(N.rowOfSong(song, p.position, p.row)).toBe(s); }
  });

  it('a channel staff stands for its channel; a part staff for none; each takes its colour', () => {
    expect(['A', 'B', 'C', 'D', 'tune', 'drums'].map(N.staffChannel)).toEqual([0, 1, 2, 3, null, null]);
    expect(['tune', 'chords', 'bass', 'drums', 'A', 'B', 'C', 'D'].map(N.staffPart)).toEqual([1, 4, 2, 3, 1, 2, 3, 5]);
  });

  it('the note under a step: the one sounding there, first voice first; none on a rest', () => {
    load('src/notation/score.js');
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16, speed: 6 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns[0].channels['1A'][4] = { note: 64, sample: 0 };
    s.patterns[0].channels['1A'][8] = { note: 'off' };
    const sc = N.buildScore(s);
    const st = sc.staves.find((x) => x.id === 'A');
    expect(N.eventAt(st, 0, 2).event.notes[0].midi).toBe(60);
    expect(N.eventAt(st, 0, 4).event.notes[0].midi).toBe(64);
    expect(N.eventAt(st, 0, 7).index).toBe(1);
    expect(N.eventAt(st, 0, 9)).toBe(null);
    expect(N.eventAt(st, 3, 0)).toBe(null);
  });
});

describe('what the score is labelled with (NOT-005)', () => {
  it('a channel\'s staff is named by the sound it plays most; a channel with no sound by none', () => {
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16, speed: 6 });
    s.samples[1] = Object.assign({}, s.samples[0], { name: 'Lead square' });
    s.samples[2] = Object.assign({}, s.samples[0], { name: 'Buzz bass' });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 1 };
    s.patterns[0].channels['1A'][4] = { note: 62, sample: 2 };
    s.patterns[0].channels['1A'][8] = { note: 64, sample: 1 };
    s.patterns[0].channels['1A'][9] = { volume: 4 };
    s.patterns[0].channels['1B'][0] = { note: 40 };
    expect(N.channelSound(s, 0)).toBe(1);
    expect(N.channelSound(s, 1)).toBe(null);
    expect(N.channelSound(s, 2)).toBe(null);
  });

  it('a measure\'s number with the block it starts in, as the song order names it', () => {
    const s = core.createSong({ target: { machine: 'ZX128' }, rows: 32, speed: 6 });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1, 1];
    expect(N.measureBlock(s, 16, 0)).toBe(0);
    expect(N.measureBlock(s, 16, 1)).toBe(0);
    expect(N.measureBlock(s, 16, 2)).toBe(1);
    expect(N.measureBlock(s, 16, 5)).toBe(1);
    expect(N.measureBlock(s, 16, 6)).toBe(null);
  });
});
