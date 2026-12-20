// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-020, ENG-011. Spec: docs/specs/compact-player-spec.md section 17.
// True tempo: a song plays at the tempo asked for. Where a tempo is not a
// whole number of frames a step, steps take two neighbouring speeds in a
// fixed repeating order, worked out for the machine's real frame rate, and
// the order runs on across blocks, positions and the loop.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/core/subsongs.js');
const core = App.core;
const { createSong, sequenceSong, speedPattern, tempoSpeeds, validateSong, tempoPlayed } = core;

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
// A song of `blocks` patterns of `rows` rows, each in the order once, one
// note at the start of each.
function song(o = {}) {
  const s = createSong({ rows: o.rows || 16, speed: 6, target: o.target });
  for (let i = 1; i < (o.blocks || 1); i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
  s.positions = s.patterns.map((_, i) => i);
  s.patterns.forEach((p) => { p.channels['1A'][0] = { note: 60 }; });
  if (o.bpm !== undefined) s.bpm = o.bpm;
  if (o.machine) s.target.machine = o.machine;
  return s;
}
// The frames each row lasts, from the sequencer's rows.
function rowLengths(r) {
  const out = [];
  for (let i = 0; i < r.rows.length; i++) out.push((i + 1 < r.rows.length ? r.rows[i + 1].frame : r.frames.length) - r.rows[i].frame);
  return out;
}

describe('the speeds for a tempo', () => {
  it('a whole number of frames a step is one speed', () => {
    expect(speedPattern(6)).toEqual([6]);
    expect(speedPattern(6.0024)).toEqual([6]);   // 125 bpm on a 128K: 0.04% off, under 0.1%
  });

  it('6.25 frames a step is 6, 6, 6, 7: the long step last', () => {
    expect(speedPattern(6.25)).toEqual([6, 6, 6, 7]);
    expect(speedPattern(6.5)).toEqual([6, 7]);
  });

  it('with no blocks to fit: the shortest run within 0.1%, else within 0.25%, two neighbouring speeds, 64 at most (17.2.1)', () => {
    expect(core.TEMPO_MOST_SPEEDS).toBe(64);
    for (let bpm = 40; bpm <= 300; bpm++) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const s = song({ machine });
        const exact = core.exactFrames(s, bpm);
        const p = speedPattern(exact);
        expect(p.length >= 1 && p.length <= 64).toBe(true);
        expect(Math.max(...p) - Math.min(...p) <= 1).toBe(true);
        const error = Math.abs(mean(p) - exact) / exact;
        // No shorter run comes within 0.1%.
        for (let n = 1; n < p.length; n++) {
          const lo = Math.floor(exact);
          const k = Math.round((exact - lo) * n);
          const shorter = Math.abs(lo + k / n - exact) / exact;
          // Where the run is within 0.1%, no shorter one is; where it is
          // within 0.25%, no shorter one is; where none of 64 or fewer is,
          // it is the closest.
          if (error < 0.001) expect(shorter >= 0.001).toBe(true);
          else if (error < 0.0025) expect(shorter >= 0.0025).toBe(true);
          else expect(shorter >= error - 1e-12).toBe(true);
        }
      }
    }
  });

  it('whole tempos 40 to 300 on the 128K, with no blocks to fit: 259 of 261 within 0.1%, the other 2 within 0.25%', () => {
    // Computed for runs of 64 (the spec's 17.2.1): 259 of 261 within 0.1%;
    // the other two take the shortest run within 0.25%, worst 0.24%.
    const s = song();
    let within = 0, wide = 0, worst = 0;
    for (let bpm = 40; bpm <= 300; bpm++) {
      const exact = core.exactFrames(s, bpm);
      const error = Math.abs(mean(speedPattern(exact)) - exact) / exact;
      if (error < 0.001) within++; else if (error < 0.0025) wide++;
      worst = Math.max(worst, error);
    }
    expect(within).toBe(259);
    expect(wide).toBe(2);
    expect(worst < 0.0025).toBe(true);
  });

  it('whole tempos 40 to 300 on the 128K in blocks of 64: 159 within 0.1%, 96 within 0.25%, the worst under 0.3%', () => {
    // Computed 2 December 2026 for runs of 1, 2, 4, 8, 16, 32 and 64.
    const s = song({ rows: 64 });
    let within = 0, wide = 0, worst = 0;
    for (let bpm = 40; bpm <= 300; bpm++) {
      const exact = core.exactFrames(s, bpm);
      const error = Math.abs(mean(tempoSpeeds(s, bpm)) - exact) / exact;
      if (error < 0.001) within++; else if (error < 0.0025) wide++;
      worst = Math.max(worst, error);
    }
    expect(within).toBe(159);
    expect(wide).toBe(96);
    expect(worst < 0.003).toBe(true);
  });

  it('120 bpm, 4 steps a beat, on the 128K: within 0.1% (compact-player-spec 17.4.2)', () => {
    const s = song();
    const p = tempoSpeeds(s, 120);
    const exact = core.exactFrames(s, 120);
    expect(p).toEqual([6, 6, 6, 7]);
    expect(Math.abs(mean(p) - exact) / exact < 0.001).toBe(true);
  });

  it('the Pentagon gets its own speeds for the same tempo (17.4.3)', () => {
    const a = tempoSpeeds(song(), 130);
    const b = tempoSpeeds(song({ machine: 'PENTAGON' }), 130);
    expect(a).not.toEqual(b);
  });
});

