// SPDX-License-Identifier: GPL-3.0-or-later
// The player trimmed to the song (EXP-011, roadmap M5.9;
// docs/specs/compact-player-spec.md 15.6 and 15.8): every Spectrum export
// carries only the parts of its player that its song uses. Each part a song
// does not use is left out by a switch in the player's source
// (compact.asm, stream.asm), the player is assembled in the app with those
// switches, and the trimmed player must play every test song exactly as the
// app does, on both machines, in the .tap and in the game build, and never
// be larger than the player the export carried before. Each switch, forced
// on a song that needs its part, is caught. REQ: EXP-008, EXP-011, FMT-003,
// FMT-006, NFR-005, ENG-010, ENG-011, LIC-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const players = App.players;
const bp = require('../../scripts/build-players.js');
const { onTarget, appFrames, fixture, pt3 } = require('../helpers/golden-songs.js');

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const RARE = [0xe1, 0xe2, 0xe3, 0xe4, 0xe5];

// Small songs that each use one part the test songs may not (or use it
// alone): spacing, a note off, a channel volume, slides of volume in a
// line, noise and envelope offsets, tone offsets, and event markers.
const n = (note, extra) => Object.assign({ note, sample: 0 }, extra || {});
function crafted() {
  const out = [];
  out.push(['spaced notes', songWith(core, { A: { 0: n(48), 4: n(50), 8: n(52), 12: n(53) }, B: { 0: n(60), 4: n(62), 8: n(64), 12: n(65) } })]);
  out.push(['a note off', songWith(core, { A: { 0: n(48), 3: { note: 'off' }, 6: n(55) } })]);
  out.push(['channel volumes', songWith(core, { A: { 0: n(48, { volume: 9 }), 5: n(50, { volume: 4 }) } })]);
  out.push(['a volume slide', songWith(core, { A: { 0: { note: 48, sample: 1 } } }, { samples: [sound([{ volume: 12, volumeSlide: -1 }, { volume: 12, volumeSlide: -1 }, { volume: 12 }], 2)] })]);
  out.push(['noise offsets', songWith(core, { A: { 0: { note: 48, sample: 1, noise: 4 } } },
    { samples: [sound([{ noise: true, noiseOffset: 3 }, { noise: true, noiseOffset: -2, offsetAccumulates: true }, { noise: true }], 1)] })]);
  out.push(['envelope offsets', songWith(core, { A: { 0: { note: 48, sample: 1, envelope: { shape: 8, period: 300 } } } },
    { samples: [sound([{ env: true, envOffset: 5 }, { env: true, envOffset: -3, offsetAccumulates: true }, { env: true }], 1)] })]);
  out.push(['tone offsets', songWith(core, { A: { 0: { note: 48, sample: 1 } } },
    { samples: [sound([{ pitch: 12 }, { pitch: -7, pitchAccumulates: true }, { pitch: 3 }], 1)] })]);
  const ev = songWith(core, { A: { 0: n(48), 8: n(52) } });
  ev.patterns[0].events = [{ row: 0, value: 7 }, { row: 9, value: 200 }];
  out.push(['event markers', ev]);
  return out;
}
const SONGS = FIXTURES.map((x) => [x, fixture(x)]).concat(PT3.map((f) => [f, pt3(f)]), crafted());

