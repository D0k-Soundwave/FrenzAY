// SPDX-License-Identifier: GPL-3.0-or-later
// The slowest frame the .asm and binary export state (the header comment
// and the ready check, docs/design/game-export.md sections 4 and 6). The app
// has no Z80 core (NFR-008), so the figure comes from a time model over the
// app's own twin of the player (src/formats/game.js). Here the game build is
// run in the test-only core on every frame of every test song, both machines:
// no frame may take longer than the model says, and the model may not be far
// above the slowest frame measured. REQ: NFR-005, EXP-002, FMT-006.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { timeReport } = require('../helpers/frame-time.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/formats/stream.js');
load('src/players/index.js');
load('src/players/game-bin.js');
load('src/players/game-asm.js');
load('src/formats/game.js');
const { buildGame, buildCompact, gameFrameTimes, GAME } = App.formats;
const players = App.players;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

// Runs the block buildGame made, Start then Play once a frame.
function measured(r, frames) {
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, r.bin);
  return z80.playFrames(m, { start: r.address, play: r.address + 3, frames });
}

const rows = { compact: [], stream: [] };

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the time model is never below a measured frame', () => {
  for (const [name, song] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      it(`${name} on the ${machine}: the compact player, every frame`, () => {
        const r = buildGame(song, { target: machine, address: 32768, form: 'compact' });
        expect(r.ok, 'the compact form: ' + r.id).toBe(true);
        expect(r.form).toBe('compact');
        const frames = buildCompact(song, { target: machine }).frames.length * 2;
        const run = measured(r, frames);
        // Since M5.9 the block holds the player trimmed to the song: its own model.
        const model = gameFrameTimes(r.playerBuild, r.data, frames);
        let short = 0;
        run.calls.forEach((c, i) => { short = Math.max(short, c.tstates - model[i]); });
        expect(short, 'the most the model falls short of a frame, in T-states').toBeLessThan(GAME.MARGIN + 1);
        expect(r.slowestT).toBeGreaterThan(run.longest - 1);
        // Close enough to be useful: within 1% of a frame of the slowest measured.
        expect(r.slowestT - run.longest).toBeLessThan(0.01 * r.frameT);
        rows.compact.push({ song: name, machine: MODEL[machine], longest: run.longest, model: r.slowestT });
      });

      it(`${name} on the ${machine}: the stream player, at or under its stated slowest frame`, () => {
        const r = buildGame(song, { target: machine, address: 24576, form: 'stream', player: 'quickest' });
        if (!r.ok) { expect(r.id).toBe('export.game-too-big'); return; }
        const p = App.core.sequenceSong(App.core.soundForm.songAtClock(JSON.parse(JSON.stringify(Object.assign({}, song, { target: Object.assign({}, song.target, { machine, clock: App.core.CLOCKS[machine] }) })))));
        const run = measured(r, p.frames.length * 2);
        expect(run.longest).toBeLessThan(GAME.STREAM_SLOWEST + 1);
        expect(r.slowestT).toBe(GAME.STREAM_SLOWEST);
        rows.stream.push({ song: name, machine: MODEL[machine], longest: run.longest });
      });
    }
  }

  it('reports the slowest frame of every test song, as a figure', () => {
    for (const line of timeReport('compact player, game build', rows.compact)) console.log(line);
    for (const line of timeReport('stream player, game build', rows.stream)) console.log(line);
    expect(rows.compact.length).toBeGreaterThan(0);
  });
});

describe('the figure stated', () => {
  it('is a share of the target machine’s frame, and slow above 15%', () => {
    const r = buildGame(pt3(PT3[0]), { target: 'PENTAGON' });
    expect(r.frameT).toBe(71680);
    expect(r.slowest).toBe(r.slowestT / 71680);
    expect(r.slow).toBe(r.slowest > 0.15);
    const q = buildGame(pt3(PT3[0]), { target: 'ZX128', form: 'stream', player: 'quickest' });
    expect(q.form).toBe('stream');
    expect(q.slow).toBe(false);
    expect(players.game.stream.size).toBeLessThan(players.game.compact.size);
  });
});

// The builds with the optional parts (docs/design/game-extras.md section 4):
// every test song with event markers added, the volume moving on every
// frame (a new target every 17 frames, speeds 0 to 3), run with both parts in.
function withEvents(song) {
  const s = JSON.parse(JSON.stringify(song));
  let v = 0;
  s.patterns.forEach((p) => { p.events = []; for (let r = 0; r < p.rows; r++) if (r === 0 || r === 3 || r % 5 === 0) p.events.push({ row: r, value: (v++ % 255) + 1 }); });
  return s;
}
function measuredFading(r, frames) {
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, r.bin);
  m.call(r.address);
  const calls = [];
  for (let i = 0; i < frames; i++) {
    if (i % 17 === 0) { m.poke(r.address + 12, (i * 5) % 16); m.poke(r.address + 13, (i >> 4) % 4); }
    calls.push(m.call(r.address + 3).tstates);
  }
  return calls;
}

describe('the time model with event markers and the music volume and fade', () => {
  for (const [name, song0] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      it(`${name} on the ${machine}: both players, every frame, at or under the model`, () => {
        const song = withEvents(song0);
        const c = buildGame(song, { target: machine, address: 32768, form: 'compact', fade: true });
        if (c.ok) {
          expect(c.playerKey.endsWith('EventsVolume')).toBe(true);
          const frames = buildCompact(song, { target: machine }).frames.length * 2;
          const run = measuredFading(c, frames);
          const model = gameFrameTimes(c.playerBuild, c.data, frames);
          let short = 0;
          let longest = 0;
          run.forEach((t, i) => { short = Math.max(short, t - model[i]); longest = Math.max(longest, t); });
          expect(short, 'the most the model falls short of a frame, in T-states').toBeLessThan(GAME.MARGIN + 1);
          expect(c.slowestT).toBeGreaterThan(longest - 1);
          expect(c.slowestT - longest).toBeLessThan(0.01 * c.frameT);
        }
        const s = buildGame(song, { target: machine, address: 24576, form: 'stream', player: 'quickest', fade: true });
        if (!s.ok) return;
        expect(s.playerKey).toBe('streamEventsVolume');
        const p = App.core.sequenceSong(App.core.soundForm.songAtClock(JSON.parse(JSON.stringify(Object.assign({}, song, { target: Object.assign({}, song.target, { machine, clock: App.core.CLOCKS[machine] }) })))));
        const longest = Math.max(...measuredFading(s, p.frames.length * 2));
        expect(longest).toBeLessThan(App.formats.GAME_STREAM_SLOWEST.streamEventsVolume + 1);
        expect(s.slowestT).toBe(App.formats.GAME_STREAM_SLOWEST.streamEventsVolume);
      });
    }
  }
});
