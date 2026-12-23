// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-007. The Arpeggio Builder's workings (Pro Chords stage, board desktop-05): chords fill the
// steps, a step lasts a number of frames, the stored ornament and the steps read back the same,
// played notes are captured, and an instrument's notes are found for Attach.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/song.js');
const App = load('src/ui/arp-model.js');
const core = App.core;
const m = App.ui.arpModel;

describe('the chords of the board', () => {
  it('are the eight buttons in order, each the semitones above the root', () => {
    expect(m.CHORDS.map((c) => c.id)).toEqual(['major', 'minor', 'minor7', 'major7', 'sus4', 'power', 'octave', 'diminished']);
    expect(m.chordById('minor7').notes).toEqual([0, 3, 7, 10]);
    expect(m.chordById('major7').notes).toEqual([0, 4, 7, 11]);
    expect(m.chordById('power').notes).toEqual([0, 7, 12]);
    expect(m.chordById('nothing')).toBe(null);
  });
  it('fill one step for each note, in the direction chosen', () => {
    expect(m.fromChord('major', 'up')).toEqual([0, 4, 7]);
    expect(m.fromChord('major', 'down')).toEqual([7, 4, 0]);
    expect(m.fromChord('minor7', 'updown')).toEqual([0, 3, 7, 10, 7, 3]);
    expect(m.fromChord('octave', 'updown')).toEqual([0, 12]);
    const shuffled = m.fromChord('minor7', 'random', () => 0);
    expect(shuffled.slice().sort((a, b) => a - b)).toEqual([0, 3, 7, 10]);
  });
  it('carry on round the notes to fill more steps', () => {
    expect(m.fill([0, 4, 7], 'up', 8)).toEqual([0, 4, 7, 0, 4, 7, 0, 4]);
  });
});

describe('a step and its speed', () => {
  it('the stored ornament holds each step for the speed in frames', () => {
    const o = m.build({ steps: [0, 3, 7], speed: 2, loop: 0 });
    expect(o.steps).toEqual([0, 0, 3, 3, 7, 7]);
    expect(o.loop).toBe(0);
    expect(m.build({ steps: [0, 3, 7], speed: 2, loop: 1 }).loop).toBe(2);
  });
  it('reads back as it was built', () => {
    [1, 2, 3, 4].forEach((speed) => {
      const a = { steps: [0, 4, 7, 12], speed, loop: 2 };
      expect(m.read(m.build(a))).toEqual(a);
    });
  });
  it('reads an ornament from a file as its own steps', () => {
    expect(m.read({ name: '', loop: 0, steps: [0, 4, 7] })).toEqual({ steps: [0, 4, 7], speed: 1, loop: 0 });
    expect(m.read({ name: '', loop: 0, steps: [0, 0, 7, 7] })).toEqual({ steps: [0, 7], speed: 2, loop: 0 });
    // a loop that falls inside a step reads at one frame a step
    expect(m.read({ name: '', loop: 1, steps: [0, 0, 7, 7] })).toEqual({ steps: [0, 0, 7, 7], speed: 1, loop: 1 });
  });
  // The song's own limit (FMT-040: an ornament up to 255 steps; core.SONG_LIMITS), not PT3's 64.
  it('never holds more than the song allows (255 frames), and a built ornament passes the song check', () => {
    expect(core.SONG_LIMITS.ornamentLength).toBe(255);
    expect(m.MAX_FRAMES).toBe(core.SONG_LIMITS.ornamentLength);
    expect(m.mostSteps(1)).toBe(255);
    expect(m.mostSteps(4)).toBe(63);
    const o = m.build({ steps: new Array(100).fill(7), speed: 3, loop: 0 });
    expect(o.steps.length).toBe(255);
    const song = core.createSong();
    song.ornaments.push(Object.assign({ name: 'x' }, m.build({ steps: [0, 3, 7, 10], speed: 2, loop: 0 })));
    expect(core.validateSong(song).ok).toBe(true);
  });
  it('changing the speed keeps the steps and shortens them to the limit', () => {
    const a = m.withSpeed({ steps: new Array(80).fill(0), speed: 1, loop: 70 }, 4);
    expect(a.speed).toBe(4);
    expect(a.steps.length).toBe(63);
    expect(a.loop).toBe(62);
  });
  it('the cycle takes steps x speed frames', () => {
    expect(m.cycleFrames({ steps: [0, 3, 7, 10], speed: 2, loop: 0 })).toBe(8);
    expect(m.msOf(2, 50)).toBe(40);
    expect(m.perSecond(2, 50)).toBe(25);
    expect(m.perSecond(4, 50)).toBe(12.5);
  });
});

