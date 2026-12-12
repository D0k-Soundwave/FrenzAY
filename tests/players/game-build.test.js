// SPDX-License-Identifier: GPL-3.0-or-later
// The game build of both players (src/players/game-bin.js, 0BSD), the one
// the .asm and binary export carry: docs/design/game-export.md section 3,
// docs/specs/compact-player-spec.md 10.4 and stream-player-spec.md 5.3.
// Three jumps and the finished flag at the start of the block; working
// memory at a chosen multiple of 256, outside the file; the block placed at
// any address by adding to its addresses. REQ: FMT-006, EXP-002, EXP-004,
// EXP-005, NFR-005, LIC-005.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { appFrames, fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/formats/stream.js');
load('src/players/index.js');
load('src/players/game-bin.js');
const { buildCompact, packStream, streamBytes } = App.formats;
const core = App.core;
const players = App.players;
const game = players.game;
const KEYS = ['stream', 'compact', 'compactLite'];
// Every game build: each player without and with the optional parts
// (docs/design/game-extras.md section 4).
const ALL_KEYS = KEYS.flatMap((k) => ['', 'Events', 'Volume', 'EventsVolume'].map((x) => k + x));
const playerOf = (key) => game[key].player;
const SOURCE = { stream: 'stream.asm', compact: 'compact.asm', compactLite: 'compact.asm' };
const LITE = ['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE'];

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const onTarget = (song, machine) => {
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  return s;
};
const RARE = [0xe1, 0xe2, 0xe3, 0xe4, 0xe5];

// The app's frames: the song once and its loop twice more (or as far as
// the sequencer goes, for a loop that does not settle).

// The song data each player plays.
function dataFor(key, song) {
  if (playerOf(key) === 'stream') {
    const p = core.sequenceSong(song);
    return streamBytes(packStream(p.frames, { loopFrame: p.loopFrame, segmentLimit: 40000 }));
  }
  const built = buildCompact(song, { target: song.target.machine });
  if (!built.ok) return null;
  if (playerOf(key) === 'compactLite' && built.report.effects.some((e) => RARE.includes(e))) return null;
  return built.data;
}

function compare(actual, expected, what) {
  expect(actual.length, what).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}

// The working memory just above the block, at the next multiple of 256.
const workAfter = (origin, length) => Math.ceil((origin + length) / 256) * 256;

function machineWith(key, data, origin, work, model) {
  const p = game[key];
  const code = players.placeGame(p, origin, work);
  const m = z80.createMachine({ model: model || '128k' });
  m.load(origin, code);
  m.load(origin + p.labels.song, data);
  return m;
}

describe('the game build: three jumps and the finished flag (section 3)', () => {
  it('is 0BSD and holds no text', () => {
    expect(readFileSync('src/players/game-bin.js', 'utf8')).toMatch(/^\/\/ SPDX-License-Identifier: 0BSD/);
    for (const key of ALL_KEYS) {
      const text = Buffer.from(players.bytesOf(game[key])).toString('latin1');
      for (const word of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', '(c)', 'Spectrum', 'player']) expect(text).not.toContain(word);
    }
  });

  for (const key of ALL_KEYS) {
    it(`${key}: Start, Play and Stop are jumps at +0, +3 and +6, the flag is 0 at +9, the song follows the player`, () => {
      const p = game[key];
      const b = players.placeGame(p, 32768, 0xc000);
      for (const [at, name] of [[0, 'start'], [3, 'play'], [6, 'stop']]) {
        expect(b[at], key + ' ' + name).toBe(0xc3);
        expect(b[at + 1] | (b[at + 2] << 8)).toBe(32768 + p.labels[name]);
      }
      expect(p.labels.finished).toBe(9);
      expect(b[9]).toBe(0);
      expect(p.labels.song).toBe(p.size);
      expect(b.length).toBe(p.size);
    });

    it(`${key}: placed anywhere, it is exactly what the assembler makes there (when installed)`, () => {
      if (!z80.haveAssembler('the game build placement check')) return;
      const src = readFileSync('src/players/' + SOURCE[playerOf(key)], 'utf8');
      const defs = ['GAME'].concat(playerOf(key) === 'compactLite' ? LITE : [], game[key].parts);
      for (const [origin, work] of [[24576, 0xbd00], [33001, 0xa000], [61000 - game[key].size, 0xf000]]) {
        const head = defs.map((n) => `        define  ${n}\n`).join('') + `        define  ORIGIN ${origin}\n        define  WORK ${work}\n`;
        const fresh = z80.assemble(head + src);
        const want = fresh.bytes.slice(0, game[key].size);
        expect(Buffer.from(players.placeGame(game[key], origin, work)).toString('hex'), key + ' at ' + origin).toBe(Buffer.from(want).toString('hex'));
      }
    });
  }

  it('the working memory is a multiple of 256 and its size is given', () => {
    // 768 (three whole pages) until M5.11: the third page is now used only up
    // to its last field (15.6, a smaller working memory), #C0 in the whole player.
    expect(game.compact.workSize).toBe(512 + 0xc0);
    expect(game.compactLite.workSize).toBe(512 + 0xc0);
    expect(game.stream.workSize).toBeGreaterThan(0);
    expect(game.stream.workSize).toBeLessThan(257);
    expect(() => players.placeGame(game.compact, 32768, 0xbd01)).toThrow();
  });
});

describe('the game build plays every test song as the app, at three addresses', () => {
  const ADDRESSES = [24576, 32768, 40000 + 77];
  const songs = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));
  for (const key of KEYS) {
    for (const [name, song0] of songs) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        it(`${key}: ${name} on the ${machine}`, () => {
          const song = onTarget(song0, machine);
          const data = dataFor(key, song);
          if (!data) return;          // a song this player cannot hold
          const want = appFrames(song);
          // A long stream does not fit at the higher address: those that
          // fit are run.
          const fits = ADDRESSES.filter((a) => workAfter(a, game[key].size + data.length) + game[key].workSize <= 65536);
          expect(fits.length).toBeGreaterThan(0);
          for (const origin of fits) {
            const work = workAfter(origin, game[key].size + data.length);
            const m = machineWith(key, data, origin, work, machine === 'ZX128' ? '128k' : 'pentagon');
            const run = z80.playFrames(m, { start: origin, play: origin + 3, frames: want.length });
            compare(run.frames, want, `${key} ${name} at ${origin}`);
          }
        });
      }
    }
  }
});