function compareFrames(actual, expected, what) {
  if (actual.length !== expected.length) throw new Error(what + ': ' + actual.length + ' frames, the app ' + expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}

// ---- what a song's data uses, read here independently of the exporter

// Extra bytes after each setting item; the speed pattern #ED has its count,
// then that many speeds (compact-player-spec.md 17.1).
const EXTRA = { 0xe0: 3, 0xe1: 3, 0xe2: 1, 0xe3: 1, 0xe4: 2, 0xe5: 3, 0xe6: 1, 0xe7: 1, 0xe8: 1 };
const extraAt = (d, at) => {
  const extra = d[at] === 0xed ? 1 + d[at + 1] : EXTRA[d[at]];
  // An item this walk does not know stops it with a clear error, never a loop.
  if (extra === undefined) throw new Error('unknown item #' + d[at].toString(16) + ' at ' + at);
  return extra;
};
function features(d) {
  const word = (at) => d[at] | (d[at + 1] << 8);
  const f = { fx: new Set(), items: new Set(), lineNoise: false, lineEnv: false, envOffset: false, offsets: false, line2: false, line4: false, volSlide: false };
  const tracks = new Set();
  for (let i = 0; i < d[1]; i++) for (let k = 0; k < 3; k++) tracks.add(word(word(5) + 6 * d[15 + i] + 2 * k));
  for (let at of tracks) {
    for (;;) {
      const b = d[at];
      if (b === 0xff) break;
      f.items.add(b);
      if (b >= 0xe0 && b <= 0xe6) f.fx.add(b);
      at += b >= 0xd1 && b <= 0xde ? 3 : b >= 0xe0 ? 1 + extraAt(d, at) : 1;
    }
  }
  for (let s = word(7); s < word(9); s += 2) {
    const at = word(s);
    const size = [1, 2, 4][d[at] >> 6];
    if (size === 2) f.line2 = true;
    if (size === 4) f.line4 = true;
    for (let l = 0; l <= (d[at] & 0x3f); l++) {
      const b0 = d[at + 2 + l * size];
      const b1 = size > 1 ? d[at + 3 + l * size] : 0;
      if (b0 & 0x20) f.lineNoise = true;
      if (b0 & 0x40) f.lineEnv = true;
      if (b1 & 0x1f) { f.offsets = true; if (!(b0 & 0x20)) f.envOffset = true; }
      if (b1 & 0xc0) f.volSlide = true;
    }
  }
  const any = (lo, hi) => [...f.items].some((b) => b >= lo && b <= hi);
  f.noiseItem = f.items.has(0xe7);
  f.events = f.items.has(0xe8);
  f.speedPattern = f.items.has(0xed);
  f.env = any(0xd0, 0xde);
  f.orn = any(0xa1, 0xaf);
  f.chvol = any(0xb0, 0xbf);
  f.spacing = any(0xc0, 0xcf);
  f.noteOff = f.items.has(0x60);
  return f;
}
// Whether a song with these features needs the part each switch leaves out.
const NEEDS = {
  NO_GLIDE: (f) => f.fx.has(0xe1), NO_LINE: (f) => f.fx.has(0xe2), NO_STEP: (f) => f.fx.has(0xe3), NO_ONOFF: (f) => f.fx.has(0xe4),
  NO_ENVSLIDE: (f) => f.fx.has(0xe5), NO_SLIDE: (f) => f.fx.has(0xe0) || f.fx.has(0xe1), NO_SPEED: (f) => f.fx.has(0xe6),
  NO_LINESTEP: (f) => f.fx.has(0xe2) || f.fx.has(0xe3), NO_ONOFFENV: (f) => f.fx.has(0xe4) || f.fx.has(0xe5), NO_FX: (f) => f.fx.size > 0,
  NO_NOISE: (f) => f.noiseItem || f.lineNoise, NO_ENV: (f) => f.env || f.lineEnv || f.envOffset || f.fx.has(0xe5),
  NO_OFFSETS: (f) => f.offsets, NO_ORN: (f) => f.orn || f.fx.has(0xe3), NO_LINE4: (f) => f.line4, NO_LINE2: (f) => f.line2 || f.line4,
  NO_VOLSLIDE: (f) => f.volSlide, NO_CHVOL: (f) => f.chvol, NO_SPACING: (f) => f.spacing, NO_NOTEOFF: (f) => f.noteOff,
  // The speed pattern #ED (17.1) is an item from #E0 up as well.
  NO_EVSKIP: (f) => f.events, NO_EITEMS: (f) => f.fx.size > 0 || f.noiseItem || f.events || f.speedPattern,
};

// The compact data of every song that the compact form holds, per machine.
const BUILT = {};
for (const [name, song] of SONGS) {
  for (const machine of ['ZX128', 'PENTAGON']) {
    const s = onTarget(song, machine);
    const b = F.buildCompact(s, { target: machine });
    if (b.ok) BUILT[name + '|' + machine] = { song: s, data: b.data, report: b.report, frames: appFrames(s) };
  }
}

function runProgram(build, data, count, model) {
  const m = z80.createMachine({ model });
  m.load(build.origin, build.bytes);
  m.load(build.labels.song, data);
  return z80.playFrames(m, { start: build.labels.start, play: build.labels.play, frames: count }).frames;
}
function runGame(build, data, count, model) {
  const m = z80.createMachine({ model });
  m.load(build.origin, build.bytes);
  m.load(build.origin + build.labels.song, data);
  for (let a = build.work; a < build.work + build.workSize; a++) m.poke(a, 0x5a);
  return z80.playFrames(m, { start: build.origin, play: build.origin + 3, frames: count }).frames;
}

describe('which parts a song needs (section 15.6)', () => {
  it('every test song the compact form holds is read, and the crafted songs cover every switch', () => {
    expect(Object.keys(BUILT).length).toBeGreaterThan(30);
    const needed = new Set();
    for (const b of Object.values(BUILT)) {
      const f = features(b.data);
      for (const [name, needs] of Object.entries(NEEDS)) if (needs(f)) needed.add(name);
    }
    expect(bp.COMPACT_SWITCHES.filter((x) => !needed.has(x))).toEqual([]);
    expect(Object.keys(NEEDS).sort()).toEqual(bp.COMPACT_SWITCHES.slice().sort());
  });

  it('the exporter leaves out every part the song does not use, and none it does (program build)', () => {
    for (const [key, b] of Object.entries(BUILT)) {
      const f = features(b.data);
      const want = bp.COMPACT_SWITCHES.filter((x) => !NEEDS[x](f));
      expect(F.compactSwitches(F.compactUses(b.data), { game: false }).slice().sort(), key).toEqual(want.slice().sort());
    }
  });

  it('in a game build, NO_EVSKIP is never used and NO_EITEMS follows the event marker part', () => {
    for (const [key, b] of Object.entries(BUILT)) {
      const f = features(b.data);
      const g = F.compactSwitches(F.compactUses(b.data), { game: true, events: f.events });
      expect(g, key).not.toContain('NO_EVSKIP');
      expect(g.includes('NO_EITEMS'), key).toBe(!NEEDS.NO_EITEMS(f));
    }
  });
});

describe('the trimmed compact player plays every test song as the app (15.8 test 1)', () => {
  for (const [key, b] of Object.entries(BUILT)) {
    const [name, machine] = key.split('|');
    it(`${name} on the ${machine}: the program build and the game build`, () => {
      const uses = F.compactUses(b.data);
      // The setting items the data uses are in the build, as the exporter
      // builds it (the speed pattern, 17.3).
      const items = F.compactItems(uses);
      const prog = F.buildPlayer('compact', { switches: F.compactSwitches(uses, { game: false }).concat(items) });
      compareFrames(runProgram(prog, b.data, b.frames.length, MODEL[machine]), b.frames, key + ' program');
      const ev = uses.events;
      const sw = F.compactSwitches(uses, { game: true, events: ev }).concat(items);
      const origin = 30000 + (name.length * 37) % 2000;
      const work = Math.ceil((origin + 4096 + b.data.length) / 256) * 256;
      const g = F.buildPlayer('compact', { game: true, events: ev, switches: sw, origin, work });
      compareFrames(runGame(g, b.data, b.frames.length, MODEL[machine]), b.frames, key + ' game');
    });
  }
});

describe('never larger (15.8 test 3)', () => {
  it('each trimmed build is no larger than the full or lite player the export carried before, program and game', () => {
    for (const [key, b] of Object.entries(BUILT)) {
      const uses = F.compactUses(b.data);
      const lite = !b.report.effects.some((e) => RARE.includes(e));
      const before = lite ? players.compactLite : players.compact;
      const prog = F.buildPlayer('compact', { switches: F.compactSwitches(uses, { game: false }) });
      expect(prog.size, key).toBeLessThan(before.size + 1);
      const ev = uses.events;
      const g = F.buildPlayer('compact', { game: true, events: ev, switches: F.compactSwitches(uses, { game: true, events: ev }) });
      const was = players.game[(lite ? 'compactLite' : 'compact') + (ev ? 'Events' : '')];
      expect(g.size, key).toBeLessThan(was.size + 1);
      expect(g.stack, key).toBe(was.stack);
    }
  });

  it('with no part left out, the build is the full player, byte for byte', () => {
    const full = F.buildPlayer('compact', { switches: [] });
    expect(full.hex).toBe(players.compact.hex);
    expect(full.full).toBe(players.compact.size);
  });
});

describe('each switch, broken on purpose, is caught (15.8 test 2)', () => {
  for (const name of bp.COMPACT_SWITCHES) {
    it(`${name} forced on a song that needs its part changes what the player plays`, () => {
      const entry = Object.entries(BUILT).find(([, b]) => NEEDS[name](features(b.data)));
      expect(!!entry, 'a test song needing ' + name).toBe(true);
      const [key, b] = entry;
      const uses = F.compactUses(b.data);
      const machine = key.split('|')[1];
      const sw = F.compactSwitches(uses, { game: false }).concat([name]);
      // Caught: the player cannot be built that way, or it plays something
      // else, or it does not return.
      let caught = false;
      try {
        const build = F.buildPlayer('compact', { switches: sw });
        compareFrames(runProgram(build, b.data, b.frames.length, MODEL[machine]), b.frames, key);
      } catch { caught = true; }
      expect(caught, name + ' on ' + key).toBe(true);
    });
  }
});

describe('the trimmed stream player', () => {
  const streamSongs = SONGS.slice(0, 7);
  it('plays the stream form of the test songs as the app, program and game build, on both machines', () => {
    for (const [name, song0] of streamSongs) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const song = onTarget(song0, machine);
        const p = core.sequenceSong(song);
        const packed = F.packStream(p.frames, { loopFrame: p.loopFrame, segmentLimit: 30000 });
        const data = F.streamBytes(packed);
        const want = appFrames(song);
        const prog = F.buildPlayer('stream', { switches: F.streamSwitches({ repeats: packed.repeats, banked: false, events: false }) });
        compareFrames(runProgram(prog, data, want.length, MODEL[machine]), want, name + ' stream program');
        expect(prog.size).toBeLessThan(players.stream.size + 1);
        // The working memory after the block, clear of the song's data.
        const work = Math.ceil((24576 + 400 + data.length) / 256) * 256;
        const g = F.buildPlayer('stream', { game: true, switches: F.streamSwitches({ repeats: packed.repeats, banked: false, game: true }), origin: 24576, work });
        compareFrames(runGame(g, data, want.length, MODEL[machine]), want, name + ' stream game');
        expect(g.size).toBeLessThan(players.game.stream.size + 1);
      }
    }
  });

  it('a stream without Repeat items leaves them out; one with them keeps them, and forcing NO_REPEAT on it is caught', () => {
    const song = onTarget(pt3(PT3[0]), 'ZX128');
    const p = core.sequenceSong(song);
    const packed = F.packStream(p.frames, { loopFrame: p.loopFrame, segmentLimit: 30000 });
    expect(packed.repeats).toBeGreaterThan(0);
    expect(F.streamSwitches({ repeats: packed.repeats, banked: false })).not.toContain('NO_REPEAT');
    const plain = F.packStream(p.frames.slice(0, 40), { loopFrame: 0, segmentLimit: 30000, repeats: false });
    expect(F.streamSwitches({ repeats: plain.repeats, banked: false })).toContain('NO_REPEAT');
    const want = appFrames(song);
    const broken = F.buildPlayer('stream', { switches: ['NO_REPEAT', 'NO_BANKS', 'NO_EVSKIP'] });
    let caught = false;
    try { compareFrames(runProgram(broken, F.streamBytes(packed), want.length, '128k'), want, 'broken'); } catch { caught = true; }
    expect(caught).toBe(true);
  });
});

