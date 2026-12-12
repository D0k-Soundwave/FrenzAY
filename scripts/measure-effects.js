// SPDX-License-Identifier: GPL-3.0-or-later
// Measures what sound effects cost in the compact player's game build
// (docs/specs/compact-player-spec.md 16.6), in the test-only Z80 core, on
// the test songs and both machines, with the test bank of
// tests/players/effects.test.js:
//   - the effect code: the player with effects against the same player
//     without them (the song address and the marked header included);
//   - the bank, the channel lists (both forms) and the header's bytes;
//   - the time Play takes with no effect playing, against the build
//     without effects, frame by frame;
//   - the time Play takes with an effect playing on every frame, against
//     the same build with none playing;
//   - the most a frame with an effect takes over the time model's frame
//     without the effects part (src/formats/game.js PART_COST.effects).
//   node scripts/measure-effects.js
'use strict';
const { load } = require('../tests/helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../tests/helpers/z80-harness.js');

const App = load('src/formats/game.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

const slide = { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) };
const EFFECTS = [
  { id: 'r1', name: 'r1', frames: core.effects.randomise(1).frames }, slide,
  { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) },
  { id: 'both', name: 'both', frames: [{ volume: 15, tone: 3000, noise: 1 }, { volume: 13, noise: 1 }, { volume: 11, tone: 2900, noise: 9 }, { volume: 9, tone: 2900 }] },
  { id: 'one', name: 'one', frames: [{ volume: 0, tone: 100 }] }, Object.assign({}, slide, { id: 'again', name: 'again' }),
  { id: 'r7', name: 'r7', frames: core.effects.randomise(7).frames }
];
// A long effect with tone and hiss given on every frame: the most work a frame.
const LONG = { id: 'long', name: 'long', frames: new Array(255).fill(0).map((x, k) => ({ volume: k & 15, tone: 100 + k * 7, noise: k & 31 })) };

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))])
  .concat(PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]));

const on = (song, machine, effects) => {
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  s.effects = effects;
  return s;
};
function times(r, frames, each) {
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, r.bin);
  m.call(r.address);
  const out = [];
  for (let f = 0; f < frames; f++) {
    if (each) each(m, f);
    out.push(m.call(r.address + 3).tstates);
  }
  return out;
}

const max = (a) => a.reduce((x, y) => Math.max(x, y), -Infinity);
const min = (a) => a.reduce((x, y) => Math.min(x, y), Infinity);
const rows = [];
let idleMost = -Infinity;
let idleLeast = Infinity;
let playMost = -Infinity;
let overModel = -Infinity;
let codeOnly = 0;
for (const machine of ['ZX128', 'PENTAGON']) {
  for (const [name, song] of SONGS) {
    const withFx = F.buildGame(on(song, machine, EFFECTS.concat([LONG])), { target: machine, address: 32768 });
    const without = F.buildGame(on(song, machine, []), { target: machine, address: 32768, form: 'compact' });
    if (!withFx.ok || !without.ok || without.form !== 'compact') { rows.push(name + ' ' + machine + ': not built in the compact form'); continue; }
    const n = core.sequenceSong(on(song, machine, [])).frames.length * 2;
    const tw = times(without, n);
    const ti = times(withFx, n);
    const long = EFFECTS.length + 1;
    // The long effect started again every 200 frames, so one plays on every frame.
    const tp = times(withFx, n, (m, f) => { if (f % 200 === 0) m.call(withFx.address + 18, { registers: { a: long } }); });
    const idle = ti.map((t, f) => t - tw[f]);
    const play = tp.map((t, f) => t - ti[f]);
    const model = F.gameFrameTimes(Object.assign({}, withFx.playerBuild, { parts: withFx.playerBuild.parts.filter((p) => p !== 'EFFECTS') }), withFx.data, n);
    const over = tp.map((t, f) => t - model[f]);
    idleMost = Math.max(idleMost, max(idle));
    idleLeast = Math.min(idleLeast, min(idle));
    playMost = Math.max(playMost, max(play));
    overModel = Math.max(overModel, max(over));
    const e = withFx.effects;
    // The effect part alone: against the same player with the song address but no effects.
    const pb = withFx.playerBuild;
    const addrOnly = F.buildPlayer('compact', { game: true, events: pb.parts.includes('EVENTS'), volume: pb.parts.includes('VOLUME'),
      switches: pb.switches.filter((x) => x !== 'EFF_RUNS' && x !== 'EFF_BITS'), origin: pb.origin, work: pb.work });
    codeOnly = Math.max(codeOnly, pb.size - addrOnly.size);
    rows.push(`${name} ${machine}: code ${e.codeBytes} B, bank ${e.bankBytes} B, lists ${e.listBytes} B (${e.lists}), header ${e.headerBytes} B; ` +
      `of which the effect part ${pb.size - addrOnly.size} B; idle ${min(idle)} to ${max(idle)} T; playing +${min(play)} to +${max(play)} T; slowest with an effect ${max(tp)} T against ${max(tw)} without`);
  }
}
rows.forEach((r) => console.log(r));
console.log(`effect part of the code: up to ${codeOnly} B`);
console.log(`idle: ${idleLeast} to ${idleMost} T a frame; playing: up to ${playMost} T a frame more than idle; over the model without effects: ${overModel} T`);
