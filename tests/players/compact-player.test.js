// SPDX-License-Identifier: GPL-3.0-or-later
// The compact player (src/players/compact.asm, 0BSD), run in the test-only
// Z80 core, against the app's register frames: docs/specs/compact-player-spec.md
// v1.2, section 12. REQ: EXP-001, EXP-004, EXP-005, EXP-008, FMT-003,
// LIC-005, NFR-005, ENG-010, ENG-011.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { timeReport } = require('../helpers/frame-time.js');
const { songWith, sound, readTracks } = require('../helpers/compact-songs.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/formats/game.js');
load('src/players/index.js');
load('src/players/compact-bin.js');
load('src/players/compact-lite-bin.js');
const { buildCompact, playCompact } = App.formats;
const core = App.core;
const player = App.players.compact;
const L = player.labels;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const TARGETS = [['ZX128', '128k'], ['PENTAGON', 'pentagon']];

// What the app plays on the machine (core.onMachine: the song keeps its
// tempo there, EDT-020): the song once and its loop twice more; or, for a
// loop that does not settle, as far as the sequencer's frames go (the loop
// played a second time), since the third time differs by definition.
function appFrames(song, target) {
  const p = core.sequenceSong(core.onMachine(song, target));
  if (!p.loop.settles) return { frames: p.frames, played: p };
  const again = p.frames.slice(p.loopFrame);
  return { frames: p.frames.concat(again, again), played: p };
}

// The player for the data: the prebuilt one (full, or lite with its
// defines), or, where the data uses a setting item the prebuilt builds
// leave out (the speed pattern, 17.3), the same build with that item in,
// as the exporter picks it.
function playerFor(data, lite) {
  const items = App.formats.compactItems(App.formats.compactUses(data));
  const prebuilt = lite ? App.players.compactLite : player;
  if (!items.length) return { origin: prebuilt.origin, bytes: App.players.bytesOf(prebuilt), labels: prebuilt.labels };
  const defines = lite ? ['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE'] : [];
  const p = App.formats.buildPlayer('compact', { switches: defines.concat(items), game: false, events: false });
  return { origin: p.origin, bytes: p.bytes, labels: p.labels };
}

function runZ80(data, count, model, lite) {
  const p = playerFor(data, lite);
  const m = z80.createMachine({ model });
  m.load(p.origin, p.bytes);
  m.load(p.labels.song, data);
  return Object.assign(z80.playFrames(m, { start: p.labels.start, play: p.labels.play, frames: count }), { machine: m });
}

function compare(actual, expected, what) {
  expect(actual.length, what).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what || ''} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}

// Builds the compact form, then checks the Z80 player against the app.
function check(song, target, model, opts) {
  const built = buildCompact(song, Object.assign({ target }, opts || {}));
  if (!built.ok) throw new Error('the compact form refused the song: ' + built.reason);
  const want = appFrames(song, target).frames;
  compare(built.frames, want, 'app model');
  const run = runZ80(built.data, want.length, model);
  compare(run.frames, want, 'Z80');
  return { built, run };
}

// moved: the song is set on another machine, so it plays there with its
// tempo kept (core.onMachine), not its own speeds.
const times = [];       // { song, machine, longest, moved }: the full player
const liteTimes = [];   // the same for the lite player

