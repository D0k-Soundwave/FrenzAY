// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-020, EXP-012. Spec: docs/specs/pt3-spec.md sections 6 (speed) and
// 10 (round trip). A tempo played true is written to PT3 as the speed effect
// on the rows where the speed changes; a whole-number tempo is written
// exactly as before, byte for byte.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3.js');
const core = App.core;
const { exportPT3, parsePT3 } = App.formats;

function song(o = {}) {
  const s = core.createSong({ rows: o.rows || 16, speed: o.speed || 6 });
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 64, sample: 0 };
  if (o.bpm !== undefined) s.bpm = o.bpm;
  return s;
}
function rowLengths(r) {
  const out = [];
  for (let i = 0; i < r.rows.length; i++) out.push((i + 1 < r.rows.length ? r.rows[i + 1].frame : r.frames.length) - r.rows[i].frame);
  return out;
}
const hex = (b) => Buffer.from(b).toString('hex');

describe('PT3 and true tempo', () => {
  it('a whole-number tempo writes the same bytes as the plain speed', () => {
    const a = exportPT3(song({ bpm: 125 }));
    const b = exportPT3(song());
    expect(a.ok).toBe(true);
    expect(hex(a.bytes)).toBe(hex(b.bytes));
  });

  it('120 bpm: the speed effect on the rows that change, and the file plays the same row lengths as the app', () => {
    const s = song({ bpm: 120 });
    const r = exportPT3(s);
    expect(r.ok).toBe(true);
    const back = parsePT3(r.bytes);
    expect(back.bpm).toBe(undefined);
    const want = rowLengths(core.sequenceSong(s));
    const got = rowLengths(core.sequenceSong(back));
    expect(got).toEqual(want);
    expect(want.slice(0, 8)).toEqual([6, 6, 6, 7, 6, 6, 6, 7]);
    // Speed effects only where the speed changes: 7 after 6 and 6 after 7
    // (row 0 too: the loop comes back to it from a 7).
    const speedRows = App.core.positionCells(back.patterns[back.positions[0]]).flatMap((l) => l.map((c, row) => (c && c.effects && c.effects.some((f) => f.type === 'speed') ? row : -1))).filter((x) => x >= 0);
    expect(speedRows.sort((x, y) => x - y)).toEqual([0, 3, 4, 7, 8, 11, 12, 15]);
  });

  it('the loop puts the tempo at the loop position back by a speed effect (compact-player-spec 17.1 rule 3)', () => {
    const s = song({ bpm: 120, rows: 8 });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1];
    s.patterns[1].channels['1C'][0] = { effects: [{ type: 'speed', frames: 3 }] };
    const r = exportPT3(s);
    expect(r.ok).toBe(true);
    const want = core.sequenceSong(s);
    const back = parsePT3(r.bytes);
    const got = core.sequenceSong(back);
    expect(rowLengths(got)).toEqual(rowLengths(want));
    expect(got.frames.length).toBe(want.frames.length);
    // The loop goes back to 6 from 3: block 0 row 0 carries the speed.
    const row0 = App.core.positionCells(back.patterns[back.positions[0]]).some((l) => l[0] && l[0].effects && l[0].effects.some((f) => f.type === 'speed' && f.frames === 6));
    expect(row0).toBe(true);
  });

  it('a tempo whose run does not line up with the loop is never written approximated', () => {
    // The song's tempo set again on the third row: the run ends the block
    // on its third speed, so the block takes other speeds on the next pass.
    const s = song({ bpm: 120, rows: 8 });
    s.patterns[0].channels['1A'][2] = Object.assign({}, s.patterns[0].channels['1A'][2], { effects: [{ type: 'speed', frames: 6, bpm: 120 }] });
    expect(core.explicitSpeeds(s)).toBe(null);
    const r = exportPT3(s);
    if (r.ok) {
      const want = core.sequenceSong(s);
      const got = core.sequenceSong(parsePT3(r.bytes));
      expect(rowLengths(got)).toEqual(rowLengths(want));
    } else {
      expect(r.issues.length > 0 || !!r.error).toBe(true);
    }
  });
});