describe('the speeds fit the blocks of the song (EDT-020, 17.2.1)', () => {
  // The reference rule, written out on its own: among the runs of 64 or
  // fewer whose length divides the block length, the shortest within 0.1%,
  // else the shortest within 0.25%, else the closest (the shortest of
  // equals).
  function reference(exact, length) {
    const lo = Math.floor(exact);
    const runs = [];
    for (let n = 1; n <= 64; n++) {
      if (length && length % n) continue;
      const k = Math.round((exact - lo) * n);
      runs.push({ n, k, error: Math.abs(lo + k / n - exact) / exact });
    }
    const pick = runs.find((r) => r.error < 0.001) || runs.find((r) => r.error < 0.0025) ||
      runs.reduce((a, b) => (b.error < a.error - 1e-12 ? b : a));
    return { n: pick.k === 0 || pick.k === pick.n ? 1 : pick.n, mean: lo + pick.k / pick.n };
  }

  it('core.blockLength is the greatest common divisor of the blocks the song plays', () => {
    const s = song({ rows: 64, blocks: 3 });
    s.patterns[1].rows = 16; App.core.positionCells(s.patterns[1]).forEach((l) => l.splice(16));
    expect(core.blockLength(s)).toBe(16);
    // A block that is never played does not count.
    s.positions = [0, 2];
    expect(core.blockLength(s)).toBe(64);
    s.patterns[2].rows = 204; s.positions = [2];
    expect(core.blockLength(s)).toBe(204);
  });

  it('every tempo 40 to 300 on both machines and block lengths 5, 12, 16, 32, 64 and 204 follows the rule', () => {
    for (const rows of [5, 12, 16, 32, 64, 204]) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const s = song({ rows, machine });
        for (let bpm = 40; bpm <= 300; bpm++) {
          const exact = core.exactFrames(s, bpm);
          const p = tempoSpeeds(s, bpm);
          const want = reference(exact, rows);
          expect(rows % p.length).toBe(0);
          expect(p.length).toBe(want.n);
          expect(Math.abs(mean(p) - want.mean) < 1e-9).toBe(true);
          expect(Math.max(...p) - Math.min(...p) <= 1).toBe(true);
        }
      }
    }
  });

  it('6.25 frames a step: 6, 6, 6, 7 in blocks of 16; in blocks of 5 the closest run that divides 5', () => {
    expect(speedPattern(6.25, 16)).toEqual([6, 6, 6, 7]);
    expect(speedPattern(6.25, 5)).toEqual([6, 6, 6, 6, 7]);
    // Within 0.25% when no run that divides the blocks is within 0.1%.
    const exact = 6 + 1 / 3 + 0.01;          // 6.343: 6, 6, 7 is 0.16% off
    expect(speedPattern(exact, 12)).toEqual([6, 6, 7]);
  });

  it('the run starts again at every block: each block takes the same speeds', () => {
    // 5 rows a block at 120 bpm: the run is 5 long, so both blocks match.
    const r = sequenceSong(song({ bpm: 120, rows: 5, blocks: 2 }));
    expect(rowLengths(r).slice(0, 10)).toEqual([6, 6, 6, 6, 7, 6, 6, 6, 6, 7]);
    expect(r.loop.carried).toBe(false);
  });

  it('a working copy made from a song keeps the run of the song: tempoBlocks names the block length to fit', () => {
    // An export may split a 204-row block into 100, 100 and 4; the copy
    // still plays the run fitted to the song as edited.
    const s = song({ rows: 12 });
    expect(tempoSpeeds(s, 120)).toEqual([6, 6, 6, 7]);
    const copy = song({ rows: 5 });
    copy.tempoBlocks = 12;
    expect(tempoSpeeds(copy, 120)).toEqual([6, 6, 6, 7]);
  });

  it('the block length is part of the remembered choice: the same tempo in other blocks gets its own run', () => {
    expect(tempoSpeeds(song({ rows: 16 }), 120)).toEqual([6, 6, 6, 7]);
    expect(tempoSpeeds(song({ rows: 5 }), 120)).toEqual([6, 6, 6, 6, 7]);
    expect(tempoSpeeds(song({ rows: 16 }), 120)).toEqual([6, 6, 6, 7]);
  });
});