describe('the exports carry the trimmed player', () => {
  it('the .tap: its code block is the trimmed program build and the song, and the ready check says how much was left out', () => {
    for (const [name, song] of SONGS.slice(0, 11)) {
      const r = F.exportTap(song, { target: 'ZX128', name: 'x' });
      expect(r.ok, name).toBe(true);
      const sp = r.spectrum;
      // A packed code block (since M5.11) is looked at unpacked.
      const block = z80.readTap(r.bytes)[3].data;   // after the loader, before the screen (EXP-015)
      const code = r.packed ? F.unpackBytes(block.subarray(0, r.packed.packed)).bytes : block;
      expect(Array.from(code.subarray(0, sp.playerBuild.size)), name).toEqual(Array.from(sp.playerBuild.bytes));
      // After the player and the song: the song bar (EXP-015), which sp.bytes does not count.
      expect(sp.bytes + r.bar.size, name).toBe(code.length);
      const note = r.notes.find((x) => x.id === 'trimmed');
      const full = sp.form === 'compact' ? players.compact.size : players.stream.size;
      // What the trimming left out is counted without the program's call of the song bar (barCall, 3 bytes).
      const own = sp.playerBuild.size - (sp.playerBuild.barCall || 0);
      expect(sp.playerBuild.barCall, name).toBe(3);
      if (own < full) expect(note, name).toEqual({ id: 'trimmed', values: { n: full - own } });
      else expect(note, name).toBe(undefined);
    }
  });

  it('the .asm and binary: the binary is the trimmed game build placed at the address, then the song; the text assembles to exactly the binary', () => {
    const t = (id, v) => id + (v ? JSON.stringify(v) : '');
    for (const [name, song] of SONGS.slice(0, 11)) {
      const g = F.exportGame(song, { target: 'ZX128', address: 33000, t });
      expect(g.ok, name).toBe(true);
      const r = g.game;
      expect(Array.from(r.bin.subarray(0, r.playerBuild.size)), name).toEqual(Array.from(r.playerBuild.bytes));
      const text = new TextDecoder().decode(g.asm).replace(/^music_work EQU \d+$/m, 'music_work EQU ' + r.work);
      if (z80.haveAssembler('the trimmed .asm export against sjasmplus')) {
        const made = z80.assemble('        ORG ' + r.address + '\n' + text).bytes;
        expect(Array.from(made), name).toEqual(Array.from(r.bin));
      }
      if (z80.pasmoPath()) expect(Array.from(z80.assemblePasmo('        ORG ' + r.address + '\n' + text)), name).toEqual(Array.from(r.bin));
    }
  });
});
