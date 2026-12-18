// SPDX-License-Identifier: GPL-3.0-or-later
// True tempo and PT3 (EDT-020, EXP-012): where a PT3 export grows when a
// song plays its tempo true, for three example songs on the 128K. For each:
// the file at the nearest whole speed (before) and played true (after),
// split into the bytes of speed effects, sounds, ornaments and patterns,
// and the number of patterns against positions (how many are shared).
// Then one more way, for comparison only: the file made at the nearest
// whole speed, with the run's speeds added as speed effects on its rows
// and no sounds fitted again (each position its own pattern where the
// run needs it), and whether that plays every frame as the song played
// true.
//
//   node scripts/measure-pt3-growth.js
'use strict';
const { load } = require('../tests/helpers/harness.js');
const App = load('src/ui/start-model.js');
load('src/presets/songs.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
const core = App.core;
const F = App.formats;
const model = App.ui.startModel;
const IDS = ['wiegenlied', 'infernal-galop', 'press-start'];

function before(song) {
  const s = JSON.parse(JSON.stringify(song));
  if (typeof s.bpm === 'number') { s.speed = App.ui.writeTools.nearestTempo(s, s.bpm).speed; delete s.bpm; }
  return s;
}
// The parts of a PT3 file, in bytes: speed effects counted at two bytes
// each (the effect number and its speed, pt3-spec.md section 6).
function parts(bytes) {
  const s = F.parsePT3(bytes);
  const used = new Set();
  const orns = new Set();
  let speeds = 0;
  s.positions.forEach((pi) => core.positionCells(s.patterns[pi]).forEach((l) => l.forEach((c) => {
    if (!c) return;
    if (c.sample !== undefined) used.add(c.sample);
    if (c.ornament !== undefined) orns.add(c.ornament);
    if (c.effects) speeds += c.effects.filter((e) => e.type === 'speed').length;
  })));
  const sampleBytes = [...used].reduce((n, i) => n + 2 + 4 * (s.samples[i] ? s.samples[i].frames.length : 0), 0);
  const ornBytes = [...orns].reduce((n, i) => n + 2 + (s.ornaments[i] ? s.ornaments[i].steps.length : 0), 0);
  const patternCount = new Set(s.positions).size;
  const head = 0xca + s.positions.length + 6 * patternCount;
  const patternBytes = bytes.length - head - sampleBytes - ornBytes;
  return { total: bytes.length, sounds: used.size, sampleBytes, ornBytes, patterns: patternCount, positions: s.positions.length, patternBytes, speeds, speedBytes: 2 * speeds, song: s };
}
// The file at the nearest whole speed, the run's speeds added on its rows.
function speedsOnly(old, bpm) {
  const s = JSON.parse(JSON.stringify(old));
  s.bpm = bpm;
  s.patterns.forEach((p) => core.positionCells(p).forEach((l) => l.forEach((c) => {
    if (c && c.effects) { c.effects = c.effects.filter((e) => e.type !== 'speed'); if (!c.effects.length) delete c.effects; }
  })));
  let out = core.explicitSpeeds(s);
  // Each position its own pattern, so each may take its own speeds, and
  // the loop written out again until the run lines up with it.
  for (let copies = 0; !out && copies <= 64; copies++) {
    const u = JSON.parse(JSON.stringify(s));
    let order = s.positions.slice();
    for (let k = 0; k < copies; k++) order = order.concat(s.positions.slice(s.loopPosition));
    u.loopPosition = s.loopPosition;
    u.patterns = order.map((pi) => JSON.parse(JSON.stringify(s.patterns[pi])));
    u.positions = order.map((_, i) => i);
    if (u.positions.length > 255) break;
    out = core.explicitSpeeds(u);
  }
  return out;
}
function sameFrames(a, b) {
  const x = core.sequenceSong(a), y = core.sequenceSong(b);
  if (x.frames.length !== y.frames.length || x.loopFrame !== y.loopFrame) return false;
  for (let i = 0; i < x.frames.length; i++) for (let r = 0; r < 14; r++) if (x.frames[i][r] !== y.frames[i][r]) return false;
  return true;
}

console.log('| Song | Way | Total | Speed effects (bytes) | Sounds (bytes) | Ornament bytes | Patterns / positions | Pattern bytes less speed effects |');
console.log('|---|---|---|---|---|---|---|---|');
for (const id of IDS) {
  const def = [App.presets.songs.demo].concat(App.presets.songs.examples).find((d) => d.id === id);
  const song = model.buildSong(def);
  song.target.machine = 'ZX128';
  song.target.clock = core.CLOCKS.ZX128;
  song.speed = core.tempoSpeeds(song, song.bpm)[0];
  const old = before(song);
  const pa = F.exportPT3(old);
  const pb = F.exportPT3(song);
  const row = (way, p) => `| ${id} | ${way} | ${p.total} | ${p.speeds} (${p.speedBytes}) | ${p.sounds} (${p.sampleBytes}) | ${p.ornBytes} | ${p.patterns} / ${p.positions} | ${p.patternBytes - p.speedBytes} |`;
  const a = pa.ok ? parts(pa.bytes) : null;
  const b = pb.ok ? parts(pb.bytes) : null;
  console.log(a ? row('nearest whole speed', a) : `| ${id} | nearest whole speed | not PT3 | | | | | |`);
  console.log(b ? row('true, fitted', b) : `| ${id} | true, fitted | not PT3 | | | | | |`);
  if (a) {
    const c = speedsOnly(a.song, song.bpm);
    if (!c) { console.log(`| ${id} | true, speed effects only | cannot be written | | | | | |`); continue; }
    const pc = F.exportPT3(c);
    const same = sameFrames(c, song);
    if (!pc.ok) { console.log(`| ${id} | true, speed effects only | not PT3 | | | | | plays the same: ${same} |`); continue; }
    console.log(row('true, speed effects only (plays every frame the same: ' + (same ? 'yes' : 'no') + ')', parts(pc.bytes)));
  }
}
