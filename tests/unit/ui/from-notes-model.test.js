// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-029, BGN-005. Make a sound from these (boards desktop-73, desktop-74;
// help text BW.1): the chosen notes become one sound that loops, its level and
// pitch a frame, joined to the song as an instrument (with an arpeggio for
// Follows the note), heard as it will play.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/from-notes-model.js');
load('src/ui/strings-sound-tools-en.js');
const core = App.core;
const model = App.ui.fromNotesModel;

const flat = { kind: 'sound', levels: [15], loop: 0, fade: 0, noise: null };
const note = (n, row, length, extra) => Object.assign({ note: n, row: row, length: length, envelope: flat }, extra || {});

describe('The lines of the chosen notes', () => {
  it('give a level and a pitch for every frame, from the first note to the end of the last', () => {
    const l = model.lines([note(60, 4, 2), note(64, 6, 2)], { framesPerRow: 3 });
    expect(l.ok).toBe(true);
    expect(l.frames).toBe(12);
    expect(l.loud).toEqual([15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15]);
    expect(l.pitch).toEqual([0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 4, 4]);
    expect(l.first).toBe(60);
    expect(l.fromRow).toBe(4);
    expect(l.toRow).toBe(8);
  });
  it('are silent between notes and keep the pitch of the note before', () => {
    const l = model.lines([note(60, 0, 1), note(67, 3, 1)], { framesPerRow: 2 });
    expect(l.loud).toEqual([15, 15, 0, 0, 0, 0, 15, 15]);
    expect(l.pitch).toEqual([0, 0, 0, 0, 0, 0, 7, 7]);
  });
  it('scale each note by its own loudness and follow the movement of its sound', () => {
    const fall = { kind: 'sound', levels: [15, 10, 5], loop: -1, fade: 0, noise: null };
    const l = model.lines([note(60, 0, 2, { level: 8, envelope: fall })], { framesPerRow: 2 });
    expect(l.loud).toEqual([8, 5, 3, 3]);
  });
  it('read an instrument as the song plays it: its loop repeats, its end holds nothing after the note', () => {
    const sample = { loop: 1, frames: [{ volume: 15 }, { volume: 8 }, { volume: 4 }] };
    const env = model.envelopeOfSample(sample);
    const l = model.lines([{ note: 60, row: 0, length: 5, envelope: env }], { framesPerRow: 1 });
    expect(l.loud).toEqual([15, 8, 4, 8, 4]);
  });
  it('carry a sound\'s hiss frame by frame', () => {
    const hiss = { kind: 'sound', levels: [15], loop: 0, fade: 0, noise: { period: 9, frames: [0, 2] } };
    const l = model.lines([note(60, 0, 3, { envelope: hiss })], { framesPerRow: 1 });
    expect(l.noise).toEqual([9, null, 9]);
  });
  it('say why there is nothing to make: no notes, or too many frames', () => {
    expect(model.lines([], {}).error).toBe('none');
    const long = model.lines([note(60, 0, 100)], { framesPerRow: 6 });
    expect(long.ok).toBe(false);
    expect(long.error).toBe('long');
    expect(model.lines([note(60, 0, 42)], { framesPerRow: 6 }).ok).toBe(true);
    expect(model.MOST_FRAMES).toBe(256);
  });
});

