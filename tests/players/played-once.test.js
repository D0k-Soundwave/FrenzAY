// SPDX-License-Identifier: GPL-3.0-or-later
// One export plays a song once (EXP-008, NFR-011). The search for the smallest form builds the
// song's data many times; every build starts from the same song, fitted and played the same way,
// so that first stage is worked out once for the search and kept beside the song's kept builds
// (player-build.js), and wherever one step has just played a song the next step is handed those
// frames instead of playing it again (the fit's check to the build of its song of cells, the bar
// split's check to the build that takes the split, the export's own play to its search). What is
// kept is read only, and the bytes made are the same as each build playing the song for itself.
// REQ: EXP-008, EXP-011, NFR-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { pt3, fixture } = require('../helpers/golden-songs.js');
const simple = require('../helpers/simple-songs.js');

const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;

// The plays of the song while fn runs: every call of core.sequenceSong, by the song object given.
function playsDuring(fn) {
  const real = core.sequenceSong;
  const byObject = new Map();
  let calls = 0;
  core.sequenceSong = function (song) {
    calls++;
    byObject.set(song, (byObject.get(song) || 0) + 1);
    return real.apply(this, arguments);
  };
  Object.keys(real).forEach((k) => { core.sequenceSong[k] = real[k]; });
  try {
    const result = fn();
    return { result, calls, most: Math.max(0, ...byObject.values()), songs: byObject.size };
  } finally {
    core.sequenceSong = real;
  }
}
const withTempo = (song, bpm) => { const s = JSON.parse(JSON.stringify(song)); s.bpm = bpm; return s; };
const SONGS = [
  ['a song of cells (moonlight.pt3)', () => pt3('moonlight.pt3')],
  ['a song of cells with ornaments', () => fixture('ornaments')],
  ['a song of cells at a tempo that takes a run of speeds', () => withTempo(pt3('timeup.pt3'), 133)],
  ['a song with parts (the planner fit)', () => simple.simpleSong(App, Object.assign({}, simple.SONGS['four parts'], { machine: 'ZX128' }))],
  ['a song with parts at a tempo that takes a run of speeds', () => withTempo(simple.simpleSong(App, Object.assign({}, simple.SONGS['four parts'], { machine: 'ZX128' })), 133)]
];
const gameBytes = (r) => ({ ok: r.ok, form: r.form, bin: Array.from(r.bin), data: Array.from(r.data), slowestT: r.slowestT, items: r.items, work: r.work, workEnd: r.workEnd });

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('one game build plays no song twice', () => {
  for (const [name, make] of SONGS) {
    it(name, () => {
      const song = make();
      F.forgetCompactData();
      const run = playsDuring(() => F.buildGame(song, { target: 'ZX128', address: 32768 }));
      expect(run.result.ok, name).toBe(true);
      // No song object is handed to the sequencer a second time: its frames are handed on.
      expect(run.most, name + ': the most plays of one song object').toBe(1);
    });
  }

  // The search for a form is the compact reference's (EXP-044), named here;
  // the complete player builds once and is held to one play above.
  it('the song itself is played once however many forms of its data the search builds', () => {
    // The song on the machine it is built for: the song built is the song given.
    const song = core.onMachine(pt3('enchanted_woods.pt3'), 'ZX128');
    const text = JSON.stringify(song);
    F.forgetCompactData();
    const real = core.sequenceSong;
    let own = 0;
    let builds = 0;
    const realBuild = F.buildCompactSteps;
    core.sequenceSong = function (s) { if (JSON.stringify(s) === text) own++; return real.apply(this, arguments); };
    Object.keys(real).forEach((k) => { core.sequenceSong[k] = real[k]; });
    F.buildCompactSteps = function () { builds++; return realBuild.apply(this, arguments); };
    try {
      const r = F.buildGame(song, { target: 'ZX128', address: 32768, form: 'compact' });
      expect(r.ok).toBe(true);
    } finally { core.sequenceSong = real; F.buildCompactSteps = realBuild; }
    expect(builds).toBeGreaterThan(1);
    expect(own).toBe(1);
  });
});