describe('the song model', () => {
  it('a song may carry its tempo, and a speed effect a tempo', () => {
    const s = song({ bpm: 120 });
    s.patterns[0].channels['1A'][8] = { effects: [{ type: 'speed', frames: 5, bpm: 140.5 }] };
    expect(validateSong(s, { firstNotes: false }).ok).toBe(true);
  });

  it('a tempo of 0, below 0 or not a number is refused', () => {
    for (const bad of [0, -1, NaN, '120', Infinity]) {
      expect(validateSong(song({ bpm: bad })).ok).toBe(false);
      const s = song();
      s.patterns[0].channels['1A'][1] = { effects: [{ type: 'speed', frames: 6, bpm: bad }] };
      expect(validateSong(s).ok).toBe(false);
    }
  });
});

describe('the sequencer plays the tempo', () => {
  it('a song at 120 bpm takes 6, 6, 6, 7 frames a step', () => {
    const r = sequenceSong(song({ bpm: 120, rows: 8 }));
    expect(rowLengths(r).slice(0, 8)).toEqual([6, 6, 6, 7, 6, 6, 6, 7]);
  });

  it('a whole-number tempo plays exactly as the plain speed', () => {
    const a = sequenceSong(song({ bpm: 125, rows: 16 }));
    const b = sequenceSong(song({ rows: 16 }));
    expect(a.frames.length).toBe(b.frames.length);
    expect(a.frames.map((f) => Array.from(f))).toEqual(b.frames.map((f) => Array.from(f)));
  });

  it('the run of speeds carries on into the next block (17.4.4)', () => {
    // A tempo set on the fourth row of an 8-row block: 5 rows of the run,
    // so the second block starts on the run's second speed.
    const s = song({ rows: 8, blocks: 2 });
    s.patterns[0].channels['1A'][3] = { effects: [{ type: 'speed', frames: 6, bpm: 120 }] };
    const r = sequenceSong(s);
    expect(rowLengths(r).slice(0, 16)).toEqual([6, 6, 6, 6, 6, 6, 7, 6, 6, 6, 7, 6, 6, 6, 7, 6]);
  });

  it('and across the loop: the loop is played a second time when the run does not line up', () => {
    // The song's tempo, set again on the third row: the run ends the block
    // on its third speed and carries that into the loop.
    const s = song({ bpm: 120, rows: 8 });
    s.patterns[0].channels['1A'][2] = { effects: [{ type: 'speed', frames: 6, bpm: 120 }] };
    const r = sequenceSong(s);
    expect(r.loop.carried).toBe(true);
    expect(rowLengths(r).slice(0, 16)).toEqual([6, 6, 6, 6, 6, 7, 6, 6, 6, 7, 6, 6, 6, 7, 6, 6]);
  });

  it('the loop puts back the tempo in force at the loop position (17.1 rule 3)', () => {
    // 120 bpm, then 140 from the second block: the loop to the first block
    // plays 120 again, from the speed it first started on.
    const s = song({ bpm: 120, rows: 8, blocks: 2 });
    s.patterns[1].channels['1A'][0].effects = [{ type: 'speed', frames: 5, bpm: 140 }];
    const r = sequenceSong(s);
    const lengths = rowLengths(r);
    const p140 = tempoSpeeds(s, 140);
    expect(lengths.slice(0, 8)).toEqual([6, 6, 6, 7, 6, 6, 6, 7]);
    expect(lengths.slice(8, 16)).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => p140[i % p140.length]));
    expect(r.loop.carried).toBe(false);
    const again = r.rows.findIndex((x) => x.frame === r.loopFrame);
    expect(again).toBe(0);
  });

  it('the tempo put back at the loop takes the speed that step first took, mid-run', () => {
    // Block 0: 3 plain steps, then 5 at 120 (6, 6, 6, 7, 6); the loop goes
    // to block 1, which first starts on the run's second speed; block 2
    // changes to 140.
    const s = song({ rows: 8, blocks: 3 });
    s.patterns[0].channels['1A'][3] = { effects: [{ type: 'speed', frames: 6, bpm: 120 }] };
    s.patterns[1].rows = 4; App.core.positionCells(s.patterns[1]).forEach((l) => l.splice(4));
    s.patterns[2].rows = 4; App.core.positionCells(s.patterns[2]).forEach((l) => l.splice(4));
    s.patterns[2].channels['1A'][0].effects = [{ type: 'speed', frames: 5, bpm: 140 }];
    s.loopPosition = 1;
    const r = sequenceSong(s);
    const lengths = rowLengths(r);
    expect(lengths.slice(3, 8)).toEqual([6, 6, 6, 7, 6]);
    expect(lengths.slice(8, 12)).toEqual([6, 6, 7, 6]);
    expect(r.loop.carried).toBe(false);
    // Played once more from the loop by the stream of frames: block 1 again.
    const at = r.rows.findIndex((x) => x.frame === r.loopFrame);
    expect(r.rows[at].position).toBe(1);
    const frames = r.frames.length - r.loopFrame;
    const p140 = tempoSpeeds(s, 140);
    const blockTwo = [0, 1, 2, 3].reduce((a, i) => a + p140[i % p140.length], 0);
    expect(frames).toBe(6 + 6 + 7 + 6 + blockTwo);
  });

  it('a song of plain speeds only keeps the speed it ends with across the loop, as PT3 plays it', () => {
    const s = song({ rows: 4, blocks: 2 });
    s.patterns[1].channels['1A'][0].effects = [{ type: 'speed', frames: 3 }];
    const r = sequenceSong(s);
    // The first block played a second time at 3: the loop carries it.
    expect(r.loop.carried).toBe(true);
    expect(rowLengths(r).slice(8, 12)).toEqual([3, 3, 3, 3]);
  });

  it('a speed effect after a tempo ends the run (17.4.5); a tempo change starts its own from its first speed', () => {
    const s = song({ bpm: 120, rows: 12 });
    s.patterns[0].channels['1B'][5] = { effects: [{ type: 'speed', frames: 3 }] };
    s.patterns[0].channels['1C'][8] = { effects: [{ type: 'speed', frames: 6, bpm: 100 }] };
    const lengths = rowLengths(sequenceSong(s)).slice(0, 12);
    const p100 = tempoSpeeds(s, 100);
    expect(lengths.slice(0, 5)).toEqual([6, 6, 6, 7, 6]);
    expect(lengths.slice(5, 8)).toEqual([3, 3, 3]);
    expect(lengths.slice(8, 12)).toEqual([0, 1, 2, 3].map((i) => p100[i % p100.length]));
  });

  it('the tempo follows the machine: the Pentagon plays the same song at its own speeds', () => {
    const a = sequenceSong(song({ bpm: 130, rows: 16 }));
    const b = sequenceSong(song({ bpm: 130, rows: 16, machine: 'PENTAGON' }));
    const sa = a.rows.length >= 16 ? a.rows[15].frame / core.rateOf(song()) : 0;
    const sb = b.rows[15].frame / core.rateOf(song({ machine: 'PENTAGON' }));
    // The same 15 steps take the same time on both, to a frame.
    expect(Math.abs(sa - sb) < 1 / 48).toBe(true);
  });

  it('a subsong keeps its own tempo', () => {
    expect(core.SUBSONG_FIELDS.indexOf('bpm') !== -1).toBe(true);
  });
});