describe('A sound built from notes', () => {
  const notes = [note(60, 0, 2), note(64, 2, 2)];
  it('Follows the note: its pitch steps are an arpeggio of the same length and the instrument has none', () => {
    const b = model.build(notes, { framesPerRow: 3, mode: 'follows', name: 'Tune run' });
    expect(b.ok).toBe(true);
    expect(b.sample.frames.length).toBe(12);
    expect(b.sample.loop).toBe(0);
    expect(b.sample.frames.every((f) => f.pitch === 0)).toBe(true);
    expect(b.ornament.steps.length).toBe(12);
    expect(b.ornament.steps.slice(5, 7)).toEqual([0, 4]);
    expect(b.ornament.loop).toBe(0);
    expect(b.sample.name).toBe('Tune run');
  });
  it('Same on every note: the periods are kept in the instrument and there is no arpeggio', () => {
    const b = model.build(notes, { framesPerRow: 3, mode: 'same' });
    expect(b.ornament).toBe(null);
    const base = core.periodForFrequency(core.noteToFrequency(60), core.CLOCKS.ZX128);
    const up = core.periodForFrequency(core.noteToFrequency(64), core.CLOCKS.ZX128);
    expect(b.sample.frames[0].pitch).toBe(0);
    expect(b.sample.frames[11].pitch).toBe(up - base);
  });
  it('Follows the note with no pitch movement needs no arpeggio', () => {
    const b = model.build([note(60, 0, 4)], { framesPerRow: 2, mode: 'follows' });
    expect(b.ornament).toBe(null);
  });
  it('is a valid song once joined: the instrument and the arpeggio are the last of their lists', () => {
    const song = core.createSong({ rows: 64 });
    const b = model.build(notes, { framesPerRow: 3, mode: 'follows', name: 'Tune run' });
    const r = model.addTo(song, b);
    expect(r).toEqual({ ok: true, sample: 1, ornament: 1 });
    expect(song.samples.length).toBe(2);
    expect(song.samples[1].name).toBe('Tune run');
    expect(core.validateSong(song).errors).toEqual([]);
    const same = model.addTo(song, model.build(notes, { framesPerRow: 3, mode: 'same' }));
    expect(same).toEqual({ ok: true, sample: 2, ornament: 0 });
    expect(core.validateSong(song).errors).toEqual([]);
  });
  // As many as the song holds of its own (FMT-039, FMT-040: 255 instruments, 255 ornaments; core.SONG_LIMITS), not PT3's.
  it('is refused, saying which list is full, when the song holds as many as it can', () => {
    const song = core.createSong({ rows: 64 });
    const b = model.build(notes, { framesPerRow: 3, mode: 'follows' });
    while (song.samples.length < core.PT3_LIMITS.samples + 1) song.samples.push(JSON.parse(JSON.stringify(song.samples[0])));
    expect(model.room(song, b)).toBe('');
    while (song.samples.length < core.SONG_LIMITS.samples) song.samples.push(JSON.parse(JSON.stringify(song.samples[0])));
    expect(model.room(song, b)).toBe('full-samples');
    expect(model.addTo(song, b).error).toBe('full-samples');
    const song2 = core.createSong({ rows: 64 });
    while (song2.ornaments.length < core.PT3_LIMITS.ornaments + 1) song2.ornaments.push({ name: '', loop: 0, steps: [0] });
    expect(model.room(song2, b)).toBe('');
    while (song2.ornaments.length < core.SONG_LIMITS.ornaments) song2.ornaments.push({ name: '', loop: 0, steps: [0] });
    expect(model.room(song2, b)).toBe('full-ornaments');
    expect(model.room(song2, model.build(notes, { framesPerRow: 3, mode: 'same' }))).toBe('');
  });
  it('does not change the song it is only heard in, and plays the notes it was made from', () => {
    const song = core.createSong({ rows: 64 });
    const b = model.build(notes, { framesPerRow: 3, mode: 'follows' });
    const before = JSON.stringify(song);
    const chips = model.heard(song, b, { times: 2 });
    expect(JSON.stringify(song)).toBe(before);
    expect(chips[0].length).toBe(24);
    const period = (n) => core.periodForFrequency(core.noteToFrequency(n), core.CLOCKS.ZX128);
    const tone = (f) => f[0] | (f[1] << 8);
    expect(tone(chips[0][0])).toBe(period(60));
    expect(tone(chips[0][8])).toBe(period(64));
    expect(tone(chips[0][12])).toBe(period(60));
  });
});

describe('The name it starts with', () => {
  it('is the part\'s name and "run"', () => {
    expect(model.startName('Tune')).toBe('Tune run');
  });
});
