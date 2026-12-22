// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, VCH-010, FMT-030, FMT-033, FMT-034, FMT-035, FMT-036, FMT-038.
// Edit-time planning, one block (J6a part 1; read tests/helpers/plan-cells-check.js):
// every block of the block fixture written as labelled cells by
// core.planCells.write, on the 128K and the Pentagon.
// - Every written block passes the song check.
// - A block the cells say whole (nothing unsaid but written things the planner
//   never plays, leaving them out changing no frame of the plan) plays the recorded frames at every position planned from the
//   same input, with the level-0 allowance alone; its input rebuilt from the
//   cells and labels equals the recorded one (with the written things the
//   planner never plays left out, as the cells hold only what is heard, and a
//   note's loudness equal to its part's read as the part's); written again
//   from it, its cells are the same.
// - Where leaving out what the planner never plays changes the block's plan,
//   the block is not said whole and is counted so.
// - Any block whose rebuilt input equals the recorded one writes the same cells again,
//   and writes the same cells, labels and record ids from its written intent
//   (core.planCells.intent, what Pro's edits decide on: core.planEdits).
// - A chord played in turn on one channel (FMT-038) is its cell's note and an
//   ornament of its steps: every chord the cells say plays, on its channel,
//   the recorded frames on every frame it is heard there (tone period, level
//   and its two mixer bits, with the same allowances), at every position of
//   its input; no instrument is made for it; the ornaments are within the
//   song's 16 (the empty one included) and 64 steps each, the same steps once.
// - What the cells cannot say yet is counted per block and held to
//   tests/golden/block-fixture/unsaid.json (re-record: node tests/helpers/plan-cells-check.js record).
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const C = require('../helpers/plan-cells-check.js');

const results = C.check();
const kept = C.read();
if (!kept) throw new Error('no counts: run node tests/helpers/plan-cells-check.js record');

describe('edit-time planning, one block: the plan written as labelled cells', () => {
  it('every written block passes the song check', () => {
    results.forEach((r) => expect(r.errors, `${r.id} ${r.machine} block ${r.pattern}`).toEqual([]));
  });
  it('a block the cells say whole plays the recorded frames at every position of its input, rebuilds its input and writes the same cells again', () => {
    const whole = results.filter((r) => r.said);
    expect(whole.length > 0).toBe(true);
    whole.forEach((r) => {
      const w = `${r.id} ${r.machine} block ${r.pattern}`;
      expect(r.inputSame, w + ': the rebuilt input').toBe(true);
      expect(r.idempotent, w + ': written again').toBe(true);
      r.plays.filter((p) => p.sameInput).forEach((p) => {
        expect(p.firstWrong, `${w} position ${p.position}: first frame wrong (got ${p.got}, recorded ${p.want})`).toBe(-1);
      });
    });
  });
  it('a block whose rebuilt input is the recorded one writes the same cells again', () => {
    results.filter((r) => r.inputSame).forEach((r) => expect(r.idempotent, `${r.id} ${r.machine} block ${r.pattern}`).toBe(true));
  });
  it('a block whose rebuilt input is the recorded one writes the same cells, labels and record ids from its written intent (what Pro\'s edits decide on)', () => {
    results.filter((r) => r.inputSame).forEach((r) => expect(r.intentSame, `${r.id} ${r.machine} block ${r.pattern}`).toBe(true));
  });
  it('every chord the cells say plays its channel\'s recorded frames, a chord in turn as its cell\'s note and ornament (FMT-038)', () => {
    let said = 0;
    let turned = 0;
    results.forEach((r) => {
      said += r.chords.said;
      turned += r.chords.turned;
      expect(r.chords.wrong.slice(0, 3), `${r.id} ${r.machine} block ${r.pattern}`).toEqual([]);
    });
    expect(said > 0 && turned > 0).toBe(true);
  });
  it('a chord in turn makes no instrument, and its ornaments are within 16 and 64 steps, the same steps once', () => {
    results.forEach((r) => {
      const w = `${r.id} ${r.machine} block ${r.pattern}`;
      expect(r.samples, w).toBe(r.samplesBefore);
      expect(r.ornaments.length <= 16, w + ': ' + r.ornaments.length + ' ornaments').toBe(true);
      const seen = new Set();
      r.ornaments.forEach((o, i) => {
        expect(o.steps.length <= 64, w + ' ornament ' + i).toBe(true);
        const k = o.loop + ':' + o.steps.join(',');
        if (i >= r.ornamentsBefore) expect(seen.has(k), w + ' ornament ' + i + ' twice').toBe(false);
        seen.add(k);
      });
    });
  });
  it('what the cells cannot say yet is counted as recorded, block by block', () => {
    expect(C.counts(results)).toEqual(kept);
  });
});
