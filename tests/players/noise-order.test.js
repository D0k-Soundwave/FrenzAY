// SPDX-License-Identifier: GPL-3.0-or-later
// The noise order in the compact form (compact-player-spec.md section 20,
// XAY 1.10): a song naming an order other than A, B, C carries one header
// flag (the layout byte's bit 2) and one byte, the order's index, written
// only where the order changes a frame; each of the six orders, three
// channels playing noise and changing, the song's loop, the header layouts,
// played by the player trimmed to the song, the game build and the "Any
// song" build in the test-only Z80 core on the 128K and the Pentagon, every
// frame as the app; the code only in players whose songs use it (EXP-011);
// a player with it plays a song without the flag in the default order; its
// time; and the compact form, .xay, .tap and game binary of an imported SQT
// song. REQ: EXP-001, EXP-008, EXP-011, NFR-005.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');

const App = load('src/formats/game.js');
load('src/formats/player-build.js');
for (const f of ['src/formats/stream.js', 'src/formats/spectrum.js', 'src/formats/sqt.js']) {
  if (fs.existsSync(path.join(__dirname, '../..', f))) load(f);
}
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const ORDERS = ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'];
const copy = (x) => JSON.parse(JSON.stringify(x));

function onMachine(song, machine) {
  const s = copy(song);
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  return s;
}
// Three hiss sounds with their own noise periods (5, 9, 13; the last moves
// its offset and keeps it), and the three channels starting and stopping
// at different rows over two patterns, the loop on the second.
const hiss = (lines) => sound(lines.map((l) => Object.assign({ tone: false, noise: true }, l)), 0);
function theSong(order, o) {
  const opts = o || {};
  const s = songWith(core, [
    { A: { 0: { note: 48, sample: 1 }, 6: { note: 'off' }, 10: { note: 50, sample: 1 } },
      B: { 2: { note: 55, sample: 3 }, 12: { note: 'off' } },
      C: { 0: { note: 60, sample: 2 }, 4: { note: 'off' }, 8: { note: 62, sample: 2 } } },
    { A: { 0: { note: 47, sample: 3 } }, B: { 3: { note: 57, sample: 1 }, 9: { note: 'off' } }, C: { 1: { note: 59, sample: 2 }, 7: { note: 60, sample: 1 } } }
  ], { patterns: 2, positions: [0, 1], loop: 1, speed: opts.speed || 2,
    samples: [hiss([{ noiseOffset: 5 }]), hiss([{ noiseOffset: 9, volume: 12 }, { noiseOffset: 9, volume: 10 }]),
      hiss([{ noiseOffset: 1, offsetAccumulates: true }, { noiseOffset: 2, offsetAccumulates: true }])] });
  if (order !== undefined) s.noiseOrder = order;
  const check = core.validateSong(s, { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return onMachine(s, opts.machine || 'ZX128');
}
function appFrames(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  return p.loop.settles ? p.frames.concat(again, again) : p.frames;
}
function same(actual, expected, what) {
  expect(actual.length, what).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} reg ${r}: got ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}
// Plays the song data `data` (or the song's own compact form) in the player
// with the switches given, or trimmed to the data.
function run(song, machine, how) {
  const h = how || {};
  const built = h.built || F.buildCompact(song, Object.assign({ target: machine }, h.options || {}));
  if (!built.ok) throw new Error('refused: ' + built.reason);
  const uses = F.compactUses(built.data);
  const game = !!h.game || !!h.any;
  let switches = h.switches || F.compactSwitches(uses, { game, events: false }).concat(F.compactItems(uses), h.extra || []);
  if (h.any) switches = F.COMPACT_ANY_PARTS.slice();
  const p = F.buildPlayer('compact', { switches, game, events: false, origin: game ? 30000 : undefined, work: game ? (h.work || 0xc000) : undefined });
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(p.origin, p.bytes);
  let songAt = game ? p.origin + p.labels.song : p.labels.song;
  if (h.any || switches.indexOf('SONG_ADDR') !== -1) {
    songAt = 0xa000;
    m.load(game ? p.origin + 15 : p.labels.song_address, [songAt & 0xff, songAt >> 8]);
  }
  m.load(songAt, built.data);
  const want = h.want || appFrames(song);
  const r = z80.playFrames(m, { start: game ? p.origin : p.labels.start, play: game ? p.origin + 3 : p.labels.play, frames: want.length });
  return { built, uses, switches, player: p, frames: r.frames, times: r.calls.map((c) => c.tstates), want };
}

describe('the noise order played by the Z80 player as the app plays it (section 20)', () => {
  it('each of the six orders, three channels playing noise, on both machines: the reference player, the program build, the game build and "Any song"', () => {
    for (const order of ORDERS) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const song = theSong(order, { machine });
        const what = `${order}, ${machine}`;
        const r = run(song, machine);
        same(r.built.frames, r.want, what + ', reference player');
        same(r.frames, r.want, what + ', Z80 program build');
        same(run(song, machine, { game: true }).frames, r.want, what + ', Z80 game build');
        same(run(song, machine, { any: true }).frames, r.want, what + ', Z80 "Any song" build');
        if (order === 'ABC') expect(r.switches, what).not.toContain('NOISEORD');
        else expect(r.switches, what).toContain('NOISEORD');
      }
    }
  });

  it('the orders really differ here: each changes register 6 against A, B, C', () => {
    const plain = appFrames(theSong());
    for (const order of ORDERS.slice(1)) {
      const s = theSong(order);
      expect(core.noiseOrderMatters(s), order).toBe(true);
      expect(appFrames(s).some((f, i) => f[6] !== plain[i][6]), order).toBe(true);
    }
  });

  it('with the header layouts: tracks numbered, the header without offsets, rows by rule, alone and together', () => {
    const forms = [{ form: { numbered: true } }, { form: { counts: true } }, { form: { numbered: true, counts: true } }, { rule: true },
      { form: { numbered: true, counts: true }, rule: true }];
    for (const options of forms) {
      for (const order of ['BCA', 'CBA']) {
        const song = theSong(order);
        const what = `${order}, ${JSON.stringify(options)}`;
        const r = run(song, 'ZX128', { options });
        same(r.built.frames, r.want, what + ', reference player');
        same(r.frames, r.want, what + ', Z80 program build');
        same(run(song, 'ZX128', { options, game: true }).frames, r.want, what + ', Z80 game build');
        same(run(song, 'ZX128', { options, any: true }).frames, r.want, what + ', Z80 "Any song" build');
        same(run(song, 'ZX128', { options, extra: ['SONG_ADDR'] }).frames, r.want, what + ', Z80 program build with the song apart');
      }
    }
  });

  it('player state held in its own code and the register writes in a loop change nothing', () => {
    const song = theSong('CAB');
    const want = appFrames(song);
    for (const extra of [['SELFSTATE'], ['LOOPREGS'], ['SELFSTATE', 'LOOPREGS']]) {
      same(run(song, 'ZX128', { extra }).frames, want, extra.join(' ') + ', program build');
      same(run(song, 'ZX128', { extra, game: true }).frames, want, extra.join(' ') + ', game build');
    }
  });

  it('the working memory at any byte', () => {
    const song = theSong('CBA');
    const want = appFrames(song);
    for (const work of [0xc000, 0xc001, 0xc0f3, 0xbf37]) same(run(song, 'ZX128', { game: true, work }).frames, want, 'working memory at ' + work);
  });
});

