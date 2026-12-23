// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, BGN-011, NFR-011. The planner's time with the fix pass, in
// Chromium from the folder (study plan.md job 6): for every block of parts of
// every guard song on the 128K and the Pentagon, one edit with its decision,
// re-plan, fix pass and write, and the re-plan and write alone, each under 100
// ms [P: Nielsen 1993, the limit for an answer felt as at once] for the edited
// block. The figures come from the one measuring script
// (scripts/measure-block-plan.js --edits --chromium, which opens the page from
// the folder with the fixes group loaded); no second timer. A block over the
// limit fails the test naming its song and time; the limit is not raised. The
// Node twin is tests/unit/core/plan-edits-fix-time.test.js.
'use strict';
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test, expect } = require('../helpers/clean-page.js');
const { PACED } = require('../helpers/e2e-sets.js');

const LIMIT_MS = 100;
const SCRIPT = path.join(__dirname, '..', '..', 'scripts', 'measure-block-plan.js');

test.describe('the planner with the fix pass, Chromium from the folder', () => {
  test('every block of every guard song: one edit with its fix pass under 100 ms', PACED, async ({ page }, info) => {
    test.skip(info.project.name !== 'folder-chromium', 'Chromium from the folder: the engine the figures were measured on');
    test.setTimeout(540000);
    await page.goto('index.html');
    const text = execFileSync(process.execPath, [SCRIPT, '--edits', '--chromium', '--reps=5', '--limit=' + LIMIT_MS],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 500000 });
    const got = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    expect(got.errors, 'page errors').toEqual([]);
    expect(got.fixPass).toBe(true);
    for (const f of ['write', 'edit']) {
      expect(got[f].n > 100).toBe(true);
      const o = got[f];
      const line = f + ' ' + JSON.stringify({ median: +o.median.toFixed(1), p90: +o.p90.toFixed(1), worst: +o.worst.toFixed(1), at: o.worstAt, over: o.over });
      expect(o.over.length, line).toBe(0);
      expect(o.worst, line).toBeLessThan(LIMIT_MS);
    }
  });
});
