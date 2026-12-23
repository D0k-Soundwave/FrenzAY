// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-001, SND-002, SND-003. The Pro Sound stage's workings: bars,
// lines, loop, length, base volume, envelope shape, the simple settings, where
// an instrument is used, the Test note, and that every instrument made here is
// one the song model accepts.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/ui/frame.js');
load('src/ui/instrument-model.js');
load('src/presets/instrument-chips.js');
const m = App.ui.instrumentModel;
const chips = App.presets.instrumentChips;
const core = App.core;

function plain(n) {
  return { name: 'x', loop: 0, frames: Array.from({ length: n }, () => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 })) };
}

describe('the lanes', () => {
  it('a bar sets the value and keeps it inside the lane', () => {
    const s = plain(4);
    expect(m.setBar(s, 'volume', 1, 7)).toBe(true);
    expect(s.frames[1].volume).toBe(7);
    m.setBar(s, 'volume', 2, 99);
    expect(s.frames[2].volume).toBe(15);
    m.setBar(s, 'noise', 0, -40);
    expect(s.frames[0].noiseOffset).toBe(-16);
    expect(m.setBar(s, 'volume', 1, 7)).toBe(false);
  });
  it('the mix lane switches one row of one bar', () => {
    const s = plain(3);
    m.setBar(s, 'mix', 1, { row: 'noise', on: true });
    m.setBar(s, 'mix', 1, { row: 'tone', on: false });
    expect(s.frames[1].noise).toBe(true);
    expect(s.frames[1].tone).toBe(false);
    expect(s.frames[0].noise).toBe(false);
  });
  it('a line runs straight between two bars, in either direction', () => {
    const s = plain(5);
    m.setLine(s, 'volume', 4, 0, 0, 12);
    expect(s.frames.map((f) => f.volume)).toEqual([12, 9, 6, 3, 0]);
  });
  it('a speed of 3 draws three frames a bar', () => {
    const s = plain(7);
    m.setStep(s, 3);
    expect(m.barCount(s)).toBe(3);
    m.setBar(s, 'volume', 1, 4);
    expect(s.frames.map((f) => f.volume)).toEqual([15, 15, 15, 4, 4, 4, 15]);
    expect(m.valueAt(s, 'volume', 1)).toBe(4);
  });
});