describe('the grid', () => {
  it('a cell sets the step; the cell again switches it off, back to the root', () => {
    expect(m.setStep([0, 0, 0], 1, 1, 7)).toEqual([0, 7, 0]);
    expect(m.setStep([0, 7, 0], 1, 1, 7)).toEqual([0, 0, 0]);
  });
  it('a cell beyond the end makes the arpeggio that long, the steps between at the root', () => {
    expect(m.setStep([0, 3], 1, 4, 7)).toEqual([0, 3, 0, 0, 7]);
    expect(m.setStep([0], 4, 63, 7)).toBe(null);
    expect(m.setStep([0], 4, 62, 7).length).toBe(63);
  });
  it('the number of steps cuts, or carries the cycle on', () => {
    expect(m.withCount([0, 4, 7], 1, 2)).toEqual([0, 4]);
    expect(m.withCount([0, 4, 7], 1, 5)).toEqual([0, 4, 7, 0, 4]);
    expect(m.withCount([0, 4, 7], 4, 99).length).toBe(63);
    expect(m.withCount([0, 4, 7], 1, 0).length).toBe(1);
  });
  it('shows the twelve lines and the octave, and any line a step uses beyond them', () => {
    expect(m.rows([0, 4, 7])).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(m.rows([0, 15, -3])[0]).toBe(15);
    expect(m.rows([0, 15, -3]).pop()).toBe(-3);
    expect(m.intervalId(7)).toBe('5th');
    expect(m.intervalId(15)).toBe(null);
    expect(m.signed(7)).toBe('+7');
    expect(m.signed(-3)).toBe('-3');
  });
  it('lists the distinct offsets, lowest first', () => {
    expect(m.notesOf([7, 0, 7, 4])).toEqual([0, 4, 7]);
  });
});

describe('playing to capture', () => {
  it('the first note played is the root and the others are steps from it', () => {
    expect(m.capture([57, 60, 64, 67], 1)).toEqual([0, 3, 7, 10]);
    expect(m.capture([60, 55], 2)).toEqual([0, -5]);
    expect(m.capture([], 1)).toBe(null);
    expect(m.capture(new Array(100).fill(60), 4).length).toBe(63);
  });
});

describe('the song side', () => {
  // The song's own limit (FMT-039: 255 ornaments, the empty one included), not PT3's 16.
  it('the next free ornament number, none when the song holds 255', () => {
    const song = core.createSong();
    expect(m.nextFree(song)).toBe(1);
    while (song.ornaments.length < 16) song.ornaments.push({ name: '', loop: 0, steps: [0] });
    expect(m.nextFree(song)).toBe(16);
    while (song.ornaments.length < 255) song.ornaments.push({ name: '', loop: 0, steps: [0] });
    expect(m.nextFree(song)).toBe(-1);
    expect(m.MAX_ORNAMENTS).toBe(core.SONG_LIMITS.ornaments);
  });
  it('finds every note of an instrument for Attach, and the patterns they are in', () => {
    const song = core.createSong({ rows: 8 });
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    song.patterns[0].channels['1B'][3] = { note: 62, sample: 1 };
    song.patterns[0].channels['1A'][5] = { note: 64, sample: 0 };
    const places = m.notesOfInstrument(song, 0);
    expect(places).toEqual([{ pattern: 0, channel: 0, row: 0 }, { pattern: 0, channel: 0, row: 5 }]);
    expect(m.patternsOf(places)).toEqual([0]);
  });
});

describe('a run of steps: cut, paste, duplicate (EDT-026)', () => {
  const a = () => ({ steps: [0, 4, 7, 12, 7, 4], speed: 2, loop: 3 });
  it('takes a run out, the loop kept on the same step where it can be, and keeps one step', () => {
    const m = App.ui.arpModel;
    expect(m.cutSteps(a(), 1, 2)).toEqual({ a: { steps: [0, 12, 7, 4], speed: 2, loop: 1 }, at: 1 });
    expect(m.cutSteps(a(), 3, 4)).toEqual({ a: { steps: [0, 4, 7, 4], speed: 2, loop: 3 }, at: 3 });
    expect(m.cutSteps(a(), 4, 2).a.steps).toEqual([0, 4, 4]);
    expect(m.cutSteps(a(), 0, 5)).toBe(null);
  });
  it('puts steps in at a place, the loop moved with its step, within the most steps at the speed', () => {
    const m = App.ui.arpModel;
    expect(m.insertSteps(a(), 2, [3, 5])).toEqual({ a: { steps: [0, 4, 3, 5, 7, 12, 7, 4], speed: 2, loop: 5 }, from: 2, to: 3 });
    expect(m.insertSteps(a(), 99, [1])).toEqual({ a: { steps: [0, 4, 7, 12, 7, 4, 1], speed: 2, loop: 3 }, from: 6, to: 6 });
    expect(m.insertSteps(a(), 0, [])).toBe(null);
    const full = new Array(m.mostSteps(2) - 6 + 1).fill(1);
    expect(m.insertSteps(a(), 0, full)).toBe(null);
    expect(m.insertSteps(a(), 0, [200]).a.steps[0]).toBe(96);
  });
  it('duplicates a run straight after itself', () => {
    const m = App.ui.arpModel;
    expect(m.duplicateSteps(a(), 1, 2)).toEqual({ a: { steps: [0, 4, 7, 4, 7, 12, 7, 4], speed: 2, loop: 5 }, from: 3, to: 4 });
  });
});