describe('what the exporter writes (section 20)', () => {
  it('the flag and the byte only where the order changes a frame: the byte just before the positions', () => {
    const r = F.buildCompact(theSong('CBA'), { target: 'ZX128' });
    expect(r.ok).toBe(true);
    const d = r.data;
    expect(d[4] & 0x80).toBe(0x80);
    expect(d[5] & 0x04).toBe(0x04);
    expect(d[15 + 1]).toBe(5);
    expect(r.report.noiseOrder).toBe(true);
    expect(F.compactUses(d).noiseOrder).toBe(true);
    expect(ORDERS.map((o) => { const b = F.buildCompact(theSong(o), { target: 'ZX128' }); return o === 'ABC' ? 0 : b.data[16]; })).toEqual([0, 1, 2, 3, 4, 5]);
    // An order that changes no frame (one channel playing noise at a time)
    // is not written: the data is byte for byte the song's without one.
    const quietCells = { A: { 0: { note: 48, sample: 1 }, 4: { note: 'off' } }, C: { 6: { note: 48, sample: 2 }, 12: { note: 'off' } } };
    const quiet = songWith(core, quietCells, { samples: [hiss([{ noiseOffset: 5 }]), hiss([{ noiseOffset: 9 }])] });
    quiet.noiseOrder = 'CBA';
    expect(core.noiseOrderMatters(quiet)).toBe(false);
    const plain = copy(quiet);
    delete plain.noiseOrder;
    const q = F.buildCompact(quiet, { target: 'ZX128' });
    expect(q.report.noiseOrder).toBe(false);
    expect(Array.from(q.data)).toEqual(Array.from(F.buildCompact(plain, { target: 'ZX128' }).data));
    expect(F.compactUses(q.data).noiseOrder).toBe(false);
  });

  it('a song without an order: the same data and a player without the code, byte for byte; the code adds bytes only where used', () => {
    const plain = run(theSong(), 'ZX128');
    expect(plain.switches).not.toContain('NOISEORD');
    const withOrder = run(theSong('CBA'), 'ZX128');
    expect(withOrder.switches).toContain('NOISEORD');
    const sw = plain.switches;
    const a = F.buildPlayer('compact', { switches: sw, game: true });
    const b = F.buildPlayer('compact', { switches: sw.concat(['NOISEORD']), game: true });
    expect(b.size > a.size).toBe(true);
    console.log('NOTE: noise order code ' + (b.size - a.size) + ' bytes in the game build trimmed to the test song');
    // The prebuilt players carry no noise order code: built with no
    // switches, the program build is the prebuilt one.
    expect(F.buildPlayer('compact', { switches: [] }).hex).toBe(App.players.compact.hex);
  });

  it('a player with the code plays a song without the flag in the default order', () => {
    const song = theSong();
    const want = appFrames(song);
    const built = F.buildCompact(song, { target: 'ZX128' });
    const uses = F.compactUses(built.data);
    // With LAYOUTS: the plain header, unmarked.
    const sw = F.compactSwitches(uses, { game: true }).concat(F.compactItems(uses), ['NOISEORD', 'LAYOUTS']);
    same(run(song, 'ZX128', { built, switches: sw, game: true }).frames, want, 'NOISEORD and LAYOUTS, unmarked song');
    // Without LAYOUTS: a marked header (tracks numbered) without the flag.
    const numbered = F.buildCompact(song, { target: 'ZX128', form: { numbered: true } });
    const nu = F.compactUses(numbered.data);
    const sw2 = F.compactSwitches(nu, { game: true }).concat(F.compactItems(nu), ['NOISEORD']);
    same(run(song, 'ZX128', { built: numbered, switches: sw2, game: true }).frames, want, 'NOISEORD, numbered song without the flag');
    // A set of songs with and without an order holds LAYOUTS.
    const both = F.compactSwitchesFor([uses, F.compactUses(F.buildCompact(theSong('CBA'), { target: 'ZX128' }).data)], { game: true });
    expect(both).toContain('NOISEORD');
    expect(both).toContain('LAYOUTS');
  });

  it('the .xay file of a song with an order is marked #1A and read back', () => {
    const x = F.exportXay(theSong('CBA'), { target: 'ZX128' });
    expect(x.ok).toBe(true);
    expect(x.bytes[3]).toBe(0x1a);
    const back = F.readXay(x.bytes);
    expect(back.ok).toBe(true);
    expect(F.compactUses(back.data).noiseOrder).toBe(true);
    expect(F.exportXay(theSong(), { target: 'ZX128' }).bytes[3]).toBe(0x15);
  });

  it('the time model is at or above every frame of the game build with the noise order', () => {
    let slowest = 0;
    for (const order of ['ACB', 'CBA']) {
      for (const speed of [1, 3]) {
        const r = run(theSong(order, { speed }), 'ZX128', { game: true });
        const model = F.gameFrameTimes(r.player, r.built.data, r.times.length);
        r.times.forEach((t, i) => { if (t > model[i]) throw new Error(`${order}, frame ${i}: measured ${t} T over the model's ${model[i]} T`); });
        slowest = Math.max(slowest, ...r.times);
      }
    }
    console.log('NOTE: slowest frame with the noise order ' + slowest + ' T');
  });
});