describe('the .tap and the .xay play no song twice either', () => {
  it('the .tap of a song of cells', () => {
    load('src/formats/spectrum.js');
    const song = pt3('summer.pt3');
    F.forgetCompactData();
    const run = playsDuring(() => F.buildSpectrum(song, { target: 'ZX128' }));
    expect(run.result.ok).toBe(true);
    expect(run.most).toBe(1);
  });
  it('the .xay of a song with parts, with and without sounds started at a line', () => {
    const song = simple.simpleSong(App, Object.assign({}, simple.SONGS['four parts'], { machine: 'ZX128' }));
    F.forgetCompactData();
    const run = playsDuring(() => F.exportXay(song, { target: 'ZX128' }));
    expect(run.result.ok).toBe(true);
    expect(run.most).toBe(1);
  });
});

describe('the frames kept are read only and change no byte', () => {
  for (const [name, make] of SONGS) {
    it(name + ': a second search from what the first kept gives the bytes of a fresh one', () => {
      const song = make();
      F.forgetCompactData();
      const first = gameBytes(F.buildGame(song, { target: 'ZX128', address: 32768 }));
      // Another address and the ROM-safe player: new searches, from the song's kept first stage and builds.
      const moved = gameBytes(F.buildGame(song, { target: 'ZX128', address: 40000, romSafe: true }));
      const again = gameBytes(F.buildGame(song, { target: 'ZX128', address: 32768 }));
      expect(again).toEqual(first);
      F.forgetCompactData();
      expect(gameBytes(F.buildGame(JSON.parse(JSON.stringify(song)), { target: 'ZX128', address: 40000, romSafe: true }))).toEqual(moved);
      F.forgetCompactData();
      expect(gameBytes(F.buildGame(JSON.parse(JSON.stringify(song)), { target: 'ZX128', address: 32768 }))).toEqual(first);
    });
  }

  it('a build handed the frames of its song gives what it gives playing the song itself', () => {
    const song = pt3('moonlight.pt3');
    const alone = F.buildCompact(song, { target: 'ZX128' });
    const handed = F.buildCompact(song, { target: 'ZX128', played: { song: song, result: core.sequenceSong(song) } });
    expect(Array.from(handed.data)).toEqual(Array.from(alone.data));
    expect(JSON.stringify(handed.report)).toBe(JSON.stringify(alone.report));
    // Frames of another song object are never taken for this one's.
    const other = JSON.parse(JSON.stringify(song));
    other.speed = (other.speed || 3) + 2;
    const wrong = F.buildCompact(song, { target: 'ZX128', played: { song: other, result: core.sequenceSong(other) } });
    expect(Array.from(wrong.data)).toEqual(Array.from(alone.data));
  });

  it('a build never changes the frames it is handed', () => {
    const song = pt3('under_the_sun.pt3');
    const played = core.sequenceSong(song);
    const picture = (p) => JSON.stringify({ frames: p.frames.map((f) => Array.from(f)), loopFrame: p.loopFrame, loop: p.loop, events: p.events, rows: p.rows.length });
    const before = picture(played);
    F.forgetCompactData();
    F.bestCompact(song, { target: 'ZX128', game: true, played: { song: song, result: played } });
    F.buildCompact(song, { target: 'ZX128', bars: 'all', lineStarts: true, played: { song: song, result: played } });
    expect(picture(played)).toBe(before);
  });

  it('a split at bar lines handed the frames of its song gives the split it gives alone', () => {
    const song = pt3('moonlight.pt3');
    for (const mode of ['all', 'repeats']) {
      const alone = F.splitBars(song, mode);
      const own = core.sequenceSong(song);
      const run = playsDuring(() => F.splitBarsPlayed(song, mode, { played: own }));
      expect(JSON.stringify(run.result ? run.result.song : null)).toBe(JSON.stringify(alone));
      // Its own play before the count began was the song; the split is the one play counted.
      if (run.result) {
        expect(run.calls).toBe(1);
        expect(JSON.stringify(run.result.played.frames.map((f) => Array.from(f)))).toBe(JSON.stringify(core.sequenceSong(alone).frames.map((f) => Array.from(f))));
      }
    }
  });
});
