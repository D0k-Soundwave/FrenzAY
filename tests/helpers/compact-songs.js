// SPDX-License-Identifier: GPL-3.0-or-later
// Small songs for the compact form's tests, one per thing to be shown, and a
// reader that lists the items in a compact song's tracks
// (docs/specs/compact-player-spec.md v1.2, sections 3 to 5).
'use strict';

// A song with `rows` rows in one pattern, the plain instrument plus the ones
// given, and the cells given as { A: { row: cell }, B: ..., C: ... }.
function songWith(core, cells, options) {
  const o = options || {};
  const song = core.createSong({ rows: o.rows || 16, speed: o.speed || 3 });
  if (o.samples) song.samples.push(...o.samples);
  if (o.ornaments) song.ornaments.push(...o.ornaments);
  if (o.patterns) {
    for (let i = 1; i < o.patterns; i++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  }
  if (o.positions) song.positions = o.positions;
  if (o.loop !== undefined) song.loopPosition = o.loop;
  const put = (p, list) => {
    for (const [ch, rows] of Object.entries(list)) {
      const k = 'ABC'.indexOf(ch);
      for (const [r, cell] of Object.entries(rows)) global.App.core.positionCells(song.patterns[p])[k][Number(r)] = cell;
    }
  };
  if (Array.isArray(cells)) cells.forEach((c, p) => put(p, c));
  else put(0, cells);
  require('./song-held.js').held(core, song);
  const check = core.validateSong(song, { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return song;
}

const line = (fields) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, fields);

// A sound of the given lines, looping on `loop`.
const sound = (lines, loop) => ({ name: '', loop: loop || 0, frames: lines.map(line) });

// Extra bytes after each setting item from #E0 (compact-player-spec.md
// section 5 and the items added since); the speed pattern #ED has its
// count, then that many speeds (17.1).
const EXTRA = { 0xe0: 3, 0xe1: 3, 0xe2: 1, 0xe3: 1, 0xe4: 2, 0xe5: 3, 0xe6: 1, 0xe7: 1, 0xe8: 1, 0xe9: 1, 0xea: 1, 0xeb: 2, 0xec: 3, 0xee: 2, 0xef: 1, 0xf8: 2 };
const extraAt = (d, at) => (d[at] === 0xed ? 1 + d[at + 1] : EXTRA[d[at]]);

// Every item byte in every track of the song data, and each track's bytes.
function readTracks(d) {
  const word = (at) => d[at] | (d[at + 1] << 8);
  const patterns = new Set(Array.from(d.subarray(15, 15 + d[1])));
  const offsets = new Set();
  for (const p of patterns) for (let k = 0; k < 3; k++) offsets.add(word(word(5) + 6 * p + 2 * k));
  const items = new Set();
  const tracks = [];
  for (const start of offsets) {
    let at = start;
    for (;;) {
      const b = d[at];
      items.add(b);
      if (b === 0xff) break;
      if (b >= 0xd1 && b <= 0xde) at += 3;
      else if (b >= 0xe0) {
        const extra = extraAt(d, at);
        // An item this walk does not know stops it with a clear error, never a loop.
        if (extra === undefined) throw new Error('readTracks: unknown item #' + b.toString(16) + ' at ' + at);
        at += 1 + extra;
      }
      else at += 1;
    }
    tracks.push(Array.from(d.subarray(start, at + 1)).join(','));
  }
  return { items, tracks, offsets: Array.from(offsets) };
}

module.exports = { songWith, line, sound, readTracks };
