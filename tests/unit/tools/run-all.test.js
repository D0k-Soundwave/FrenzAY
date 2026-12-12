// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-002. The test runner repeats every NOTE: and WARNING: line a test
// file prints in its summary at the end of the run, so the start-up size
// figure and any warning about it are seen on every run, not lost among the
// lines of each file.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawnSync } = require('node:child_process');

describe('test runner summary', () => {
  it('repeats the start-up size figure, with both numbers, after the totals', () => {
    const r = spawnSync(process.execPath, ['tests/run-all.js', 'architecture/startup-size'], { encoding: 'utf8' });
    const out = r.stdout || '';
    const summary = out.slice(out.lastIndexOf('----------------------------------------'));
    expect(summary).toMatch(/Notes and warnings:/);
    expect(summary).toMatch(/NOTE: start-up size: [\d,]+ bytes/);
    expect(summary).toContain('2,000,000');
    expect(summary).toContain('4,000,000');
    expect(r.status).toBe(0);
  });

  // The automatic check runs the test files in parallel parts (--shard k/n);
  // every file must be in exactly one part, so nothing is skipped.
  it('--shard k/n: the parts together run every file once; a bad part is refused', () => {
    const files = (args) => {
      const r = spawnSync(process.execPath, ['tests/run-all.js'].concat(args), { encoding: 'utf8' });
      return { status: r.status, files: (r.stdout || '').match(/^=== .* ===$/gm) || [] };
    };
    const all = files(['architecture/']).files;
    expect(all.length).toBeGreaterThan(1);
    const parts = [1, 2, 3].map((k) => files(['--shard', k + '/3', 'architecture/']).files);
    expect(parts.reduce((n, p) => n + p.length, 0)).toBe(all.length);
    expect(new Set(parts.flat()).size).toBe(all.length);
    expect(files(['--shard', '4/3', 'architecture/']).status).toBe(2);
  });
});