describe('settings', () => {
  it('the loop stays inside the frames, and a shorter length pulls it in', () => {
    const s = plain(10);
    m.setLoop(s, 8);
    expect(m.setLoop(s, 99)).toBe(true);
    expect(s.loop).toBe(9);
    m.setLength(s, 4);
    expect(s.frames.length).toBe(4);
    expect(s.loop).toBe(3);
  });
  // The song's own limit, the length the user sets up to 256 steps (FMT-040; core.SONG_LIMITS), not PT3's 64.
  it('a longer length repeats the last frame and stops at the song\'s limit, 256 steps', () => {
    const s = plain(2);
    s.frames[1].volume = 5;
    m.setLength(s, 4);
    expect(s.frames.map((f) => f.volume)).toEqual([15, 5, 5, 5]);
    m.setLength(s, 65);
    expect(s.frames.length).toBe(65);
    m.setLength(s, 256);
    expect(s.frames.length).toBe(256);
    m.setLength(s, 1000);
    expect(core.SONG_LIMITS.sampleLength).toBe(256);
    expect(m.maxFrames()).toBe(core.SONG_LIMITS.sampleLength);
    expect(s.frames.length).toBe(core.SONG_LIMITS.sampleLength);
  });
  it('base volume is the loudest line, and setting it scales the shape', () => {
    const s = plain(3);
    s.frames[1].volume = 8; s.frames[2].volume = 0;
    expect(m.baseVolume(s)).toBe(15);
    m.setBaseVolume(s, 10);
    expect(s.frames.map((f) => f.volume)).toEqual([10, 5, 0]);
  });
  it('the envelope shape is one of the eight and follows the note unless switched off', () => {
    const s = plain(1);
    expect(m.envShape(s)).toBe(8);
    expect(m.setEnvShape(s, 3)).toBe(false);
    expect(m.setEnvShape(s, 14)).toBe(true);
    expect(m.envShape(s)).toBe(14);
    expect(m.followsNote(s)).toBe(true);
    m.setFollowsNote(s, false);
    expect(m.followsNote(s)).toBe(false);
  });
  it("the shape and Follows note are the instrument's own envelope, which the song model accepts", () => {
    const s = plain(1);
    expect(s.envelope).toBe(undefined);
    m.setEnvShape(s, 12);
    expect(s.envelope).toEqual({ shape: 12, followsNote: true });
    m.setFollowsNote(s, false);
    expect(s.envelope).toEqual({ shape: 12, followsNote: false });
    expect(s.meta === undefined || (s.meta.envShape === undefined && s.meta.followsNote === undefined)).toBe(true);
    const t = plain(1);
    m.setFollowsNote(t, false);
    expect(t.envelope).toEqual({ shape: 8, followsNote: false });
    const song = core.createSong({});
    song.samples = [s, t];
    expect(core.validateSong(heldSong(song)).ok).toBe(true);
  });
  it("the buzz pitch is the instrument's own envelope period, 256 until set, kept by the other settings", () => {
    const s = plain(1);
    expect(m.envPeriod(s)).toBe(256);
    expect(m.setEnvPeriod(s, 256)).toBe(false);
    m.setFollowsNote(s, false);
    expect(m.setEnvPeriod(s, 600)).toBe(true);
    expect(s.envelope).toEqual({ shape: 8, followsNote: false, period: 600 });
    expect(m.envPeriod(s)).toBe(600);
    expect(m.setEnvPeriod(s, 600)).toBe(false);
    for (const bad of [-1, 65536, 1.5, NaN]) expect(m.setEnvPeriod(s, bad), String(bad)).toBe(false);
    m.setEnvShape(s, 12);
    expect(s.envelope).toEqual({ shape: 12, followsNote: false, period: 600 });
    m.setFollowsNote(s, true);
    m.setFollowsNote(s, false);
    expect(s.envelope).toEqual({ shape: 12, followsNote: false, period: 600 });
    // 256 is not written: it is what an instrument without a period plays.
    expect(m.setEnvPeriod(s, 256)).toBe(true);
    expect(s.envelope).toEqual({ shape: 12, followsNote: false });
    const song = core.createSong({});
    m.setEnvPeriod(s, 4000);
    song.samples = [s];
    expect(core.validateSong(heldSong(song)).ok).toBe(true);
    s.frames[0].env = true;
    expect(m.testCell(song, s, 0, 48).envelope).toEqual({ shape: 12, period: 4000 });
  });
  it("clicking the chosen shape again removes the instrument's envelope", () => {
    const s = plain(2);
    s.frames[0].env = true;
    expect(m.chosenShape(s)).toBe(null);
    expect(m.setEnvShape(s, 8)).toBe(true);
    expect(m.chosenShape(s)).toBe(8);
    m.setFollowsNote(s, false);
    m.setEnvPeriod(s, 900);
    const before = JSON.parse(JSON.stringify(s));
    expect(m.setEnvShape(s, 8)).toBe(true);
    expect(s.envelope).toBe(undefined);
    expect(m.chosenShape(s)).toBe(null);
    // Its lines stay on the envelope, so it is not given one back.
    expect(m.keepEnvelope(s, before)).toBe(false);
    expect(s.envelope).toBe(undefined);
    // The song's notes of it no longer start the envelope, and nor does the Test note.
    const song = core.createSong({});
    song.samples = [s];
    expect(core.instrumentEnvelopeOf(song, 0, 48)).toBe(null);
    expect(m.testCell(song, s, 0, 48).envelope).toBe(undefined);
    // A shape picked again starts afresh: following the note, period 256.
    m.setEnvShape(s, 10);
    expect(s.envelope).toEqual({ shape: 10, followsNote: true });
  });
  it('the first line put on the envelope gives the instrument the envelope shown (shape 8, following the note)', () => {
    const s = plain(2);
    const before = JSON.parse(JSON.stringify(s));
    m.setBar(s, 'mix', 0, { row: 'env', on: true });
    expect(m.keepEnvelope(s, before)).toBe(true);
    expect(s.envelope).toEqual({ shape: 8, followsNote: true });
    // Not when lines were on it already (an instrument from a PT3 file,
    // whose envelope its cells give), nor when it has one.
    const pt3 = plain(2); pt3.frames[1].env = true;
    const was = JSON.parse(JSON.stringify(pt3));
    m.setField(pt3, 0, 'env', true);
    expect(m.keepEnvelope(pt3, was)).toBe(false);
    expect(pt3.envelope).toBe(undefined);
    const own = plain(2); own.envelope = { shape: 14, followsNote: false };
    const ownWas = JSON.parse(JSON.stringify(own));
    m.setField(own, 0, 'env', true);
    expect(m.keepEnvelope(own, ownWas)).toBe(false);
    expect(own.envelope).toEqual({ shape: 14, followsNote: false });
  });
  it('Advanced edits a field of a line', () => {
    const s = plain(2);
    expect(m.setField(s, 1, 'env', true)).toBe(true);
    expect(m.setField(s, 1, 'pitch', 5000)).toBe(true);
    expect(m.setField(s, 1, 'volumeSlide', 9)).toBe(true);
    expect(s.frames[1].volumeSlide).toBe(1);
    expect(m.setField(s, 5, 'volume', 3)).toBe(false);
    expect(m.setField(s, 0, 'nonsense', 3)).toBe(false);
  });
});

