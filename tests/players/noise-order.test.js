// SPDX-License-Identifier: GPL-3.0-or-later
// The noise order (a song naming an order other than A, B, C) played by
// the one complete player (EXP-044, mixed-player-spec.md): each of the six
// orders, three channels playing noise and changing, the song's loop, the
// game binary and the .xay file in the test-only Z80 core on the 128K and
// the Pentagon, every frame as the app; and the game binary of imported SQT
// songs. REQ: EXP-001, EXP-008, EXP-044, NFR-005.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../helpers/harness.js');
const { playsGame, playsXay } = require('../helpers/player-runs.js');
const { songWith, sound } = require('../helpers/compact-songs.js');

const App = load('src/formats/game.js');
load('src/formats/xay.js');
for (const f of ['src/formats/spectrum.js', 'src/formats/sqt.js']) {
  if (fs.existsSync(path.join(__dirname, '../..', f))) load(f);
}
const F = App.formats;
const core = App.core;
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
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return onMachine(s, opts.machine || 'ZX128');
}
function appFrames(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  return p.loop.settles ? p.frames.concat(again, again) : p.frames;
}
describe('the noise order played by the one complete player as the app plays it', () => {
  it('each of the six orders, three channels playing noise, on both machines: the game binary and the .xay file', () => {
    for (const order of ORDERS) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const song = theSong(order, { machine });
        playsGame(song, machine);
        playsXay(song, machine);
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

});

// The scene collection is not in the repository (other composers' songs);
// SCENE_SONGS names the folder if it is elsewhere.
const sceneDir = process.env.SCENE_SONGS || path.join(__dirname, '../../capture-out/scene-songs');
describe('imported SQT songs played by the one complete player', () => {
  const dir = path.join(sceneDir, 'top-sqt');
  if (!fs.existsSync(dir) || !F.importSQT) {
    it('is not on this computer: nothing to play', () => { expect(true).toBe(true); });
    return;
  }
  it('the game binary plays every frame as the app, both machines, in the Z80 core', () => {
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
        if (core.noiseOrderMatters(song)) ordered++;
        try { playsGame(song, machine); } catch (e) { failed.push(`${name}, ${machine}: ${e.message}`); }
      }
    }
    console.log(`NOTE: ${pick.length} SQT files, ${ordered} songs with a noise order that changes a frame`);
    expect(failed).toEqual([]);
    expect(ordered).toBeGreaterThan(0);
  });
});