describe('the prebuilt player', () => {
  it('is 0BSD, assembled from its source, and holds no text', () => {
    expect(readFileSync('src/players/compact-bin.js', 'utf8')).toMatch(/^\/\/ SPDX-License-Identifier: 0BSD/);
    expect(readFileSync('src/players/compact.asm', 'utf8')).toMatch(/^; SPDX-License-Identifier: 0BSD/);
    const text = Buffer.from(App.players.bytesOf(player)).toString('latin1');
    for (const word of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', '(c)', 'Spectrum', 'player']) expect(text).not.toContain(word);
  });

  it('matches a fresh assembly of compact.asm (when the assembler is installed)', () => {
    if (!z80.haveAssembler('the compact player rebuild check')) return;
    const { build, PLAYERS } = require('../../scripts/build-players.js');
    const fresh = build(PLAYERS.find((p) => p.key === 'compact'), 'x').text;
    const hexOf = (t) => t.match(/hex: \(([\s\S]*?)\),/)[1].replace(/[\s'+]/g, '');
    expect(hexOf(fresh)).toBe(player.hex);
  });

  it('keeps its working memory out of the file, above the song data', () => {
    expect(L.work_area).toBe(0xbd00);
    expect(player.origin + player.size).toBe(L.song);
  });
});

describe('smaller builds, for measuring (section 13, point 2)', () => {
  it('the app’s rules say which effects a song plays', () => {
    const built = buildCompact(fixture('effects'), { target: 'ZX128' });
    const seen = new Set();
    playCompact(built.data, built.frames.length, (name, v) => { if (name === 'effect') seen.add(v); });
    expect([...seen].sort()).toEqual([0xe0, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6]);
  });

  it('a build without glide, envelope slide, sound-line, ornament-step and on-off is smaller and plays a song using none of them as the app', () => {
    if (!z80.haveAssembler('the compact player rebuild check')) return;
    const names = ['NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_GLIDE', 'NO_ENVSLIDE'];
    const asmOf = (list) => z80.assemble(list.map((n) => '        define  ' + n + '\n').join('') + readFileSync('src/players/compact.asm', 'utf8'));
    const smaller = asmOf(names);
    expect(smaller.labels.song - smaller.labels.program).toBeLessThan(player.size - 300);
    const song = pt3('moonlight.pt3');
    const built = buildCompact(song, { target: 'ZX128' });
    // The items the data uses are in the build, as the exporter picks it (17.3).
    const asm = asmOf(names.concat(App.formats.compactItems(App.formats.compactUses(built.data))));
    const size = asm.labels.song - asm.labels.program;
    const want = appFrames(song, 'ZX128').frames;
    const m = z80.createMachine({ model: '128k' });
    m.load(asm.labels.program, asm.bytes.slice(0, size));
    m.load(asm.labels.song, built.data);
    compare(z80.playFrames(m, { start: asm.labels.start, play: asm.labels.play, frames: want.length }).frames, want, 'smaller build');
  });
});

describe('the lite player (section 10.4)', () => {
  const lite = App.players.compactLite;
  const RARE = [0xe1, 0xe2, 0xe3, 0xe4, 0xe5];

  it('is prebuilt, 0BSD, the same source without the five rarer effects, and holds no text', () => {
    expect(readFileSync('src/players/compact-lite-bin.js', 'utf8')).toMatch(/^\/\/ SPDX-License-Identifier: 0BSD/);
    const text = Buffer.from(App.players.bytesOf(lite)).toString('latin1');
    for (const word of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', '(c)', 'Spectrum', 'player']) expect(text).not.toContain(word);
    expect(lite.source).toBe('compact.asm');
    if (!z80.haveAssembler('the compact player rebuild check')) return;
    const { build, PLAYERS } = require('../../scripts/build-players.js');
    const p = PLAYERS.find((x) => x.key === 'compactLite');
    expect(p.defines).toEqual(['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE']);
    const hexOf = (t) => t.match(/hex: \(([\s\S]*?)\),/)[1].replace(/[\s'+]/g, '');
    expect(hexOf(build(p, 'x').text)).toBe(lite.hex);
  });

  it('is smaller than the full player, at the same address, with its working memory in the same place', () => {
    expect(lite.size).toBeLessThan(player.size - 300);
    expect(lite.origin).toBe(player.origin);
    expect(lite.labels.work_area).toBe(0xbd00);
    expect(lite.origin + lite.size).toBe(lite.labels.song);
  });

  it('the exporter reports the effects a song plays', () => {
    const built = buildCompact(fixture('effects'), { target: 'ZX128' });
    expect(built.report.effects).toEqual([0xe0, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6]);
    expect(buildCompact(pt3('moonlight.pt3'), { target: 'ZX128' }).report.effects).toEqual([0xe0]);
  });

  let played = 0;
  for (const [target, model] of TARGETS) {
    for (const [name, song] of [...FIXTURES.map((n) => [n, () => fixture(n)]), ...PT3.map((f) => [f, () => pt3(f)])]) {
      it(`${name} on the ${model}, if it needs none of the five: every frame as the app`, () => {
        const s = song();
        const built = buildCompact(s, { target });
        if (built.report.effects.some((e) => RARE.includes(e))) return;
        if (target === 'ZX128' && name.endsWith('.pt3')) played++;
        const want = appFrames(s, target).frames;
        const run = runZ80(built.data, want.length, model, true);
        compare(run.frames, want, 'lite');
        liteTimes.push({ song: name.replace('.pt3', ''), machine: model, longest: run.longest, moved: s.target.machine !== target });
      });
    }
  }
  it('plays 4 of the six real songs', () => { expect(played).toBe(4); });
});

describe('player against app, for both the 128K and the Pentagon (section 12)', () => {
  for (const [target, model] of TARGETS) {
    for (const name of FIXTURES) {
      it(`${name} on the ${model}: every frame of the song and three times round the loop`, () => {
        const song = fixture(name);
        const { run } = check(song, target, model);
        times.push({ song: name, machine: model, longest: run.longest, moved: song.target.machine !== target });
      });
    }
  }
});

describe('the six real PT3 songs (section 12)', () => {
  for (const [target, model] of TARGETS) {
    for (const file of PT3) {
      it(`${file} on the ${model}: imported, made compact, every frame equals the app`, () => {
        const song = pt3(file);
        const { run } = check(song, target, model);
        times.push({ song: file.replace('.pt3', ''), machine: model, longest: run.longest, moved: song.target.machine !== target });
      });
    }
  }
});

describe('a loop that does not settle (section 11)', () => {
  it('Proper Summer, whose loop never repeats exactly, plays its loop twice as the app does', () => {
    const song = pt3('proper_summer.pt3');
    const { built } = check(song, 'ZX128', '128k');
    expect(built.report.loopCarried).toBe(true);
    expect(built.report.loopSettles).toBe(false);
    // The loop's positions are written a second time and the loop goes to that copy.
    expect(built.report.positions).toBe(song.positions.length * 2 - song.loopPosition);
  });

  it('a slide carried over the loop point: the loop positions are doubled and the player follows', () => {
    // Channel B's slide starts on row 2 and no note on B stops it at the loop point.
    const song = songWith(core, { A: { 0: { note: 60 } }, B: { 2: { note: 50, effects: [{ type: 'slide', delay: 1, step: 5 }] } } }, { rows: 8 });
    const { built } = check(song, 'ZX128', '128k');
    expect(built.report.loopCarried).toBe(true);
    expect(built.report.positions).toBe(2);
  });
});

describe('every item (section 5), each in a small song', () => {
  const wobble = sound([{ volume: 12, noise: true, noiseOffset: 3, offsetAccumulates: true, volumeSlide: -1 },
    { volume: 15, env: true, envOffset: -2, pitch: 7, pitchAccumulates: true }, { volume: 9, tone: false, noise: true }], 1);
  const orn = { name: '', loop: 1, steps: [0, 4, 7, 12] };
  const cases = [
    ['a note', { A: { 0: { note: 60 } } }, [60 - 24]],
    ['a note off', { A: { 0: { note: 60 }, 4: { note: 'off' } } }, [0x60]],
    ['an empty row with a setting', { A: { 0: { note: 60 }, 3: { volume: 9 } } }, [0x61]],
    // After an empty row with a setting no spacing follows, so rows 2 to 14 must be a run.
    ['a run of empty rows', { A: { 0: { note: 60 }, 1: { volume: 9 }, 15: { note: 62 } } }, [0x60 + 13]],
    ['a sound', { A: { 0: { note: 60, sample: 1 }, 8: { note: 62, sample: 0 } } }, [0x81, 0x80], { samples: [wobble] }],
    ['an ornament, and no ornament', { A: { 0: { note: 60, ornament: 1 }, 6: { note: 62, ornament: 0 } } }, [0xa1, 0xa0], { ornaments: [orn] }],
    ['a channel volume', { A: { 0: { note: 60, volume: 7 } } }, [0xb1]],
    ['spacing', { A: { 0: { note: 60 }, 4: { note: 62 }, 8: { note: 64 }, 12: { note: 65 } } }, [0xc3]],
    ['envelope on and off', { A: { 0: { note: 48, sample: 1, envelope: { shape: 10, period: 300 } }, 8: { note: 50, envelope: 'off' } } }, [0xda, 0xd0], { samples: [wobble] }],
    ['a tone slide', { A: { 0: { note: 60, effects: [{ type: 'slide', delay: 2, step: -9 }] }, 8: { note: 'off' } } }, [0xe0]],
    ['a glide', { A: { 0: { note: 60 }, 4: { note: 67, effects: [{ type: 'portamento', delay: 1, step: 20 }] }, 12: { note: 55, effects: [{ type: 'portamento', delay: 2, step: 30 }] } } }, [0xe1]],
    ['a sound line', { A: { 0: { note: 60, sample: 1, effects: [{ type: 'samplePosition', line: 2 }] } } }, [0xe2], { samples: [wobble] }],
    ['a sound line before its last', { A: { 0: { note: 60, sample: 1, effects: [{ type: 'samplePosition', line: 1 }] } } }, [0xe2], { samples: [wobble] }],
    ['an ornament step', { A: { 0: { note: 60, ornament: 1, effects: [{ type: 'ornamentPosition', step: 2 }] } } }, [0xe3], { ornaments: [orn] }],
    ['on and off', { A: { 0: { note: 60, effects: [{ type: 'onOff', on: 2, off: 3 }] }, 10: { note: 'off' } } }, [0xe4]],
    ['an envelope slide', { A: { 0: { note: 48, sample: 1, envelope: { shape: 12, period: 40 }, effects: [{ type: 'envelopeSlide', delay: 1, step: 3 }] } } }, [0xe5], { samples: [wobble] }],
    // A plain speed plays as it is on the machine the song is set on (#E6);
    // on the other, the song keeps its tempo (EDT-020): a run of speeds (#ED).
    ['a speed', { A: { 0: { note: 60 }, 4: { note: 62, effects: [{ type: 'speed', frames: 5 }] } } }, { ZX128: [0xe6], PENTAGON: [0xed] }],
    ['a speed, in a song set on the Pentagon', { A: { 0: { note: 60 }, 4: { note: 62, effects: [{ type: 'speed', frames: 5 }] } } }, { ZX128: [0xed], PENTAGON: [0xe6] }, { machine: 'PENTAGON' }],
    ['a noise', { A: { 0: { note: 60, sample: 1, noise: 9 } } }, [0xe7], { samples: [wobble] }],
  ];
  for (const [what, cells, bytes, opts] of cases) {
    it(what, () => {
      const song = songWith(core, cells, opts);
      if (opts && opts.machine) song.target.machine = opts.machine;
      for (const [target, model] of TARGETS) {
        const { built } = check(song, target, model);
        const items = readTracks(built.data).items;
        for (const b of Array.isArray(bytes) ? bytes : bytes[target]) expect(items.has(b), `item #${b.toString(16)} in the tracks on the ${model}`).toBe(true);
      }
    });
  }
});

describe('the smallest choice (sections 1 and 11)', () => {
  it('keeps no unused sound, ornament, pattern, note or volume row, and each track once', () => {
    const unused = sound([{ volume: 3 }]);
    const song = songWith(core, [
      { A: { 0: { note: 60, volume: 12, sample: 0 } }, B: { 0: { note: 60, volume: 12, sample: 0 } } },
      { A: { 0: { note: 64 } } },
      { A: { 0: { note: 60, volume: 12, sample: 0 } }, B: { 0: { note: 60, volume: 12, sample: 0 } } },
    ], { patterns: 3, positions: [0, 2], samples: [unused], ornaments: [{ name: '', loop: 0, steps: [5] }] });
    const { built } = check(song, 'ZX128', '128k');
    const r = built.report;
    expect(r.sounds).toBe(1);               // the unused second sound is left out
    expect(r.ornaments).toBe(0);            // so is the unused ornament
    expect(r.patterns).toBe(1);             // patterns 0 and 2 are the same; 1 is never played
    expect(r.volumeRows).toBe(2);           // full volume and 12
    expect(r.notes).toBe(1);                // only note 60 is ever looked up
    const { tracks } = readTracks(built.data);
    expect(new Set(tracks).size).toBe(tracks.length);
  });

  it('two identical sounds are stored once', () => {
    const twin = sound([{ volume: 11, pitch: 3 }, { volume: 7 }], 0);
    const song = songWith(core, { A: { 0: { note: 60, sample: 1 } }, B: { 0: { note: 64, sample: 2 } } }, { samples: [twin, JSON.parse(JSON.stringify(twin))] });
    const { built } = check(song, 'ZX128', '128k');
    expect(built.report.sounds).toBe(1);
  });

  it('for each test song, every stored sound, ornament, note and volume row is used, and each track appears once', () => {
    for (const s of [...FIXTURES.map(fixture), ...PT3.map(pt3)]) {
      const built = buildCompact(s, { target: 'ZX128' });
      const { tracks } = readTracks(built.data);
      expect(new Set(tracks).size).toBe(tracks.length);
      const looked = new Set();
      playCompact(built.data, built.frames.length, (name, v) => { if (name === 'note') looked.add(v); });
      expect(Math.min(...looked)).toBe(0);
      expect(Math.max(...looked)).toBe(built.report.notes - 1);
    }
  });
});

describe('alternative encodings (section 12)', () => {
  it('the same song with and without spacing and runs plays identically', () => {
    for (const s of [fixture('tones'), fixture('effects'), pt3('moonlight.pt3')]) {
      const short = buildCompact(s, { target: 'ZX128' });
      const plain = buildCompact(s, { target: 'ZX128', spacing: false, runs: false });
      expect(plain.ok).toBe(true);
      expect(plain.data.length).toBeGreaterThan(short.data.length);
      const items = readTracks(plain.data).items;
      for (const b of items) expect(b >= 0x62 && b <= 0x7f, 'a run in the plain form').toBe(false);
      for (const b of items) expect(b > 0xc0 && b <= 0xcf, 'spacing in the plain form').toBe(false);
      compare(runZ80(plain.data, short.frames.length).frames, short.frames, 'plain');
      compare(runZ80(short.data, short.frames.length).frames, short.frames, 'short');
    }
  });
});

describe('short channel tracks (section 4)', () => {
  it('a pattern whose B and C tracks end early plays empty rows to the end of the pattern', () => {
    const song = songWith(core, [
      { A: { 0: { note: 60 }, 15: { note: 61 } }, B: { 0: { note: 48 } }, C: { 1: { note: 72 } } },
      { A: { 0: { note: 62 } }, B: { 8: { note: 49 } } },
    ], { patterns: 2, positions: [0, 1] });
    const { built } = check(song, 'ZX128', '128k');
    const d = built.data;
    const word = (at) => d[at] | (d[at + 1] << 8);
    const b = word(word(5) + 2);
    // Channel B's track in pattern 0: the note and the end mark, no empty rows.
    expect([d[b], d[b + 1]]).toEqual([48 - 24, 0xff]);
  });
});

describe('processor state (stream-player-spec.md 5.2, point 3)', () => {
  it('Play leaves the alternate registers, IX, IY and the interrupt setting as they were', () => {
    const built = buildCompact(pt3('proper_summer.pt3'), { target: 'ZX128' });
    const m = z80.createMachine();
    m.load(player.origin, App.players.bytesOf(player));
    m.load(L.song, built.data);
    m.call(L.start);
    const keep = ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'i', 'iff1', 'iff2', 'imode'];
    m.setRegisters({ a_prime: 1, b_prime: 2, c_prime: 3, d_prime: 4, e_prime: 5, h_prime: 6, l_prime: 7, ix: 0x1234, iy: 0x5c3a, iff1: 1, iff2: 1, imode: 1 });
    const before = m.state();
    for (let i = 0; i < 3000; i++) {
      m.call(L.play);
      const after = m.state();
      for (const k of keep) if (after[k] !== before[k]) throw new Error(`frame ${i}: ${k} changed`);
      if (JSON.stringify(after.flags_prime) !== JSON.stringify(before.flags_prime)) throw new Error(`frame ${i}: F' changed`);
    }
  });

  it('Stop silences the chip and the finished flag stays 0 while the song loops', () => {
    const built = buildCompact(fixture('tones'), { target: 'ZX128' });
    const run = runZ80(built.data, 50);
    const w = run.machine.call(L.stop).writes;
    expect(w).toEqual([{ reg: 7, value: 0x3f }, { reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }]);
    expect(run.machine.peek(L.finished)).toBe(0);
  });
});

describe('size and time (section 12)', () => {
  // Never fails on time (NFR-005 is a figure until the game build sets its
  // need): prints the slowest frame of every test song, with a warning
  // above 15% of a frame, which the test runner repeats in its summary.
  it('records the player size, each song\'s data size and the slowest frame of every test song', () => {
    const sizes = [...FIXTURES.map((n) => [n, fixture(n)]), ...PT3.map((f) => [f.replace('.pt3', ''), pt3(f)])]
      .map(([n, s]) => `${n} ${buildCompact(s, { target: 'ZX128' }).data.length}`);
    console.log(`NOTE: compact player: ${player.size} bytes of code, lite ${App.players.compactLite.size}, working memory 3 pages at #BD00; ` +
      `data in bytes: ${sizes.join(', ')}`);
    for (const line of [...timeReport('compact player', times), ...timeReport('lite compact player', liteTimes)]) console.log(line);
    expect(times.length).toBe(2 * (FIXTURES.length + PT3.length));
    expect(liteTimes.length).toBeGreaterThan(0);
  });

  // The figures measured on the runs above, every test song on both
  // machines [M, 3 December 2026, the test-only core]: a change to the
  // player may lower them; raising them needs a ruling, never a quiet edit.
  // Before the savings of 3 December 2026 (twelve, none a format change: the
  // register writes by OUTI among them): slowest 10,217 T full and 9,784 T
  // lite, 1,930 and 1,548 bytes.
  // slowest and liteSlowest hold for every song playing its own speeds on
  // the machine it is set on: the data they were measured on.
  // A song moved to a machine of another frame rate keeps its tempo there
  // (EDT-020), as a run of speeds: other data, measured on its own
  // [M, 4 December 2026, the test-only core]: the PT3 songs on the 128K,
  // slowest enchanted_woods 9,959 T full (the #ED build) and timeup
  // 9,315 T lite. Until 4 December these runs played the files' own speeds
  // and came under slowest and liteSlowest.
  // The end keys (EXP-015, 29 December 2026) put 12 bytes into the program
  // block, which sits before Start and Play: Play's code is unchanged, the
  // song after the player moves by 12 bytes, and a branch that depends on
  // where the data sits (a page crossing) costs 1 T more: the slowest frame
  // of the lite player, timeup on the Pentagon, goes from 9,190 to 9,191 T
  // [M, 30 December 2026, the test-only core]; 1,900 -> 1,912 and
  // 1,518 -> 1,530 bytes [M, src/players/players.json].
  const MEASURED = { slowest: 9624, liteSlowest: 9191, movedSlowest: 9959, movedLiteSlowest: 9315, size: 1912, liteSize: 1530 };
  const slowest = (list, moved) => Math.max(...list.filter((t) => t.moved === moved).map((t) => t.longest));
  it('takes no longer and is no larger than the figures measured', () => {
    expect(times.length).toBe(2 * (FIXTURES.length + PT3.length));
    expect(slowest(times, false), 'slowest frame, full').toBeLessThan(MEASURED.slowest + 1);
    expect(slowest(liteTimes, false), 'slowest frame, lite').toBeLessThan(MEASURED.liteSlowest + 1);
    expect(slowest(times, true), 'slowest frame, full, songs moved to another machine').toBeLessThan(MEASURED.movedSlowest + 1);
    expect(slowest(liteTimes, true), 'slowest frame, lite, songs moved to another machine').toBeLessThan(MEASURED.movedLiteSlowest + 1);
    expect(player.size, 'bytes, full').toBeLessThan(MEASURED.size + 1);
    expect(App.players.compactLite.size, 'bytes, lite').toBeLessThan(MEASURED.liteSize + 1);
  });
});
// REUSE-IgnoreEnd
