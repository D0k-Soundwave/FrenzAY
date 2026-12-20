// SPDX-License-Identifier: GPL-3.0-or-later
// The parallel parts of the unit check: the test files are shared between the
// parts by their kept run times, every file runs exactly once, and the parts
// take about the same time.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { existsSync, readdirSync, statSync } = require('node:fs');
const path = require('node:path');
const { assignParts, partSeconds, defaultSeconds } = require('../helpers/shard.js');
const kept = require('../helpers/test-times.js');

const PARTS = 8;
const SKIP = new Set(['e2e', 'helpers', 'fixtures', 'node_modules']);
function find(dir, out) {
  for (const name of readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) { if (!SKIP.has(name)) find(p, out); } else if (name.endsWith('.test.js')) out.push(p.split(path.sep).join('/'));
  }
  return out;
}
const files = find('tests', []);
const ci = require('node:fs').readFileSync('.github/workflows/ci.yml', 'utf8');

describe('sharing the unit test files between parallel parts', () => {
  it('every file is in exactly one part, and the answer is the same every time', () => {
    const parts = assignParts(files, kept, PARTS);
    expect(parts.length).toBe(PARTS);
    expect(parts.flat().slice().sort()).toEqual(files.slice().sort());
    expect(assignParts(files, kept, PARTS)).toEqual(parts);
    expect(assignParts(files.slice().reverse(), kept, PARTS).map((p) => p.slice().sort()))
      .toEqual(parts.map((p) => p.slice().sort()));
  });

  it('the kept times name only files that exist, each a number of seconds', () => {
    const missing = Object.keys(kept).filter((f) => !existsSync(f));
    expect(missing).toEqual([]);
    for (const [f, s] of Object.entries(kept)) {
      expect(Number.isFinite(s) && s >= 0, f).toBe(true);
    }
  });

  it('a file with no kept time is taken to need the middle time, and still runs', () => {
    const extra = files.concat(['tests/unit/new-one.test.js']);
    const parts = assignParts(extra, kept, PARTS);
    expect(parts.flat()).toContain('tests/unit/new-one.test.js');
    expect(defaultSeconds({})).toBe(1);
    expect(defaultSeconds({ a: 1, b: 5, c: 9 })).toBe(5);
  });

  it('the parts are balanced: none is longer than an even share plus the longest file', () => {
    const parts = assignParts(files, kept, PARTS);
    const secs = parts.map((p) => partSeconds(p, kept));
    const total = secs.reduce((a, b) => a + b, 0);
    const longest = Math.max(...files.map((f) => (typeof kept[f] === 'number' ? kept[f] : defaultSeconds(kept))));
    for (const s of secs) expect(s).toBeLessThanOrEqual(total / PARTS + longest + 1e-6);
  });

  it('the time kept for a whole file does not dwarf a part: no file is more than a quarter of the total', () => {
    const total = files.reduce((sum, f) => sum + (typeof kept[f] === 'number' ? kept[f] : defaultSeconds(kept)), 0);
    for (const f of files) {
      const s = typeof kept[f] === 'number' ? kept[f] : defaultSeconds(kept);
      expect(s, f).toBeLessThanOrEqual(total / 4);
    }
  });

  it('the check runs the same number of parts as this test, one job per part', () => {
    expect(ci).toMatch(/shard: \[1, 2, 3, 4, 5, 6, 7, 8\]/);
    expect(ci).toMatch(/--shard \$\{\{ matrix\.shard \}\}\/8/);
  });
});