describe('the simple settings', () => {
  it('compile to lanes, and drawing by hand ends them', () => {
    const s = plain(1);
    m.setSimple(s, 'length', 8);
    m.setSimple(s, 'fade', 2);
    expect(s.frames.length).toBe(8);
    expect(s.frames[0].volume).toBe(15);
    expect(s.frames[4].volume).toBe(13);
    expect(m.simpleOf(s).fade).toBe(2);
    m.setSimple(s, 'hiss', 2);
    expect(s.frames[1].noise).toBe(true);
    expect(s.frames[2].noise).toBe(false);
    m.setBar(s, 'volume', 0, 3);
    expect(s.meta.simple).toBe(undefined);
  });
});

describe('where an instrument is used', () => {
  it('names the patterns and channels with a note that takes it', () => {
    const song = core.createSong({});
    song.patterns[0].channels['1B'][3] = { note: 60, sample: 0 };
    expect(m.usedIn(song, 0)).toEqual({ patterns: [0], channels: [1] });
    expect(m.usedIn(song, 4)).toEqual({ patterns: [], channels: [] });
  });
});

describe('the Test note', () => {
  it('has the envelope only where a line uses it and the instrument has its own, tuned to the note', () => {
    const song = core.createSong({});
    const s = plain(2);
    expect(m.testCell(song, s, 0, 48).envelope).toBe(undefined);
    s.envelope = { shape: 8, followsNote: true };
    expect(m.testCell(song, s, 0, 48).envelope).toBe(undefined);
    s.frames[0].env = true;
    delete s.envelope;
    // No envelope of its own (one removed, or one from a PT3 file whose
    // cells give the envelope): its notes start none, nor does the Test note.
    expect(m.testCell(song, s, 0, 48).envelope).toBe(undefined);
    s.envelope = { shape: 8, followsNote: true };
    const c = m.testCell(song, s, 0, 48);
    expect(c.envelope.shape).toBe(8);
    expect(c.envelope.period).toBe(core.envelopePeriodForNote(core.songPeriodLookup(song)(48)));
  });
  it("plays the instrument's own envelope exactly as a note of the song does", () => {
    const song = core.createSong({});
    const s = plain(2);
    s.frames[0].env = true;
    s.envelope = { shape: 15, followsNote: false };
    song.samples = [s];
    expect(m.testCell(song, s, 0, 48).envelope).toEqual(core.instrumentEnvelopeOf(song, 0, 48));
    expect(m.testCell(song, s, 0, 48).envelope).toEqual({ shape: 4, period: core.INSTRUMENT_ENVELOPE_PERIOD });
  });
  it('plays and shows its waveform through the sequencer', () => {
    const song = core.createSong({});
    const s = chips.make('buzzBass');
    song.samples = [s];
    const frames = core.sequenceSong(heldSong(Object.assign({}, song, { patterns: [{ rows: 1, channels: App.core.songChips.cellsFrom([[m.testCell(song, s, 0, 48)], [null], [null]]) }], positions: [0], speed: 8 }))).chips[0];
    expect(frames.length > 0).toBe(true);
  });
});

describe('the Start from sounds', () => {
  it('are nine, each accepted by the song model with the loop inside', () => {
    expect(chips.ids).toEqual(['pluck', 'buzzBass', 'kick', 'snare', 'hat', 'tom', 'clap', 'flute', 'pad']);
    chips.ids.forEach((id) => {
      const song = core.createSong({});
      song.samples = [chips.make(id)];
      const r = core.validateSong(heldSong(song));
      expect(r.ok, id + ' ' + (r.errors || [])[0]).toBe(true);
    });
  });
  it('Buzz bass carries its own envelope: shape 8, following the note', () => {
    const s = chips.make('buzzBass');
    expect(s.envelope).toEqual({ shape: 8, followsNote: true });
    expect(s.meta).toBe(undefined);
  });
  it('make a new instrument each time', () => {
    expect(chips.make('pluck')).not.toBe(chips.make('pluck'));
  });
});

describe('Draw a wave: the way an instrument can hold', () => {
  const way = (id, closeness) => ({ id, closeness, cost: 'buzz', shape: 8 });
  it('is the best way when an instrument can hold it', () => {
    const r = { best: way('saw-down', 95), ways: [way('saw-down', 95), way('octave', 90)] };
    expect(m.holdableWay(r).id).toBe('saw-down');
  });
  it('skips the octave and fifth ways, which need a buzz below the note, for the next best', () => {
    const r = { best: way('octave', 96), ways: [way('octave', 96), way('fifth', 94), way('saw-down+tone', 90), way('tone', 80)] };
    expect(m.holdableWay(r).id).toBe('saw-down+tone');
  });
});