describe('tempoPlayed: when a tempo is only about what was asked for (7 December 2026)', () => {
  it('is exact where a run of speeds within 0.25% fits the blocks', () => {
    const p = tempoPlayed(song({ rows: 16 }), 125);
    expect(p.about).toBe(false);
    expect(Math.abs(p.bpm - 125) / 125).toBeLessThan(0.0025);
  });
  it('is about where only the closest run is taken: blocks of 7 rows allow runs of 1 or 7 speeds only', () => {
    const s = song({ rows: 7 });
    const p = tempoPlayed(s, 130);
    expect(p.about).toBe(true);
    expect(p.error).toBeGreaterThanOrEqual(0.0025);
    // The tempo it plays is that of the speeds taken: 5 long steps of 6 frames and 2 of 5 give 5.714 frames a step.
    const speeds = tempoSpeeds(s, 130);
    const frames = speeds.reduce((a, b) => a + b, 0) / speeds.length;
    expect(p.bpm).toBeCloseTo(core.rateOf(s) * 60 / (frames * 4), 9);
    expect(Math.abs(p.bpm - 130)).toBeGreaterThan(0.3);
  });
  it('depends on the machine: the same song and tempo, on the Pentagon', () => {
    const a = tempoPlayed(song({ rows: 7 }), 130);
    const b = tempoPlayed(song({ rows: 7, machine: 'PENTAGON' }), 130);
    expect(a.bpm === b.bpm).toBe(false);
  });
  it('shows nothing odd for a tempo that is not a number above zero', () => {
    expect(tempoPlayed(song(), 0).about).toBe(false);
    expect(tempoPlayed(song(), NaN).about).toBe(false);
  });
});
