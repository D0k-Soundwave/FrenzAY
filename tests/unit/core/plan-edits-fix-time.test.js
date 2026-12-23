// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, BGN-011, NFR-011. The planner's time with the fix pass (study
// plan.md job 6; one-format.md 5.4): for every block of parts of every guard
// song, on the 128K and the Pentagon, one edit with its decision, re-plan,
// fix pass (the fixes group loaded: App.allocator.blockFixes) and write, and
// the re-plan and write alone, each under 100 ms [P: Nielsen 1993, the limit
// for an answer felt as at once] for the edited block, in Node. The figures
// come from the one measuring script (scripts/measure-block-plan.js --edits);
// no second timer. A block over the limit fails the test with its song and
// its time; the limit is not raised. The browser twin is
// tests/e2e/plan-edits-fix-time.spec.js.
'use strict';
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { describe, it, expect } = require('../../helpers/harness.js');

const LIMIT_MS = 100;
const SCRIPT = path.join(__dirname, '..', '..', '..', 'scripts', 'measure-block-plan.js');

const text = execFileSync(process.execPath, [SCRIPT, '--edits', '--reps=3', '--limit=' + LIMIT_MS],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 540000 });
const got = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
const named = (o) => JSON.stringify({ n: o.n, median: +o.median.toFixed(1), p90: +o.p90.toFixed(1), worst: +o.worst.toFixed(1), worstAt: o.worstAt, over: o.over });

describe('planner time with the fix pass, Node', () => {
  it('the measuring run had the fix pass loaded and timed every block of every guard song', () => {
    expect(got.fixPass).toBe(true);
    expect(got.write.n > 100).toBe(true);
    expect(got.edit.n > 100).toBe(true);
  });
  it('the re-plan and write of every block: under 100 ms', () => {
    expect(got.write.over.length).toBe(0);
    expect(got.write.worst < LIMIT_MS).toBe(true);
    console.log('  write ' + named(got.write));
  });
  it('one edit of every block, with its fix pass: under 100 ms', () => {
    expect(got.edit.over.length).toBe(0);
    expect(got.edit.worst < LIMIT_MS).toBe(true);
    console.log('  edit ' + named(got.edit));
  });
});
