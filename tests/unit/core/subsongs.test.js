// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-013, EXP-006. Subsongs: several songs in one project sharing its
// sounds (a title tune, a level tune, a game over), saved in the project
// file, and exported together as a song set with one player. The project's
// own song is song 0; each further song keeps only what is its own (title,
// tempo, time signature, key, blocks and their order, chord track,
// sections); the machine, tuning, instruments, ornaments, the parts' sounds
// and kits and the planner's switches are the project's and shared by all.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fixture } = require('../../helpers/golden-songs.js');
const App = load('src/formats/game.js');
const core = App.core;
const F = App.formats;

function project() {
  const song = fixture('tones');
  song.title = 'Title tune';
  return song;
}

describe('subsongs in one project (EDT-013)', () => {
  it('a song alone is one song; a new subsong is empty, with its own title, and the project\'s machine and sounds', () => {
    const song = project();
    expect(core.subsongCount(song)).toBe(1);
    expect(core.addSubsong(song, { title: 'Level 1', rows: 32 })).toBe(1);
    expect(core.subsongCount(song)).toBe(2);
    const level = core.subsongOf(song, 1);
    expect(level.title).toBe('Level 1');
    expect(level.patterns.length).toBe(1);
    expect(level.patterns[0].rows).toBe(32);
    expect(level.positions).toEqual([0]);
    expect(level.target).toEqual(song.target);
    expect(level.samples).toEqual(song.samples);
    expect(level.ornaments).toEqual(song.ornaments);
    expect(level.subsongs).toBe(undefined);
    expect(core.validateSong(level).ok).toBe(true);
    // Song 0 is the project's own song, without the others.
    const first = core.subsongOf(song, 0);
    expect(first.title).toBe('Title tune');
    expect(first.subsongs).toBe(undefined);
    expect(first.patterns).toEqual(song.patterns);
    expect(core.validateSong(song).ok).toBe(true);
  });

  it('a subsong edited as a whole song is written back: its own fields only; a sound changed there changes for every song', () => {
    const song = project();
    core.addSubsong(song, { title: 'Level 1' });
    const level = core.subsongOf(song, 1);
    level.speed = 4;
    level.patterns[0].channels['1A'][0] = { note: 60, sample: 1, volume: 15 };
    level.samples[0].name = 'Shared';
    core.setSubsong(song, 1, level);
    const again = core.subsongOf(song, 1);
    expect(again.speed).toBe(4);
    expect(again.patterns[0].channels['1A'][0]).toEqual({ note: 60, sample: 1, volume: 15 });
    expect(song.samples[0].name).toBe('Shared');
    expect(core.subsongOf(song, 0).samples[0].name).toBe('Shared');
    expect(song.speed).not.toBe(4);
    expect(Object.keys(song.subsongs[0]).every((k) => core.SUBSONG_FIELDS.includes(k))).toBe(true);
    // Song 0 the same way, keeping the others.
    const first = core.subsongOf(song, 0);
    first.title = 'Title, again';
    core.setSubsong(song, 0, first);
    expect(song.title).toBe('Title, again');
    expect(core.subsongCount(song)).toBe(2);
  });

  it('a subsong is removed; removing song 0 makes the next one the project\'s own song, its sounds kept', () => {
    const song = project();
    core.addSubsong(song, { title: 'Level 1' });
    core.addSubsong(song, { title: 'Game over' });
    core.removeSubsong(song, 1);
    expect([0, 1].map((i) => core.subsongOf(song, i).title)).toEqual(['Title tune', 'Game over']);
    const samples = JSON.stringify(song.samples);
    core.removeSubsong(song, 0);
    expect(core.subsongCount(song)).toBe(1);
    expect(song.title).toBe('Game over');
    expect(song.subsongs).toBe(undefined);
    expect(JSON.stringify(song.samples)).toBe(samples);
    expect(() => core.removeSubsong(song, 0)).toThrow(/last song/);
    expect(() => core.subsongOf(song, 1)).toThrow(RangeError);
  });

  it('the song check: a subsong holds only its own fields, is a valid song with the project\'s sounds, and a set has at most 127 songs', () => {
    const song = project();
    core.addSubsong(song, { title: 'Level 1' });
    expect(core.validateSong(song).ok).toBe(true);
    const bad = (fn) => { const s = JSON.parse(JSON.stringify(song)); fn(s); return core.validateSong(s); };
    expect(bad((s) => { s.subsongs[0].target = s.target; }).errors[0]).toMatch(/^subsongs\[0\]\.target/);
    expect(bad((s) => { s.subsongs[0].patterns = []; }).errors[0]).toMatch(/^subsongs\[0\]\.patterns/);
    expect(bad((s) => { s.subsongs[0].positions = [5]; }).errors[0]).toMatch(/^subsongs\[0\]\.positions/);
    expect(bad((s) => { s.subsongs = {}; }).errors[0]).toMatch(/^subsongs/);
    expect(bad((s) => { s.subsongs = Array.from({ length: 127 }, () => s.subsongs[0]); }).errors[0]).toMatch(/127/);
    expect(bad((s) => { s.subsongs = []; }).ok).toBe(true);
  });

  it('the project file keeps every song, and opens with them all', () => {
    const song = project();
    core.addSubsong(song, { title: 'Level 1' });
    const level = core.subsongOf(song, 1);
    level.patterns[0].channels['1B'][2] = { note: 48, sample: 1, volume: 15 };
    core.setSubsong(song, 1, level);
    const file = core.writeProject(song);
    expect(file.ok).toBe(true);
    const back = core.readProject(file.bytes);
    expect(back.ok).toBe(true);
    expect(core.subsongCount(back.song)).toBe(2);
    expect(core.subsongOf(back.song, 1)).toEqual(core.subsongOf(song, 1));
  });
});

describe('the songs exported together, one player (EXP-006)', () => {
  it('a project of several songs is one song set, the same as the set of its songs; one song alone is refused', () => {
    const song = project();
    // A second song from the project's own instruments: the first one's blocks, a fourth higher, faster.
    const level = JSON.parse(JSON.stringify(song));
    for (const p of level.patterns) for (const ch of App.core.positionCells(p)) for (const c of ch) if (c && typeof c.note === 'number') c.note += 5;
    const at = core.addSubsong(song, { title: 'Level 1' });
    core.setSubsong(song, at, Object.assign(core.subsongOf(song, at), { patterns: level.patterns, positions: level.positions, loopPosition: level.loopPosition, speed: 3 }));
    // Blocks that ask for an instrument the project does not have are refused by the song check.
    const other = JSON.parse(JSON.stringify(song));
    other.subsongs[0].patterns = fixture('noise-drums').patterns;
    expect(core.validateSong(other).errors[0]).toMatch(/^subsongs\[0\]\.patterns.*sample/);
    const songs = [core.subsongOf(song, 0), core.subsongOf(song, 1)];
    const set = F.buildProjectSet(song, { target: 'ZX128' });
    const direct = F.buildGameSet(songs, { target: 'ZX128' });
    expect(set.ok).toBe(true);
    expect(Array.from(set.bin)).toEqual(Array.from(direct.bin));
    expect(set.set[0]).toBe(2);
    const alone = F.buildProjectSet(project(), { target: 'ZX128' });
    expect(alone.ok).toBe(false);
    expect(alone.id).toBe('export.game.set-count');
  });
});