// The scene collection is not in the repository (other composers' songs);
// SCENE_SONGS names the folder if it is elsewhere.
const sceneDir = process.env.SCENE_SONGS || path.join(__dirname, '../../capture-out/scene-songs');
describe('an imported SQT song in the compact form (section 20)', () => {
  const dir = path.join(sceneDir, 'top-sqt');
  if (!fs.existsSync(dir) || !F.importSQT) {
    it('is not on this computer: nothing to play', () => { expect(true).toBe(true); });
    return;
  }
  it('the compact form plays every frame as the app, both machines, in the Z80 core; .xay, .tap and the game binary use it', () => {
    const files = fs.readdirSync(dir).sort();
    const pick = (process.env.SCENE_ALL ? files : files.filter((n, i) => i % 13 === 0));
    let ordered = 0;
    const failed = [];
    for (const name of pick) {
      const r = F.importSQT(new Uint8Array(fs.readFileSync(path.join(dir, name))));
      if (!r.ok) { failed.push(name + ': ' + r.error); continue; }
      for (const machine of ['ZX128', 'PENTAGON']) {
        let song = r.song;
        if (machine !== song.target.machine) {
          song = onMachine(r.song, machine);
          core.keepTempo(song, r.song.target.machine);
        }
        const built = F.buildCompact(song, { target: machine });
        if (!built.ok) { failed.push(`${name}, ${machine}: compact refused: ${built.reason}`); continue; }
        if (built.report.noiseOrder) ordered++;
        try {
          const g = run(song, machine, { built, game: true });
          same(g.frames, g.want, `${name}, ${machine}, game build`);
        } catch (e) { failed.push(e.message); }
      }
      const tap = F.buildSpectrum ? F.buildSpectrum(r.song, { target: r.song.target.machine }) : null;
      // The .tap takes the smaller form (EXP-008): the compact form is never
      // refused, and is used unless the stream form is smaller.
      if (tap && (tap.compactReasonId || (tap.form !== 'compact' && tap.why !== 'smaller'))) failed.push(name + ': .tap form ' + tap.form + ', ' + (tap.compactReason || tap.why));
    }
    console.log(`NOTE: ${pick.length} SQT files, ${ordered} compact exports with a noise order written`);
    expect(failed).toEqual([]);
    expect(ordered).toBeGreaterThan(0);
  });
});
