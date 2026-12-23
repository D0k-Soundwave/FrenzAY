// SPDX-License-Identifier: GPL-3.0-or-later
// Songs with notes played over other notes (FMT-037, EDT-022;
// compact-player-spec.md 23.1): channel A's line and its spare columns,
// written from a short spec, for the sequencer's tests of the one rule and
// the exports' tests of 23.9. A cell names its sound by its key in SOUNDS.
//
//   build(core, spec)   -> a song, held and checked
//     spec { rows, speed, positions, loop, columns,
//            at: [{ line: { row: cell }, cols: [{ row: cell }], b: { row: cell } }] one a pattern }
//   lineAlone(spec)     -> the spec with no spare columns
//   overAlone(spec, j)  -> the spec with spare column j's cells as the line
'use strict';

// ---- sounds (a table of levels, looped) and lane sounds
const line = (v, o) => Object.assign({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
const table = (levels, loop, o) => ({ name: 's', loop: loop, frames: levels.map((v) => line(v, o)) });
const SOUNDS = {
  HOLD: table([12], 0),                       // a pad held at 12
  LEAD: table([15], 0),                       // a lead held at 15
  QUIET: table([4], 0),                       // a quiet line, 4
  PLUCK: table([15, 12, 9, 6, 3, 0], 5),      // dies by its sixth frame
  GATE: table([15, 0, 15, 0], 0),             // on and off: a silent frame every other frame
  NOISY: table([14], 0, { noise: true, noiseOffset: 3 }),
  BUZZ: { name: 'buzz', loop: 0, frames: [{ tone: false, noise: false, env: true, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] },
  // lanes looping at different lengths, the pitch adding up (a keep total)
  LANES: { name: 'lanes', lanes: {
    volume: { steps: [{ volume: 13 }, { volume: 11 }, { volume: 9 }], loop: 0 },
    pitch: { steps: [3, -1], loop: 0, keep: true },
    switches: { steps: [{ tone: true }], loop: 0 }
  } }
};
const NOTES = { C4: 48, E4: 52, G4: 55, B4: 59, C5: 60 };

function build(core, o) {
  const song = core.createSong({ rows: o.rows || 32, speed: o.speed || 1 });
  const ids = {};
  Object.keys(SOUNDS).forEach((k) => { ids[k] = song.samples.push(JSON.parse(JSON.stringify(SOUNDS[k]))) - 1; });
  const at = o.at || [{}];
  while (song.patterns.length < at.length) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = o.positions || at.map((_, i) => i);
  if (o.loop !== undefined) song.loopPosition = o.loop;
  const ncols = o.columns !== undefined ? o.columns : Math.max(0, ...at.map((p) => (p.cols || []).length));
  for (let j = 0; j < ncols; j++) core.addColumn(song, 0);
  const cell = (c) => {
    const x = JSON.parse(JSON.stringify(c));
    if (typeof x.sample === 'string') x.sample = ids[x.sample];
    return x;
  };
  at.forEach((p, pi) => {
    const pat = song.patterns[pi];
    Object.entries(p.line || {}).forEach(([r, c]) => { pat.channels['1A'][Number(r)] = cell(c); });
    Object.entries(p.b || {}).forEach(([r, c]) => { pat.channels['1B'][Number(r)] = cell(c); });
    (p.cols || []).forEach((cells, j) => {
      if (!Object.keys(cells).length) return;
      const list = core.ensureColumnList(song, pat, 0, j + 1);
      Object.entries(cells).forEach(([r, c]) => { list[Number(r)] = cell(c); });
    });
  });
  require('./song-held.js').held(core, song);
  const check = core.validateSong(song);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return song;
}
const lineAlone = (o) => Object.assign({}, o, { columns: 0, at: (o.at || [{}]).map((p) => ({ line: p.line, b: p.b })) });
const overAlone = (o, j) => Object.assign({}, o, { columns: 0, at: (o.at || [{}]).map((p) => ({ line: (p.cols || [])[j] || {}, b: p.b })) });

module.exports = { SOUNDS, NOTES, build, lineAlone, overAlone };
