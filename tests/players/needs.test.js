// SPDX-License-Identifier: GPL-3.0-or-later
// The needs line names every part a song's data uses that a player can lack
// (docs/specs/compact-player-spec.md 15.11 point 3, docs/design/game-export.md
// section 2): a player built for other songs is given a song's data only
// when the parts it has cover the parts the data needs. So wherever one
// song's needs are all among another song's player's parts, that player
// must play the data frame for frame as the app does; and a player that
// lacks a part the data uses must be seen to lack it, by name.
//
// Each case is played in the test-only Z80 core against the app's frames.
// REQ: EXP-008, EXP-011, FMT-006.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { songWith } = require('../helpers/compact-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const t = (id) => id;
const PLAYER_AT = 26000;
const SONG_AT = 34000;
const MOST = 1500;

const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
// Channel volumes on two patterns: with a volume table of its own, the rows
// are stored and renumbered; with the app's rule, they are worked out.
function volumes(own) {
  const cells = {};
  for (let r = 0; r < 32; r += 2) cells[r] = { note: 40 + (r % 7), sample: 0, volume: 15 - (r % 15) };
  const song = songWith(core, [{ A: { 0: { note: 60, sample: 0, volume: 9 } }, B: cells }, { A: { 0: { note: 64, sample: 0 } }, B: cells }],
    { rows: 32, patterns: 2, positions: [0, 1, 0] });
  if (own) song.volumeTable = { name: 'older', levels: F.PT3_VOLUME_TABLES.old.map((row) => Array.from(row)) };
  return song;
}
const SONGS = PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song])
  .concat([['volumes by rule', volumes(false)], ['volumes stored', volumes(true)]]);

// Each song as "Player only" (the player made for it) and "Song data only".
const made = SONGS.map(([name, song]) => {
  const player = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'player', form: 'compact', t });
  const data = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'data', form: 'compact', t });
  if (!player.ok || !data.ok) throw new Error(name + ' has no compact form');
  return { name, song, build: player.game.playerBuild, events: player.game.events, has: F.playerFeatures(player.game.playerBuild),
    needs: data.notes.find((x) => x.id === 'needs').values.features, data: data.bin };
});

function played(x, y, frames) {
  const build = F.buildPlayer('compact', { game: true, events: x.events, switches: x.build.switches, origin: PLAYER_AT, work: 0xc000 });
  const m = z80.createMachine({ model: '128k' });
  m.load(PLAYER_AT, build.bytes);
  m.load(SONG_AT, y.data);
  m.poke(PLAYER_AT + build.labels.songAddress, SONG_AT & 0xff);
  m.poke(PLAYER_AT + build.labels.songAddress + 1, SONG_AT >> 8);
  return z80.playFrames(m, { start: PLAYER_AT, play: PLAYER_AT + 3, frames }).frames;
}
function firstDifference(got, want) {
  for (let i = 0; i < want.length; i++) for (let r = 0; r < 14; r++) if (got[i][r] !== want[i][r]) return `frame ${i} register ${r}`;
  return null;
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('a player whose parts cover a song\'s needs plays its data (15.11 point 3)', () => {
  for (const y of made) {
    it(`${y.name}: its data, on every other song's player that has all the parts its needs line names`, () => {
      // The song on the 128K, its tempo kept there (core.onMachine, EDT-020).
      const want = core.sequenceSong(core.onMachine(y.song, 'ZX128')).frames.slice(0, MOST);
      for (const x of made) {
        if (x === y || !y.needs.every((n) => x.has.includes(n))) continue;
        expect(firstDifference(played(x, y, want.length), want), `the player made for ${x.name}`).toBe(null);
      }
    });
  }
});

describe('the needs line and a player\'s parts name every part a trimmed player can lack', () => {
  it('a song\'s own player has every part its needs line names', () => {
    for (const x of made) for (const n of x.needs) expect(x.has, x.name).toContain(n);
  });

  it('every part the exporter can leave out of a player has a name', () => {
    // A player for data that uses nothing leaves every part out.
    const nothing = F.compactSwitches({ effects: [] }, { game: true, events: false });
    const whole = F.playerFeatures({ name: 'compact', switches: [], parts: [] });
    for (const sw of nothing) {
      const without = F.playerFeatures({ name: 'compact', switches: [sw], parts: [] });
      // NO_LINESTEP, NO_ONOFFENV and NO_FX only say that other parts are all left out.
      if (sw === 'NO_LINESTEP' || sw === 'NO_ONOFFENV') continue;
      expect(without.length, sw).toBeLessThan(whole.length);
    }
  });

  it('a player that reads one layout is not said to read another', () => {
    const rule = made.find((x) => x.name === 'volumes by rule');
    const stored = made.find((x) => x.name === 'volumes stored');
    expect(rule.build.switches).toContain('VOLRULE');
    expect(stored.build.switches).not.toContain('VOLRULE');
    expect(stored.needs.every((n) => rule.has.includes(n))).toBe(false);
    expect(rule.needs.every((n) => stored.has.includes(n))).toBe(false);
  });

  it('the "Any song" player has every part any song\'s needs line names', () => {
    const any = F.buildPlayer('compact', { game: true, events: true, switches: F.COMPACT_ANY_PARTS, origin: PLAYER_AT, work: 0xc000 });
    const has = F.playerFeatures(any);
    for (const y of made) for (const n of y.needs) expect(has, y.name).toContain(n);
  });
});