describe('Play keeps the game’s registers and never pages memory (section 3)', () => {
  for (const key of ALL_KEYS) {
    it(`${key}: the alternate set, IX, IY and the interrupt setting are unchanged; port #7FFD is never written`, () => {
      const song = onTarget(playerOf(key) === 'compactLite' ? pt3(PT3.find((f) => dataFor('compactLite', onTarget(pt3(f), 'ZX128')))) : fixture('effects'), 'ZX128');
      const data = dataFor(key, song);
      const origin = 32768;
      const work = workAfter(origin, game[key].size + data.length);
      const m = machineWith(key, data, origin, work);
      const kept = { a_prime: 0x12, b_prime: 0x34, c_prime: 0x56, d_prime: 0x78, e_prime: 0x9a, h_prime: 0xbc, l_prime: 0xde,
        ix: 0x1357, iy: 0x5c3a, imode: 2, iff1: 1, iff2: 1, i: 0x3f };
      const look = () => { const s = m.state(); const o = {}; for (const k of Object.keys(kept)) o[k] = s[k]; return o; };
      m.call(origin, { registers: kept });
      expect(look()).toEqual(kept);
      for (let i = 0; i < 400; i++) {
        m.call(origin + 3, { registers: kept });
        expect(look()).toEqual(kept);
      }
      m.call(origin + 6, { registers: kept });
      expect(look()).toEqual(kept);
      expect(m.pagings).toEqual([]);
    });

    it(`${key}: uses no more stack than the figure stated (${game[key].stack} bytes), on every test song`, () => {
      // Every test song the build can play, the whole song and its loop,
      // with the volume moving in a build that has the volume part.
      const songs = FIXTURES.map((n) => fixture(n)).concat(PT3.map((f) => pt3(f)));
      const fading = game[key].parts.includes('VOLUME');
      let deepest = 0;
      let played = 0;
      for (const song0 of songs) {
        const song = onTarget(song0, 'ZX128');
        const data = dataFor(key, song);
        if (!data) continue;
        played++;
        const origin = 32768;
        const work = workAfter(origin, game[key].size + data.length);
        const m = machineWith(key, data, origin, work);
        const TOP = 0x7f00;
        const depth = () => {
          let n = 0;
          for (let a = TOP - 2 - 1; a > TOP - 2 - 200; a--) if (m.peek(a) !== 0xa5) n = TOP - 2 - a;
          return n;
        };
        const fill = () => { for (let a = TOP - 2 - 200; a < TOP - 2; a++) m.poke(a, 0xa5); };
        const frames = appFrames(song).length;
        fill(); m.call(origin, { stack: TOP }); deepest = Math.max(deepest, depth());
        for (let i = 0; i < frames; i++) {
          if (fading && i % 7 === 0) { m.poke(origin + 12, (i * 5) % 16); m.poke(origin + 13, (i >> 3) % 3); }
          fill(); m.call(origin + 3, { stack: TOP }); deepest = Math.max(deepest, depth());
        }
        fill(); m.call(origin + 6, { stack: TOP }); deepest = Math.max(deepest, depth());
      }
      expect(played).toBeGreaterThan(1);
      // The return address the call itself puts on the stack is counted.
      expect(deepest + 2).toBeLessThan(game[key].stack + 1);
    });
  }

  it('the finished flag is 0 while playing and not 0 once a song with no loop has ended', () => {
    // The app's songs always loop; the data of both forms can also say
    // "no loop" (the stream packed with loops: false, the compact loop
    // position #FF), which is what is played here.
    const song = onTarget(fixture('tones'), 'ZX128');
    const p = core.sequenceSong(song);
    for (const key of ALL_KEYS) {
      let data;
      if (playerOf(key) === 'stream') data = streamBytes(packStream(p.frames, { loops: false, segmentLimit: 40000 }));
      else { data = Uint8Array.from(dataFor(key, song)); data[2] = 0xff; }
      const origin = 30000;
      const m = machineWith(key, data, origin, workAfter(origin, game[key].size + data.length));
      m.call(origin);
      expect(m.peek(origin + 9), key).toBe(0);
      let ended = -1;
      for (let i = 0; i < p.frames.length + 50 && ended < 0; i++) {
        m.call(origin + 3);
        if (m.peek(origin + 9) !== 0) ended = i;
      }
      expect(ended, key + ' ends').toBeGreaterThan(p.frames.length - 3);
      expect(m.ay.regs[7] & 0x3f, key + ' silent').toBe(0x3f);
      m.call(origin);
      expect(m.peek(origin + 9), key + ' after Start again').toBe(0);
    }
  });
});
// REUSE-IgnoreEnd
