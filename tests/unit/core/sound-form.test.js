// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, ENG-011, ENG-016. The one sound form (src/core/sound-form.js):
// a sound as the lanes the chip plays, its settings kept as labels; the
// sequencer plays a run of such notes from the lanes, with no planner call,
// frame for frame as the frames fixture recorded them (tests/helpers/sound-frames.js);
// a lane worked out from a pitch in Hz is written again when the machine
// changes.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const S = require('../../helpers/sound-frames.js');

const groups = S.groups();
const App = require('../../helpers/plan-guard.js').app();
const core = App.core;
const F = core.soundForm;
const CLOCK_128 = core.machines.chipClock('ZX128');
const CLOCK_PENTAGON = core.machines.chipClock('PENTAGON');
const lib = App.presets.library.sounds;
const tones = groups.filter((g) => g.kind === 'tone' && g.lengths.length > 3);

describe('the lane form of a sound', () => {
  it('writes the volume line as a lane with its loop, and the fade as the release', () => {
    const f = F.fromSettings({ volume: 'FDB|98', fade: 3 }, CLOCK_128).form;
    expect(f.lanes).toEqual({ volume: { steps: [15, 13, 11, 9, 8], loop: 3 } });
    expect(f.release).toBe(3);
    expect(F.fromSettings({ volume: 'FC' }, CLOCK_128).form.lanes.volume).toEqual({ steps: [15, 12], hold: true });
    expect(F.fromSettings({ volume: 'F' }, CLOCK_128).form.release).toBe(undefined);
  });
  it('writes a chord pattern as semitone steps looping with it, and a slide as cents', () => {
    const f = F.fromSettings({ volume: 'F', arp: { steps: [0, 4, 7], speed: 2 }, slide: { cents: -50, frames: 2 } }, CLOCK_128).form;
    expect(f.lanes.pitch).toEqual({ steps: [{ cents: -50 }, { cents: -25 }, { semitones: 4 }, { semitones: 4 }, { semitones: 7 }, { semitones: 7 }, {}, {}], loop: 2 });
  });
  it('writes the tone off, the hiss and the level alone on their frames, then holds', () => {
    const f = F.fromSettings({ volume: 'F', noise: { period: 5, frames: [0, 1] }, toneOff: { frames: [0] }, levelOnly: { frames: [2] } }, CLOCK_128).form;
    expect(f.lanes.switches).toEqual({ steps: [{ noise: true }, { tone: true, noise: true }, { levelOnly: true }, { tone: true }], hold: true });
    expect(f.lanes.noise).toEqual({ steps: [5], hold: true });
  });
  it('writes a fixed pitch in periods of the chip clock', () => {
    const f = F.fromSettings({ volume: 'F', hz: 440 }, CLOCK_128).form;
    expect(f.lanes.pitch).toEqual({ steps: [{ fixedPeriod: core.periodForFrequency(440, CLOCK_128) }], hold: true });
  });
  it('keeps the settings as labels, and writes the lanes again from them for another clock', () => {
    const settings = { volume: 'F', hz: 440 };
    const f = F.fromSettings(settings, CLOCK_128).form;
    expect(f.labels).toEqual({ settings });
    const p = F.rewrite(f, CLOCK_PENTAGON);
    expect(p.lanes.pitch.steps[0].fixedPeriod).toBe(core.periodForFrequency(440, CLOCK_PENTAGON));
    expect(p.lanes.pitch.steps[0].fixedPeriod === f.lanes.pitch.steps[0].fixedPeriod).toBe(false);
  });
  it('names the settings it cannot hold exactly yet, which still play by the planner', () => {
    expect(F.fromSettings({ volume: 'F', vibrato: { cents: 10, hz: 5, from: 0 } }, CLOCK_128).cannot).toEqual(['vibrato']);
    expect(F.fromSettings({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F' } }, CLOCK_128).cannot).toEqual(['buzz', 'lite']);
    expect(F.fromSettings({ volume: 'F', ranges: [{ from: 60, sound: { volume: 'F', gate: { on: 1, off: 1 } } }] }, CLOCK_128).cannot).toEqual(['gate']);
  });
  it('gives a valid form for every library and part sound it holds, on both machines', () => {
    const bad = [];
    let held = 0;
    tones.forEach((g) => [CLOCK_128, CLOCK_PENTAGON].forEach((clock) => {
      const r = F.fromSettings(g.sound, clock);
      if (!r.form) return;
      held++;
      const e = F.errors(r.form);
      if (e.length) bad.push(g.key + ': ' + e[0].at + ' ' + e[0].why);
    }));
    expect(held > 0).toBe(true);
    expect(bad).toEqual([]);
  });
  it('refuses a form that is not one', () => {
    const why = (f) => F.errors(f).map((e) => e.at + ' ' + e.why);
    const labels = { settings: { volume: 'F' } };
    expect(why({ lanes: { volume: { steps: [15], hold: true } }, labels })).toEqual([]);
    expect(why({ lanes: {}, labels })).toEqual(['.lanes.volume is needed']);
    expect(why({ lanes: { volume: { steps: [16], hold: true } }, labels })).toEqual(['.lanes.volume.steps[0] must be a level 0 to 15']);
    expect(why({ lanes: { volume: { steps: [15], loop: 1 } }, labels })).toEqual(['.lanes.volume.loop must point at one of its steps, or the lane must hold']);
    expect(why({ lanes: { volume: { steps: [15], hold: true }, pitch: { steps: [{ fixedPeriod: 9, cents: 1 }], hold: true } }, labels })).toEqual(['.lanes.pitch.steps[0] a fixed period stands alone']);
    expect(why({ lanes: { volume: { steps: [15], hold: true }, buzz: { steps: [0], hold: true } }, labels })).toEqual(['.lanes.buzz is not a lane']);
    expect(why({ lanes: { volume: { steps: [15], hold: true } }, release: 0, labels })).toEqual(['.release must be 1 to 255 frames a step, or left out']);
    expect(why({ lanes: { volume: { steps: [15], hold: true } } })).toEqual(['.labels must hold the settings the sound was made with']);
  });
});

describe('the sequencer plays the lane form by one path', () => {
  const held = tones.filter((g) => F.fromSettings(g.sound, CLOCK_128).form);
  it('holds most of the library: the sounds without a buzz, a vibrato, a gate or a glide', () => {
    // 211 of 305 [M: 19 December 2026]; a later part brings the rest.
    expect(held.length).toBe(211);
  });
  it('plays every one of them with no call to the planner, frame for frame as the fixture', () => {
    const fixture = S.read();
    const real = core.soundRunFrames;
    let calls = 0;
    core.soundRunFrames = function () { calls++; return real.apply(this, arguments); };
    const bad = [];
    try {
      S.MACHINES.forEach((machine, mi) => held.forEach((g) => [4, 48, 267].forEach((n) => {
        const got = S.play(S.caseOf(g, n), machine);
        const want = S.expand(fixture.groups[g.key][mi], n);
        if (got.join(';') !== want.join(';') && bad.length < 5) bad.push(g.key + ' ' + n + ' ' + machine);
      })));
    } finally { core.soundRunFrames = real; }
    expect(calls).toBe(0);
    expect(bad).toEqual([]);
  });
  it('a fixed pitch follows the machine: the song moved to the Pentagon plays the Pentagon\'s periods', () => {
    const g = tones.find((x) => x.key === 'library metallicHit note ' + x.note && x.lengths.length > 3);
    expect(!!g && !!F.fromSettings(g.sound, CLOCK_128).form).toBe(true);
    const song128 = S.songOf(S.caseOf(g, 48), 'ZX128');
    const on128 = core.sequenceSong(song128).frames.map((r) => S.heard(r));
    // The machine changed as the app changes it (its clock, its tempo kept).
    const song = core.onMachine(song128, 'PENTAGON');
    const moved = core.sequenceSong(song).frames.map((r) => S.heard(r));
    // The same moved song by the planner's path, as before the lane form.
    const of = F.of;
    let byPlanner;
    F.of = () => null;
    try { byPlanner = core.sequenceSong(song).frames.map((r) => S.heard(r)); } finally { F.of = of; }
    expect(moved).toEqual(byPlanner);
    const tone = (x) => Number(x[0].split(',')[0]);
    expect(tone(moved)).toBe(core.periodForFrequency(lib.metallicHit.sound.hz, CLOCK_PENTAGON));
    expect(tone(on128)).toBe(core.periodForFrequency(lib.metallicHit.sound.hz, CLOCK_128));
    expect(tone(moved) === tone(on128)).toBe(false);
  });
});

// One loudness scaling, read in one place. A cell naming a
// sound plays at the chip levels the song's own volume table gives, as an
// instrument at the same volume does.
describe('one loudness scaling', () => {
  // A PT3 file of version 3 (the older volume table), assembled from the
  // layout in docs/specs/pt3-spec.md sections 2 to 5; it shares no code with the app.
  function pt3() {
    const out = new Array(0xc9).fill(0x20);
    const text = (s, at) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
    text('ProTracker 3.', 0); text('3', 0x0d); text(' compilation of ', 0x0e);
    text(' by ', 0x3e);
    out[0x62] = 0x20; out[0x63] = 1; out[0x64] = 3; out[0x65] = 1; out[0x66] = 0;
    for (let i = 0x67; i < 0xc9; i++) out[i] = 0;
    out.push(0, 0xff);
    const word = (at, v) => { out[at] = v & 0xff; out[at + 1] = v >> 8; };
    word(0x67, out.length);
    const table = out.length;
    for (let i = 0; i < 6; i++) out.push(0);
    [0, 1, 2].forEach((c) => { word(table + c * 2, out.length); out.push(0xb1, 1, 0xd0, 0x00); });
    word(0x69 + 2, out.length); out.push(0, 1, 0x01, 0x8f, 0, 0);
    return Uint8Array.from(out);
  }
  // A song imported with the older table, a cell naming `sound` at volume 6:
  // channel A's level registers on the sound's first frames.
  function levelsPlayed(sound, count) {
    if (!App.formats || !App.formats.importPT3) require('../../helpers/harness.js').load('src/formats/pt3.js');
    const song = App.formats.importPT3(pt3()).song;
    song.palette = { name: '', sounds: [{ id: 'k', name: 'k', kind: 'tone', sound }] };
    const p = song.patterns[0];
    p.rows = 16;
    const cells = core.positionCells(p);
    for (let r = 0; r < 16; r++) for (let c = 0; c < 3; c++) cells[c][r] = null;
    song.speed = 1;
    cells[0][0] = { note: 60, sound: { palette: 'k' }, volume: 6 };
    expect(core.validateSong(song).errors).toEqual([]);
    return { table: song.volumeTable.levels, got: core.sequenceSong(song).frames.slice(0, count).map((r) => r[8]) };
  }
  it('a sound the planner still plays (a vibrato) reads the same table', () => {
    const levels = [15, 14, 13, 12, 11, 10, 9];
    const r = levelsPlayed({ volume: 'FEDCBA9', vibrato: { cents: 10, hz: 5, from: 0 } }, levels.length);
    expect(r.got).toEqual(levels.map((l) => r.table[6][l]));
  });
  it('a sound\'s note at volume 6 plays the levels of the imported table, as an instrument does', () => {
    if (!App.formats || !App.formats.importPT3) require('../../helpers/harness.js').load('src/formats/pt3.js');
    const song = App.formats.importPT3(pt3()).song;
    expect(!!song.volumeTable).toBe(true);
    const table = song.volumeTable.levels;
    // A sound whose level steps down from 15 to 9, and the same levels as an instrument's lines.
    const levels = [15, 14, 13, 12, 11, 10, 9];
    song.palette = { name: '', sounds: [{ id: 'k', name: 'k', kind: 'tone', sound: { volume: levels.map((l) => l.toString(16).toUpperCase()).join('') } }] };
    const p = song.patterns[0];
    p.rows = 16;
    const cells = core.positionCells(p);
    for (let c = 0; c < 3; c++) cells[c].length = 0;
    for (let r = 0; r < 16; r++) for (let c = 0; c < 3; c++) cells[c][r] = null;
    song.speed = 1;
    cells[0][0] = { note: 60, sound: { palette: 'k' }, volume: 6 };
    expect(core.validateSong(song).errors).toEqual([]);
    const got = core.sequenceSong(song).frames.slice(0, levels.length).map((r) => r[8]);
    expect(got).toEqual(levels.map((l) => table[6][l]));
    // The table differs from the plain rule at these levels, so the test tells them apart.
    expect(levels.some((l) => table[6][l] !== Math.round(6 * l / 15))).toBe(true);
  });
});
