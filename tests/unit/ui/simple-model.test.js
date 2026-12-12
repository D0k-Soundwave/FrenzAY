// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, BGN-003, BGN-005. The Simple frame's workings (slice 1 of
// docs/design/simple-build-plan.md): its four stages, and what the top
// bar's Where and Key say, in plain words with numbers from 1 and no hex
// (docs/design/simple-mode.md section 3, help text N.2).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/simple-model.js');
const m = App.ui.simpleModel;
const { createSong } = App.core;

describe('a new song (simple-build-plan.md 7)', () => {
  it('starts with scale lock on in Simple view and off in Pro view; otherwise the song model\'s new song', () => {
    const simple = App.ui.newSong('simple');
    const pro = App.ui.newSong('pro');
    expect(simple.scaleLock).toBe(true);
    expect(pro.scaleLock).toBe(false);
    const plain = createSong();
    delete simple.scaleLock; delete pro.scaleLock; delete plain.scaleLock;
    for (const s of [simple, pro, plain]) delete s.meta.createdWith;
    expect(simple).toEqual(plain);
    expect(pro).toEqual(plain);
  });
});

describe('the Simple frame', () => {
  it('has four stages: Write, Sounds, Song, Share (simple-mode.md 2)', () => {
    expect(m.STAGES).toEqual(['write', 'sounds', 'song', 'share']);
  });

  it('a Pro stage opens the Simple stage that covers it', () => {
    const pairs = { write: 'write', sound: 'sounds', chords: 'sounds', arrange: 'song', export: 'share', polish: 'write', convert: 'write' };
    for (const [pro, simple] of Object.entries(pairs)) expect(m.stageFor(pro), pro).toBe(simple);
    for (const s of m.STAGES) expect(m.stageFor(s)).toBe(s);
    expect(m.stageFor(undefined)).toBe('write');
  });

  it('names the key from the song’s fifths and mode, with sharps and flats as signs', () => {
    expect(m.keyName({ fifths: 0, mode: 'major' })).toEqual({ note: 'C', mode: 'major' });
    expect(m.keyName({ fifths: 0, mode: 'minor' })).toEqual({ note: 'A', mode: 'minor' });
    expect(m.keyName({ fifths: 6, mode: 'major' }).note).toBe('F♯');
    expect(m.keyName({ fifths: -3, mode: 'major' }).note).toBe('E♭');
    expect(m.keyName({ fifths: 7, mode: 'minor' }).note).toBe('A♯');
    expect(m.keyName({ fifths: -7, mode: 'minor' }).note).toBe('A♭');
    // A song with no key is in C major, as a new song is.
    expect(m.keyName(undefined)).toEqual({ note: 'C', mode: 'major' });
  });

  it('says where: the block’s name or its number from 1, and the bar from 1', () => {
    const song = createSong({ rows: 64 });
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.patterns[1].name = 'Chorus';
    song.positions = [0, 1, 0];
    expect(m.where(song, 0, 0)).toEqual({ name: null, number: 1, bar: 1 });
    // Four beats of four steps make a bar of 16.
    expect(m.where(song, 0, 15).bar).toBe(1);
    expect(m.where(song, 0, 16).bar).toBe(2);
    expect(m.where(song, 1, 40)).toEqual({ name: 'Chorus', number: 2, bar: 3 });
    expect(m.where(song, 2, 63)).toEqual({ name: null, number: 1, bar: 4 });
    // Three beats of two steps: a bar of 6.
    song.rowsPerBeat = 2;
    song.timeSignature = { beats: 3, unit: 4 };
    expect(m.where(song, 0, 6).bar).toBe(2);
  });
});

describe('a stage pressed in the stage rail (approved phone boards phone-46 and 47: the Songs heading has no Back)', () => {
  it('another stage: goes there', () => {
    expect(m.stagePress({ stage: 'write', songsScreen: false }, 'song')).toEqual({ stage: 'song', start: false });
    expect(m.stagePress({ stage: 'song', songsScreen: true }, 'write')).toEqual({ stage: 'write', start: false });
  });
  it('the stage the Songs in this project screen is on: back to that stage, the screen closed', () => {
    expect(m.stagePress({ stage: 'song', songsScreen: true }, 'song')).toEqual({ stage: 'song', start: false, songsScreen: false });
    expect(m.stagePress({ stage: 'arrange', songsScreen: true }, 'arrange')).toEqual({ stage: 'arrange', start: false, songsScreen: false });
  });
});
